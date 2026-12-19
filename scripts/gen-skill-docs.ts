#!/usr/bin/env node
// Skill template generator. Walks src/templates/skills/**/*.tmpl, resolves
// {{PLACEHOLDER}} and {{PLACEHOLDER:arg1:arg2}} tokens via RESOLVERS, and
// writes a sibling .md alongside each .tmpl. Scaffold-time placeholders
// ({{CADENZ_DIR}}, {{OUTPUT_DIR}}, {{CLI_VERSION}}) pass through untouched —
// they get resolved later by src/templates/skills.js:substitute() at install
// time. Unknown placeholders fail loudly with file:line.
//
// CLI:
//   node scripts/gen-skill-docs.mjs           write .md siblings, exit 0
//   node scripts/gen-skill-docs.mjs --check   diff in-memory, exit 1 on drift
//
// The freshness test in tests/gen-skill-docs-freshness.test.js imports
// renderTemplate + RESOLVERS and runs the same pipeline in-process.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = existsSync(join(__dirname, '..', 'package.json'))
  ? join(__dirname, '..')
  : join(__dirname, '..', '..');
const SKILLS_DIR = join(REPO_ROOT, 'src/templates/skills');

const ACTIVATION_GUARD_BODY =
  '**Activation guard (6.2.0):** Before any other action, run `bash {{CADENZ_DIR}}/scripts/check-enabled.sh`. If it exits non-zero, print "Cadenz disabled — run cadenz enable" and HALT.';

const CONFIG_PREAMBLE_BODY = [
  'Before any other action, read `{{CADENZ_DIR}}/config.yaml` and resolve:',
  '- `{user_name}` — for greeting and direct address',
  '- `{communication_language}` — for ALL conversation with the user',
  '- `{document_output_language}` — for artefacts written under `{{OUTPUT_DIR}}/`',
  '- `{ticket_system}` / `{git_provider}` — routing for ticket / PR I/O (skip if `none`)',
  '',
  '✅ YOU MUST speak `{communication_language}` in EVERY message to the user — progress lines, tool preambles, summaries, and questions all included. This overrides your default; never narrate in English when `{communication_language}` is not English.',
  '✅ YOU MUST write artefact content in `{document_output_language}`.',
  '✅ If `{{CADENZ_DIR}}/config.yaml` is missing or unreadable, HALT and tell the user to run `npx cadenz`.',
].join('\n');

const LANGUAGE_DIRECTIVE_BODY = [
  '✅ YOU MUST speak `{communication_language}` in EVERY message to the user — progress lines, tool preambles, summaries, and questions all included. This overrides your default; never narrate in English when `{communication_language}` is not English.',
  '✅ YOU MUST write artefact content in `{document_output_language}`.',
].join('\n');

interface ResolverContext {
  name: string;
  file: string;
  line: number;
}

type ResolverFn = (args: string[], ctx: ResolverContext) => string;

function arity(name: string, expected: number, actual: number, ctx: ResolverContext): void {
  if (actual !== expected) {
    throw new Error(
      `${ctx.file}:${ctx.line}: ${name} requires ${expected} arg(s), got ${actual}`,
    );
  }
}

export const RESOLVERS = {
  ACTIVATION_GUARD: (args: string[], ctx: ResolverContext): string => {
    arity('ACTIVATION_GUARD', 0, args.length, ctx);
    return ACTIVATION_GUARD_BODY;
  },
  CONFIG_PREAMBLE: (args: string[], ctx: ResolverContext): string => {
    arity('CONFIG_PREAMBLE', 0, args.length, ctx);
    return CONFIG_PREAMBLE_BODY;
  },
  CONFIG_PREAMBLE_INLINE: (args: string[], ctx: ResolverContext): string => {
    arity('CONFIG_PREAMBLE_INLINE', 1, args.length, ctx);
    const artefact = args[0];
    if (!artefact) {
      throw new Error(
        `${ctx.file}:${ctx.line}: CONFIG_PREAMBLE_INLINE arg must be a non-empty artefact name`,
      );
    }
    return (
      'Read `{{CADENZ_DIR}}/config.yaml` and resolve `{user_name}` / ' +
      '`{communication_language}` / `{document_output_language}`. ' +
      '✅ YOU MUST speak `{communication_language}` in every message to the user ' +
      '(including short progress lines — this overrides your English default) and write `' +
      artefact +
      '` in `{document_output_language}`. HALT if config is missing.'
    );
  },
  LANGUAGE_DIRECTIVE: (args: string[], ctx: ResolverContext): string => {
    arity('LANGUAGE_DIRECTIVE', 0, args.length, ctx);
    return LANGUAGE_DIRECTIVE_BODY;
  },
};

