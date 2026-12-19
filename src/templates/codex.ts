// Codex projection — pure builders for the conventional OpenAI Codex project
// surface. Cadenz's canonical files live in .cadenz/cadenz-*/; Codex reads its skills
// from .agents/skills/ (handled in symlinks.js) and its config from .codex/.
// This module turns Cadenz's already-wired Claude config (hooks + the cadenz-state
// MCP) into the Codex equivalents, mirroring the official migrate-to-codex
// converter (the authority for this machine's Codex binary):
//
//   .codex/config.toml   personality + [mcp_servers.cadenz-*] + [features].codex_hooks
//   .codex/hooks.json     { hooks: { <Event>: [ { matcher?, hooks:[...] } ] } }
//   AGENTS.md             provider-neutral Cadenz routing/discipline block
//
// Everything here is pure (string in → string out, no fs). The fs entry point
// is src/codex-manager.js. Two deliberate deviations from the literal spec,
// both grounded in the live converter source:
//   1. commands are rewritten to cwd-relative paths — Codex exposes NO project
//      dir variable, and hook/MCP commands run with cwd = project root, so a
//      ${CLAUDE_PROJECT_DIR} prefix would survive as a broken literal.
//   2. the SessionStart matcher's Claude-only tokens (clear/compact) are mapped
//      to Codex's session events (startup/resume).

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { TemplateConfig } from './resolve-root.js';

interface ClaudeHookItem {
  type?: string;
  command?: string;
  timeout?: number | null;
}

interface ClaudeHookGroup {
  matcher?: string;
  hooks?: ClaudeHookItem[];
}

interface CodexHookItem {
  type: 'command';
  command: string;
  timeout?: number;
}

interface CodexHookGroup {
  matcher?: string;
  hooks: CodexHookItem[];
}

interface McpServerConfig {
  command?: string;
  args?: string[];
  env?: Record<string, unknown>;
}

interface TomlSection {
  name: string;
  lines: string[];
}

export function isCodexTargeted(cwd = process.cwd()): boolean {
  return existsSync(join(cwd, '.codex')) || existsSync(join(cwd, '.agents'));
}

export function rewriteCommandForCodex<T>(command: T): T {
  if (typeof command !== 'string') return command;
  return command.replace(/\$\{?CLAUDE_PROJECT_DIR\}?\//g, '') as T;
}

// ── Codex hooks.json ────────────────────────────────────────────────────────
// Mirrors migrate-to-codex/scripts/migrate/hooks.py:
//   - convertible events: PreToolUse, PostToolUse, SessionStart, UserPromptSubmit, Stop
//   - only `type: "command"` handlers convert
//   - `matcher` kept for PreToolUse / PostToolUse / SessionStart; dropped for the rest
//   - `timeout` (seconds) carried through
//   - commands rewritten cwd-relative
// Returns the JSON string for .codex/hooks.json, or null when nothing converts.
const CODEX_HOOK_EVENTS = new Set([
  'PreToolUse',
  'PostToolUse',
  'SessionStart',
  'UserPromptSubmit',
  'Stop',
]);
const CODEX_MATCHER_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'SessionStart']);

