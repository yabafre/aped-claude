#!/usr/bin/env node
// 5-layer deterministic customization resolver for Cadenz v7 (.cadenz/custom/*.toml).
// Precedence:
//   1. <skill>/customize.toml         (shipped defaults)
//   2. .cadenz/custom/rules.toml        (committed team cross-skill glob rules)
//   3. .cadenz/custom/<skill>.toml      (committed team per-skill override)
//   4. .cadenz/custom/rules.user.toml   (gitignored personal cross-skill glob rules)
//   5. .cadenz/custom/<skill>.user.toml (gitignored personal per-skill override)
//
// Automatically falls back read-only to the main checkout's gitignored *.user.toml
// when executed inside a linked git worktree.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseToml, type TomlDocument } from './toml.js';
import {
  RulesTomlSchema,
  SkillCustomizeSchema,
  type CrossSkillRule,
  type SkillCustomize,
} from './schemas.js';

export interface ResolveCustomizationOptions {
  projectRoot: string;
  cadenzDir?: string;
  skillName: string;
  defaults?: SkillCustomize;
  defaultsPath?: string;
  strict?: boolean;
}

export interface ResolveCustomizationResult {
  skill: string;
  resolved: SkillCustomize;
  layersLoaded: string[];
  warnings: string[];
}

