#!/usr/bin/env node
// PostToolUse(Write|Edit|MultiEdit) anti-slop UI linter hook.
// Runs `cadenz-rt.mjs ui-lint <edited-file>` on frontend files and injects concise
// advisory feedback into Claude Code context when slop or A11y issues appear.
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const PROJECT_ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const CADENZ_DIR = '{{CADENZ_DIR}}';
const UI_EXTS = new Set(['.tsx', '.jsx', '.css', '.html', '.htm', '.vue', '.svelte']);

function readStdin() {
  try {
    return readFileSync(0, 'utf-8');
  } catch {
    return '';
  }
}

try {
  const payload = JSON.parse(readStdin() || '{}');
  const filePath = payload?.tool_input?.file_path || payload?.tool_input?.path || '';
  if (!filePath || !existsSync(filePath)) process.exit(0);
  if (!UI_EXTS.has(extname(filePath).toLowerCase())) process.exit(0);

  const rtPath = join(PROJECT_ROOT, CADENZ_DIR, 'scripts', 'cadenz-rt.mjs');
  if (!existsSync(rtPath)) process.exit(0);

  const r = spawnSync(process.execPath, [rtPath, 'ui-lint', filePath], {
    cwd: PROJECT_ROOT,
    encoding: 'utf-8',
    timeout: 5000,
  });
  if (!r.stdout) process.exit(0);

  const report = JSON.parse(r.stdout);
  if (report.issueCount > 0) {
    const top = report.issues
      .slice(0, 6)
      .map((i: { severity: string; line: number; rule: string; message: string }) => `- [${i.severity}] L${i.line} (${i.rule}): ${i.message}`)
      .join('\n');
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `[Cadenz ui-lint] ${report.issueCount} UI/A11y finding(s) in ${filePath}:\n${top}`,
        },
      }) + '\n',
    );
  }
} catch {
  // Advisory hook — never block edits.
}
process.exit(0);
