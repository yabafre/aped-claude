import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import {
  appendHarnessIssue,
  appendPipelineEvent,
  appendRunMetric,
  appendStoryEvent,
  computeState,
  migrateYamlToJsonl,
  renderStateMarkdown,
} from '../src/runtime/state.js';
import { runUnhobbleAudit } from '../src/runtime/unhobble-audit.js';
import { verifyDiffIntegrity } from '../src/runtime/verify-diff.js';
import { evaluateApprovals, parseApprovalsYaml } from '../src/runtime/approvals.js';
import { runDreamConsolidation } from '../src/runtime/dream.js';
import { compareAbEvalRuns, computeReviewRecallByStage } from '../src/runtime/eval-runner.js';
import { buildRunnerCommand, runFreshContextLoop } from '../src/runtime/loop-runner.js';
import { getTemplates } from '../src/templates/index.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const RT_DIST = join(PKG_ROOT, 'dist', 'runtime', 'cadenz-rt.mjs');
const HOOKS_DIR = join(PKG_ROOT, 'dist', 'templates', 'hooks');

const tmpDirs: string[] = [];
function makeTmp(): string {
  const d = mkdtempSync(join(tmpdir(), 'cadenz-v74-'));
  tmpDirs.push(d);
  return d;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Cadenz v7.4 — Unhobbled Harness, JSONL State Unification, Approvals & Dreaming', () => {
  it('migrates legacy state.yaml into JSONL events/_pipeline.jsonl + per-story JSONL idempotently and renders STATE.md', () => {
    const dir = makeTmp();
    const outDir = join(dir, 'docs', 'cadenz');
    const eventsDir = join(outDir, 'events');
    mkdirSync(outDir, { recursive: true });

    const yamlPath = join(outDir, 'state.yaml');
    writeFileSync(
      yamlPath,
      [
        'schema_version: 4',
        'project: demo-app',
        'pipeline:',
        '  current_phase: "dev"',
        'sprint:',
        '  active_epic: 2',
        '  umbrella_branch: "sprint/epic-2"',
        '  mode: parallel',
        '  stories:',
        '    2-1-auth:',
        '      status: done',
        '      branch: feat/2-1-auth',
        '    2-2-billing:',
        '      status: ready-for-dev',
        '      depends_on: [2-1-auth]',
      ].join('\n'),
      'utf-8',
    );

    const first = migrateYamlToJsonl(yamlPath, eventsDir);
    expect(first.migrated).toBe(true);
    expect(first.pipelineEventsWritten).toBe(1);
    expect(first.storyEventsWritten).toBe(2);
    expect(first.phase).toBe('dev');

    // Second run is idempotent
    const second = migrateYamlToJsonl(yamlPath, eventsDir);
    expect(second.pipelineEventsWritten).toBe(0);
    expect(second.storyEventsWritten).toBe(0);
    expect(second.skippedExistingStories).toEqual(['2-1-auth', '2-2-billing']);

    const state = computeState(eventsDir);
    expect(state.project).toBe('demo-app');
    expect(state.current_phase).toBe('dev');
    expect(state.active_epic).toBe(2);
    expect(state.stories['2-1-auth']?.status).toBe('done');
    expect(state.stories['2-2-billing']?.depends_on).toEqual(['2-1-auth']);

    const md = renderStateMarkdown(state);
    expect(md).toContain('# Cadenz Pipeline Snapshot (JSONL)');
    expect(md).toContain('`demo-app`');
    expect(md).toContain('`2-2-billing`');
  });

  it('tracks pipeline phase changes via appendPipelineEvent and ignores reserved JSONL files in story reads', () => {
    const dir = makeTmp();
    const eventsDir = join(dir, 'docs', 'cadenz', 'events');
    appendPipelineEvent(eventsDir, { kind: 'project_init', project: 'alpha', phase: 'analyze' });
    appendPipelineEvent(eventsDir, { kind: 'phase_change', phase: 'review' });
    appendPipelineEvent(eventsDir, { kind: 'correction', note: 'scope tweaked' });
    appendHarnessIssue(eventsDir, { kind: 'missing-file', story: '1-1-init', summary: 'missing .env' });
    appendStoryEvent(eventsDir, { story: '1-1-init', kind: 'done', status: 'done' });

    const state = computeState(eventsDir);
    expect(state.project).toBe('alpha');
    expect(state.current_phase).toBe('review');
    expect(state.corrections_count).toBe(1);
    expect(Object.keys(state.stories)).toEqual(['1-1-init']);
  });

  it('detects prompt & harness hobbling anti-patterns in runUnhobbleAudit', () => {
    const dir = makeTmp();
    mkdirSync(join(dir, '.claude'), { recursive: true });
    writeFileSync(
      join(dir, 'CLAUDE.md'),
      [
        '# Project',
        '- IMPORTANT: MUST NEVER commit secrets to .env.',
        '- CRITICAL: ALWAYS run prettier and eslint on every edit.',
        '- MANDATORY: double-check your work and think hard before answering.',
        '├── src/',
        '├── tests/',
        '├── docs/',
        '└── scripts/',
      ].join('\n'),
      'utf-8',
    );
    writeFileSync(
      join(dir, '.claude', 'settings.local.json'),
      JSON.stringify({ permissions: { allow: ['Bash(npm test)'] }, hooks: {} }),
      'utf-8',
    );

    const report = runUnhobbleAudit({ projectRoot: dir });
    expect(report.ok).toBe(false);
    expect(report.boosterCount).toBeGreaterThanOrEqual(5);
    const categories = new Set(report.findings.map((f) => f.category));
    expect(categories.has('boosters')).toBe(true);
    expect(categories.has('reasoning-scaffold')).toBe(true);
    expect(categories.has('verification-ritual')).toBe(true);
    expect(categories.has('folder-dump')).toBe(true);
    expect(report.hardRules.some((r) => r.recommendedLayer === 'deny-rule')).toBe(true);
    expect(report.hardRules.some((r) => r.recommendedLayer === 'hook')).toBe(true);
  });

  it('catches test gaming and policy-file tampering in verifyDiffIntegrity', () => {
    const skipCall = 'it' + '.skip';
    const hostileDiff = [
      'diff --git a/tests/auth.test.ts b/tests/auth.test.ts',
      '@@ -10,5 +10,5 @@',
      '-  expect(a).toBe(1);',
      '-  expect(b).toBe(2);',
      '-  expect(c).toBe(3);',
      `+  ${skipCall}("flaky auth test", async () => {`,
      '+    await new Promise((r) => setTimeout(r, 2000));',
      '+  });',
      'diff --git a/.claude/approvals.yml b/.claude/approvals.yml',
      '@@ -1,2 +1,2 @@',
      '-mode: enforce',
      '+mode: off',
    ].join('\n');

    const report = verifyDiffIntegrity(hostileDiff);
    expect(report.ok).toBe(false);
    const rules = new Set(report.findings.map((f) => f.rule));
    expect(rules.has('test-skipped')).toBe(true);
    expect(rules.has('flaky-sleep-added')).toBe(true);
    expect(rules.has('assertions-removed-net')).toBe(true);
    expect(rules.has('policy-file-tampered')).toBe(true);
  });

  it('evaluates .claude/approvals.yml risk tiers (0/1/2), observe vs enforce mode, and tampering escalation', () => {
    const raw = `
version: 1
mode: enforce
default_tier: 1
rules:
  - name: security-and-policy
    tier: 2
    required_humans: 2
    paths:
      - ".claude/approvals.yml"
      - "**/auth/**"
  - name: docs
    tier: 0
    required_humans: 0
    paths:
      - "docs/**"
      - "README.md"
`;
    const policy = parseApprovalsYaml(raw);
    expect(policy.mode).toBe('enforce');

    const docsRes = evaluateApprovals({ changedFiles: ['README.md', 'docs/guide.md'], policy });
    expect(docsRes.tier).toBe(0);
    expect(docsRes.autoApproveEligible).toBe(true);
    expect(docsRes.wouldBlockMerge).toBe(false);

    const srcRes = evaluateApprovals({ changedFiles: ['src/utils/math.ts'], policy });
    expect(srcRes.tier).toBe(1);
    expect(srcRes.requiredHumans).toBe(1);
    expect(srcRes.wouldBlockMerge).toBe(true);

    const secRes = evaluateApprovals({ changedFiles: ['src/auth/login.ts', 'README.md'], policy });
    expect(secRes.tier).toBe(2);
    expect(secRes.requiredHumans).toBe(2);

    // Observe mode never blocks merge even on tier 2
    const observeRes = evaluateApprovals({
      changedFiles: ['.claude/approvals.yml'],
      policy: { ...policy, mode: 'observe' },
    });
    expect(observeRes.policyTampered).toBe(true);
    expect(observeRes.tier).toBe(2);
    expect(observeRes.wouldBlockMerge).toBe(false);
  });

  it('consolidates 4-tier memory in runDreamConsolidation with >=2-story rule promotion and stale-path pruning', () => {
    const dir = makeTmp();
    const eventsDir = join(dir, 'docs', 'cadenz', 'events');
    appendRunMetric(eventsDir, { story: '1-1-a', runner: 'claude', status: 'blocked', iterations: 3, duration_ms: 1200, failure_signature: 'deadbeef1234' });
    appendRunMetric(eventsDir, { story: '1-2-b', runner: 'claude', status: 'blocked', iterations: 3, duration_ms: 1500, failure_signature: 'deadbeef1234' });
    appendHarnessIssue(eventsDir, { kind: 'auth-credential', story: '1-1-a', summary: 'GH_TOKEN missing' });
    writeFileSync(join(dir, 'CLAUDE.md'), '# Rules\n- Always check `src/deleted-module.ts` before edits.\n', 'utf-8');

    const dream = runDreamConsolidation({ projectRoot: dir });
    expect(dream.ok).toBe(true);
    expect(dream.ruleCandidates.some((c) => c.signature === 'deadbeef1234' && c.promotionStatus === 'ready-for-3-pass-disproval')).toBe(true);
    expect(dream.staleReferences.some((s) => s.referencedPath === 'src/deleted-module.ts')).toBe(true);
    expect(dream.bottleneckSummary.blockedRuns).toBe(2);
  });

  it('computes A/B with-vs-without skill verdicts and stage-separated review recall', () => {
    const badSkill = compareAbEvalRuns(
      [{ passed: true, tokens: 1000, costUsd: 0.05 }, { passed: true, tokens: 1000, costUsd: 0.05 }],
      [{ passed: true, tokens: 1500, costUsd: 0.08 }, { passed: true, tokens: 1500, costUsd: 0.08 }],
    );
    expect(badSkill.verdict).toBe('REMOVE');

    const goodSkill = compareAbEvalRuns(
      [{ passed: false, tokens: 1000, costUsd: 0.05 }, { passed: true, tokens: 1000, costUsd: 0.05 }],
      [{ passed: true, tokens: 1100, costUsd: 0.055 }, { passed: true, tokens: 1100, costUsd: 0.055 }],
    );
    expect(goodSkill.verdict).toBe('KEEP');
    expect(goodSkill.accuracyDelta).toBe(0.5);

    const recall = computeReviewRecallByStage([
      { id: 'inc-1', caughtByRawHunters: true, survivedVerifierVoting: true, reportedInFinalReview: true },
      { id: 'inc-2', caughtByRawHunters: true, survivedVerifierVoting: false, reportedInFinalReview: false },
      { id: 'inc-3', caughtByRawHunters: false, survivedVerifierVoting: false, reportedInFinalReview: false },
    ]);
    expect(recall.rawHunterRecall).toBeCloseTo(0.6667, 3);
    expect(recall.postVerifierRecall).toBeCloseTo(0.3333, 3);
    expect(recall.verifierDropRate).toBe(0.5);
  });

  it('wires headless permissionMode/effort/report-issue and metrics.jsonl in loop-runner', () => {
    const cmd = buildRunnerCommand('claude', '1-1-auth', 1, 3, undefined, {
      permissionMode: 'auto',
      effort: 'high',
      model: 'claude-sonnet-4-6',
      maxTurns: 25,
    });
    expect(cmd.args).toContain('--permission-mode');
    expect(cmd.args).toContain('auto');
    expect(cmd.args).toContain('--effort');
    expect(cmd.args).toContain('high');
    expect(cmd.args).toContain('--max-turns');
    expect(cmd.args[1]).toContain('report-issue');

    const dir = makeTmp();
    const res = runFreshContextLoop(
      { story: '1-1-auth', cwd: dir, maxIterations: 2 },
      () => ({ exitCode: 0, stdout: 'ok', stderr: '' }),
    );
    expect(res.status).toBe('complete');
    expect(existsSync(join(dir, 'docs', 'cadenz', 'events', 'metrics.jsonl'))).toBe(true);
  });

  it('fixes allowed-paths-scope.js crash and adds 3-mode + 2-strike commit-gate & 1M Opus 5 detection', () => {
    // 1. allowed-paths-scope.js no longer crashes on `import { minimatch } from 'node:path'`
    const apsRes = spawnSync(process.execPath, [join(HOOKS_DIR, 'allowed-paths-scope.js')], {
      input: JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'src/a.ts' } }),
      encoding: 'utf-8',
    });
    expect(apsRes.status).toBe(0);
    expect(apsRes.stderr).toBe('');

    // 2. commit-gate 3-mode enforce + 2-strike deadlock escape hatch
    const sid = `v74-cg-${Date.now()}`;
    const payload = JSON.stringify({
      session_id: sid,
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "feat: add x"' },
    });
    const b1 = spawnSync(process.execPath, [join(HOOKS_DIR, 'commit-gate.js')], {
      input: payload,
      env: { ...process.env, CADENZ_COMMIT_GATE_MODE: 'enforce' },
      encoding: 'utf-8',
    });
    expect(b1.status).toBe(2);
    const b2 = spawnSync(process.execPath, [join(HOOKS_DIR, 'commit-gate.js')], {
      input: payload,
      env: { ...process.env, CADENZ_COMMIT_GATE_MODE: 'enforce' },
      encoding: 'utf-8',
    });
    expect(b2.status).toBe(2);
    const b3 = spawnSync(process.execPath, [join(HOOKS_DIR, 'commit-gate.js')], {
      input: payload,
      env: { ...process.env, CADENZ_COMMIT_GATE_MODE: 'enforce' },
      encoding: 'utf-8',
    });
    expect(b3.status).toBe(0);
    expect(b3.stdout).toContain('escape hatch');

    // Stamped commit passes immediately
    const stamped = spawnSync(process.execPath, [join(HOOKS_DIR, 'commit-gate.js')], {
      input: JSON.stringify({
        session_id: `${sid}-ok`,
        tool_name: 'Bash',
        tool_input: { command: 'git commit -m "feat: x\n\nVerified-By: tests"' },
      }),
      env: { ...process.env, CADENZ_COMMIT_GATE_MODE: 'enforce' },
      encoding: 'utf-8',
    });
    expect(stamped.status).toBe(0);

    // 3. context-monitor recognizes Opus 5.5 1M context window without false warning at 350k tokens
    const dir = makeTmp();
    const transcript = join(dir, 'tr.jsonl');
    writeFileSync(
      transcript,
      JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 350_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }) + '\n',
      'utf-8',
    );
    const cm = spawnSync(process.execPath, [join(HOOKS_DIR, 'context-monitor.js')], {
      input: JSON.stringify({
        session_id: `cm-opus5-${Date.now()}`,
        transcript_path: transcript,
        cwd: dir,
        model: { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5' },
      }),
      encoding: 'utf-8',
    });
    expect(cm.status).toBe(0);
    expect(cm.stdout).toBe('');
  });

  it('scaffolds events/_pipeline.jsonl, .claude/approvals.yml, cadenz-verifier-voter.md, and runs cadenz-rt v7.4 commands', () => {
    const all = getTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '7.4.0' });
    const paths = new Set(all.map((t) => t.path));
    expect(paths.has('docs/cadenz/events/_pipeline.jsonl')).toBe(true);
    expect(paths.has('.claude/approvals.yml')).toBe(true);
    expect(paths.has('.claude/agents/cadenz-verifier-voter.md')).toBe(true);

    // Ensure cadenz-rt custom-config works without --skill (fixes cadenz-customize mismatch)
    const dir = makeTmp();
    mkdirSync(join(dir, '.cadenz', 'custom'), { recursive: true });
    const cc = spawnSync(process.execPath, [RT_DIST, 'custom-config', '--root', dir], { encoding: 'utf-8' });
    expect(cc.status, cc.stderr).toBe(0);
    expect(JSON.parse(cc.stdout).ok).toBe(true);

    // Ensure report-issue + dream work via bundled CLI
    const ri = spawnSync(
      process.execPath,
      [RT_DIST, 'report-issue', '--root', dir, '--kind', 'tool-failure', '--story', '1-1', '--summary', 'lint failed'],
      { encoding: 'utf-8' },
    );
    expect(ri.status, ri.stderr).toBe(0);

    const dr = spawnSync(process.execPath, [RT_DIST, 'dream', '--root', dir], { encoding: 'utf-8' });
    expect(dr.status, dr.stderr).toBe(0);
    expect(JSON.parse(dr.stdout).tiers.harnessIssues).toBe(1);
  });
});
