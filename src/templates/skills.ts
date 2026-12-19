// Skill loader. Each skill is one of two layouts (both produce identical
// scaffold output paths under <cadenzDir>/cadenz-X/):
//
//   1) Single-file legacy:
//        src/templates/skills/cadenz-X.md
//      → <cadenzDir>/cadenz-X/SKILL.md
//
//   2) Directory (4.4.0+):
//        src/templates/skills/cadenz-X/SKILL.md
//        src/templates/skills/cadenz-X/process.md
//        src/templates/skills/cadenz-X/references/rules.md
//      → <cadenzDir>/cadenz-X/SKILL.md
//        <cadenzDir>/cadenz-X/process.md
//        <cadenzDir>/cadenz-X/references/rules.md
//
// {{CADENZ_DIR}}, {{OUTPUT_DIR}}, {{CLI_VERSION}} placeholders are substituted
// in every file (SKILL.md and any companion).
//
// The `cadenz-skills/` directory holds non-routable shared reference docs
// (writing-discipline, anthropic-best-practices, persuasion-principles,
// testing-skills-with-subagents). They are NOT routable skills, so the walker
// below skips the folder. `writing-discipline.md` is Read at runtime by ~10
// pipeline skills via `{{CADENZ_DIR}}/cadenz-skills/writing-discipline.md`, so it
// MUST be scaffolded to that path — see `sharedSkillDocs()`. The other docs
// are skill-authoring references that ship in the npm package only.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TEMPLATES_SRC_DIR, type FileTemplateEntry, type TemplateConfig } from './resolve-root.js';

const SKILLS_DIR = join(TEMPLATES_SRC_DIR, 'skills');
const RETIRED_TOML_PATH = join(SKILLS_DIR, 'retired.toml');

function readCanonicalSkillSet(): Set<string> {
  if (!existsSync(RETIRED_TOML_PATH)) return new Set();
  const raw = readFileSync(RETIRED_TOML_PATH, 'utf-8');
  const m = raw.match(/^canonical\s*=\s*\[([\s\S]*?)^\]/m);
  if (!m || !m[1]) return new Set();
  const out = new Set<string>();
  for (const line of m[1].split('\n')) {
    const clean = line.replace(/#.*$/, '').trim();
    const hit = clean.match(/^"([^"]+)"\s*,?$/);
    if (hit && hit[1]) out.add(hit[1]);
  }
  return out;
}

function substitute(content: string, c: TemplateConfig): string {
  return content
    .split('{{CADENZ_DIR}}').join(c.cadenzDir)
    .split('{{OUTPUT_DIR}}').join(c.outputDir)
    .split('{{CLI_VERSION}}').join(c.cliVersion || '1.7.1');
}

export interface SkillFileEntry {
  relPath: string;
  source: string;
}

export interface SkillEntry {
  name: string;
  files: SkillFileEntry[];
}

// Returns [{ name, files: [{ relPath, source }] }, ...] sorted by name.
// Exported so tests can inject fixture directories.
export function listSkillEntries(dir: string): SkillEntry[] {
  const out: SkillEntry[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.name.startsWith('cadenz-')) continue;
    if (entry.name === 'cadenz-skills') continue; // non-routable sub-skills bucket

    if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push({
        name: entry.name.slice(0, -3),
        files: [{ relPath: 'SKILL.md', source: join(dir, entry.name) }],
      });
    } else if (entry.isDirectory()) {
      const skillMd = join(dir, entry.name, 'SKILL.md');
      if (!existsSync(skillMd)) continue; // directory without SKILL.md is not a skill
      out.push({ name: entry.name, files: walkSkillDir(join(dir, entry.name)) });
    }
  }

  // Detect duplicates (a skill cannot be defined as both a file and a directory).
  const seen = new Set();
  for (const entry of out) {
    if (seen.has(entry.name)) {
      throw new Error(
        `duplicate skill "${entry.name}" — defined as both a single-file skill ` +
        `and a directory skill in ${dir}. Remove one.`,
      );
    }
    seen.add(entry.name);
  }

  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function walkSkillDir(skillDir: string): SkillFileEntry[] {
  const out: SkillFileEntry[] = [];
  function walk(current: string, prefix = ''): void {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const p = join(current, entry.name);
      const rel = prefix + entry.name;
      if (entry.isDirectory()) {
        walk(p, rel + '/');
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        out.push({ relPath: rel, source: p });
      }
    }
  }
  walk(skillDir);
  return out;
}

// Same shape as before: [{ path, content }, ...].
// Exported for fixture-based testing; production callers should use `skills(c)`.
export function skillsFromDir(c: TemplateConfig, dir: string): FileTemplateEntry[] {
  const canonicalFilter = c.canonicalOnly === true ? readCanonicalSkillSet() : null;
  return listSkillEntries(dir)
    .filter(({ name }) => !canonicalFilter || canonicalFilter.size === 0 || canonicalFilter.has(name))
    .flatMap(({ name, files }) =>
      files.map((f) => ({
        path: `${c.cadenzDir}/${name}/${f.relPath}`,
        content: substitute(readFileSync(f.source, 'utf-8'), c),
      })),
    );
}

export function skills(c: TemplateConfig): FileTemplateEntry[] {
  return skillsFromDir(c, SKILLS_DIR);
}

export function retiredManifest(c: TemplateConfig): FileTemplateEntry[] {
  if (!existsSync(RETIRED_TOML_PATH)) return [];
  return [
    {
      path: `${c.cadenzDir}/retired.toml`,
      content: readFileSync(RETIRED_TOML_PATH, 'utf-8'),
    },
  ];
}

const SHARED_SKILL_DOCS = ['writing-discipline.md'];

export function sharedSkillDocs(c: TemplateConfig): FileTemplateEntry[] {
  return SHARED_SKILL_DOCS.map((name) => ({
    path: `${c.cadenzDir}/cadenz-skills/${name}`,
    content: substitute(readFileSync(join(SKILLS_DIR, 'cadenz-skills', name), 'utf-8'), c),
  }));
}
