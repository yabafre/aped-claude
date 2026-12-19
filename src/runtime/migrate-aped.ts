// Deterministic APED -> Cadenz project migrator (v7.6.2).
//
// Replaces legacy APED identifiers across a project using strict word/identifier
// boundaries so English words like `escaped`, `shaped`, `taped`, `scraped`,
// `wrapped`, `mapped`, `reaped`, and `leaped` are NEVER touched.
// Automatically excludes `.git/`, `node_modules/`, `dist/`, `sync-logs/`,
// `ux-preview/`, `.cadenz-backups/`, and binary files.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { cleanLegacyStateYaml, migrateYamlToJsonl, type CleanStateYamlReport, type MigrationReport } from './state.js';

export interface FileMigrationMatch {
  file: string;
  replacements: number;
}

export interface ApedMigrationReport {
  ok: boolean;
  dryRun: boolean;
  filesScanned: number;
  filesUpdated: number;
  totalReplacements: number;
  files: FileMigrationMatch[];
  stateCleaned?: CleanStateYamlReport;
  jsonlMigrated?: MigrationReport;
}

const DEFAULT_EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.next',
  'coverage',
  'sync-logs',
  'ux-preview',
  '.cadenz-backups',
  '.aped-backups',
]);

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.mdx',
  '.yaml',
  '.yml',
  '.toml',
  '.json',
  '.jsonl',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.sh',
  '.bash',
  '.zsh',
  '.txt',
  '.env',
  '.example',
  '.gitignore',
  '.gitattributes',
]);

// Ordered from most-specific prefix/dot patterns to standalone words.
// Every pattern enforces strict non-alphanumeric boundaries so words like
// `escaped`, `shaped`, `taped`, `scraped`, `mapped`, `wrapped`, `reaped`
// can NEVER match.
const REPLACEMENT_RULES: Array<[RegExp, string]> = [
  [/(?<![a-zA-Z0-9])\.aped(?![a-zA-Z0-9])/g, '.cadenz'],
  [/(?<![a-zA-Z0-9])APED_/g, 'CADENZ_'],
  [/(?<![a-zA-Z0-9])aped_/g, 'cadenz_'],
  [/(?<![a-zA-Z0-9])APED-/g, 'CADENZ-'],
  [/(?<![a-zA-Z0-9])aped-/g, 'cadenz-'],
  [/(?<![a-zA-Z0-9])APED(?![a-zA-Z0-9])/g, 'CADENZ'],
  [/(?<![a-zA-Z0-9])Aped(?![a-zA-Z0-9])/g, 'Cadenz'],
  [/(?<![a-zA-Z0-9])aped(?![a-zA-Z0-9])/g, 'cadenz'],
];

export function replaceApedIdentifiers(content: string): { content: string; replacements: number } {
  let out = content;
  let total = 0;
  for (const [re, replacement] of REPLACEMENT_RULES) {
    re.lastIndex = 0;
    out = out.replace(re, () => {
      total++;
      return replacement;
    });
  }
  return { content: out, replacements: total };
}

function isEligibleTextFile(fileName: string): boolean {
  if (fileName === '.gitignore' || fileName === '.gitattributes' || fileName === 'CLAUDE.md' || fileName === 'AGENTS.md') {
    return true;
  }
  const ext = extname(fileName).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

export function migrateApedProject(opts: {
  projectRoot: string;
  outputDir?: string;
  apply?: boolean;
  cleanState?: boolean;
  migrateJsonl?: boolean;
  excludeDirs?: string[];
}): ApedMigrationReport {
  const dryRun = opts.apply !== true;
  const outputDir = opts.outputDir ?? 'docs/cadenz';
  const excluded = new Set<string>([...DEFAULT_EXCLUDED_DIRS, ...(opts.excludeDirs ?? [])]);

  let filesScanned = 0;
  let totalReplacements = 0;
  const files: FileMigrationMatch[] = [];

  function walk(dir: string): void {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (excluded.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile() || !isEligibleTextFile(entry.name)) continue;
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      // Skip oversized files (> 2MB) to avoid touching bundles/dumps
      if (st.size > 2 * 1024 * 1024) continue;
      filesScanned++;
      let raw: string;
      try {
        raw = readFileSync(full, 'utf-8');
      } catch {
        continue;
      }
      if (raw.includes('\u0000')) continue; // binary safety guard
      const { content: next, replacements } = replaceApedIdentifiers(raw);
      if (replacements > 0) {
        const rel = relative(opts.projectRoot, full).replace(/\\/g, '/');
        files.push({ file: rel, replacements });
        totalReplacements += replacements;
        if (!dryRun) {
          writeFileSync(full, next, 'utf-8');
        }
      }
    }
  }

  walk(opts.projectRoot);
  files.sort((a, b) => a.file.localeCompare(b.file));

  const stateYamlPath = join(opts.projectRoot, outputDir, 'state.yaml');
  const eventsDir = join(opts.projectRoot, outputDir, 'events');

  const stateCleaned =
    opts.cleanState && existsSync(stateYamlPath)
      ? cleanLegacyStateYaml(stateYamlPath, { dryRun })
      : undefined;

  const jsonlMigrated =
    opts.migrateJsonl && !dryRun && existsSync(stateYamlPath)
      ? migrateYamlToJsonl(stateYamlPath, eventsDir)
      : undefined;

  return {
    ok: true,
    dryRun,
    filesScanned,
    filesUpdated: files.length,
    totalReplacements,
    files,
    ...(stateCleaned ? { stateCleaned } : {}),
    ...(jsonlMigrated ? { jsonlMigrated } : {}),
  };
}
