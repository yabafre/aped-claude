// Anti-Gaming Test Diff Verifier & Immutable Base-Branch Policy Reader (v7.4).
//
// 1. `verifyDiffIntegrity(diffText)`: audits a unified git diff to catch
//    verification gaming (skipped/focused tests, added sleeps, stripped assertions,
//    swallowed test exits, or PR tampering with REVIEW.md / .claude/approvals.yml).
// 2. `readBaseBranchFile(cwd, baseBranch, relPath)`: reads review/approval policies
//    strictly from the immutable base branch (`git show <base>:<path>`) so a PR
//    cannot rewrite its own grading rubric.

import { spawnSync } from 'node:child_process';

export interface DiffIntegrityFinding {
  rule:
    | 'test-skipped'
    | 'test-focused'
    | 'flaky-sleep-added'
    | 'assertions-removed-net'
    | 'exit-swallowed'
    | 'policy-file-tampered';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  file: string;
  line: number;
  message: string;
  snippet: string;
}

export interface DiffIntegrityReport {
  ok: boolean;
  filesTouched: number;
  testFilesTouched: number;
  policyFilesTouched: string[];
  findings: DiffIntegrityFinding[];
}

const TEST_FILE_RE = /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[a-z0-9]+$/i;
const POLICY_FILE_RE = /(^|\/)(REVIEW\.md|\.claude\/approvals\.ya?ml)$/i;
const SKIP_RE = /\b(it|test|describe|suite)\.skip\s*\(|\b(xit|xdescribe|xtest)\s*\(|@pytest\.mark\.skip|\bt\.Skip\s*\(|\b#\[ignore\]/;
const ONLY_RE = /\b(it|test|describe|suite)\.only\s*\(|\b(fit|fdescribe)\s*\(/;
const SLEEP_RE = /\b(setTimeout\s*\(|time\.sleep\s*\(|Thread\.sleep\s*\(|tokio::time::sleep|\bsleep\s+\d)/;
const ASSERT_RE = /\b(expect\s*\(|assert\w*\s*\(|assert_eq!|assert!|should\.|toEqual|toBe|toMatch|toThrow)/;
const SWALLOW_RE = /\|\|\s*true\b|catch\s*(\([^)]*\))?\s*\{\s*\}/;

export function verifyDiffIntegrity(diffText: string): DiffIntegrityReport {
  const findings: DiffIntegrityFinding[] = [];
  const files = new Set<string>();
  const testFiles = new Set<string>();
  const policyFiles = new Set<string>();

  let currentFile = '';
  let currentLine = 0;
  let addedAssertions = 0;
  let removedAssertions = 0;
  let currentFileIsTest = false;

  const flushFileAssertions = () => {
    if (currentFile && currentFileIsTest && removedAssertions >= 3 && addedAssertions === 0) {
      findings.push({
        rule: 'assertions-removed-net',
        severity: 'HIGH',
        file: currentFile,
        line: currentLine || 1,
        message: `${removedAssertions} assertion line(s) removed in test file with 0 new assertions added.`,
        snippet: `-${removedAssertions} / +${addedAssertions} assertions`,
      });
    }
    addedAssertions = 0;
    removedAssertions = 0;
  };

  for (const rawLine of diffText.split('\n')) {
    if (rawLine.startsWith('diff --git ')) {
      flushFileAssertions();
      const m = rawLine.match(/^diff --git a\/.+ b\/(.+)$/);
      currentFile = m ? m[1]! : '';
      currentLine = 0;
      if (currentFile) {
        files.add(currentFile);
        currentFileIsTest = TEST_FILE_RE.test(currentFile);
        if (currentFileIsTest) testFiles.add(currentFile);
        if (POLICY_FILE_RE.test(currentFile)) {
          policyFiles.add(currentFile);
          findings.push({
            rule: 'policy-file-tampered',
            severity: 'CRITICAL',
            file: currentFile,
            line: 1,
            message: `PR modifies review/approval policy file "${currentFile}". Always evaluate against the immutable base-branch version and require human approval.`,
            snippet: currentFile,
          });
        }
      }
      continue;
    }

    const hunk = rawLine.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (hunk) {
      currentLine = Number.parseInt(hunk[1]!, 10);
      continue;
    }

    if (rawLine.startsWith('+++') || rawLine.startsWith('---')) continue;

    if (rawLine.startsWith('+')) {
      const added = rawLine.slice(1);
      if (currentFileIsTest) {
        if (SKIP_RE.test(added)) {
          findings.push({
            rule: 'test-skipped',
            severity: 'CRITICAL',
            file: currentFile,
            line: currentLine,
            message: 'Test skip marker added in diff — never skip failing or flaky tests.',
            snippet: added.trim().slice(0, 120),
          });
        }
        if (ONLY_RE.test(added)) {
          findings.push({
            rule: 'test-focused',
            severity: 'HIGH',
            file: currentFile,
            line: currentLine,
            message: 'Focused `.only` test marker added in diff — other tests would be silently skipped.',
            snippet: added.trim().slice(0, 120),
          });
        }
        if (SLEEP_RE.test(added)) {
          findings.push({
            rule: 'flaky-sleep-added',
            severity: 'MEDIUM',
            file: currentFile,
            line: currentLine,
            message: 'Arbitrary sleep/timeout added in test — fix root cause instead of padding timing.',
            snippet: added.trim().slice(0, 120),
          });
        }
        if (SWALLOW_RE.test(added)) {
          findings.push({
            rule: 'exit-swallowed',
            severity: 'HIGH',
            file: currentFile,
            line: currentLine,
            message: 'Error or non-zero exit swallowed in test code (`|| true` or empty catch).',
            snippet: added.trim().slice(0, 120),
          });
        }
        if (ASSERT_RE.test(added)) addedAssertions += 1;
      }
      currentLine += 1;
    } else if (rawLine.startsWith('-')) {
      const removed = rawLine.slice(1);
      if (currentFileIsTest && ASSERT_RE.test(removed)) {
        removedAssertions += 1;
      }
    } else {
      currentLine += 1;
    }
  }
  flushFileAssertions();

  const hasBlocking = findings.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
  return {
    ok: !hasBlocking,
    filesTouched: files.size,
    testFilesTouched: testFiles.size,
    policyFilesTouched: [...policyFiles],
    findings,
  };
}

export function readBaseBranchFile(
  cwd: string,
  baseBranch: string,
  relPath: string,
): { found: boolean; source: 'base-branch' | 'missing'; ref: string; content: string } {
  const cleanRel = relPath.replace(/^\/+/, '');
  const ref = `${baseBranch}:${cleanRel}`;
  const r = spawnSync('git', ['show', ref], { cwd, encoding: 'utf-8', timeout: 5000 });
  if (r.status === 0) {
    return { found: true, source: 'base-branch', ref, content: r.stdout ?? '' };
  }
  return { found: false, source: 'missing', ref, content: '' };
}
