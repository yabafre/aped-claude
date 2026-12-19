import { existsSync, lstatSync, mkdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildSkillSymlinkEntries } from '../templates/symlinks.js';

export type SymlinkStatus = 'ok' | 'missing' | 'broken' | 'blocked';

export interface SkillSymlinkEntry {
  type?: string;
  path: string;
  target: string;
  source?: string;
}

export interface InspectedSymlink extends SkillSymlinkEntry {
  fullPath: string;
  actualTarget?: string;
  status: SymlinkStatus;
}

export interface SymlinkSummary {
  ok: number;
  missing: number;
  broken: number;
  blocked: number;
}

export interface RepairSymlinksResult {
  inspected: InspectedSymlink[];
  repaired: InspectedSymlink[];
  skipped: InspectedSymlink[];
  summary: SymlinkSummary;
}

export function inspectSkillSymlinks(
  config: Record<string, unknown>,
  cwd: string = process.cwd(),
): InspectedSymlink[] {
  const entries = buildSkillSymlinkEntries(config) as SkillSymlinkEntry[];
  return entries.map((entry): InspectedSymlink => {
    const fullPath = join(cwd, entry.path);
    try {
      const stat = lstatSync(fullPath);
      if (!stat.isSymbolicLink()) {
        return { ...entry, fullPath, status: 'blocked' };
      }
      const actualTarget = readlinkSync(fullPath);
      if (actualTarget === entry.target) {
        return { ...entry, fullPath, actualTarget, status: 'ok' };
      }
      return { ...entry, fullPath, actualTarget, status: 'broken' };
    } catch {
      return {
        ...entry,
        fullPath,
        status: existsSync(fullPath) ? 'blocked' : 'missing',
      };
    }
  });
}

export function summarizeSymlinkInspection(results: readonly InspectedSymlink[]): SymlinkSummary {
  const summary: SymlinkSummary = { ok: 0, missing: 0, broken: 0, blocked: 0 };
  for (const result of results) {
    summary[result.status] += 1;
  }
  return summary;
}

export function repairSkillSymlinks(
  config: Record<string, unknown>,
  cwd: string = process.cwd(),
): RepairSymlinksResult {
  const inspected = inspectSkillSymlinks(config, cwd);
  const repaired: InspectedSymlink[] = [];
  const skipped: InspectedSymlink[] = [];

  for (const result of inspected) {
    if (result.status === 'ok') continue;
    if (result.status === 'blocked') {
      skipped.push(result);
      continue;
    }

    mkdirSync(dirname(result.fullPath), { recursive: true });
    try {
      rmSync(result.fullPath, { force: true, recursive: true });
    } catch {
      // Ignore and let symlink creation attempt report via the remaining status.
    }
    symlinkSync(result.target, result.fullPath, 'dir');
    repaired.push(result);
  }

  return {
    inspected,
    repaired,
    skipped,
    summary: summarizeSymlinkInspection(inspected),
  };
}
