#!/usr/bin/env node
// JIT Skill Compiler with Dead-Branch Elimination & 5-Layer Override Resolution.
// Compiles a skill template against resolved `.cadenz/custom/*.toml` overrides and
// runtime flags (`--set route=oneshot`, `--set review=quick`) into an immutable
// content-addressed snapshot under `<cadenzDir>/render/<skill>/<hash>/`.
// Dead branches (e.g. `{{#if route == "oneshot"}} ... {{/if}}`) are stripped cleanly
// so zero dead tokens enter the agent context window.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveCustomization } from './custom-config.js';
import type { SkillCustomize } from './schemas.js';

export interface RenderSkillOptions {
  projectRoot: string;
  cadenzDir?: string;
  skillName: string;
  templateContent: string;
  vars?: Record<string, string>;
  includeGitStatus?: boolean;
  writeSnapshot?: boolean;
}

export interface RenderSkillResult {
  skill: string;
  hash: string;
  rendered: string;
  snapshotPath?: string;
  layersLoaded: string[];
  warnings: string[];
}

function evaluateCondition(expr: string, vars: Record<string, string>): boolean {
  const eq = expr.match(/^([a-zA-Z0-9_.-]+)\s*==\s*["']([^"']*)["']$/);
  if (eq) return (vars[eq[1]!] ?? '') === eq[2]!;
  const neq = expr.match(/^([a-zA-Z0-9_.-]+)\s*!=\s*["']([^"']*)["']$/);
  if (neq) return (vars[neq[1]!] ?? '') !== neq[2]!;
  return Boolean(vars[expr.trim()]);
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  // 1. Dead-branch elimination for {{#if cond}}...{{else}}...{{/if}}
  let out = template.replace(
    /\{\{#if\s+([^}]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
    (_, cond: string, truthy: string, falsy: string | undefined) => {
      return evaluateCondition(cond.trim(), vars) ? truthy : (falsy ?? '');
    },
  );

  // 2. Variable interpolation {{var}}
  out = out.replace(/\{\{([a-zA-Z0-9_.-]+)\}\}/g, (full, key: string) => {
    return key in vars ? vars[key]! : full;
  });

  // 3. Collapse triple+ blank lines left behind by eliminated branches
  return out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function buildCustomizationInjection(resolved: SkillCustomize): string {
  const blocks: string[] = [];
  if (resolved.persistent_facts && resolved.persistent_facts.length > 0) {
    blocks.push(
      '## Project Persistent Facts (from .cadenz/custom)\n' +
        resolved.persistent_facts.map((f) => `- ${f}`).join('\n'),
    );
  }
  if (resolved.principles && resolved.principles.length > 0) {
    blocks.push(
      '## Custom Principles\n' + resolved.principles.map((p) => `- ${p}`).join('\n'),
    );
  }
  if (resolved.activation_steps_prepend && resolved.activation_steps_prepend.length > 0) {
    blocks.push(
      '## Pre-Activation Steps\n' +
        resolved.activation_steps_prepend.map((s, i) => `${i + 1}. ${s}`).join('\n'),
    );
  }
  if (resolved.activation_steps_append && resolved.activation_steps_append.length > 0) {
    blocks.push(
      '## Post-Activation Steps\n' +
        resolved.activation_steps_append.map((s, i) => `${i + 1}. ${s}`).join('\n'),
    );
  }
  if (resolved.on_complete && resolved.on_complete.length > 0) {
    blocks.push(
      '## On Complete Hooks\n' + resolved.on_complete.map((c) => `- ${c}`).join('\n'),
    );
  }
  return blocks.join('\n\n');
}

function captureGitSnapshot(projectRoot: string): string {
  const branch = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: projectRoot,
    encoding: 'utf-8',
  });
  const status = spawnSync('git', ['status', '--short'], {
    cwd: projectRoot,
    encoding: 'utf-8',
  });
  if (branch.status !== 0) return '';
  const dirty = status.stdout.trim();
  return [
    '## Live Git Snapshot (pre-computed)',
    `- Branch: \`${branch.stdout.trim()}\``,
    `- Working tree: ${dirty ? `\n\`\`\`\n${dirty.slice(0, 1200)}\n\`\`\`` : 'clean'}`,
  ].join('\n');
}

export function renderSkill(opts: RenderSkillOptions): RenderSkillResult {
  const cadenzDir = opts.cadenzDir ?? '.cadenz';
  const custom = resolveCustomization({
    projectRoot: opts.projectRoot,
    cadenzDir,
    skillName: opts.skillName,
  });

  const vars: Record<string, string> = {
    route: custom.resolved.route_default ?? 'auto',
    review: custom.resolved.review_depth ?? 'standard',
    tone: custom.resolved.tone ?? 'concise',
    ...(opts.vars ?? {}),
  };

  let rendered = renderTemplate(opts.templateContent, vars);
  const injection = buildCustomizationInjection(custom.resolved);
  if (injection) {
    rendered = `${rendered.trimEnd()}\n\n${injection}\n`;
  }
  if (opts.includeGitStatus) {
    const snap = captureGitSnapshot(opts.projectRoot);
    if (snap) rendered = `${rendered.trimEnd()}\n\n${snap}\n`;
  }

  const hash = createHash('sha256').update(rendered).digest('hex').slice(0, 12);
  let snapshotPath: string | undefined;

  if (opts.writeSnapshot) {
    const outDir = join(opts.projectRoot, cadenzDir, 'render', opts.skillName, hash);
    mkdirSync(outDir, { recursive: true });
    snapshotPath = join(outDir, 'SKILL.rendered.md');
    if (!existsSync(snapshotPath)) {
      writeFileSync(snapshotPath, rendered, 'utf-8');
    }
  }

  return {
    skill: opts.skillName,
    hash,
    rendered,
    snapshotPath,
    layersLoaded: custom.layersLoaded,
    warnings: custom.warnings,
  };
}
