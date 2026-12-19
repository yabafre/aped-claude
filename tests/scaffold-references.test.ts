import { describe, it, expect } from 'vitest';
import { getTemplates } from '../src/templates/index.js';

const config = {
  cadenzDir: '.cadenz',
  outputDir: 'docs/cadenz',
  projectName: 'demo',
  authorName: 'tester',
  communicationLang: 'english',
  documentLang: 'english',
  ticketSystem: 'linear',
  gitProvider: 'github',
  cliVersion: 'test',
};

const all = getTemplates(config) as any[];
const universe = new Set(all.map((t) => t.path));

// 6.0.0: skills shipped as directories. Every .md inside .cadenz/cadenz-X/ that
// isn't a reference / script / template can carry references — SKILL.md,
// workflow.md, and any step file. Group by skill name so error messages stay
// readable.
const skillFilesByName = new Map();
for (const t of all) {
  const m = t.path.match(/^\.cadenz\/(cadenz-[\w-]+)\/(.+\.md)$/);
  if (!m) continue;
  // Skip references/ and scripts/ subfolders — those are NOT skill bodies, they
  // are co-located docs the skill bodies link to.
  if (m[2].startsWith('references/') || m[2].startsWith('scripts/')) continue;
  const name = m[1];
  if (name === 'cadenz-skills') continue; // shared-docs bucket, not a routable skill body
  if (!skillFilesByName.has(name)) skillFilesByName.set(name, []);
  skillFilesByName.get(name).push(t);
}

// 4.2.1 contract — every Read/bash reference in a scaffolded SKILL.md must
// point at a path the scaffolder actually produces. Catches the missing-slash
// substitution bug (`{{CADENZ_DIR}}cadenz-X/...` → `.cadenzcadenz-X/...`) and any
// future drift between skill bodies and the references / scripts / templates
// modules.
describe('scaffolded skill bodies reference real files (4.2.1 regression guard)', () => {
  it('returns at least 20 skill SKILL.md files (sanity)', () => {
    const skillMdCount = all.filter((t) => /^\.cadenz\/cadenz-[\w-]+\/SKILL\.md$/.test(t.path)).length;
    expect(skillMdCount).toBeGreaterThan(20);
  });

  it('no template path leaks the .cadenzcadenz- missing-slash bug', () => {
    const leakedPaths = [...universe].filter((p) => p.includes('.cadenzcadenz-'));
    expect(leakedPaths, 'no template path should expand the missing-slash bug').toEqual([]);
  });

  it('no skill body contains a .cadenzcadenz- reference', () => {
    for (const [name, files] of skillFilesByName) {
      for (const skill of files) {
        const m = skill.content.match(/\.cadenzcadenz-[\w-]+/);
        expect(
          m,
          m ? `${name} (${skill.path}) contains broken reference: ${m[0]}` : '',
        ).toBeNull();
      }
    }
  });

  it('every .cadenz/cadenz-X/{references,scripts}/<file> referenced in a skill body exists in the scaffold', () => {
    const PATTERN = /\.cadenz\/cadenz-[\w-]+\/(?:references|scripts)\/[\w./-]+\.\w+/g;
    const offenders = [];
    for (const [, files] of skillFilesByName) {
      for (const skill of files) {
        const refs = new Set<string>();
        for (const m of skill.content.matchAll(PATTERN)) refs.add(m[0]);
        for (const r of refs) {
          if (!universe.has(r)) offenders.push(`${skill.path} -> ${r}`);
        }
      }
    }
    expect(offenders, 'skill body references files not produced by scaffolder').toEqual([]);
  });

  it('every .cadenz/templates/<file> referenced in a skill body exists in the scaffold', () => {
    const PATTERN = /\.cadenz\/templates\/[\w./-]+\.\w+/g;
    const offenders = [];
    for (const [, files] of skillFilesByName) {
      for (const skill of files) {
        const refs = new Set<string>();
        for (const m of skill.content.matchAll(PATTERN)) refs.add(m[0]);
        for (const r of refs) {
          if (!universe.has(r)) offenders.push(`${skill.path} -> ${r}`);
        }
      }
    }
    expect(offenders, 'skill body references templates not produced by scaffolder').toEqual([]);
  });
});

// Both state.yaml schemas must ship: validate-state.sh selects the file by the
// state file's own schema_version. The v4 schema was authored in 6.7.5 but
// left out of the manifest, so every v4 scaffold skipped strict validation.
// 6.13.2: the shared writing-discipline.md doc is Read by path from ~10 skill
// bodies (`{{CADENZ_DIR}}/cadenz-skills/writing-discipline.md`). It is not a
// routable skill, so the walker skips it — before 6.13.2 it was never
// scaffolded and every reference dangled. Lock both: the file ships, and every
// `.cadenz/cadenz-skills/*` path cited in a skill body resolves. (The pre-existing
// references/scripts guard above never matched the cadenz-skills/ path shape.)
describe('shared cadenz-skills docs are scaffolded (6.13.2)', () => {
  it('ships .cadenz/cadenz-skills/writing-discipline.md with the § PRs body shape', () => {
    const path = '.cadenz/cadenz-skills/writing-discipline.md';
    const file = all.find((t) => t.path === path);
    expect(file, `${path} missing from scaffold manifest`).toBeTruthy();
    expect(file.content).toMatch(/##\s*Summary/);
    expect(file.content).toMatch(/##\s*Problems/);
    expect(file.content).toMatch(/##\s*Solution/);
    expect(file.content).toMatch(/##\s*Verification/);
  });

  it('every .cadenz/cadenz-skills/<file> referenced in a skill body exists in the scaffold', () => {
    const PATTERN = /\.cadenz\/cadenz-skills\/[\w./-]+\.\w+/g;
    const offenders = [];
    for (const [, files] of skillFilesByName) {
      for (const skill of files) {
        const refs = new Set<string>();
        for (const m of skill.content.matchAll(PATTERN)) refs.add(m[0]);
        for (const r of refs) {
          if (!universe.has(r)) offenders.push(`${skill.path} -> ${r}`);
        }
      }
    }
    expect(offenders, 'skill body references cadenz-skills docs not produced by scaffolder').toEqual([]);
  });
});

describe('state.yaml JSON schemas are shipped to the scaffold', () => {
  for (const v of ['v3', 'v4']) {
    it(`ships .cadenz/data/state.yaml.schema.${v}.json with valid JSON content`, () => {
      const path = `.cadenz/data/state.yaml.schema.${v}.json`;
      const file = all.find((t) => t.path === path);
      expect(file, `${path} missing from scaffold manifest`).toBeTruthy();
      expect(file.content.trim().length, `${path} ships empty`).toBeGreaterThan(0);
      expect(() => JSON.parse(file.content), `${path} is not valid JSON`).not.toThrow();
    });
  }
});
