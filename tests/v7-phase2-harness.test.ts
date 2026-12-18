import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { agents } from '../src/templates/agents.js';
import { rules } from '../src/templates/rules.js';
import { getTemplates } from '../src/templates/index.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const BIN = join(PKG_ROOT, 'bin', 'aped-method.js');

describe('APED v7 Phase 2 — Native agents, path-scoped rules, lifecycle hooks & v7 skills', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'aped-v7-p2-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('scaffolds 6 native .claude/agents with tiered models (haiku locator, sonnet evaluators/simplifier)', () => {
    const emitted = agents({ apedDir: '.aped', outputDir: 'docs/aped' });
    expect(emitted.length).toBe(6);

    const names = emitted.map((t) => t.path);
    expect(names).toContain('.claude/agents/aped-locator.md');
    expect(names).toContain('.claude/agents/aped-code-simplifier.md');
    expect(names).toContain('.claude/agents/aped-verify-app.md');
    expect(names).toContain('.claude/agents/aped-blind-hunter.md');
    expect(names).toContain('.claude/agents/aped-edge-case-hunter.md');
    expect(names).toContain('.claude/agents/aped-ui-auditor.md');

    const locator = emitted.find((t) => t.path.endsWith('aped-locator.md'))!;
    expect(locator.content).toContain('model: haiku');
    expect(locator.content).toContain('tools: [Read, Grep, Glob]');

    const auditor = emitted.find((t) => t.path.endsWith('aped-ui-auditor.md'))!;
    expect(auditor.content).toContain('aped-rt.mjs ui-lint');
  });

  it('scaffolds 4 path-scoped .claude/rules/*.md files and REVIEW.md rubric', () => {
    const emitted = rules({ apedDir: '.aped', outputDir: 'docs/aped' });
    const ruleFiles = emitted.filter((t) => t.path.startsWith('.claude/rules/'));
    expect(ruleFiles.length).toBe(4);
    for (const rf of ruleFiles) {
      expect(rf.content).toMatch(/^paths:/m);
    }
    const reviewMd = emitted.find((t) => t.path === 'docs/aped/REVIEW.md');
    expect(reviewMd).toBeDefined();
    expect(reviewMd!.content).toContain('Nit Policy');
  });

  it('emits aped-facilitate, aped-build, aped-build-auto, aped-orchestrate, and aped-ux anti-slop reference', () => {
    const all = getTemplates({ apedDir: '.aped', outputDir: 'docs/aped', cliVersion: '7.0.0' });
    const paths = new Set(all.map((t) => t.path));
    expect(paths.has('.aped/aped-facilitate/SKILL.md')).toBe(true);
    expect(paths.has('.aped/aped-build/SKILL.md')).toBe(true);
    expect(paths.has('.aped/aped-build-auto/SKILL.md')).toBe(true);
    expect(paths.has('.aped/aped-orchestrate/SKILL.md')).toBe(true);
    expect(paths.has('.aped/aped-ux/references/anti-slop-craft.md')).toBe(true);
  });

  it('installs and cleanly uninstalls compact-hooks, task-completed, auto-format, and ui-lint-hook', () => {
    mkdirSync(join(dir, '.claude'), { recursive: true });
    mkdirSync(join(dir, '.aped'), { recursive: true });
    writeFileSync(join(dir, '.aped', 'config.yaml'), 'aped_path: .aped\noutput_path: docs/aped\n', 'utf-8');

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
    mkdirSync(join(dir, '.aped', 'hooks'), { recursive: true });
    mkdirSync(join(dir, 'docs', 'aped'), { recursive: true });
    writeFileSync(join(dir, 'docs', 'aped', 'state.yaml'), 'pipeline:\n  current_phase: dev\nsprint:\n  active_epic: 2\n', 'utf-8');

    const preSrc = readFileSync(join(PKG_ROOT, 'src/templates/hooks/pre-compact.js'), 'utf-8')
      .replaceAll('{{APED_DIR}}', '.aped')
      .replaceAll('{{OUTPUT_DIR}}', 'docs/aped');
    const postSrc = readFileSync(join(PKG_ROOT, 'src/templates/hooks/post-compact.js'), 'utf-8')
      .replaceAll('{{APED_DIR}}', '.aped')
      .replaceAll('{{OUTPUT_DIR}}', 'docs/aped');
    const prePath = join(dir, '.aped', 'hooks', 'pre-compact.js');
    const postPath = join(dir, '.aped', 'hooks', 'post-compact.js');
    writeFileSync(prePath, preSrc, 'utf-8');
    writeFileSync(postPath, postSrc, 'utf-8');

    const preRun = spawnSync(process.execPath, [prePath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf-8',
    });
    expect(preRun.status).toBe(0);
    expect(existsSync(join(dir, '.aped', 'logs', 'last-compact-snapshot.json'))).toBe(true);

    const postRun = spawnSync(process.execPath, [postPath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf-8',
    });
    expect(postRun.status).toBe(0);
    const postOut = JSON.parse(postRun.stdout);
    expect(postOut.hookSpecificOutput.additionalContext).toContain('epic-2-context.md');

    // 2. TaskCompleted exits 2 when tests fail
    const gateSrc = readFileSync(join(PKG_ROOT, 'src/templates/hooks/post-task-completed.js'), 'utf-8')
      .replaceAll('{{APED_DIR}}', '.aped');
    const gatePath = join(dir, '.aped', 'hooks', 'post-task-completed.js');
    writeFileSync(gatePath, gateSrc, 'utf-8');
    mkdirSync(join(dir, '.aped', 'scripts'), { recursive: true });
    writeFileSync(join(dir, '.aped', 'scripts', 'run-tests.sh'), '#!/usr/bin/env bash\necho "FAIL: broken"\nexit 1\n', 'utf-8');

    const gateRun = spawnSync(process.execPath, [gatePath], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf-8',
    });
    expect(gateRun.status).toBe(2);
    expect(gateRun.stderr).toContain('TaskCompleted Gate');

    // 3. PostToolUse ui-lint hook emits advisory context on slop TSX
    const rtBuilt = readFileSync(join(PKG_ROOT, 'dist/runtime/aped-rt.mjs'), 'utf-8');
    writeFileSync(join(dir, '.aped', 'scripts', 'aped-rt.mjs'), rtBuilt, 'utf-8');
    const uiHookSrc = readFileSync(join(PKG_ROOT, 'src/templates/hooks/post-edit-ui-lint.js'), 'utf-8')
      .replaceAll('{{APED_DIR}}', '.aped');
    const uiHookPath = join(dir, '.aped', 'hooks', 'post-edit-ui-lint.js');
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