const SCAFFOLD_TIME_ALLOWLIST = new Set(['CADENZ_DIR', 'OUTPUT_DIR', 'CLI_VERSION']);

const PLACEHOLDER_RE = /\{\{([A-Z_]{2,})(?::([^}]*))?\}\}/g;

function lineOf(content: string, idx: number): number {
  let line = 1;
  for (let i = 0; i < idx; i++) if (content.charCodeAt(i) === 10) line++;
  return line;
}

const FRONTMATTER_RE = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;

function frontmatterEndOf(content: string): number {
  const m = FRONTMATTER_RE.exec(content);
  return m ? m[0].length : -1;
}

export function renderTemplate(content: string, filePath: string): string {
  const rendered = content.replace(PLACEHOLDER_RE, (match: string, name: string, argString: string | undefined, matchIdx: number) => {
    const line = lineOf(content, matchIdx);
    if (SCAFFOLD_TIME_ALLOWLIST.has(name)) {
      if (argString !== undefined) {
        throw new Error(
          `${filePath}:${line}: scaffold-time placeholder {{${name}}} does not accept args`,
        );
      }
      return match;
    }
    const resolver = (RESOLVERS as Record<string, ResolverFn | undefined>)[name];
    if (!resolver) {
      throw new Error(`Unknown placeholder {{${name}}} at ${filePath}:${line}`);
    }
    const args = argString === undefined ? [] : argString.split(':');
    return resolver(args, { name, file: filePath, line });
  });

  const sourceName = basename(filePath);
  const marker = `<!-- AUTO-GENERATED from ${sourceName}. Edits will be overwritten. Run: npm run gen:skill-docs -->`;
  const fmEnd = frontmatterEndOf(rendered);
  if (fmEnd === -1) {
    return `${marker}\n\n${rendered}`;
  }
  return rendered.slice(0, fmEnd) + marker + '\n' + rendered.slice(fmEnd);
}

export function findTmplFiles(dir: string): string[] {
  const results: string[] = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findTmplFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.tmpl')) results.push(full);
  }
  return results;
}

function firstDiffLine(actual: string, expected: string): { line: number; actual: string | undefined; expected: string | undefined } | null {
  const a = actual.split('\n');
  const e = expected.split('\n');
  const max = Math.max(a.length, e.length);
  for (let i = 0; i < max; i++) {
    if (a[i] !== e[i]) {
      return { line: i + 1, actual: a[i], expected: e[i] };
    }
  }
  return null;
}

function main(): void {
  const args = process.argv.slice(2);
  const checkMode = args.includes('--check');
  const tmplFiles = findTmplFiles(SKILLS_DIR);

  if (tmplFiles.length === 0) {
    console.log('[gen-skill-docs] no .tmpl files found — nothing to do.');
    return;
  }

  let drift = 0;
  let errors = 0;
  let written = 0;
  for (const tmplPath of tmplFiles) {
    const relPath = relative(REPO_ROOT, tmplPath);
    const mdPath = tmplPath.replace(/\.tmpl$/, '');
    const relMd = relative(REPO_ROOT, mdPath);
    let rendered: string;
    try {
      const content = readFileSync(tmplPath, 'utf-8');
      rendered = renderTemplate(content, relPath);
    } catch (e: unknown) {
      errors++;
      console.error(`error: ${relPath}\n  ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }

    if (checkMode) {
      const current = existsSync(mdPath) ? readFileSync(mdPath, 'utf-8') : null;
      if (current === rendered) continue;
      drift++;
      console.error(`stale: ${relMd}`);
      if (current === null) {
        console.error('  (file missing — run `npm run gen:skill-docs`)');
      } else {
        const d = firstDiffLine(current, rendered);
        if (d) {
          console.error(`  first diff at line ${d.line}:`);
          console.error(`    expected: ${d.expected ?? '<EOF>'}`);
          console.error(`    actual:   ${d.actual ?? '<EOF>'}`);
        }
      }
    } else {
      writeFileSync(mdPath, rendered);
      written++;
    }
  }

  if (errors > 0) {
    console.error(`\n${errors} file(s) failed to render.`);
    process.exit(1);
  }
  if (checkMode && drift > 0) {
    console.error(`\n${drift} stale generated file(s). Fix: npm run gen:skill-docs`);
    process.exit(1);
  }
  if (!checkMode) {
    console.log(`[gen-skill-docs] regenerated ${written} file(s).`);
  }
}

const isCli =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) main();
