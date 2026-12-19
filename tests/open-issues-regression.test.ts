import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync, spawnSync } from 'node:child_process';
import { scripts } from '../src/templates/scripts.js';
import { guardrail } from '../src/templates/guardrail.js';
import { configFiles } from '../src/templates/config.js';
import { checklists } from '../src/templates/checklists.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const BASE_CFG = {
  apedDir: '.aped',
  outputDir: 'docs/aped',
  projectName: 'demo',
  authorName: 'tester',
  communicationLang: 'english',
  documentLang: 'english',
  ticketSystem: 'none',
  gitProvider: 'github',
  cliVersion: '6.14.0',
};

function materializeFiles(root: any, files: any) {
  for (const f of files) {
    const abs = join(root, f.path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, f.content);
    if (f.executable) chmodSync(abs, 0o755);
  }
}

describe('issue #75 — state/sprint scripts honour config.yaml output_path', () => {
  let sb: any;
  beforeEach(() => {
    sb = mkdtempSync(join(tmpdir(), 'aped-i75-'));
    mkdirSync(join(sb, '.git'), { recursive: true });
    // Scaffold scripts with default outputDir='docs/aped', then configure output_path: docs
    materializeFiles(sb, scripts(BASE_CFG));
    mkdirSync(join(sb, '.aped'), { recursive: true });
    writeFileSync(join(sb, '.aped', 'config.yaml'), 'output_path: docs\nticket_system: none\ngit_provider: github\n');
    mkdirSync(join(sb, 'docs'), { recursive: true });
    const seed = configFiles({ ...BASE_CFG, outputDir: 'docs' }).find((f) => f.path === 'docs/state.yaml');
    writeFileSync(join(sb, 'docs', 'state.yaml'), seed!.content);
  });
  afterEach(() => {
    rmSync(sb, { recursive: true, force: true });
  });

  it('validate-state.sh finds docs/state.yaml when output_path: docs', () => {
    const res = spawnSync('bash', [join(sb, '.aped/scripts/validate-state.sh')], {
      env: { ...process.env, CLAUDE_PROJECT_DIR: sb },
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
  });

  it('sync-state.sh mutates docs/state.yaml when output_path: docs', () => {
    const res = spawnSync('bash', [join(sb, '.aped/scripts/sync-state.sh')], {
      input: 'set-scope-change true\n',
      env: { ...process.env, CLAUDE_PROJECT_DIR: sb },
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    const updated = readFileSync(join(sb, 'docs/state.yaml'), 'utf8');
    expect(updated).toContain('scope_change_active: true');
  });

  it('digest-state.sh and check-active-worktrees.sh resolve docs/state.yaml', () => {
    const digest = spawnSync('bash', [join(sb, '.aped/scripts/digest-state.sh')], {
      env: { ...process.env, CLAUDE_PROJECT_DIR: sb },
      encoding: 'utf8',
    });
    expect(digest.status, digest.stderr).toBe(0);

    const wt = spawnSync('bash', [join(sb, '.aped/scripts/check-active-worktrees.sh')], {
      env: { ...process.env, CLAUDE_PROJECT_DIR: sb },
      encoding: 'utf8',
    });
    expect(wt.status, wt.stderr).toBe(0);
  });

  it('write-worktree-marker.sh records umbrella_branch when --umbrella is passed', () => {
    const wtDir = join(sb, 'wt-1');
    mkdirSync(wtDir, { recursive: true });
    const res = spawnSync(
      'bash',
      [
        join(sb, '.aped/scripts/write-worktree-marker.sh'),
        '--worktree', wtDir,
        '--story', '1-1-init',
        '--ticket', 'LIN-1',
        '--branch', 'feature/LIN-1-1-1-init',
        '--project-root', sb,
        '--umbrella', 'sprint/epic-1',
      ],
      { encoding: 'utf8' },
    );
    expect(res.status, res.stderr).toBe(0);
    const marker = readFileSync(join(wtDir, '.aped/WORKTREE'), 'utf8');
    expect(marker).toContain('umbrella_branch: sprint/epic-1');
  });

  it('aped-ship, aped-lead, and aped-review handle squash-merge, state.yaml strip, and umbrella resolution', () => {
    const ship = readFileSync(join(ROOT, 'src/templates/skills/aped-ship/workflow.md'), 'utf8');
    const lead = readFileSync(join(ROOT, 'src/templates/skills/aped-lead/workflow.md'), 'utf8');
    const review = readFileSync(join(ROOT, 'src/templates/skills/aped-review/steps/step-05-finalize.md'), 'utf8');
    expect(ship).toContain('--state merged');
    expect(lead).toContain('strip worktree state.yaml');
    expect(review).toContain('git worktree list --porcelain');
    expect(review).toContain('umbrella_branch:');
  });
});

describe('issue #76 — upstream-lock.sh scopes to sprint.stories only', () => {
  let sb: any;
  let hookPath: any;

  beforeEach(() => {
    sb = mkdtempSync(join(tmpdir(), 'aped-i76-'));
    mkdirSync(join(sb, '.git'), { recursive: true });
    mkdirSync(join(sb, 'docs/aped/ux'), { recursive: true });
    materializeFiles(sb, scripts(BASE_CFG));
    materializeFiles(sb, guardrail(BASE_CFG));
    hookPath = join(sb, '.aped/hooks/upstream-lock.sh');
  });
  afterEach(() => {
    rmSync(sb, { recursive: true, force: true });
  });

  function runUpstreamLock(filePath: any, envOverrides = {}) {
    const payload = JSON.stringify({
      tool_name: 'Write',
      tool_input: { file_path: filePath },
    }) + '\n';
    return execSync(`bash "${hookPath}"`, {
      input: payload,
      env: { ...process.env, CLAUDE_PROJECT_DIR: sb, ...envOverrides },
      encoding: 'utf8',
    });
  }

  it('allows writes on fresh scaffolded state.yaml (header comment contains "in-progress")', () => {
    const seed = configFiles(BASE_CFG).find((f) => f.path === 'docs/aped/state.yaml');
    writeFileSync(join(sb, 'docs/aped/state.yaml'), seed!.content);
    expect(runUpstreamLock(join(sb, 'docs/aped/ux/design-spec.md'))).toBe('');
    // Also test awk fallback path (no yq on PATH)
    expect(runUpstreamLock(join(sb, 'docs/aped/ux/design-spec.md'), { PATH: '/usr/bin:/bin' })).toBe('');
  });

  it('allows writes when pipeline.phases.architecture.status is in-progress and sprint.stories is empty', () => {
    const seed = configFiles(BASE_CFG).find((f) => f.path === 'docs/aped/state.yaml');
    const state = seed!.content.replace(
      '  phases: {}',
      '  phases:\n    architecture:\n      status: "in-progress"\n      output: "docs/aped/architecture.md"',
    );
    writeFileSync(join(sb, 'docs/aped/state.yaml'), state);
    expect(runUpstreamLock(join(sb, 'docs/aped/architecture.md'))).toBe('');
    expect(runUpstreamLock(join(sb, 'docs/aped/architecture.md'), { PATH: '/usr/bin:/bin' })).toBe('');
  });

  it('denies writes when a story under sprint.stories is in-progress, and allows when scope_change_active: true', () => {
    writeFileSync(
      join(sb, 'docs/aped/state.yaml'),
      `schema_version: 4
pipeline:
  current_phase: "sprint"
  phases: {}
sprint:
  project: "demo"
  active_epic: 1
  stories:
    1-1-auth:
      status: "in-progress"
`,
    );
    const denied = runUpstreamLock(join(sb, 'docs/aped/architecture.md'));
    expect(denied).toContain('"permissionDecision":"deny"');
    const deniedAwk = runUpstreamLock(join(sb, 'docs/aped/architecture.md'), { PATH: '/usr/bin:/bin' });
    expect(deniedAwk).toContain('"permissionDecision":"deny"');

    writeFileSync(
      join(sb, 'docs/aped/state.yaml'),
      `schema_version: 4
pipeline:
  current_phase: "sprint"
  phases: {}
sprint:
  project: "demo"
  active_epic: 1
  scope_change_active: true
  stories:
    1-1-auth:
      status: "in-progress"
`,
    );
    expect(runUpstreamLock(join(sb, 'docs/aped/architecture.md'))).toBe('');
  });
});

describe('issues #78, #79, #80, #81 — checklists, aped-ux, and aped-arch contracts', () => {
  it('#78 — checklists use status = done and pipeline.phases.architecture', () => {
    const all = checklists({ apedDir: '.aped' });
    for (const c of all) {
      expect(c.content, `${c.path} still mentions status = complete`).not.toContain('status = complete');
    }
    const arch = all.find((c) => c.path.endsWith('checklist-arch.md'));
    expect(arch!.content).toContain('pipeline.phases.architecture.status = done');
    expect(arch!.content).not.toContain('pipeline.phases.arch.status');
  });

  it('#79 — aped-ux runs lint/spec-reviewer in step 07, non-interactive shadcn in step 03, no dead SPEC_SECTIONS', () => {
    const step03 = readFileSync(join(ROOT, 'src/templates/skills/aped-ux/steps/step-03-assemble.md'), 'utf8');
    const step06 = readFileSync(join(ROOT, 'src/templates/skills/aped-ux/steps/step-06-pre-delivery-and-review.md'), 'utf8');
    const step07 = readFileSync(join(ROOT, 'src/templates/skills/aped-ux/steps/step-07-write-and-completion.md'), 'utf8');
    const validateUx = scripts(BASE_CFG).find((s) => s.path.endsWith('validate-ux.sh'));

    expect(step03).toContain('npx shadcn@latest init -y -t vite');
    expect(step06).not.toContain('lint-placeholders.sh');
    expect(step06).not.toContain('SPEC-REVIEWER DISPATCH');
    expect(step07).toContain('lint-placeholders.sh');
    expect(step07).toContain('SPEC-REVIEWER DISPATCH');
    expect(step07).not.toContain('design_system:');
    expect(validateUx!.content).not.toContain('SPEC_SECTIONS');
  });

  it('#80 — schema-validated workflows pin English headings and Phase 1 forbids ### sub-headings', () => {
    for (const rel of [
      'src/templates/skills/aped-arch/workflow.md',
      'src/templates/skills/aped-arch/steps/step-01-init.md',
      'src/templates/skills/aped-prd/workflow.md',
      'src/templates/skills/aped-epics/workflow.md',
      'src/templates/skills/aped-story/workflow.md',
    ]) {
      const text = readFileSync(join(ROOT, rel), 'utf8');
      expect(text, `${rel} missing verbatim English heading rule`).toMatch(/verbatim in English/i);
    }
    const step03 = readFileSync(join(ROOT, 'src/templates/skills/aped-arch/steps/step-03-context-analysis.md'), 'utf8');
    expect(step03).toContain('bold labels');
    expect(step03).toMatch(/do \*\*NOT\*\* add `###`/);
  });

  it('#81 — aped-arch step 09 writes watch_items / residual_gaps / epic_zero_stories as string arrays', () => {
    const step09 = readFileSync(join(ROOT, 'src/templates/skills/aped-arch/steps/step-09-finalize.md'), 'utf8');
    expect(step09).not.toContain('watch_items: <int>');
    expect(step09).not.toContain('residual_gaps: <int>');
    expect(step09).not.toContain('epic_zero_stories: <int>');
    expect(step09).toContain('watch_items: ["W-1"');
    expect(step09).toContain('residual_gaps: ["G-1"');
    expect(step09).toContain('epic_zero_stories: ["E0.1"');
  });
});
