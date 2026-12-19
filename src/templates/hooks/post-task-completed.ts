#!/usr/bin/env node
// TaskCompleted verification gate hook (exit code 2 blocks premature completion).
// Runs `.cadenz/scripts/run-tests.sh` (when present) or the detected package runner's
// `test` script. If tests fail, exits with code 2 and writes diagnostic feedback
// to stderr so the agent must fix the failure before closing the task.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const PROJECT_ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const CADENZ_DIR = '{{CADENZ_DIR}}';

if (process.env.CADENZ_SKIP_TASK_GATE === '1') {
  process.exit(0);
}

const devRunTestsSh = join(PROJECT_ROOT, CADENZ_DIR, 'cadenz-dev', 'scripts', 'run-tests.sh');
const sharedRunTestsSh = join(PROJECT_ROOT, CADENZ_DIR, 'scripts', 'run-tests.sh');
const runTestsSh = existsSync(devRunTestsSh) ? devRunTestsSh : sharedRunTestsSh;
const pkgPath = join(PROJECT_ROOT, 'package.json');

let res = null;
if (existsSync(runTestsSh)) {
  res = spawnSync('bash', [runTestsSh], { cwd: PROJECT_ROOT, encoding: 'utf-8', timeout: 120_000 });
} else if (existsSync(pkgPath)) {
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    if (pkg?.scripts?.test && !String(pkg.scripts.test).includes('no test specified')) {
      res = spawnSync('npm', ['test'], { cwd: PROJECT_ROOT, encoding: 'utf-8', timeout: 120_000 });
    }
  } catch {
    process.exit(0);
  }
}

if (!res || res.status === 0) {
  process.exit(0);
}

const tail = `${res.stdout || ''}\n${res.stderr || ''}`.trim().split('\n').slice(-25).join('\n');
process.stderr.write(
  `[Cadenz TaskCompleted Gate] Tests failed (exit ${res.status}). Fix failing tests before marking this task complete:\n${tail}\n`,
);
process.exit(2);
