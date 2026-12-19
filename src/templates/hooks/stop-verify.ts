#!/usr/bin/env node
// Stop verification loop hook (v7.1.0+, Boris Cherny pattern).
// Runs project verification before Claude stops a turn; exits 2 with stderr
// feedback on failure so the agent fixes the break before handing back.
// Guards against infinite loops via Claude Code's `stop_hook_active` flag.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

let payload: { stop_hook_active?: boolean } = {};
try {
  const raw = readFileSync(0, 'utf-8').trim();
  if (raw) payload = JSON.parse(raw);
} catch {
  // Empty or non-JSON stdin — proceed with safe defaults.
}

// Prevent infinite Stop-hook loops when Claude already retried once.
if (payload && payload.stop_hook_active === true) {
  process.exit(0);
}

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const overrideCmd = process.env.CADENZ_VERIFY_CMD || '';

// Skip auto-detected test runs on pure Q&A / read-only turns when inside a git
// repo with no working-tree changes. Explicit CADENZ_VERIFY_CMD always runs.
if (!overrideCmd && process.env.CADENZ_STOP_ALWAYS !== '1') {
  const gitCheck = spawnSync('git', ['status', '--porcelain'], {
    cwd: root,
    encoding: 'utf-8',
    timeout: 3000,
  });
  if (gitCheck.status === 0 && !gitCheck.stdout.trim()) {
    process.exit(0);
  }
}

function detectVerifyCommand(dir: string): string {
  if (overrideCmd) return overrideCmd;
  const pkgPath = join(dir, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      if (pkg?.scripts?.test && !String(pkg.scripts.test).includes('no test specified')) {
        return 'npm test';
      }
    } catch {
      // Ignore malformed package.json
    }
  }
  if (existsSync(join(dir, 'Cargo.toml'))) return 'cargo test';
  if (existsSync(join(dir, 'go.mod'))) return 'go test ./...';
  if (existsSync(join(dir, 'pyproject.toml')) || existsSync(join(dir, 'pytest.ini'))) return 'pytest -q';
  return '';
}

const cmd = detectVerifyCommand(root);
if (!cmd) process.exit(0);

const result = spawnSync('sh', ['-c', cmd], {
  cwd: root,
  encoding: 'utf-8',
  timeout: 110_000,
});

if ((result.status ?? 1) !== 0) {
  const snippet = ((result.stderr || '') + '\n' + (result.stdout || '')).trim().slice(-1200);
  process.stderr.write(
    `[cadenz stop-verify] Verification command \`${cmd}\` failed (exit ${result.status ?? 1}). Fix failing checks before stopping:\n${snippet}\n`,
  );
  process.exit(2);
}

process.exit(0);
