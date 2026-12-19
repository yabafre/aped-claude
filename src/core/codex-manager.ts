// Codex surface projector — single fs entry point materializing the
// conventional Codex project surface from Cadenz's already-wired Claude config.

import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  lstatSync,
  readlinkSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  isCodexTargeted,
  buildCodexConfigToml,
  buildCodexHooksJson,
  buildAgentsMd,
  rewriteCommandForCodex,
} from '../templates/codex.js';
import { repairSkillSymlinks } from './symlink-manager.js';

export interface ProjectedMcpServer {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

export interface CodexProjectionResult {
  skipped?: 'no-codex-marker';
  written?: string[];
  mcpServers?: string[];
  hooksEnabled?: boolean;
  agentsAction?: string;
  symlinks?: {
    repaired: number;
    skipped: number;
  };
}

function readJsonSafe(filePath: string): Record<string, unknown> | null {
  if (!existsSync(filePath)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function collectCadenzMcpServers(
  config: Record<string, unknown>,
  cwd: string,
): Record<string, ProjectedMcpServer> {
  const fromMcpJson =
    (readJsonSafe(join(cwd, '.mcp.json'))?.mcpServers as Record<string, unknown> | undefined) ?? {};
  const fromSettings =
    (readJsonSafe(join(cwd, '.claude/settings.local.json'))?.mcpServers as Record<string, unknown> | undefined) ?? {};
  const union: Record<string, unknown> = { ...fromMcpJson, ...fromSettings };

  const cadenzDir = String(config.cadenzDir ?? '.cadenz');
  const cadenzMarker = `${cadenzDir}/mcp/`;
  const out: Record<string, ProjectedMcpServer> = {};

  for (const [name, raw] of Object.entries(union)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const args = Array.isArray(entry.args) ? entry.args : [];
    const isCadenz = name.startsWith('cadenz-') || args.some((a) => String(a).includes(cadenzMarker));
    if (!isCadenz) continue;
    const projected: ProjectedMcpServer = {
      command: rewriteCommandForCodex(String(entry.command ?? '')),
    };
    if (args.length) projected.args = args.map((a) => rewriteCommandForCodex(String(a)));
    if (entry.env && typeof entry.env === 'object') {
      projected.env = { ...(entry.env as Record<string, string>) };
    }
    out[name] = projected;
  }
  return out;
}

function readHooks(cwd: string): Record<string, unknown> {
  const settings = readJsonSafe(join(cwd, '.claude/settings.local.json'));
  return settings?.hooks && typeof settings.hooks === 'object'
    ? (settings.hooks as Record<string, unknown>)
    : {};
}

const CADENZ_MARKER = '<!-- CADENZ:START -->';

function classifyAgentsMd(agentsPath: string): 'absent' | 'symlink' | 'cadenz-generated' | 'user' {
  let stat;
  try {
    stat = lstatSync(agentsPath);
  } catch {
    return 'absent';
  }
  if (stat.isSymbolicLink()) return 'symlink';
  try {
    return readFileSync(agentsPath, 'utf-8').includes(CADENZ_MARKER) ? 'cadenz-generated' : 'user';
  } catch {
    return 'user';
  }
}

function ensureAgentsMd(config: Record<string, unknown>, cwd: string): string {
  const agentsPath = join(cwd, 'AGENTS.md');
  const claudePath = join(cwd, 'CLAUDE.md');
  const kind = classifyAgentsMd(agentsPath);
  const claudeExists = existsSync(claudePath) && !lstatSync(claudePath).isSymbolicLink();

  if (claudeExists) {
    if (kind === 'user') return 'kept-user';
    if (kind === 'symlink' && readlinkSync(agentsPath) === 'CLAUDE.md') return 'kept-symlink';
    try {
      rmSync(agentsPath, { force: true });
    } catch {
      /* ok */
    }
    symlinkSync('CLAUDE.md', agentsPath);
    return 'symlinked';
  }

  if (kind === 'user' || kind === 'symlink') return `kept-${kind}`;
  writeFileSync(agentsPath, buildAgentsMd(config), 'utf-8');
  return kind === 'cadenz-generated' ? 'refreshed' : 'written';
}

export function projectCodexSurface(
  config: Record<string, unknown>,
  cwd: string = process.cwd(),
): CodexProjectionResult {
  if (!isCodexTargeted(cwd)) return { skipped: 'no-codex-marker' };

  const written: string[] = [];
  const symlinkResult = repairSkillSymlinks(config, cwd);

  const mcpServers = collectCadenzMcpServers(config, cwd);
  const hooksJson = buildCodexHooksJson(readHooks(cwd));
  const hooksEnabled = hooksJson !== null;

  const codexDir = join(cwd, '.codex');
  mkdirSync(codexDir, { recursive: true });

  const configPath = join(codexDir, 'config.toml');
  const existingToml = existsSync(configPath) ? readFileSync(configPath, 'utf-8') : '';
  writeFileSync(
    configPath,
    buildCodexConfigToml({ mcpServers, hooksEnabled }, { existingToml }),
    'utf-8',
  );
  written.push('.codex/config.toml');

  if (hooksJson) {
    writeFileSync(join(codexDir, 'hooks.json'), hooksJson, 'utf-8');
    written.push('.codex/hooks.json');
  }

  const agentsAction = ensureAgentsMd(config, cwd);
  if (agentsAction === 'written' || agentsAction === 'refreshed' || agentsAction === 'symlinked') {
    written.push('AGENTS.md');
  }

  return {
    written,
    mcpServers: Object.keys(mcpServers),
    hooksEnabled,
    agentsAction,
    symlinks: {
      repaired: symlinkResult.repaired.length,
      skipped: symlinkResult.skipped.length,
    },
  };
}