export function matchGlob(pattern: string, value: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`).test(value);
}

// Resolve main git checkout root when inside a linked git worktree so gitignored
// *.user.toml files work seamlessly across parallel worktrees.
export function resolveMainCheckoutRoot(projectRoot: string): string | null {
  const res = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: projectRoot,
    encoding: 'utf-8',
  });
  if (res.status !== 0) return null;
  const commonDir = resolve(projectRoot, res.stdout.trim());
  const mainRoot = dirname(commonDir);
  if (resolve(mainRoot) === resolve(projectRoot)) return null;
  return mainRoot;
}

function readTomlIfExists(filePath: string): TomlDocument | null {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, 'utf-8');
  return parseToml(raw);
}

function resolveUserFilePath(
  projectRoot: string,
  cadenzDir: string,
  fileName: string,
  mainRoot: string | null,
): string | null {
  const local = join(projectRoot, cadenzDir, 'custom', fileName);
  if (existsSync(local)) return local;
  if (mainRoot) {
    const fallback = join(mainRoot, cadenzDir, 'custom', fileName);
    if (existsSync(fallback)) return fallback;
  }
  return null;
}

function appendUnique(base: string[] | undefined, extra: string[] | undefined): string[] | undefined {
  if (!extra || extra.length === 0) return base;
  const merged = [...(base ?? [])];
  for (const item of extra) {
    if (!merged.includes(item)) merged.push(item);
  }
  return merged;
}

function mergeKeyedLenses(
  base: SkillCustomize['lenses'],
  override: SkillCustomize['lenses'],
): SkillCustomize['lenses'] {
  if (!override || override.length === 0) return base;
  const out = [...(base ?? [])];
  for (const item of override) {
    const idx = out.findIndex((existing) => existing.id === item.id);
    // Empty instruction disables a shipped lens (BMAD v7 convention).
    if (item.instruction === '' || item.enabled === false) {
      if (idx !== -1) out.splice(idx, 1);
      continue;
    }
    if (idx !== -1) {
      out[idx] = { ...out[idx]!, ...item };
    } else {
      out.push(item);
    }
  }
  return out;
}

export function mergeLayer(base: SkillCustomize, layer: Partial<SkillCustomize>): SkillCustomize {
  const next: SkillCustomize = { ...base };

  // Scalars: replace
  if (layer.persona !== undefined) next.persona = layer.persona;
  if (layer.tone !== undefined) next.tone = layer.tone;
  if (layer.route_default !== undefined) next.route_default = layer.route_default;
  if (layer.review_depth !== undefined) next.review_depth = layer.review_depth;
  if (layer.max_review_loops !== undefined) next.max_review_loops = layer.max_review_loops;
  if (layer.context_warn_pct !== undefined) next.context_warn_pct = layer.context_warn_pct;

  // Plain arrays: append in precedence order
  const facts = appendUnique(next.persistent_facts, layer.persistent_facts);
  if (facts) next.persistent_facts = facts;

  const principles = appendUnique(next.principles, layer.principles);
  if (principles) next.principles = principles;

  const prepend = appendUnique(next.activation_steps_prepend, layer.activation_steps_prepend);
  if (prepend) next.activation_steps_prepend = prepend;

  const append = appendUnique(next.activation_steps_append, layer.activation_steps_append);
  if (append) next.activation_steps_append = append;

  const onComplete = appendUnique(next.on_complete, layer.on_complete);
  if (onComplete) next.on_complete = onComplete;

  // Keyed table arrays: replace matching id / append new / remove disabled
  const lenses = mergeKeyedLenses(next.lenses, layer.lenses);
  if (lenses) next.lenses = lenses;

  // Extra tables: shallow/deep merge
  if (layer.extra) {
    next.extra = { ...(next.extra ?? {}), ...layer.extra };
  }

  return next;
}

function applyCrossSkillRules(
  current: SkillCustomize,
  rawDoc: TomlDocument,
  skillName: string,
  sourcePath: string,
  warnings: string[],
): SkillCustomize {
  const parsed = RulesTomlSchema.safeParse(rawDoc);
  if (!parsed.success) {
    warnings.push(`Invalid cross-skill rules in ${sourcePath}: ${parsed.error.message}`);
    return current;
  }
  let acc = current;
  for (const rule of parsed.data.rules) {
    if (!matchGlob(rule.match, skillName)) continue;
    const { match: _match, ...fields }: CrossSkillRule = rule;
    acc = mergeLayer(acc, fields);
  }
  return acc;
}

export function resolveCustomization(opts: ResolveCustomizationOptions): ResolveCustomizationResult {
  const cadenzDir = opts.cadenzDir ?? '.cadenz';
  const strict = opts.strict ?? true;
  const layersLoaded: string[] = [];
  const warnings: string[] = [];
  const mainRoot = resolveMainCheckoutRoot(opts.projectRoot);

  // Layer 1: shipped defaults
  let resolved: SkillCustomize = opts.defaults ? SkillCustomizeSchema.parse(opts.defaults) : {};
  if (opts.defaultsPath) {
    const raw = readTomlIfExists(opts.defaultsPath);
    if (raw) {
      resolved = mergeLayer(resolved, SkillCustomizeSchema.parse(raw));
      layersLoaded.push(opts.defaultsPath);
    }
  }

  // Layer 2: committed team cross-skill rules
  const teamRulesPath = join(opts.projectRoot, cadenzDir, 'custom', 'rules.toml');
  const teamRulesDoc = readTomlIfExists(teamRulesPath);
  if (teamRulesDoc) {
    resolved = applyCrossSkillRules(resolved, teamRulesDoc, opts.skillName, teamRulesPath, warnings);
    layersLoaded.push(teamRulesPath);
  }

  // Layer 3: committed team per-skill override
  const teamSkillPath = join(opts.projectRoot, cadenzDir, 'custom', `${opts.skillName}.toml`);
  const teamSkillDoc = readTomlIfExists(teamSkillPath);
  if (teamSkillDoc) {
    const parsed = SkillCustomizeSchema.safeParse(teamSkillDoc);
    if (!parsed.success) {
      if (strict) {
        throw new Error(`Invalid override in ${teamSkillPath}: ${parsed.error.message}`);
      }
      warnings.push(`Invalid override in ${teamSkillPath}: ${parsed.error.message}`);
    } else {
      resolved = mergeLayer(resolved, parsed.data);
      layersLoaded.push(teamSkillPath);
    }
  }

  // Layer 4: personal cross-skill rules (worktree-aware)
  const userRulesPath = resolveUserFilePath(opts.projectRoot, cadenzDir, 'rules.user.toml', mainRoot);
  if (userRulesPath) {
    const userRulesDoc = readTomlIfExists(userRulesPath);
    if (userRulesDoc) {
      resolved = applyCrossSkillRules(resolved, userRulesDoc, opts.skillName, userRulesPath, warnings);
      layersLoaded.push(userRulesPath);
    }
  }

  // Layer 5: personal per-skill override (worktree-aware)
  const userSkillPath = resolveUserFilePath(opts.projectRoot, cadenzDir, `${opts.skillName}.user.toml`, mainRoot);
  if (userSkillPath) {
    const userSkillDoc = readTomlIfExists(userSkillPath);
    if (userSkillDoc) {
      const parsed = SkillCustomizeSchema.safeParse(userSkillDoc);
      if (!parsed.success) {
        if (strict) {
          throw new Error(`Invalid override in ${userSkillPath}: ${parsed.error.message}`);
        }
        warnings.push(`Invalid override in ${userSkillPath}: ${parsed.error.message}`);
      } else {
        resolved = mergeLayer(resolved, parsed.data);
        layersLoaded.push(userSkillPath);
      }
    }
  }

  return {
    skill: opts.skillName,
    resolved,
    layersLoaded,
    warnings,
  };
}
