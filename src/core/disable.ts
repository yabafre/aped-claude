// Cadenz / cadenz disable / enable / status mechanism (strict TypeScript).

import {
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';

const SNAPSHOT_VERSION = 1;
const FLAG_LINE = 'disable-model-invocation: true';

export interface DisableConfig {
  cadenzDir: string;
}

export interface DisableSnapshot {
  disabled_at: string;
  version: number;
  originally_unflagged: string[];
}

export interface GitignoreResult {
  added: number;
  path: string | null;
  skipped: 'no-git' | 'already-present' | null;
}

interface MarkerInfo {
  mode: 'local' | 'full' | 'legacy';
  disabled_at: string | null;
}

function listSkills(cadenzDirAbs: string): string[] {
  if (!existsSync(cadenzDirAbs)) return [];
  return readdirSync(cadenzDirAbs)
    .filter((name) => name.startsWith('cadenz-') && name !== 'cadenz-skills')
    .filter((name) => {
      try {
        return statSync(join(cadenzDirAbs, name)).isDirectory();
      } catch {
        return false;
      }
    })
    .filter((name) => existsSync(join(cadenzDirAbs, name, 'SKILL.md')));
}

function splitFrontmatter(content: string): { frontmatter: string; body: string } | null {
  if (!content.startsWith('---\n')) return null;
  const end = content.indexOf('\n---', 4);
  if (end < 0) return null;
  return {
    frontmatter: content.slice(4, end),
    body: content.slice(end + 4).replace(/^\n/, ''),
  };
}

function frontmatterHasFlag(frontmatter: string): boolean {
  return frontmatter.split('\n').some((line) => line.trim() === FLAG_LINE);
}

function setFlag(content: string): { content: string; changed: boolean } {
  const parts = splitFrontmatter(content);
  if (!parts) return { content, changed: false };
  if (frontmatterHasFlag(parts.frontmatter)) return { content, changed: false };
  const newFm = parts.frontmatter + '\n' + FLAG_LINE;
  return { content: '---\n' + newFm + '\n---\n' + parts.body, changed: true };
}

function unsetFlag(content: string): { content: string; changed: boolean } {
  const parts = splitFrontmatter(content);
  if (!parts) return { content, changed: false };
  const lines = parts.frontmatter.split('\n');
  const filtered = lines.filter((line) => line.trim() !== FLAG_LINE);
  if (filtered.length === lines.length) return { content, changed: false };
  return {
    content: '---\n' + filtered.join('\n') + '\n---\n' + parts.body,
    changed: true,
  };
}

function markerPath(cadenzDirAbs: string): string {
  return join(cadenzDirAbs, '.DISABLED');
}

function snapshotPath(cadenzDirAbs: string): string {
  return join(cadenzDirAbs, '.disable-snapshot.json');
}

function configLocalPath(cadenzDirAbs: string): string {
  return join(cadenzDirAbs, 'config.local.yaml');
}

function writeConfigLocal(configLocalAbs: string, disabledAt: string): void {
  const content =
    `# Local-only override of .cadenz/config.yaml — managed by cadenz.\n` +
    `# Written at ${disabledAt} by \`cadenz disable --local\`.\n` +
    `# Removed by \`cadenz enable\`. This file is gitignored so the\n` +
    `# disable doesn't propagate to the team. Hand-edit at your own risk —\n` +
    `# the next \`disable --local\` overwrites it; \`enable\` deletes it.\n` +
    `cadenz:\n` +
    `  enabled: false\n` +
    `skill_invocation_discipline:\n` +
    `  enabled: false\n`;
  writeFileSync(configLocalAbs, content, 'utf-8');
}

function readMarker(markerAbs: string): MarkerInfo | null {
  if (!existsSync(markerAbs)) return null;
  const raw = readFileSync(markerAbs, 'utf-8');
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  let mode: 'local' | 'full' | 'legacy' | null = null;
  let disabledAt: string | null = null;
  for (const line of lines) {
    const m = line.match(/^(disabled_at|mode):\s*(.+)$/);
    if (m) {
      if (m[1] === 'mode') {
        const val = m[2];
        mode = val === 'local' || val === 'full' ? val : 'legacy';
      } else {
        disabledAt = m[2] ?? null;
      }
    } else if (!disabledAt && /^\d{4}-\d{2}-\d{2}T/.test(line)) {
      disabledAt = line;
    }
  }
  return { mode: mode ?? 'legacy', disabled_at: disabledAt };
}

function writeMarker(markerAbs: string, mode: 'local' | 'full', disabledAt: string): void {
  const content =
    `# Cadenz disable marker — managed by cadenz (do not hand-edit).\n` +
    `disabled_at: ${disabledAt}\n` +
    `mode: ${mode}\n`;
  writeFileSync(markerAbs, content, 'utf-8');
}

function appendToGitignore(cwd: string, lineOrLines: string | readonly string[]): GitignoreResult {
  const lines = Array.isArray(lineOrLines) ? [...lineOrLines] : [lineOrLines];
  const gitDir = join(cwd, '.git');
  if (!existsSync(gitDir)) {
    return { added: 0, path: null, skipped: 'no-git' };
  }

  const gitignorePath = join(cwd, '.gitignore');
  let existing = '';
  if (existsSync(gitignorePath)) {
    existing = readFileSync(gitignorePath, 'utf-8');
  }
  const presentLines = new Set(
    existing
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  );

  const toAppend = lines.filter((l) => !presentLines.has(l));
  if (toAppend.length === 0) {
    return { added: 0, path: gitignorePath, skipped: 'already-present' };
  }

  const needsLeadingNewline = Boolean(existing) && !existing.endsWith('\n');
  const header = existing ? '' : '# Project gitignore\n';
  const block =
    (needsLeadingNewline ? '\n' : '') +
    header +
    `\n# Cadenz — local-only disable artefacts (per-developer, not team-wide)\n` +
    toAppend.join('\n') +
    '\n';
  writeFileSync(gitignorePath, existing + block, 'utf-8');
  return { added: toAppend.length, path: gitignorePath, skipped: null };
}

export function disableCadenz(
  config: DisableConfig,
  cwd: string = process.cwd(),
  options: { local?: boolean } = {},
) {
  const cadenzDirAbs = join(cwd, config.cadenzDir);
  if (!existsSync(cadenzDirAbs)) {
    throw new Error(`No Cadenz installation at ${config.cadenzDir}`);
  }

  const local = options.local === true;
  const marker = readMarker(markerPath(cadenzDirAbs));
  const snapshotExists = existsSync(snapshotPath(cadenzDirAbs));

  if (marker) {
    const currentMode: 'local' | 'full' = marker.mode === 'local' ? 'local' : 'full';
    const requestedMode: 'local' | 'full' = local ? 'local' : 'full';
    if (currentMode !== requestedMode) {
      return {
        action: 'mode-conflict' as const,
        currentMode,
        requestedMode,
        total: listSkills(cadenzDirAbs).length,
      };
    }
    if (currentMode === 'full' && snapshotExists) {
      const snapshot = JSON.parse(readFileSync(snapshotPath(cadenzDirAbs), 'utf-8')) as Partial<DisableSnapshot>;
      return {
        action: 'noop' as const,
        already: true,
        mode: 'full' as const,
        newlySuppressed: 0,
        originallyFlagged: snapshot.originally_unflagged
          ? listSkills(cadenzDirAbs).length - snapshot.originally_unflagged.length
          : 0,
        total: listSkills(cadenzDirAbs).length,
      };
    }
    if (currentMode === 'local') {
      return {
        action: 'noop' as const,
        already: true,
        mode: 'local' as const,
        total: listSkills(cadenzDirAbs).length,
      };
    }
  }

  const disabledAt = new Date().toISOString();

  if (local) {
    writeMarker(markerPath(cadenzDirAbs), 'local', disabledAt);
    writeConfigLocal(configLocalPath(cadenzDirAbs), disabledAt);
    const gitignore = appendToGitignore(cwd, [
      `${config.cadenzDir}/.DISABLED`,
      `${config.cadenzDir}/config.local.yaml`,
    ]);
    return {
      action: 'disabled' as const,
      mode: 'local' as const,
      already: false,
      total: listSkills(cadenzDirAbs).length,
      gitignore,
      disabled_at: disabledAt,
    };
  }

  const skills = listSkills(cadenzDirAbs);
  const originallyUnflagged: string[] = [];
  let newlySuppressed = 0;

  for (const name of skills) {
    const skillPath = join(cadenzDirAbs, name, 'SKILL.md');
    const content = readFileSync(skillPath, 'utf-8');
    const parts = splitFrontmatter(content);
    if (!parts) continue;
    const wasFlagged = frontmatterHasFlag(parts.frontmatter);
    if (!wasFlagged) {
      originallyUnflagged.push(name);
      const result = setFlag(content);
      if (result.changed) {
        writeFileSync(skillPath, result.content, 'utf-8');
        newlySuppressed++;
      }
    }
  }

  const snapshot: DisableSnapshot = {
    disabled_at: disabledAt,
    version: SNAPSHOT_VERSION,
    originally_unflagged: originallyUnflagged,
  };
  writeFileSync(snapshotPath(cadenzDirAbs), JSON.stringify(snapshot, null, 2) + '\n', 'utf-8');
  writeMarker(markerPath(cadenzDirAbs), 'full', disabledAt);

  return {
    action: 'disabled' as const,
    mode: 'full' as const,
    already: false,
    newlySuppressed,
    originallyFlagged: skills.length - originallyUnflagged.length,
    total: skills.length,
    snapshot,
  };
}

export function enableCadenz(config: DisableConfig, cwd: string = process.cwd()) {
  const cadenzDirAbs = join(cwd, config.cadenzDir);
  if (!existsSync(cadenzDirAbs)) {
    throw new Error(`No Cadenz installation at ${config.cadenzDir}`);
  }

  const marker = markerPath(cadenzDirAbs);
  const snapPath = snapshotPath(cadenzDirAbs);
  const localCfg = configLocalPath(cadenzDirAbs);
  const skills = listSkills(cadenzDirAbs);
  const markerInfo = readMarker(marker);

  if (!markerInfo && !existsSync(snapPath) && !existsSync(localCfg)) {
    return {
      action: 'noop' as const,
      already: true,
      restored: 0,
      kept: skills.length,
      total: skills.length,
    };
  }

  const localOnlyShape =
    (markerInfo && markerInfo.mode === 'local') ||
    (!markerInfo && existsSync(localCfg) && !existsSync(snapPath));
  if (localOnlyShape) {
    if (existsSync(marker)) unlinkSync(marker);
    if (existsSync(localCfg)) unlinkSync(localCfg);
    return {
      action: 'enabled' as const,
      mode: 'local' as const,
      already: false,
      restored: 0,
      kept: skills.length,
      total: skills.length,
    };
  }

  let snapshot: Partial<DisableSnapshot> | null = null;
  if (existsSync(snapPath)) {
    try {
      snapshot = JSON.parse(readFileSync(snapPath, 'utf-8')) as Partial<DisableSnapshot>;
    } catch {
      snapshot = null;
    }
  }

  let restored = 0;
  let bestEffort = false;

  if (snapshot && Array.isArray(snapshot.originally_unflagged)) {
    for (const name of snapshot.originally_unflagged) {
      const skillPath = join(cadenzDirAbs, name, 'SKILL.md');
      if (!existsSync(skillPath)) continue;
      const content = readFileSync(skillPath, 'utf-8');
      const result = unsetFlag(content);
      if (result.changed) {
        writeFileSync(skillPath, result.content, 'utf-8');
        restored++;
      }
    }
  } else {
    bestEffort = true;
    for (const name of skills) {
      const skillPath = join(cadenzDirAbs, name, 'SKILL.md');
      const content = readFileSync(skillPath, 'utf-8');
      const result = unsetFlag(content);
      if (result.changed) {
        writeFileSync(skillPath, result.content, 'utf-8');
        restored++;
      }
    }
  }

  if (existsSync(marker)) unlinkSync(marker);
  if (existsSync(snapPath)) unlinkSync(snapPath);
  if (existsSync(localCfg)) unlinkSync(localCfg);

  return {
    action: 'enabled' as const,
    mode: 'full' as const,
    already: false,
    restored,
    kept: skills.length - restored,
    total: skills.length,
    bestEffort,
  };
}

export function statusCadenz(config: DisableConfig, cwd: string = process.cwd()) {
  const cadenzDirAbs = join(cwd, config.cadenzDir);
  if (!existsSync(cadenzDirAbs)) {
    return { state: 'no-install' as const, total: 0 };
  }

  const skills = listSkills(cadenzDirAbs);
  const marker = markerPath(cadenzDirAbs);
  const snapPath = snapshotPath(cadenzDirAbs);

  const markerInfo = readMarker(marker);
  const snapshotExists = existsSync(snapPath);
  const localCfgExists = existsSync(configLocalPath(cadenzDirAbs));

  if (!markerInfo && !snapshotExists && !localCfgExists) {
    return { state: 'enabled' as const, total: skills.length };
  }

  if (
    (markerInfo && markerInfo.mode === 'local') ||
    (!markerInfo && localCfgExists && !snapshotExists)
  ) {
    return {
      state: 'disabled-local' as const,
      total: skills.length,
      lastToggle: markerInfo?.disabled_at ?? null,
    };
  }

  let snapshot: Partial<DisableSnapshot> | null = null;
  if (snapshotExists) {
    try {
      snapshot = JSON.parse(readFileSync(snapPath, 'utf-8')) as Partial<DisableSnapshot>;
    } catch {
      snapshot = null;
    }
  }

  if (markerInfo && !snapshot) {
    return {
      state: 'disabled-stale' as const,
      total: skills.length,
      lastToggle: markerInfo.disabled_at,
    };
  }

  return {
    state: 'disabled' as const,
    total: skills.length,
    lastToggle: snapshot?.disabled_at ?? markerInfo?.disabled_at ?? null,
    newlySuppressed: snapshot?.originally_unflagged?.length ?? 0,
    originallyFlagged: skills.length - (snapshot?.originally_unflagged?.length ?? 0),
  };
}
