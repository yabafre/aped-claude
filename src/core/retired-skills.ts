// Cadenz v7.5 Skill Lifecycle Registry (`retired.toml`) parser & migration engine.
//
// Zero runtime dependencies: parses the constrained TOML schema used by
// `src/templates/skills/retired.toml` (`canonical`, `renamed`, `removed`) and
// provides non-destructive custom-override migration + retired skill pruning.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import { TEMPLATES_SRC_DIR } from '../templates/resolve-root.js';
import { TARGET_CATALOG } from '../templates/symlinks.js';

export interface RenamedSkillEntry {
  from: string;
  to: string;
  since: string;
  removeIn: string;
  reason: string;
}

export interface RetiredRegistry {
  schemaVersion: number;
  canonicalSince: string;
  compatRemovalTarget: string;
  canonical: string[];
  renamed: RenamedSkillEntry[];
  removed: string[];
}

export interface CustomOverrideMigration {
  fromSkill: string;
  toSkill: string;
  fromPath: string;
  toPath: string;
  status: 'migrated' | 'would-migrate' | 'conflict-skipped';
}

export interface PruneRetiredResult {
  dryRun: boolean;
  migratedOverrides: CustomOverrideMigration[];
  removedSkillDirs: string[];
  removedSymlinks: string[];
}

const DEFAULT_RETIRED_TOML_PATH = join(TEMPLATES_SRC_DIR, 'skills', 'retired.toml');

let cachedRegistry: RetiredRegistry | null = null;

function extractStringArray(raw: string, key: string): string[] {
  const re = new RegExp(`^${key}\\s*=\\s*\\[([\\s\\S]*?)^\\]`, 'm');
  const m = raw.match(re);
  if (!m || !m[1]) return [];
  const items: string[] = [];
  for (const line of m[1].split('\n')) {
    const clean = line.replace(/#.*$/, '').trim();
    if (!clean) continue;
    const strMatch = clean.match(/^"([^"]+)"\s*,?$/);
    if (strMatch && strMatch[1]) items.push(strMatch[1]);
  }
  return items;
}

function extractRenamedEntries(raw: string): RenamedSkillEntry[] {
  const re = /^renamed\s*=\s*\[([\s\S]*?)^\]/m;
  const m = raw.match(re);
  if (!m || !m[1]) return [];
  const entries: RenamedSkillEntry[] = [];
  for (const line of m[1].split('\n')) {
    const clean = line.replace(/#.*$/, '').trim();
    if (!clean.startsWith('{')) continue;
    const from = clean.match(/from\s*=\s*"([^"]+)"/)?.[1];
    const to = clean.match(/to\s*=\s*"([^"]+)"/)?.[1];
    if (!from || !to) continue;
    const since = clean.match(/since\s*=\s*"([^"]+)"/)?.[1] ?? '7.5.0';
    const removeIn = clean.match(/remove_in\s*=\s*"([^"]+)"/)?.[1] ?? '8.0.0';
    const reason = clean.match(/reason\s*=\s*"([^"]+)"/)?.[1] ?? '';
    entries.push({ from, to, since, removeIn, reason });
  }
  return entries;
}

export function parseRetiredToml(raw: string): RetiredRegistry {
  const schemaVersion = Number(raw.match(/^schema_version\s*=\s*(\d+)/m)?.[1] ?? 1);
  const canonicalSince = raw.match(/^canonical_since\s*=\s*"([^"]+)"/m)?.[1] ?? '7.5.0';
  const compatRemovalTarget = raw.match(/^compat_removal_target\s*=\s*"([^"]+)"/m)?.[1] ?? '8.0.0';
  return {
    schemaVersion,
    canonicalSince,
    compatRemovalTarget,
    canonical: extractStringArray(raw, 'canonical'),
    renamed: extractRenamedEntries(raw),
    removed: extractStringArray(raw, 'removed'),
  };
}

export function loadRetiredRegistry(tomlPath?: string): RetiredRegistry {
  if (!tomlPath && cachedRegistry) return cachedRegistry;
  const resolved = tomlPath ?? DEFAULT_RETIRED_TOML_PATH;
  const raw = readFileSync(resolved, 'utf-8');
  const parsed = parseRetiredToml(raw);
  if (!tomlPath) cachedRegistry = parsed;
  return parsed;
}

export function isCanonicalSkill(name: string, reg: RetiredRegistry = loadRetiredRegistry()): boolean {
  return reg.canonical.includes(name);
}

export function findRetiredEntry(
  name: string,
  reg: RetiredRegistry = loadRetiredRegistry(),
): RenamedSkillEntry | undefined {
  return reg.renamed.find((r) => r.from === name);
}

export function isRetiredSkill(name: string, reg: RetiredRegistry = loadRetiredRegistry()): boolean {
  return reg.renamed.some((r) => r.from === name) || reg.removed.includes(name);
}

export function resolveCanonicalSkill(
  name: string,
  reg: RetiredRegistry = loadRetiredRegistry(),
): string | null {
  if (reg.canonical.includes(name)) return name;
  const renamed = findRetiredEntry(name, reg);
  return renamed ? renamed.to : null;
}

