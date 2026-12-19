// Cross-tool skill symlink targets. Each Cadenz skill lives canonically under
// .cadenz/cadenz-*/ and gets linked into tool-specific discovery paths so every
// tool (Claude Code, OpenCode, Codex, agents.md readers) can reach the same
// file:
//
//   .claude/skills/cadenz-*      → ../../.cadenz/cadenz-*   (Claude Code)
//   .opencode/skills/cadenz-*    → ../../.cadenz/cadenz-*   (OpenCode)
//   .agents/skills/cadenz-*      → ../../.cadenz/cadenz-*   (Codex CLI + agents.md)
//
// Codex reads project skills from .agents/skills/<name>/SKILL.md — NOT from
// .codex/skills/ (authority: the OpenAI migrate-to-codex converter, whose
// CODEX_SKILLS_ROOT is .agents/skills/). So BOTH the `.codex` and `.agents`
// markers map to the `.agents/skills` target. `.codex/` itself holds Codex
// *config* (config.toml / hooks.json / AGENTS.md) — written by
// src/codex-manager.js, not here. Pre-6.14.0 Cadenz wrongly symlinked skills
// into .codex/skills/, where Codex never looked; that path now lives only in
// TARGET_CATALOG (cleanup-only) so `--fresh` / `cadenz symlink` tidy the
// orphan links.
//
// Claude Code reaches Cadenz skills via .claude/skills/cadenz-*/SKILL.md — the
// 3.x slash-command stubs (.claude/commands/cadenz-*.md) were retired in
// 4.0.0. The 3.7.5 duplicate-registration concern is gone with them.
//
// TARGET_CATALOG is the historical superset used by `--fresh` and the
// `symlink` subcommand for cleanup, so legacy installs whose symlinks
// pointed elsewhere get tidied up on the next run.
//
// By default we auto-detect which of the non-Claude tools are actually
// present in the project (by the existence of their top-level directory)
// and only create symlinks for those. A fresh single-tool Claude Code
// project therefore gets zero skill symlinks — zero duplication.
//
// Skipped on Windows (needs developer mode + core.symlinks=true; out of
// scope for this scaffolder).
import { platform } from 'node:os';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { skills } from './skills.js';
import type { SymlinkTemplateEntry, TemplateConfig } from './resolve-root.js';

// The set we auto-detect against. Every entry is an object so we can
// expand later with auxiliary-path hints without breaking config shape.
// `.claude/skills` returned to active duty in 4.0.0 once the legacy
// `.claude/commands/cadenz-*.md` stubs were retired — without those stubs
// there is no risk of double-registration, so Claude Code now reads Cadenz
// skills through the standard `.claude/skills/<name>/SKILL.md` discovery.
// The scaffold runner ensures `.claude/` exists before the symlink pass
// so a fresh project still gets links on first install.
const AUTO_DETECT_TARGETS = [
  { marker: '.claude',   skillsPath: '.claude/skills'   },
  { marker: '.opencode', skillsPath: '.opencode/skills' },
  { marker: '.agents',   skillsPath: '.agents/skills'   },
  // A `.codex/` marker means Codex is in use; its skills live in .agents/skills/
  // (Codex never reads .codex/skills/). Maps to the same target as `.agents`;
  // resolveTargets() dedupes when both markers are present.
  { marker: '.codex',    skillsPath: '.agents/skills'   },
];

// All skill-symlink locations Cadenz has ever written to. Used by cleanup
// paths (`--fresh`, the `symlink` subcommand) so that leftover symlinks
// from older Cadenz versions get tidied up automatically. Never used
// directly for writes.
export const TARGET_CATALOG = [
  '.claude/skills',
  '.opencode/skills',
  '.agents/skills',
  '.codex/skills',
];

// Back-compat export. Tests and external callers may still import this —
// we keep it as the auto-detect union so that "what would the default
// install do in a generic environment" stays answerable.
export const DEFAULT_SKILL_SYMLINK_TARGETS = [
  ...new Set(AUTO_DETECT_TARGETS.map((t) => t.skillsPath)),
];

export function symlinks(c: TemplateConfig): SymlinkTemplateEntry[] {
  return buildSkillSymlinkEntries(c);
}

export function buildSkillSymlinkEntries(c: TemplateConfig): SymlinkTemplateEntry[] {
  if (c.skillSymlinks === false) return [];
  const useCopy = c.copySkills === true || platform() === 'win32';
  // On Windows, copy only when explicitly requested via `--copy` (or when
  // copySkills is enabled); default win32 without copySkills stays opt-in to
  // preserve existing cross-platform expectations.
  if (platform() === 'win32' && c.copySkills !== true) return [];

  const targets = resolveTargets(c);
  if (targets.length === 0) return [];

  const skillNames = deriveSkillNames(c);
  const entries: SymlinkTemplateEntry[] = [];

  for (const targetBase of targets) {
    const depth = targetBase.split('/').filter(Boolean).length;
    const upPrefix = '../'.repeat(depth);
    for (const name of skillNames) {
      entries.push({
        type: useCopy ? 'copy-dir' : 'symlink',
        path: `${targetBase}/${name}`,
        target: `${upPrefix}${c.cadenzDir}/${name}`,
        source: `${c.cadenzDir}/${name}`,
      });
    }
  }

  return entries;
}

// Explicit list (array) → trust the caller.
// `false` was handled upstream. Anything else → auto-detect based on which
// tool-specific marker directories exist in the project cwd.
function resolveTargets(c: TemplateConfig): string[] {
  if (Array.isArray(c.skillSymlinks) && c.skillSymlinks.length > 0) {
    return c.skillSymlinks as string[];
  }
  const cwd = process.cwd();
  // Dedupe: `.codex` and `.agents` both resolve to `.agents/skills`, so a
  // project carrying both markers must not get the target twice.
  return [
    ...new Set(
      AUTO_DETECT_TARGETS
        .filter((t) => existsSync(join(cwd, t.marker)))
        .map((t) => t.skillsPath),
    ),
  ];
}

export function deriveSkillNames(c: TemplateConfig): string[] {
  const cadenzDir = c.cadenzDir ?? '.cadenz';
  const pattern = new RegExp(`^${escapeRegex(cadenzDir)}/(cadenz-[a-z0-9-]+)/SKILL\\.md$`);
  return skills(c)
    .map((t) => {
      const m = t.path.match(pattern);
      return m ? m[1] ?? null : null;
    })
    .filter((v): v is string => Boolean(v));
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
