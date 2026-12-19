import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { getTemplates } from '../src/templates/index.js';
import { stopVerifyTemplates, subagentStopTemplates } from '../src/templates/optional-features.js';
import { runFreshContextLoop, normalizeFailureSignature, buildRunnerCommand } from '../src/runtime/loop-runner.js';
import { analyzeProgress } from '../src/runtime/progress.js';

const tmpDirs: string[] = [];
function makeTmp(): string {
  const d = mkdtempSync(join(tmpdir(), 'cadenz-v71-'));
  tmpDirs.push(d);
  return d;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const d = tmpDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

function findContent(
  all: ReturnType<typeof getTemplates>,
  path: string,
): string {
  const entry = all.find((t) => t.path === path);
  expect(entry, `missing template ${path}`).toBeTruthy();
  if (!entry || !('content' in entry)) throw new Error(`Template ${path} has no content`);
  return String(entry.content);
}

describe('v7.1 Blueprint completion', () => {
  it('scaffolds all 6 declarative cadenz-facilitate templates with <!-- open --> markers', () => {
    const all = getTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '7.1.0' });
    const names = ['intent.md', 'prd.md', 'arch.md', 'adr.md', 'security.md', 'spec.md'];
    for (const name of names) {
      const content = findContent(all, `.cadenz/templates/facilitate/${name}`);
      expect(content).toContain('not_for:');
      expect(content).toContain('forbid_id_prefixes:');
      const progress = analyzeProgress(name, content);
      expect(progress.open).toBeGreaterThanOrEqual(4);
      expect(progress.next_phase).toBe('draft');
    }
  });

  it('ships cadenz-customize skill and context: fork on review/retro/qa', () => {
    const all = getTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '7.1.0' });
    const customize = findContent(all, '.cadenz/cadenz-customize/SKILL.md');
    expect(customize).toContain('5-Layer Override Precedence');
    expect(customize).toContain('--new-skill');

    for (const skill of ['cadenz-review', 'cadenz-retro', 'cadenz-qa', 'cadenz-recon', 'cadenz-orchestrate', 'cadenz-walkthrough']) {
      const content = findContent(all, `.cadenz/${skill}/SKILL.md`);
      expect(content).toContain('context: fork');
    }

    const ctx = findContent(all, '.cadenz/cadenz-context/SKILL.md');
    expect(ctx).toContain('Mechanization Bias');
    expect(ctx).toContain('4-Grounds Human-Rule Ledger');
  });

  it('emits Stop (stop-verify.js) and SubagentStop (subagent-stop.js) hook templates', () => {
    const stopTpls = stopVerifyTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
    expect(stopTpls.some((t) => t.path === '.cadenz/hooks/stop-verify.js')).toBe(true);
    const stopSettings = JSON.parse(stopTpls.find((t) => t.path === '.claude/settings.local.json')!.content);
    expect(stopSettings.hooks.Stop[0].hooks[0].command).toContain('stop-verify.js');

    const subTpls = subagentStopTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
    expect(subTpls.some((t) => t.path === '.cadenz/hooks/subagent-stop.js')).toBe(true);
    const subSettings = JSON.parse(subTpls.find((t) => t.path === '.claude/settings.local.json')!.content);
    expect(subSettings.hooks.SubagentStop[0].hooks[0].command).toContain('subagent-stop.js');

    // Execute subagent-stop.js directly against a bare LGTM from an auditor
    const dir = makeTmp();
    const hookFile = join(dir, 'subagent-stop.js');
    writeFileSync(hookFile, subTpls.find((t) => t.path === '.cadenz/hooks/subagent-stop.js')!.content, 'utf-8');
    const r = spawnSync(process.execPath, [hookFile], {
      input: JSON.stringify({ agent_name: 'cadenz-blind-hunter', last_assistant_message: 'LGTM, looks good!' }),
      encoding: 'utf-8',
    });
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.hookSpecificOutput.hookEventName).toBe('SubagentStop');
    expect(out.hookSpecificOutput.additionalContext).toContain('without file:line or command evidence');
  });

  it('stop-verify.js exits 2 on failing verification and exits 0 when stop_hook_active is true', () => {
    const dir = makeTmp();
    const stopTpls = stopVerifyTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
    const hookFile = join(dir, 'stop-verify.js');
    writeFileSync(hookFile, stopTpls.find((t) => t.path === '.cadenz/hooks/stop-verify.js')!.content, 'utf-8');

    const failRes = spawnSync(process.execPath, [hookFile], {
      input: JSON.stringify({ stop_hook_active: false }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir, CADENZ_VERIFY_CMD: 'echo "boom" >&2 && exit 1' },
      encoding: 'utf-8',
    });
    expect(failRes.status).toBe(2);
    expect(failRes.stderr).toContain('[cadenz stop-verify]');

    const guardRes = spawnSync(process.execPath, [hookFile], {
      input: JSON.stringify({ stop_hook_active: true }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir, CADENZ_VERIFY_CMD: 'exit 1' },
      encoding: 'utf-8',
    });
    expect(guardRes.status).toBe(0);
  });

  it('loop-runner supports dry-run, succeeds on retry, and trips 3-strike circuit breaker on identical failures', () => {
    const dir = makeTmp();
    mkdirSync(join(dir, 'docs/cadenz'), { recursive: true });

    const dry = runFreshContextLoop({ story: '1-1-auth', cwd: dir, runner: 'codex', dryRun: true });
    expect(dry.status).toBe('dry-run');
    expect(dry.commandPreview.bin).toBe('codex');
    expect(dry.commandPreview.args[0]).toBe('exec');

    expect(buildRunnerCommand('claude', '1-1-auth', 1, 5).bin).toBe('claude');
    expect(normalizeFailureSignature('FAIL 123ms 2026-12-19T00:00:00Z')).toBe(
      normalizeFailureSignature('FAIL 999ms 2026-12-19T01:23:45Z'),
    );

    // Succeeds on iteration 2
    let calls = 0;
    const passRes = runFreshContextLoop(
      { story: '1-2-retry', cwd: dir, maxIterations: 4 },
      () => {
        calls++;
        return calls === 1
          ? { exitCode: 1, stdout: '', stderr: 'AssertionError: expected 1 to be 2' }
          : { exitCode: 0, stdout: 'PASS', stderr: '' };
      },
    );
    expect(passRes.status).toBe('complete');
    expect(passRes.iterations).toHaveLength(2);
    const eventsLog = readFileSync(join(dir, 'docs/cadenz/events/1-2-retry.jsonl'), 'utf-8');
    expect(eventsLog).toContain('"kind":"done"');

    // Trips 3-strike circuit breaker on identical failure
    const breakerRes = runFreshContextLoop(
      { story: '1-3-stuck', cwd: dir, maxIterations: 5, circuitBreakerLimit: 3 },
      () => ({ exitCode: 1, stdout: '', stderr: 'TypeError: cannot read x at 42ms' }),
    );
    expect(breakerRes.status).toBe('blocked');
    expect(breakerRes.iterations).toHaveLength(3);
    expect(breakerRes.reason).toContain('Circuit breaker tripped');
  });
});
