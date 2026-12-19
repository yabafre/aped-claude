// Resolves template asset & compiled payload directories cleanly from either
// TypeScript source (`src/templates/`) during Vitest or compiled ESM (`dist/templates/`)
// when installed via npm / `npx cadenz`.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __here = dirname(fileURLToPath(import.meta.url));

function findPackageRoot(startDir: string): string {
  let cur = startDir;
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(cur, 'package.json'))) return cur;
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return join(startDir, '..', '..');
}

export const PACKAGE_ROOT = findPackageRoot(__here);
export const TEMPLATES_SRC_DIR = join(PACKAGE_ROOT, 'src', 'templates');
export const TEMPLATES_DIST_DIR = join(PACKAGE_ROOT, 'dist', 'templates');

export interface TemplateConfig {
  cadenzDir?: string;
  outputDir?: string;
  projectName?: string;
  authorName?: string;
  communicationLang?: string;
  documentLang?: string;
  ticketSystem?: string;
  gitProvider?: string;
  cliVersion?: string;
  copy?: boolean;
  copySkills?: boolean;
  canonicalOnly?: boolean;
  skillSymlinks?: boolean | string[];
  codex?: boolean;
  [key: string]: unknown;
}

export interface FileTemplateEntry {
  path: string;
  content: string;
  executable?: boolean;
  type?: 'file';
}

export interface SymlinkTemplateEntry {
  type: 'symlink' | 'copy-dir';
  path: string;
  target: string;
  source: string;
}

export type TemplateEntry = FileTemplateEntry | SymlinkTemplateEntry;