export function buildCodexHooksJson(
  claudeHooks: Record<string, unknown> | null | undefined,
): string | null {
  const hooksPayload: Record<string, CodexHookGroup[]> = {};

  for (const event of Object.keys(claudeHooks || {})) {
    if (!CODEX_HOOK_EVENTS.has(event)) continue;
    const rawGroups = claudeHooks?.[event] as ClaudeHookGroup[] | undefined;
    const groups = Array.isArray(rawGroups) ? rawGroups : [];

    for (const group of groups) {
      const handlers: CodexHookItem[] = (Array.isArray(group?.hooks) ? group.hooks : [])
        .filter((h): h is ClaudeHookItem & { command: string } => (h?.type || 'command') === 'command' && typeof h?.command === 'string')
        .map((h) => {
          const out: CodexHookItem = { type: 'command', command: rewriteCommandForCodex(h.command) };
          if (h.timeout !== undefined && h.timeout !== null) out.timeout = h.timeout;
          return out;
        });
      if (handlers.length === 0) continue;

      const mapped: CodexHookGroup = { hooks: handlers };
      if (CODEX_MATCHER_EVENTS.has(event) && typeof group?.matcher === 'string') {
        const matcher = event === 'SessionStart'
          ? rewriteSessionStartMatcher(group.matcher)
          : group.matcher;
        if (matcher) mapped.matcher = matcher;
      }

      const bucket = (hooksPayload[event] ??= []);
      bucket.push(mapped);
    }
  }

  if (Object.keys(hooksPayload).length === 0) return null;
  return `${JSON.stringify({ hooks: hooksPayload }, null, 2)}\n`;
}

function rewriteSessionStartMatcher(matcher: string): string {
  const tokens = String(matcher).split('|').map((t) => t.trim()).filter(Boolean);
  const claudeOnly = new Set(['clear', 'compact']);
  if (!tokens.some((t) => t === 'startup' || claudeOnly.has(t))) return matcher;
  const out: string[] = [];
  if (tokens.includes('startup')) out.push('startup');
  out.push('resume');
  return out.join('|');
}

export function buildCodexConfigToml(
  { mcpServers = {}, hooksEnabled = false }: { mcpServers?: Record<string, McpServerConfig>; hooksEnabled?: boolean },
  { existingToml = '' }: { existingToml?: string } = {},
): string {
  const cadenzServerNames = Object.keys(mcpServers);
  const mcpChunks = cadenzServerNames.map((name) => renderMcpServerToml(name, mcpServers[name]));

  if (!existingToml || !existingToml.trim()) {
    const chunks = ['personality = "friendly"'];
    if (hooksEnabled) chunks.push('[features]\ncodex_hooks = true');
    chunks.push(...mcpChunks);
    return `${chunks.join('\n\n')}\n`;
  }

  return mergeCodexConfigToml(existingToml, { cadenzServerNames, mcpChunks, hooksEnabled });
}

function mergeCodexConfigToml(
  existingToml: string,
  { cadenzServerNames, mcpChunks, hooksEnabled }: { cadenzServerNames: string[]; mcpChunks: string[]; hooksEnabled: boolean },
): string {
  const { preamble, sections } = parseTomlSections(existingToml);

  const managed = new Set<string>();
  for (const name of cadenzServerNames) {
    managed.add(`mcp_servers.${name}`);
    managed.add(`mcp_servers.${name}.env`);
  }

  const kept: string[] = [];
  let featuresHandled = false;
  for (const section of sections) {
    if (managed.has(section.name)) continue;
    if (section.name === 'features') {
      kept.push(applyFeaturesCodexHooks(section.lines, hooksEnabled));
      featuresHandled = true;
      continue;
    }
    kept.push(section.lines.join('\n'));
  }

  const chunks: string[] = [];
  const pre = trimBlankEdges(preamble).join('\n');
  if (pre) chunks.push(pre);
  for (const k of kept) {
    const t = k.trim();
    if (t) chunks.push(t);
  }
  chunks.push(...mcpChunks);
  if (hooksEnabled && !featuresHandled) chunks.push('[features]\ncodex_hooks = true');

  return `${chunks.join('\n\n')}\n`;
}

function renderMcpServerToml(name: string, cfg: McpServerConfig = {}): string {
  const key = `mcp_servers.${tomlKey(name)}`;
  const lines = [`[${key}]`];
  if (typeof cfg.command === 'string') lines.push(`command = ${tomlString(cfg.command)}`);
  if (Array.isArray(cfg.args)) lines.push(`args = ${tomlStringArray(cfg.args)}`);
  const env = cfg.env && typeof cfg.env === 'object' ? cfg.env : null;
  let out = lines.join('\n');
  if (env && Object.keys(env).length > 0) {
    const envLines = [`[${key}.env]`];
    for (const [k, v] of Object.entries(env)) envLines.push(`${tomlKey(k)} = ${tomlString(String(v))}`);
    out += `\n\n${envLines.join('\n')}`;
  }
  return out;
}

