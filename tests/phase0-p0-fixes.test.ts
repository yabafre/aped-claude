import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { mergeConfigYaml } from '../src/core/index.js';
import { scripts } from '../src/templates/scripts.js';
import { PHASES, TOP_LEVEL_KEYS, SCHEMA_VERSION } from '../src/templates/mcp/state-schema.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const BIN = join(PKG_ROOT, 'dist', 'bin', 'cadenz.js');

describe('Phase 0 P0 stabilization fixes', () => {
  let dir: any;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cadenz-p0-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('mergeConfigYaml preserves user customizations, bumps cadenz_version, and appends new template blocks', () => {
    const cfgPath = join(dir, 'config.yaml');
    const existing = [
      '# Cadenz Project Configuration',
      'project_name: my-app',
      'cadenz_version: 6.13.0',
      'base_branch: develop',
      '',
      'sprint:',
      '  parallel_limit: 5',
      '  mode: sequential',
      '',
    ].join('\n');
    const template = [
      '# Cadenz Project Configuration',
      'project_name: default',
      'cadenz_version: 6.14.2',
      'base_branch: main',
      '',
      'sprint:',
      '  parallel_limit: 3',
      '  mode: parallel',
      '',
      '# Brand new v7 block',
      'harness:',
      '  dumb_zone_warn: 60',
      '',
    ].join('\n');

    writeFileSync(cfgPath, existing, 'utf-8');
    const res = mergeConfigYaml(cfgPath, template, '6.14.2');
    const out = readFileSync(cfgPath, 'utf-8');

    expect(out).toContain('base_branch: develop');
    expect(out).toContain('parallel_limit: 5');
    expect(out).toContain('mode: sequential');
    expect(out).toContain('cadenz_version: 6.14.2');
    expect(out).toContain('harness:\n  dumb_zone_warn: 60');
    expect(res.addedKeys).toEqual(['harness']);
  });

  it('scripts() scaffolds cadenz-review/merge-findings.mjs and package.json packs it', () => {
    const emitted = scripts({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '6.14.1' });
    const entry = emitted.find((t) => t.path === '.cadenz/scripts/cadenz-review/merge-findings.mjs');
    expect(entry).toBeDefined();
    expect(entry!.executable).toBe(true);
    expect(entry!.content).toContain('mergeFindings');

    const pkg = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf-8'));
    expect(pkg.files).toContain('dist/templates/scripts/cadenz-review/*.mjs');
    expect(pkg.files).not.toContain('src/scaffold.js');
    expect(existsSync(join(PKG_ROOT, 'src', 'scaffold.js'))).toBe(false);
  });

  it('--uninstall removes hook entries for worktree-scope, tdd-red-marker, commit-gate, context-monitor, and prompt-injection', () => {
    mkdirSync(join(dir, '.claude'), { recursive: true });
    mkdirSync(join(dir, '.cadenz'), { recursive: true });
    writeFileSync(join(dir, '.cadenz', 'config.yaml'), 'cadenz_path: .cadenz\noutput_path: docs/cadenz\n', 'utf-8');

    const hooks: [string, string, string][] = [
      ['worktree-scope', 'PreToolUse', 'worktree-scope.js'],
      ['tdd-red-marker', 'PostToolUse', 'tdd-red-marker.js'],
      ['commit-gate', 'PostToolUse', 'commit-gate.js'],
      ['context-monitor', 'PostToolUse', 'context-monitor.js'],
      ['prompt-injection', 'PostToolUse', 'prompt-injection.js'],
    ];

    for (const [cmd, event, file] of hooks) {
      const install = spawnSync(process.execPath, [BIN, cmd, '--yes'], { cwd: dir, encoding: 'utf-8' });
      expect(install.status, `${cmd} install failed: ${install.stderr}`).toBe(0);
      const afterInstall = JSON.parse(readFileSync(join(dir, '.claude', 'settings.local.json'), 'utf-8'));
      expect(JSON.stringify(afterInstall.hooks?.[event] || [])).toContain(file);

      const uninstall = spawnSync(process.execPath, [BIN, cmd, '--uninstall'], { cwd: dir, encoding: 'utf-8' });
      expect(uninstall.status, `${cmd} uninstall failed: ${uninstall.stderr}`).toBe(0);
      const afterUninstall = JSON.parse(readFileSync(join(dir, '.claude', 'settings.local.json'), 'utf-8'));
      expect(JSON.stringify(afterUninstall.hooks?.[event] || [])).not.toContain(file);
    }
  });

  it('state-schema.mjs aligns with v4 schema phases, keys, and shared .state.lock', () => {
    const v4 = JSON.parse(readFileSync(join(PKG_ROOT, 'src/templates/data/state.yaml.schema.v4.json'), 'utf-8'));
    const v4Phases = v4.$defs.pipeline.properties.current_phase.enum;
    expect(SCHEMA_VERSION).toBe(4);
    for (const phase of PHASES) {
      expect(v4Phases).toContain(phase);
    }
    expect(TOP_LEVEL_KEYS).toContain('ticket_sync');
    expect(TOP_LEVEL_KEYS).toContain('backlog_future_scope');

    const mcpServer = readFileSync(join(PKG_ROOT, 'dist/templates/mcp/cadenz-state-server.mjs'), 'utf-8');
    expect(mcpServer).toMatch(/['"]\.state\.lock['"]/);
    expect(mcpServer).not.toMatch(/['"]\.mcp\.lock['"]/);
  });

  it('code-editing skills allow writing src/** and tests/** and contain zero feature-dev: plugin lock-in', () => {
    for (const skill of ['cadenz-dev', 'cadenz-debug', 'cadenz-quick']) {
      const content = readFileSync(join(PKG_ROOT, `src/templates/skills/${skill}/SKILL.md`), 'utf-8');
      expect(content).toMatch(/write:\s*\[[^\]]*"src\/\*\*"/);
    }
    const dispatch = readFileSync(join(PKG_ROOT, 'src/templates/skills/cadenz-review/steps/step-02-dispatch.md'), 'utf-8');
    expect(dispatch).not.toContain('feature-dev:');
    expect(dispatch).not.toContain('Treat persistent MCP unavailability as BLOCKER');
  });
});
