import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { skillsFromDir, listSkillEntries } from '../src/templates/skills.js';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// 4.4.0 — engine accepts skill *directories* alongside single-file skills.
// Both layouts produce the same canonical scaffold output paths under
// <cadenzDir>/cadenz-X/. Directory layout enables shipping multi-doc skills
// (SKILL.md + companions) so heavy skills can shrink their parent body
// without losing reference material.
describe('skill directory layout (4.4.0)', () => {
  let tmp: any;
  const config = { cadenzDir: '.cadenz', outputDir: 'docs/cadenz', cliVersion: 'test' };

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'cadenz-skill-fixture-'));

    // Layout 1 — single-file legacy skill.
    writeFileSync(
      join(tmp, 'cadenz-legacy.md'),
      '---\nname: cadenz-legacy\ndescription: legacy single-file\n---\n\n# Legacy\n',
    );

    // Layout 2 — directory skill with SKILL.md + flat companion.
    mkdirSync(join(tmp, 'cadenz-multi'));
    writeFileSync(
      join(tmp, 'cadenz-multi', 'SKILL.md'),
      '---\nname: cadenz-multi\ndescription: multi-doc body\n---\n\n# Multi-doc\n\nSee `process.md`.\n',
    );
    writeFileSync(
      join(tmp, 'cadenz-multi', 'process.md'),
      '# Process\n\nReference at {{CADENZ_DIR}}/cadenz-multi/SKILL.md.\n',
    );

    // Layout 2 — directory skill with nested subdirectory.
    mkdirSync(join(tmp, 'cadenz-nested'));
    writeFileSync(
      join(tmp, 'cadenz-nested', 'SKILL.md'),
      '---\nname: cadenz-nested\n---\n\n# Nested\n',
    );
    mkdirSync(join(tmp, 'cadenz-nested', 'references'));
    writeFileSync(join(tmp, 'cadenz-nested', 'references', 'rules.md'), '# Rules\n');

    // Non-routable bucket — must be excluded.
    mkdirSync(join(tmp, 'cadenz-skills'));
    writeFileSync(join(tmp, 'cadenz-skills', 'helper.md'), '# Helper\n');

    // Directory without SKILL.md — must be excluded (not a skill).
    mkdirSync(join(tmp, 'cadenz-not-a-skill'));
    writeFileSync(join(tmp, 'cadenz-not-a-skill', 'random.md'), '# random\n');

    // Non-cadenz-prefixed entry — ignored.
    writeFileSync(join(tmp, 'README.md'), '# README\n');
  });

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  describe('listSkillEntries', () => {
    it('detects single-file legacy skills', () => {
      const entries = listSkillEntries(tmp);
      const legacy = entries.find((e) => e.name === 'cadenz-legacy');
      expect(legacy, 'single-file skill detected').toBeTruthy();
      expect(legacy!.files).toEqual([
        { relPath: 'SKILL.md', source: join(tmp, 'cadenz-legacy.md') },
      ]);
    });

    it('detects directory skills with flat companions', () => {
      const entries = listSkillEntries(tmp);
      const multi = entries.find((e) => e.name === 'cadenz-multi');
      expect(multi, 'directory skill detected').toBeTruthy();
      expect(multi!.files.length).toBe(2);
      const relPaths = multi!.files.map((f) => f.relPath).sort();
      expect(relPaths).toEqual(['SKILL.md', 'process.md']);
    });

    it('walks nested subdirectories inside directory skills', () => {
      const entries = listSkillEntries(tmp);
      const nested = entries.find((e) => e.name === 'cadenz-nested');
      expect(nested!.files.length).toBe(2);
      const relPaths = nested!.files.map((f) => f.relPath).sort();
      expect(relPaths).toEqual(['SKILL.md', 'references/rules.md']);
    });

    it('skips the cadenz-skills/ bucket (non-routable sub-skill docs)', () => {
      const entries = listSkillEntries(tmp);
      expect(entries.find((e) => e.name === 'cadenz-skills')).toBeUndefined();
    });

    it('skips directories without SKILL.md (not skill directories)', () => {
      const entries = listSkillEntries(tmp);
      expect(entries.find((e) => e.name === 'cadenz-not-a-skill')).toBeUndefined();
    });

    it('throws if a skill is defined as both a file and a directory', () => {
      // Add `cadenz-multi.md` alongside the existing `cadenz-multi/` directory.
      writeFileSync(
        join(tmp, 'cadenz-multi.md'),
        '---\nname: cadenz-multi\n---\n\nLegacy\n',
      );
      expect(() => listSkillEntries(tmp)).toThrow(/duplicate skill "cadenz-multi"/);
    });

    it('returns entries sorted by name', () => {
      const entries = listSkillEntries(tmp);
      const names = entries.map((e) => e.name);
      expect(names).toEqual([...names].sort());
    });
  });

  describe('skillsFromDir', () => {
    it('emits expected output paths for both layouts', () => {
      const out = skillsFromDir(config, tmp);
      const paths = out.map((o) => o.path).sort();
      expect(paths).toEqual([
        '.cadenz/cadenz-legacy/SKILL.md',
        '.cadenz/cadenz-multi/SKILL.md',
        '.cadenz/cadenz-multi/process.md',
        '.cadenz/cadenz-nested/SKILL.md',
        '.cadenz/cadenz-nested/references/rules.md',
      ]);
    });

    it('applies {{CADENZ_DIR}} substitution to every file (not just SKILL.md)', () => {
      const out = skillsFromDir(config, tmp);
      const proc = out.find((o) => o.path === '.cadenz/cadenz-multi/process.md');
      expect(proc!.content).toContain('.cadenz/cadenz-multi/SKILL.md');
      expect(proc!.content).not.toContain('{{CADENZ_DIR}}');
    });
  });
});
