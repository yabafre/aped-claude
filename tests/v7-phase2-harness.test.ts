import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { agents } from '../src/templates/agents.js';
import { rules } from '../src/templates/rules.js';
import { getTemplates } from '../src/templates/index.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const BIN = join(PKG_ROOT, 'dist', 'bin', 'cadenz.js');

describe('Cadenz v7 Phase 2 — Native agents, path-scoped rules, lifecycle hooks & v7 skills', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cadenz-v7-p2-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('scaffolds 7 native .claude/agents with tiered models (haiku locator, sonnet evaluators/simplifier/verifier-voter)', () => {
    const emitted = agents({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
    expect(emitted.length).toBe(7);

    const names = emitted.map((t) => t.path);
    expect(names).toContain('.claude/agents/cadenz-locator.md');
    expect(names).toContain('.claude/agents/cadenz-code-simplifier.md');
    expect(names).toContain('.claude/agents/cadenz-verify-app.md');
    expect(names).toContain('.claude/agents/cadenz-blind-hunter.md');
    expect(names).toContain('.claude/agents/cadenz-edge-case-hunter.md');
    expect(names).toContain('.claude/agents/cadenz-ui-auditor.md');
    expect(names).toContain('.claude/agents/cadenz-verifier-voter.md');

    const locator = emitted.find((t) => t.path.endsWith('cadenz-locator.md'))!;
    expect(locator.content).toContain('model: haiku');
    expect(locator.content).toContain('tools: [Read, Grep, Glob]');

    const auditor = emitted.find((t) => t.path.endsWith('cadenz-ui-auditor.md'))!;
    expect(auditor.content).toContain('cadenz-rt.mjs ui-lint');
  });

  it('scaffolds 4 path-scoped .claude/rules/*.md files and REVIEW.md rubric', () => {
    const emitted = rules({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
    const ruleFiles = emitted.filter((t) => t.path.startsWith('.claude/rules/'));
    expect(ruleFiles.length).toBe(4);
    for (const rf of ruleFiles) {
      expect(rf.content).toMatch(/^paths:/m);
    }
    const reviewMd = emitted.find((t) => t.path === 'docs/cadenz/REVIEW.md');
    expect(reviewMd).toBeDefined();
    expect(reviewMd!.content).toContain('Nit Policy');
    const approvalsYml = emitted.find((t) => t.path === '.claude/approvals.yml');
    expect(approvalsYml).toBeDefined();
    expect(approvalsYml!.content).toContain('mode: observe');
  });

  it('emits cadenz-facilitate, cadenz-build, cadenz-build-auto, cadenz-orchestrate, and cadenz-ux anti-slop reference', () => {
    const all = getTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '7.0.0' });
    const paths = new Set(all.map((t) => t.path));
    expect(paths.has('.cadenz/cadenz-facilitate/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-build/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-build-auto/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-orchestrate/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-ux/references/anti-slop-craft.md')).toBe(true);
  });

  it('installs and cleanly uninstalls compact-hooks, task-completed, auto-format, and ui-lint-hook', () => {
    mkdirSync(join(dir, '.claude'), { recursive: true });
    mkdirSync(join(dir, '.cadenz'), { recursive: true });
    writeFileSync(join(dir, '.cadenz', 'config.yaml'), 'cadenz_path: .cadenz\noutput_path: docs/cadenz\n', 'utf-8');

    const cases: Array<[string, string, string]> = [
      ['compact-hooks', 'PreCompact', 'pre-compact.js'],
      ['task-completed', 'TaskCompleted', 'post-task-completed.js'],
      ['auto-format', 'PostToolUse', 'post-edit-format.js'],
      ['ui-lint-hook', 'PostToolUse', 'post-edit-ui-lint.js'],
    ];

    for (const [cmd, event, file] of cases) {
      const ins = spawnSync(process.execPath, [BIN, cmd, '--yes'], { cwd: dir, encoding: 'utf-8' });
      expect(ins.status, `${cmd} install failed: ${ins.stderr}`).toBe(0);
      const afterIns = JSON.parse(readFileSync(join(dir, '.claude', 'settings.local.json'), 'utf-8'));
      expect(JSON.stringify(afterIns.hooks?.[event] || [])).toContain(file);

      const unins = spawnSync(process.execPath, [BIN, cmd, '--uninstall'], { cwd: dir, encoding: 'utf-8' });
      expect(unins.status, `${cmd} uninstall failed: ${unins.stderr}`).toBe(0);
      const afterUnins = JSON.parse(readFileSync(join(dir, '.claude', 'settings.local.json'), 'utf-8'));
      expect(JSON.stringify(afterUnins.hooks?.[event] || [])).not.toContain(file);
    }
  });

  it('runtime hooks work: pre-compact + post-compact round-trip, task-completed exits 2 on failing tests, ui-lint hook flags slop', () => {
    // 1. PreCompact + PostCompact
    mkdirSync(join(dir, '.cadenz', 'hooks'), { recursive: true });
    mkdirSync(join(dir, 'docs', 'cadenz'), { recursive: true });
    writeFileSync(join(dir, 'docs', 'cadenz', 'state.yaml'), 'pipeline:\n  current_phase: dev\nsprint:\n  active_epic: 2\n', 'utf-8');

    const preSrc = readFileSync(join(PKG_ROOT, 'dist/templates/hooks/pre-compact.js'), 'utf-8')
      .replaceAll('{{CADENZ_DIR}}', '.cadenz')
      .replaceAll('{{OUTPUT_DIR}}', 'docs/cadenz');
    const postSrc = readFileSync(join(PKG_ROOT, 'dist/templates/hooks/post-compact.js'), 'utf-8')
      .replaceAll('{{CADENZ_DIR}}', '.cadenz')
      .replaceAll('{{OUTPUT_DIR}}', 'docs/cadenz');
    const prePath = join(dir, '.cadenz', 'hooks', 'pre-compact.js');
    const postPath = join(dir, '.cadenz', 'hooks', 'post-compact.js');
    writeFileSync(prePath, preSrc, 'utf-8');
    writeFileSync(postPath, postSrc, 'utf-8');

    const preRun = spawnSync(process.execPath, [prePath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf-8',
    });
    expect(preRun.status).toBe(0);
    expect(existsSync(join(dir, '.cadenz', 'logs', 'last-compact-snapshot.json'))).toBe(true);

    const postRun = spawnSync(process.execPath, [postPath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf-8',
    });
    expect(postRun.status).toBe(0);
    const postOut = JSON.parse(postRun.stdout);
    expect(postOut.hookSpecificOutput.additionalContext).toContain('epic-2-context.md');

    // 2. TaskCompleted exits 2 when tests fail
    const gateSrc = readFileSync(join(PKG_ROOT, 'dist/templates/hooks/post-task-completed.js'), 'utf-8')
      .replaceAll('{{CADENZ_DIR}}', '.cadenz');
    const gatePath = join(dir, '.cadenz', 'hooks', 'post-task-completed.js');
    writeFileSync(gatePath, gateSrc, 'utf-8');
    mkdirSync(join(dir, '.cadenz', 'scripts'), { recursive: true });
    writeFileSync(join(dir, '.cadenz', 'scripts', 'run-tests.sh'), '#!/usr/bin/env bash\necho "FAIL: broken"\nexit 1\n', 'utf-8');

    const gateRun = spawnSync(process.execPath, [gatePath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf-8',
    });
    expect(gateRun.status).toBe(2);
    expect(gateRun.stderr).toContain('TaskCompleted Gate');

    // 3. PostToolUse ui-lint hook emits advisory context on slop TSX
    const rtBuilt = readFileSync(join(PKG_ROOT, 'dist/runtime/cadenz-rt.mjs'), 'utf-8');
    writeFileSync(join(dir, '.cadenz', 'scripts', 'cadenz-rt.mjs'), rtBuilt, 'utf-8');
    const uiHookSrc = readFileSync(join(PKG_ROOT, 'dist/templates/hooks/post-edit-ui-lint.js'), 'utf-8')
      .replaceAll('{{CADENZ_DIR}}', '.cadenz');
    const uiHookPath = join(dir, '.cadenz', 'hooks', 'post-edit-ui-lint.js');
    writeFileSync(uiHookPath, uiHookSrc, 'utf-8');
    const badTsx = join(dir, 'BadHero.tsx');
    writeFileSync(badTsx, '<div className="transition-all"><img src="/x.png" /></div>\n', 'utf-8');

    const uiRun = spawnSync(process.execPath, [uiHookPath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      input: JSON.stringify({ tool_input: { file_path: badTsx } }),
      encoding: 'utf-8',
    });
    expect(uiRun.status).toBe(0);
    const uiOut = JSON.parse(uiRun.stdout);
    expect(uiOut.hookSpecificOutput.additionalContext).toContain('no-transition-all');
    expect(uiOut.hookSpecificOutput.additionalContext).toContain('a11y-img-alt');
  });
});
