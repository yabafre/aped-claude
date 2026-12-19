import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  loadRetiredRegistry,
  isCanonicalSkill,
  isRetiredSkill,
  resolveCanonicalSkill,
  migrateRetiredCustomOverrides,
  pruneRetiredSkills,
  inspectInstalledSkillMode,
} from '../src/core/retired-skills.js';
import { listSkillEntries, skills, retiredManifest } from '../src/templates/skills.js';
import { deriveSkillNames } from '../src/templates/symlinks.js';
import { inspectInstallation } from '../src/core/doctor.js';
import { runUnhobbleAudit } from '../src/runtime/unhobble-audit.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const SKILLS_SRC_DIR = join(PKG_ROOT, 'src', 'templates', 'skills');
const BIN = join(PKG_ROOT, 'dist', 'bin', 'cadenz.js');

describe('v7.5 non-regressive skill simplification & retired.toml', () => {
  it('partitions all 45 shipped skills cleanly into 20 canonical + 25 superseded aliases', () => {
    const reg = loadRetiredRegistry();
    const shipped = listSkillEntries(SKILLS_SRC_DIR).map((s) => s.name).sort();
    const canonicalSet = new Set(reg.canonical);
    const renamedFromSet = new Set(reg.renamed.map((r) => r.from));

    expect(reg.canonical).toHaveLength(20);
    expect(reg.renamed).toHaveLength(25);
    expect(shipped).toHaveLength(45);

    // Zero overlap between canonical and renamed.from
    for (const name of reg.canonical) {
      expect(renamedFromSet.has(name), `${name} must not be both canonical and renamed`).toBe(false);
    }

    // Every renamed.to must target an existing canonical skill
    for (const entry of reg.renamed) {
      expect(
        canonicalSet.has(entry.to),
        `renamed "${entry.from}" → "${entry.to}" must target a canonical skill`,
      ).toBe(true);
      expect(isRetiredSkill(entry.from, reg)).toBe(true);
      expect(resolveCanonicalSkill(entry.from, reg)).toBe(entry.to);
    }

    // Complete exact partition of all 45 shipped skills
    const union = [...reg.canonical, ...reg.renamed.map((r) => r.from)].sort();
    expect(union).toEqual(shipped);
    expect(isCanonicalSkill('cadenz-build', reg)).toBe(true);
    expect(resolveCanonicalSkill('cadenz-build', reg)).toBe('cadenz-build');
  });

  it('marks every superseded compat skill with disable-model-invocation: true and superseded-by', () => {
    const reg = loadRetiredRegistry();
    for (const entry of reg.renamed) {
      const mdPath = join(SKILLS_SRC_DIR, entry.from, 'SKILL.md');
      const content = readFileSync(mdPath, 'utf-8');
      const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
      expect(fm, `${entry.from} missing disable-model-invocation: true`).toMatch(
        /^disable-model-invocation:\s*true\s*$/m,
      );
      expect(fm, `${entry.from} missing superseded-by: ${entry.to}`).toMatch(
        new RegExp(`^superseded-by:\\s*${entry.to}\\s*$`, 'm'),
      );
      expect(content).toContain('**Compatibility alias (v7.5):**');
    }
  });

  it('scaffolds retired.toml and supports canonicalOnly filtering for both skills and symlinks', () => {
    const compatCfg = { cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: '7.5.0' };
    const canonicalCfg = { ...compatCfg, canonicalOnly: true };

    const manifest = retiredManifest(compatCfg);
    expect(manifest).toHaveLength(1);
    expect(manifest[0]!.path).toBe('.cadenz/retired.toml');
    expect(manifest[0]!.content).toContain('canonical_since = "7.5.0"');

    const compatNames = deriveSkillNames(compatCfg);
    const canonicalNames = deriveSkillNames(canonicalCfg);
    expect(compatNames).toHaveLength(45);
    expect(canonicalNames).toHaveLength(20);
    expect(canonicalNames).toContain('cadenz-build');
    expect(canonicalNames).not.toContain('cadenz-dev');
    expect(skills(canonicalCfg).some((f) => f.path.includes('/cadenz-dev/'))).toBe(false);
    expect(skills(compatCfg).some((f) => f.path.includes('/cadenz-dev/'))).toBe(true);
  });

  describe('override migration, pruning, doctor, unhobble-audit, and CLI', () => {
    let dir: string;

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'cadenz-v75-'));
      mkdirSync(join(dir, '.cadenz', 'cadenz-build'), { recursive: true });
      mkdirSync(join(dir, '.cadenz', 'cadenz-dev'), { recursive: true });
      mkdirSync(join(dir, '.cadenz', 'cadenz-quick'), { recursive: true });
      mkdirSync(join(dir, '.cadenz', 'hooks'), { recursive: true });
      mkdirSync(join(dir, '.cadenz', 'custom', 'cadenz-dev'), { recursive: true });
      mkdirSync(join(dir, '.cadenz', 'custom', 'cadenz-arch'), { recursive: true });
      mkdirSync(join(dir, '.cadenz', 'custom', 'cadenz-arch-audit'), { recursive: true });
      mkdirSync(join(dir, '.claude', 'skills'), { recursive: true });
      mkdirSync(join(dir, 'docs', 'cadenz'), { recursive: true });

      writeFileSync(join(dir, '.cadenz', 'config.yaml'), 'project_name: test\ncadenz_path: .cadenz\noutput_path: docs/cadenz\n');
      writeFileSync(join(dir, '.cadenz', 'retired.toml'), readFileSync(join(SKILLS_SRC_DIR, 'retired.toml'), 'utf-8'));
      writeFileSync(join(dir, '.cadenz', 'hooks', 'guardrail.sh'), '#!/usr/bin/env bash\n');
      writeFileSync(join(dir, 'docs', 'cadenz', 'state.yaml'), 'schema_version: 4\n');
      writeFileSync(join(dir, '.claude', 'settings.local.json'), '{}\n');

      writeFileSync(join(dir, '.cadenz', 'cadenz-build', 'SKILL.md'), '---\nname: cadenz-build\n---\n');
      writeFileSync(
        join(dir, '.cadenz', 'cadenz-dev', 'SKILL.md'),
        '---\nname: cadenz-dev\ndisable-model-invocation: true\nsuperseded-by: cadenz-build\n---\n',
      );
      // Intentionally omit disable-model-invocation on cadenz-quick to test detection
      writeFileSync(join(dir, '.cadenz', 'cadenz-quick', 'SKILL.md'), '---\nname: cadenz-quick\n---\n');

      // Custom overrides: one clean migration (cadenz-dev -> cadenz-build), one conflict (cadenz-arch-audit -> cadenz-arch)
      writeFileSync(join(dir, '.cadenz', 'custom', 'cadenz-dev', 'rules.md'), '# custom dev rule\n');
      writeFileSync(join(dir, '.cadenz', 'custom', 'cadenz-arch', 'rules.md'), '# existing arch rule\n');
      writeFileSync(join(dir, '.cadenz', 'custom', 'cadenz-arch-audit', 'rules.md'), '# conflict rule\n');

      symlinkSync('../../.cadenz/cadenz-build', join(dir, '.claude', 'skills', 'cadenz-build'), 'dir');
      symlinkSync('../../.cadenz/cadenz-dev', join(dir, '.claude', 'skills', 'cadenz-dev'), 'dir');
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it('detects auto-routable retired skills in doctor and unhobble-audit', () => {
      const mode = inspectInstalledSkillMode(dir, '.cadenz');
      expect(mode.canonicalInstalled).toEqual(['cadenz-build']);
      expect(mode.retiredInstalled).toEqual(['cadenz-dev', 'cadenz-quick']);
      expect(mode.retiredModelInvocable).toEqual(['cadenz-quick']);

      const report = inspectInstallation({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' }, dir);
      const retiredCheck = report.checks.find((c) => c.id === 'retired-skills');
      expect(retiredCheck?.status).toBe('warn');
      expect(retiredCheck?.message).toContain('cadenz-quick');

      const audit = runUnhobbleAudit({ projectRoot: dir, cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
      expect(audit.findings.some((f) => f.id === 'harness-substrate:auto-routable-retired-skills')).toBe(true);
    });

    it('migrates custom overrides safely (skipping conflicts) and prunes retired dirs & symlinks', () => {
      const dry = pruneRetiredSkills(dir, '.cadenz', undefined, { dryRun: true });
      expect(dry.dryRun).toBe(true);
      expect(dry.removedSkillDirs).toEqual(['.cadenz/cadenz-dev', '.cadenz/cadenz-quick']);
      expect(dry.removedSymlinks).toEqual(['.claude/skills/cadenz-dev']);
      expect(existsSync(join(dir, '.cadenz', 'cadenz-dev'))).toBe(true);

      const applied = pruneRetiredSkills(dir, '.cadenz');
      expect(applied.migratedOverrides).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ fromSkill: 'cadenz-dev', toSkill: 'cadenz-build', status: 'migrated' }),
          expect.objectContaining({ fromSkill: 'cadenz-arch-audit', toSkill: 'cadenz-arch', status: 'conflict-skipped' }),
        ]),
      );
      expect(existsSync(join(dir, '.cadenz', 'custom', 'cadenz-build', 'rules.md'))).toBe(true);
      expect(existsSync(join(dir, '.cadenz', 'custom', 'cadenz-arch-audit', 'rules.md'))).toBe(true);
      expect(existsSync(join(dir, '.cadenz', 'cadenz-dev'))).toBe(false);
      expect(existsSync(join(dir, '.cadenz', 'cadenz-quick'))).toBe(false);
      expect(existsSync(join(dir, '.claude', 'skills', 'cadenz-dev'))).toBe(false);
      // Canonical skill & symlink untouched
      expect(existsSync(join(dir, '.cadenz', 'cadenz-build', 'SKILL.md'))).toBe(true);
      expect(existsSync(join(dir, '.claude', 'skills', 'cadenz-build'))).toBe(true);
    });

    it('supports migrateRetiredCustomOverrides standalone without pruning', () => {
      const res = migrateRetiredCustomOverrides(dir, '.cadenz');
      expect(res.find((m) => m.fromSkill === 'cadenz-dev')?.status).toBe('migrated');
      expect(existsSync(join(dir, '.cadenz', 'cadenz-dev', 'SKILL.md'))).toBe(true);
    });

    it('exposes `cadenz skills --json` and `cadenz skills --prune-retired --dry-run --json` via CLI', () => {
      const listRes = spawnSync(process.execPath, [BIN, 'skills', '--json'], {
        cwd: dir,
        encoding: 'utf-8',
      });
      expect(listRes.status, listRes.stderr).toBe(0);
      const parsed = JSON.parse(listRes.stdout);
      expect(parsed.canonical).toHaveLength(20);
      expect(parsed.renamed).toHaveLength(25);

      const dryRes = spawnSync(process.execPath, [BIN, 'skills', '--prune-retired', '--dry-run', '--json'], {
        cwd: dir,
        encoding: 'utf-8',
      });
      expect(dryRes.status, dryRes.stderr).toBe(0);
      const dryParsed = JSON.parse(dryRes.stdout);
      expect(dryParsed.dryRun).toBe(true);
      expect(dryParsed.removedSkillDirs).toContain('.cadenz/cadenz-dev');
    });
  });
});
