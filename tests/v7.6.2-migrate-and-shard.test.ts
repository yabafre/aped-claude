import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  cleanLegacyStateYaml,
  computeState,
  migrateYamlToJsonl,
  renderStateMarkdown,
} from '../src/runtime/state.js';
import { migrateApedProject, replaceApedIdentifiers } from '../src/runtime/migrate-aped.js';
import {
  shardMarkdownLossless,
  verifyShardsAgainstSource,
  writeShardedDocument,
} from '../src/runtime/shard-pro.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const BIN = join(PKG_ROOT, 'dist', 'bin', 'cadenz.js');

describe('v7.6.2 — inline YAML JSONL migration, APED->Cadenz migrator & lossless shard-pro', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cadenz-v762-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('migrates inline YAML flow mappings, quoted keys, scalar shorthands, and block lists to JSONL', () => {
    const outDir = join(dir, 'docs', 'cadenz');
    const eventsDir = join(outDir, 'events');
    mkdirSync(outDir, { recursive: true });
    const yamlPath = join(outDir, 'state.yaml');

    writeFileSync(
      yamlPath,
      [
        'schema_version: 4',
        'project: acme-web',
        'pipeline:',
        '  current_phase: sprint',
        'sprint:',
        '  active_epic: 11',
        '  mode: parallel',
        '  stories:',
        '    1-1-init: { status: done, epic: 1, completed_at: "2026-10-01", reviewed_at: "2026-10-02", branch: "feat/1-1" }',
        '    "11-7-sync": { status: done, epic: 11, source: linear, depends_on: ["1-1-init"] }',
        '    11-8-dashboard: { status: ready, depends_on: [1-1-init, 11-7-sync] }',
        '    11-9-multiline: {',
        '      status: in_progress,',
        '      branch: "feat/11-9",',
        '      depends_on: [1-1-init]',
        '    }',
        '    11-10-scalar: blocked',
        '    11-11-block:',
        '      status: review-done',
        '      reviewed_at: "2026-11-01"',
        '      depends_on:',
        '        - 1-1-init',
        '',
      ].join('\n'),
    );

    // 1. Clean out-of-schema legacy fields first
    const cleaned = cleanLegacyStateYaml(yamlPath);
    expect(cleaned.changed).toBe(true);
    expect(cleaned.removedByField.reviewed_at).toBe(2);
    expect(cleaned.removedByField.source).toBe(1);
    const cleanedText = readFileSync(yamlPath, 'utf-8');
    expect(cleanedText).not.toContain('reviewed_at');
    expect(cleanedText).not.toContain('source:');

    // 2. Migrate all 6 stories (inline, quoted, multi-line, scalar, block) into JSONL
    const report = migrateYamlToJsonl(yamlPath, eventsDir);
    expect(report.migrated).toBe(true);
    expect(report.pipelineEventsWritten).toBe(1);
    expect(report.storyEventsWritten).toBe(6);

    const state = computeState(eventsDir);
    expect(Object.keys(state.stories)).toHaveLength(6);
    expect(state.stories['1-1-init']?.status).toBe('done');
    expect(state.stories['1-1-init']?.branch).toBe('feat/1-1');
    expect(state.stories['11-7-sync']?.status).toBe('done');
    expect(state.stories['11-7-sync']?.depends_on).toEqual(['1-1-init']);
    expect(state.stories['11-8-dashboard']?.status).toBe('ready-for-dev');
    expect(state.stories['11-8-dashboard']?.depends_on).toEqual(['1-1-init', '11-7-sync']);
    expect(state.stories['11-9-multiline']?.status).toBe('in-progress');
    expect(state.stories['11-10-scalar']?.status).toBe('blocked');
    expect(state.stories['11-11-block']?.status).toBe('review-done');
    expect(state.stories['11-11-block']?.depends_on).toEqual(['1-1-init']);

    const md = renderStateMarkdown(state);
    expect(md).toContain('6 total · 2 done · 1 in-progress · 1 blocked · 1 ready');

    // 3. Re-running migration is idempotent (0 duplicate events)
    const rerun = migrateYamlToJsonl(yamlPath, eventsDir);
    expect(rerun.storyEventsWritten).toBe(0);
    expect(rerun.skippedExistingStories).toHaveLength(6);
  });

  it('renames APED -> Cadenz with strict word boundaries, zero false positives, and directory exclusions', () => {
    const sample =
      'Use .aped/config.yaml with APED_DIR and aped-dev (Aped Method / APED). ' +
      'Never break escaped, shaped, taped, scraped, wrapped, mapped, reaped, or leaped!';
    const { content, replacements } = replaceApedIdentifiers(sample);
    expect(replacements).toBe(5);
    expect(content).toContain('.cadenz/config.yaml');
    expect(content).toContain('CADENZ_DIR');
    expect(content).toContain('cadenz-dev');
    expect(content).toContain('Cadenz Method / CADENZ');
    expect(content).toContain('escaped, shaped, taped, scraped, wrapped, mapped, reaped, or leaped');

    mkdirSync(join(dir, 'docs', 'cadenz'), { recursive: true });
    mkdirSync(join(dir, 'docs', 'sync-logs'), { recursive: true });
    mkdirSync(join(dir, 'docs', 'ux-preview'), { recursive: true });

    writeFileSync(join(dir, 'CLAUDE.md'), 'Run aped-dev via .aped/scripts. Handle escaped & shaped values.\n');
    writeFileSync(join(dir, 'docs', 'sync-logs', '2026.md'), 'Historical APED sync log must not change.\n');
    writeFileSync(join(dir, 'docs', 'ux-preview', 'app.ts'), 'const aped = "preview untouched";\n');
    writeFileSync(
      join(dir, 'docs', 'cadenz', 'state.yaml'),
      'schema_version: 4\nproject: demo\npipeline:\n  current_phase: sprint\nsprint:\n  stories:\n    1-1-a: { status: done, reviewed_at: "2026-10-01" }\n',
    );

    const dry = migrateApedProject({ projectRoot: dir, outputDir: 'docs/cadenz', apply: false, cleanState: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.filesUpdated).toBe(1);
    expect(dry.stateCleaned?.totalRemoved).toBe(1);
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf-8')).toContain('aped-dev');

    const applied = migrateApedProject({
      projectRoot: dir,
      outputDir: 'docs/cadenz',
      apply: true,
      cleanState: true,
      migrateJsonl: true,
    });
    expect(applied.dryRun).toBe(false);
    expect(applied.filesUpdated).toBe(1);
    expect(applied.jsonlMigrated?.storyEventsWritten).toBe(1);
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf-8')).toBe(
      'Run cadenz-dev via .cadenz/scripts. Handle escaped & shaped values.\n',
    );
    expect(readFileSync(join(dir, 'docs', 'sync-logs', '2026.md'), 'utf-8')).toContain('APED');
    expect(readFileSync(join(dir, 'docs', 'ux-preview', 'app.ts'), 'utf-8')).toContain('aped');
  });

  it('shards long Markdown losslessly with byte-exact verification and fence awareness', () => {
    const doc = [
      '# Product Requirements',
      '',
      'Intro paragraph.',
      '',
      '## Goals',
      '- Ship fast',
      '```md',
      '## Not a real heading inside code fence',
      '```',
      '',
      '## Architecture',
      '- Pure TypeScript',
      '',
    ].join('\n');

    const srcFile = join(dir, 'prd.md');
    const outDir = join(dir, 'prd');
    writeFileSync(srcFile, doc, 'utf-8');

    const plan = shardMarkdownLossless(srcFile, doc);
    expect(plan.ok).toBe(true);
    expect(plan.losslessVerified).toBe(true);
    expect(plan.shardCount).toBe(3); // 00-overview, 01-goals, 02-architecture

    writeShardedDocument(srcFile, outDir);
    expect(existsSync(join(outDir, 'index.md'))).toBe(true);
    expect(existsSync(join(outDir, '01-goals.md'))).toBe(true);

    const verified = verifyShardsAgainstSource(srcFile, outDir);
    expect(verified.ok).toBe(true);
    expect(verified.originalBytes).toBe(verified.reconstructedBytes);

    // Mutate a shard and confirm drift detection catches it
    writeFileSync(join(outDir, '02-architecture.md'), '## Architecture\n- Mutated\n', 'utf-8');
    const drifted = verifyShardsAgainstSource(srcFile, outDir);
    expect(drifted.ok).toBe(false);
    expect(drifted.firstDiffLine).toBeGreaterThan(0);
  });

  it('exposes `cadenz migrate` and `cadenz shard` via the compiled CLI', () => {
    mkdirSync(join(dir, '.cadenz'), { recursive: true });
    writeFileSync(join(dir, '.cadenz', 'config.yaml'), 'project_name: demo\ncadenz_path: .cadenz\noutput_path: docs/cadenz\n');
    writeFileSync(join(dir, 'notes.md'), 'Legacy aped-story note with escaped text.\n');
    writeFileSync(join(dir, 'spec.md'), '# Spec\n\n## Part A\nHello\n\n## Part B\nWorld\n');

    const mig = spawnSync(process.execPath, [BIN, 'migrate'], { cwd: dir, encoding: 'utf-8' });
    expect(mig.status, mig.stderr).toBe(0);
    expect(JSON.parse(mig.stdout).totalReplacements).toBe(1);

    const sh = spawnSync(process.execPath, [BIN, 'shard', join(dir, 'spec.md')], { cwd: dir, encoding: 'utf-8' });
    expect(sh.status, sh.stderr).toBe(0);
    const shParsed = JSON.parse(sh.stdout);
    expect(shParsed.losslessVerified).toBe(true);
    expect(shParsed.shardCount).toBe(3);
  });
});
