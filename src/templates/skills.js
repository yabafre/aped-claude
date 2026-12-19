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
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = join(__dirname, 'skills');

function substitute(content, c) {
  return content
    .split('{{CADENZ_DIR}}').join(c.cadenzDir)
    .split('{{OUTPUT_DIR}}').join(c.outputDir)
    .split('{{CLI_VERSION}}').join(c.cliVersion || '1.7.1');
}

// Returns [{ name, files: [{ relPath, source }] }, ...] sorted by name.
// Exported so tests can inject fixture directories.
export function listSkillEntries(dir) {
  const out = [];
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

function walkSkillDir(skillDir) {
  const out = [];
  function walk(current, prefix = '') {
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
export function skillsFromDir(c, dir) {
  return listSkillEntries(dir).flatMap(({ name, files }) =>
    files.map((f) => ({
      path: `${c.cadenzDir}/${name}/${f.relPath}`,
      content: substitute(readFileSync(f.source, 'utf-8'), c),
    })),
  );
}

export function skills(c) {
  return skillsFromDir(c, SKILLS_DIR);
}

// Shared reference docs under cadenz-skills/ that pipeline skills Read by path at
// runtime. Only writing-discipline.md is cited from skill bodies
// (`{{CADENZ_DIR}}/cadenz-skills/writing-discipline.md`, ~10 skills); it must land
// at that exact path or every "Read writing-discipline.md" instruction
// dangles. Emitted separately from skills() so the symlink walker (which keys
// off `.../SKILL.md` in skills()) never mints a bogus `.claude/skills/cadenz-skills` link.
const SHARED_SKILL_DOCS = ['writing-discipline.md'];

export function sharedSkillDocs(c) {
  return SHARED_SKILL_DOCS.map((name) => ({
    path: `${c.cadenzDir}/cadenz-skills/${name}`,
    content: substitute(readFileSync(join(SKILLS_DIR, 'cadenz-skills', name), 'utf-8'), c),
  }));
}