export function findRetiredCustomOverrides(
  cwd: string,
  cadenzDir: string,
  reg: RetiredRegistry = loadRetiredRegistry(),
): Array<{ fromSkill: string; toSkill: string; relPath: string }> {
  const customRoot = join(cwd, cadenzDir, 'custom');
  if (!existsSync(customRoot)) return [];
  const findings: Array<{ fromSkill: string; toSkill: string; relPath: string }> = [];

  for (const entry of reg.renamed) {
    const dirCandidate = join(customRoot, entry.from);
    if (existsSync(dirCandidate)) {
      findings.push({
        fromSkill: entry.from,
        toSkill: entry.to,
        relPath: `${cadenzDir}/custom/${entry.from}`,
      });
    }
    const fileCandidate = join(customRoot, `${entry.from}.toml`);
    if (existsSync(fileCandidate)) {
      findings.push({
        fromSkill: entry.from,
        toSkill: entry.to,
        relPath: `${cadenzDir}/custom/${entry.from}.toml`,
      });
    }
  }

  return findings;
}

export function migrateRetiredCustomOverrides(
  cwd: string,
  cadenzDir: string,
  reg: RetiredRegistry = loadRetiredRegistry(),
  options: { dryRun?: boolean } = {},
): CustomOverrideMigration[] {
  const dryRun = options.dryRun === true;
  const customRoot = join(cwd, cadenzDir, 'custom');
  if (!existsSync(customRoot)) return [];
  const migrations: CustomOverrideMigration[] = [];

  for (const entry of reg.renamed) {
    const pairs: Array<[string, string]> = [
      [join(customRoot, entry.from), join(customRoot, entry.to)],
      [join(customRoot, `${entry.from}.toml`), join(customRoot, `${entry.to}.toml`)],
    ];
    for (const [src, dst] of pairs) {
      if (!existsSync(src)) continue;
      const fromRel = src.slice(cwd.length + 1);
      const toRel = dst.slice(cwd.length + 1);
      if (existsSync(dst)) {
        migrations.push({
          fromSkill: entry.from,
          toSkill: entry.to,
          fromPath: fromRel,
          toPath: toRel,
          status: 'conflict-skipped',
        });
        continue;
      }
      if (!dryRun) {
        mkdirSync(customRoot, { recursive: true });
        renameSync(src, dst);
      }
      migrations.push({
        fromSkill: entry.from,
        toSkill: entry.to,
        fromPath: fromRel,
        toPath: toRel,
        status: dryRun ? 'would-migrate' : 'migrated',
      });
    }
  }

  return migrations;
}

export function pruneRetiredSkills(
  cwd: string,
  cadenzDir: string,
  reg: RetiredRegistry = loadRetiredRegistry(),
  options: { dryRun?: boolean; symlinkTargets?: string[] } = {},
): PruneRetiredResult {
  const dryRun = options.dryRun === true;
  const symlinkTargets = options.symlinkTargets ?? TARGET_CATALOG;

  const migratedOverrides = migrateRetiredCustomOverrides(cwd, cadenzDir, reg, { dryRun });
  const retiredNames = new Set<string>([
    ...reg.renamed.map((r) => r.from),
    ...reg.removed,
  ]);

  const removedSkillDirs: string[] = [];
  const removedSymlinks: string[] = [];

  for (const name of retiredNames) {
    const skillDir = join(cwd, cadenzDir, name);
    if (existsSync(skillDir)) {
      try {
        const st = statSync(skillDir);
        if (st.isDirectory()) {
          if (!dryRun) rmSync(skillDir, { recursive: true, force: true });
          removedSkillDirs.push(`${cadenzDir}/${name}`);
        }
      } catch {
        // best-effort skip unreadable path
      }
    }

    for (const targetBase of symlinkTargets) {
      const linkPath = join(cwd, targetBase, name);
      try {
        const lst = lstatSync(linkPath);
        if (lst.isSymbolicLink() || lst.isDirectory()) {
          if (!dryRun) rmSync(linkPath, { recursive: true, force: true });
          removedSymlinks.push(`${targetBase}/${name}`);
        }
      } catch {
        // absent
      }
    }
  }

  return {
    dryRun,
    migratedOverrides,
    removedSkillDirs: removedSkillDirs.sort(),
    removedSymlinks: removedSymlinks.sort(),
  };
}

export function inspectInstalledSkillMode(
  cwd: string,
  cadenzDir: string,
  reg: RetiredRegistry = loadRetiredRegistry(),
): {
  canonicalInstalled: string[];
  retiredInstalled: string[];
  retiredModelInvocable: string[];
} {
  const root = join(cwd, cadenzDir);
  if (!existsSync(root)) {
    return { canonicalInstalled: [], retiredInstalled: [], retiredModelInvocable: [] };
  }
  const canonicalInstalled: string[] = [];
  const retiredInstalled: string[] = [];
  const retiredModelInvocable: string[] = [];

  const canonicalSet = new Set(reg.canonical);
  const retiredSet = new Set([...reg.renamed.map((r) => r.from), ...reg.removed]);

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const skillMd = join(root, entry.name, 'SKILL.md');
    if (!existsSync(skillMd)) continue;
    if (canonicalSet.has(entry.name)) {
      canonicalInstalled.push(entry.name);
    } else if (retiredSet.has(entry.name)) {
      retiredInstalled.push(entry.name);
      try {
        const content = readFileSync(skillMd, 'utf-8');
        const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        const fm = fmMatch?.[1] ?? '';
        if (!/^disable-model-invocation:\s*true\s*$/m.test(fm)) {
          retiredModelInvocable.push(entry.name);
        }
      } catch {
        // ignore unreadable
      }
    }
  }

  return {
    canonicalInstalled: canonicalInstalled.sort(),
    retiredInstalled: retiredInstalled.sort(),
    retiredModelInvocable: retiredModelInvocable.sort(),
  };
}