function applyFeaturesCodexHooks(lines: string[], hooksEnabled: boolean): string {
  const header = lines[0] ?? '[features]';
  const body = lines.slice(1).filter((l) => !/^\s*codex_hooks\s*=/.test(l));
  const rebuilt = [header, ...body];
  if (hooksEnabled) {
    rebuilt.splice(1, 0, 'codex_hooks = true');
  }
  return rebuilt.join('\n');
}

function parseTomlSections(text: string): { preamble: string[]; sections: TomlSection[] } {
  const allLines = text.replace(/\r\n/g, '\n').split('\n');
  const headerRe = /^\s*\[([^\]]+)\]\s*$/;
  const preamble: string[] = [];
  const sections: TomlSection[] = [];
  let current: TomlSection | null = null;
  for (const line of allLines) {
    const m = line.match(headerRe);
    if (m && m[1]) {
      current = { name: m[1].trim(), lines: [line] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      preamble.push(line);
    }
  }
  return { preamble, sections };
}

function trimBlankEdges(lines: string[]): string[] {
  const out = [...lines];
  while (out.length && (out[0] ?? '').trim() === '') out.shift();
  while (out.length && (out[out.length - 1] ?? '').trim() === '') out.pop();
  return out;
}

function tomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : tomlString(key);
}
function tomlString(value: string): string {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}
function tomlStringArray(values: string[]): string {
  return `[${values.map((v) => tomlString(String(v))).join(', ')}]`;
}

export function buildAgentsMd(config: TemplateConfig): string {
  const a = config.cadenzDir ?? '.cadenz';
  const o = config.outputDir ?? 'docs/cadenz';
  return `# AGENTS.md

<!-- CADENZ:START -->
## Cadenz — disciplined user-driven pipeline

Pipeline: **Analyze → PRD → UX → Architecture → Epics → Story → Dev → Review**.

### Skill invocation

If there is **even a 1% chance** a Cadenz skill applies, invoke it. Cadenz skills live in
\`.agents/skills/cadenz-*/SKILL.md\` (Codex discovers them there); the runtime routes by each
skill's \`description:\`. Use natural-language phrases ("create the prd", "review this branch",
"kick off dev") — do not paraphrase what you think the skill would say.

User instructions in \`AGENTS.md\` / \`CLAUDE.md\` or \`${a}/config.yaml\` override skill defaults.

Full catalog: \`${a}/skills/SKILL-INDEX.md\`.

### Cadenz rules

- **No auto-chain.** Each skill ends with "Run cadenz-X when ready." Wait for the user.
- **Gates are mandatory.** When a skill says "⏸ HALT" or "⏸ GATE", wait for explicit user confirmation.
- **Validate before persisting** to \`${o}/\`.
- **Adaptive delivery.** Use \`cadenz-build\` (\`oneshot\`/\`full\`) or \`cadenz-story\` → \`cadenz-dev\` → \`cadenz-review\`.

### State

- Engine: \`${a}/\` (immutable) · Artifacts: \`${o}/\` (evolves)
- State: \`${o}/events/*.jsonl\` (\`cadenz-rt.mjs state\`) · Lessons: \`${o}/lessons.md\`

### Codex notes

- Skills live in \`.agents/skills/cadenz-*/\`. MCP + hooks config live in \`.codex/config.toml\` and \`.codex/hooks.json\`.
- Codex runs PreToolUse / PostToolUse for shell (Bash) commands only, so Cadenz hooks matched on
  Write/Edit are advisory-inert under Codex — rely on the GREEN-gate discipline instead.
<!-- CADENZ:END -->
`;
}
