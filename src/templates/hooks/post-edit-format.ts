#!/usr/bin/env node
// PostToolUse(Write|Edit|MultiEdit) auto-formatter hook.
// Detects Biome, Prettier, Ruff, or gofmt in the project and formats the just-edited
// file in place. Strictly best-effort: never blocks tool execution.
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const PROJECT_ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const JS_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json', '.css', '.md']);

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

  const ext = extname(filePath).toLowerCase();

  if (JS_EXTS.has(ext)) {
    const biomeBin = join(PROJECT_ROOT, 'node_modules', '.bin', 'biome');
    const prettierBin = join(PROJECT_ROOT, 'node_modules', '.bin', 'prettier');
    if (existsSync(biomeBin)) {
      spawnSync(biomeBin, ['format', '--write', filePath], { cwd: PROJECT_ROOT, stdio: 'ignore', timeout: 5000 });
    } else if (existsSync(prettierBin)) {
      spawnSync(prettierBin, ['--write', filePath], { cwd: PROJECT_ROOT, stdio: 'ignore', timeout: 5000 });
    }
  } else if (ext === '.py') {
    spawnSync('ruff', ['format', filePath], { cwd: PROJECT_ROOT, stdio: 'ignore', timeout: 5000 });
  } else if (ext === '.go') {
    spawnSync('gofmt', ['-w', filePath], { cwd: PROJECT_ROOT, stdio: 'ignore', timeout: 5000 });
  }
} catch {
  // Best-effort auto-format must never fail the turn.
}
process.exit(0);
