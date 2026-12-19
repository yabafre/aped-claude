#!/usr/bin/env node
// Cadenz commit-gate hook (v7.4).
//
// 1. PostToolUse (Write/Edit/MultiEdit): after N uncommitted non-neutral file
//    changes, emits an advisory reminding the agent to commit per GREEN gate.
// 2. PreToolUse / PostToolUse (Bash `git commit`): 3-mode verification stamp
//    gate (`CADENZ_COMMIT_GATE_MODE=off|observe|enforce`, default `observe`).
//    Checks that commit messages carry a `Verified-By:` stamp (or explicit
//    reason when unverified). Includes a 2-strike deadlock escape hatch so
//    an agent is never trapped in an infinite block loop.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const NEUTRAL_EXTENSIONS = new Set([
  '.md', '.json', '.yaml', '.yml', '.toml', '.lock', '.env',
]);
const NEUTRAL_PATHS = [
  'CHANGELOG', 'README', 'LICENSE', '.cadenz/', 'docs/cadenz/',
  'node_modules/', '.git/',
];

function isNeutralFile(path: string): boolean {
  if (!path) return true;
  const ext = '.' + path.split('.').pop();
  if (NEUTRAL_EXTENSIONS.has(ext)) return true;
  return NEUTRAL_PATHS.some((p) => path.includes(p));
}

function getBlockCount(sessionId: string): number {
  if (!sessionId || /[/\\]|\.\./.test(sessionId)) return 0;
  const p = join(tmpdir(), `cadenz-commit-gate-${sessionId}.json`);
  if (!existsSync(p)) return 0;
  try {
    return Number(JSON.parse(readFileSync(p, 'utf-8')).blocks || 0);
  } catch {
    return 0;
  }
}

function recordBlock(sessionId: string, count: number): void {
  if (!sessionId || /[/\\]|\.\./.test(sessionId)) return;
  const p = join(tmpdir(), `cadenz-commit-gate-${sessionId}.json`);
  try {
    writeFileSync(p, JSON.stringify({ blocks: count, ts: Date.now() }), 'utf-8');
  } catch {
    // Best-effort tracking
  }
}

async function main() {
  const mode = (process.env.CADENZ_COMMIT_GATE_MODE || 'observe').toLowerCase();
  if (mode === 'off') {
    process.stdout.write(JSON.stringify({}));
    return;
  }

  let input = '';
  for await (const chunk of process.stdin) input += chunk;

  let event;
  try {
    event = JSON.parse(input);
  } catch {
    process.stdout.write(JSON.stringify({}));
    return;
  }

  const toolName = event?.tool_name || event?.tool?.name || '';
  const toolInput = event?.tool_input || event?.tool?.input || {};

  // Verification-stamp gate on `git commit` commands (3-mode + 2-strike escape)
  if (toolName === 'Bash') {
    const cmd = String(toolInput?.command || '');
    if (!/\bgit\s+commit\b/.test(cmd) || /--amend\b/.test(cmd)) {
      process.stdout.write(JSON.stringify({}));
      return;
    }
    const hasStamp = /Verified-By:\s*(verify|code-review|tests|none\s*\([^)]+\))/i.test(cmd);
    if (hasStamp) {
      process.stdout.write(JSON.stringify({}));
      return;
    }
    const sessionId = String(event?.session_id || 'default');
    const blocks = getBlockCount(sessionId);
    if (mode === 'enforce' && blocks < 2) {
      recordBlock(sessionId, blocks + 1);
      process.stderr.write(
        `[cadenz commit-gate] Commit blocked (${blocks + 1}/2 before escape hatch): missing verification stamp.\n` +
        'Add a trailer such as `Verified-By: tests`, `Verified-By: code-review`, or `Verified-By: none (<reason>)`.\n',
      );
      process.exit(2);
    }
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        additionalContext:
          mode === 'enforce'
            ? '[commit-gate] Allowed through via 2-strike deadlock escape hatch. Record why verification was skipped.'
            : '[commit-gate observe] Commit lacks a `Verified-By:` stamp (e.g. `Verified-By: tests` or `Verified-By: none (<reason>)`). Logging only in observe mode.',
      },
    }));
    return;
  }

  if (!['Write', 'Edit', 'MultiEdit'].includes(toolName)) {
    process.stdout.write(JSON.stringify({}));
    return;
  }

  const filePath = toolInput?.file_path || toolInput?.path || '';
  if (isNeutralFile(filePath)) {
    process.stdout.write(JSON.stringify({}));
    return;
  }

  // Count uncommitted file changes via git status
  const { spawnSync } = await import('node:child_process');
  const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const r = spawnSync('git', ['status', '--porcelain'], {
    encoding: 'utf-8',
    cwd: projectDir,
    timeout: 5000,
  });

  if (r.status !== 0) {
    process.stdout.write(JSON.stringify({}));
    return;
  }

  const changed = (r.stdout || '').split('\n').filter((l) => l.trim()).length;
  const THRESHOLD = 5;

  if (changed >= THRESHOLD) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        additionalContext:
          `[commit-gate] ${changed} uncommitted file changes detected. ` +
          `cadenz-dev requires one commit per GREEN gate — do not batch all changes at the end. ` +
          `If you have passed a GREEN gate, commit now before continuing.`,
      },
    }));
    return;
  }

  process.stdout.write(JSON.stringify({}));
}

main().catch(() => {
  process.stdout.write(JSON.stringify({}));
});
