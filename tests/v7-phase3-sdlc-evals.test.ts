import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { computeReliabilityMetrics, runHarnessEvals } from '../src/runtime/eval-runner.js';
import { getTemplates } from '../src/templates/index.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const BIN = join(PKG_ROOT, 'dist', 'bin', 'cadenz.js');

describe('Cadenz v7 Phase 3 — AI-Native SDLC skills, Evals & cadenz SVG brand kit', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cadenz-v7-p3-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('emits cadenz-recon, cadenz-forge, cadenz-ingest, cadenz-walkthrough, and git-evidence in cadenz-retro', () => {
    const all = getTemplates({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '7.0.0' });
    const paths = new Set(all.map((t) => t.path));
    expect(paths.has('.cadenz/cadenz-recon/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-forge/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-ingest/SKILL.md')).toBe(true);
    expect(paths.has('.cadenz/cadenz-walkthrough/SKILL.md')).toBe(true);

    const retro = all.find((t) => t.path === '.cadenz/cadenz-retro/workflow.md');
    expect(retro && 'content' in retro).toBe(true);
    if (retro && 'content' in retro) {
      expect(retro.content).toContain('cadenz-rt.mjs git-evidence');
      expect(retro.content).toContain('[MECHANIZED]');
    }
  });

  it('computeReliabilityMetrics computes accurate pass@k and pass^k', () => {
    const m = computeReliabilityMetrics(10, 8, 3);
    expect(m.passPowK).toBeCloseTo(0.512, 3);
    expect(m.passAtK).toBeCloseTo(0.992, 3);
  });

  it('runHarnessEvals grades lean CLAUDE.md, spec-lint, ui-lint, and skills cleanly', () => {
    writeFileSync(join(dir, 'CLAUDE.md'), '# Project\n\n- Run `npm test`.\n', 'utf-8');
    mkdirSync(join(dir, 'docs', 'cadenz'), { recursive: true });
    writeFileSync(
      join(dir, 'docs', 'cadenz', 'spec.md'),
      '# Spec\n- FR-1: When invoked, the CLI shall return JSON within 100ms.\n',
      'utf-8',
    );
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src', 'Card.tsx'), '<div className="p-4 transition-colors">OK</div>\n', 'utf-8');

    const okReport = runHarnessEvals({ projectRoot: dir, k: 3 });
    expect(okReport.ok).toBe(true);
    expect(okReport.passRate).toBe(1);

    // Introduce a spec placeholder + bloated CLAUDE.md -> eval fails deterministically
    writeFileSync(join(dir, 'CLAUDE.md'), 'line\n'.repeat(140), 'utf-8');
    writeFileSync(join(dir, 'docs', 'cadenz', 'spec.md'), '# Spec\n- FR-1: TODO finish later.\n', 'utf-8');
    const badReport = runHarnessEvals({ projectRoot: dir, k: 3 });
    expect(badReport.ok).toBe(false);
    expect(badReport.failed).toBeGreaterThanOrEqual(2);

    // CLI `eval` runs cleanly
    const cli = spawnSync(process.execPath, [BIN, 'eval'], { cwd: dir, encoding: 'utf-8' });
    expect(cli.status).toBe(1);
    expect(JSON.parse(cli.stdout).failed).toBeGreaterThanOrEqual(2);
  });

  it('ships crisp vector SVG brand marks for cadenz in assets/brand/', () => {
    expect(existsSync(join(PKG_ROOT, 'assets/brand/cadenz-mark.svg'))).toBe(true);
    expect(existsSync(join(PKG_ROOT, 'assets/brand/cadenz-logo-dark.svg'))).toBe(true);
    expect(existsSync(join(PKG_ROOT, 'assets/brand/cadenz-logo-light.svg'))).toBe(true);
  });
});
