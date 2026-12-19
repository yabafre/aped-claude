// Deterministic Harness & Skill Eval Runner for Cadenz v7 (`cadenz-rt eval` / `cadenz eval`).
// Computes capability/regression check scores plus pass@k and pass^k reliability metrics
// across multi-trial observations without requiring external telemetry services.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { lintSpecMarkdown } from './spec-lint.js';
import { lintUiPaths } from './ui-lint.js';

export interface EvalCheckResult {
  id: string;
  category: 'harness' | 'skills' | 'specs' | 'ui';
  passed: boolean;
  message: string;
  details?: Record<string, unknown>;
}

export interface EvalSuiteReport {
  ok: boolean;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  passAtK: number;
  passPowK: number;
  checks: EvalCheckResult[];
}

// Compute unbiased pass@k (probability at least 1 of k trials succeeds) and
// pass^k (probability all k consecutive trials succeed) from observed trials.
export function computeReliabilityMetrics(
  nTrials: number,
  nSuccesses: number,
  k = 1,
): { passAtK: number; passPowK: number } {
  if (nTrials <= 0) return { passAtK: 0, passPowK: 0 };
  const p = Math.max(0, Math.min(1, nSuccesses / nTrials));
  const clampedK = Math.max(1, k);
  const passPowK = Number(Math.pow(p, clampedK).toFixed(4));
  const passAtK = Number((1 - Math.pow(1 - p, clampedK)).toFixed(4));
  return { passAtK, passPowK };
}

export function runHarnessEvals(opts: {
  projectRoot: string;
  cadenzDir?: string;
  outputDir?: string;
  k?: number;
}): EvalSuiteReport {
  const cadenzDir = opts.cadenzDir ?? '.cadenz';
  const outputDir = opts.outputDir ?? 'docs/cadenz';
  const checks: EvalCheckResult[] = [];

  // 1. CLAUDE.md / AGENTS.md lean budget (<= 120 lines)
  for (const docName of ['CLAUDE.md', 'AGENTS.md']) {
    const fp = join(opts.projectRoot, docName);
    if (!existsSync(fp)) continue;
    const lines = readFileSync(fp, 'utf-8').split('\n').length;
    checks.push({
      id: `budget:${docName}`,
      category: 'harness',
      passed: lines <= 120,
      message: lines <= 120 ? `${docName} is lean (${lines} lines).` : `${docName} exceeds 120 lines (${lines}).`,
      details: { lines },
    });
  }

  // 2. Installed skills frontmatter & description hygiene
  const skillsRoot = join(opts.projectRoot, cadenzDir);
  if (existsSync(skillsRoot)) {
    const skillDirs = readdirSync(skillsRoot).filter((d) => {
      if (!d.startsWith('cadenz-') || d === 'cadenz-skills') return false;
      try {
        return statSync(join(skillsRoot, d)).isDirectory() && existsSync(join(skillsRoot, d, 'SKILL.md'));
      } catch {
        return false;
      }
    });
    let invalidDesc = 0;
    for (const d of skillDirs) {
      const content = readFileSync(join(skillsRoot, d, 'SKILL.md'), 'utf-8');
      if (!/^description:\s*['"].{20,}['"]\s*$/m.test(content)) invalidDesc++;
    }
    checks.push({
      id: 'skills:frontmatter-descriptions',
      category: 'skills',
      passed: invalidDesc === 0,
      message:
        invalidDesc === 0
          ? `All ${skillDirs.length} installed skills have valid quoted descriptions.`
          : `${invalidDesc} of ${skillDirs.length} skills have missing/invalid quoted descriptions.`,
      details: { totalSkills: skillDirs.length, invalidDesc },
    });
  }

  // 3. Spec-lint check across markdown specs in outputDir
  const outRoot = join(opts.projectRoot, outputDir);
  if (existsSync(outRoot)) {
    const specFiles = readdirSync(outRoot)
      .filter((f) => /^(prd|spec|architecture|intent).*\.md$/i.test(f))
      .map((f) => join(outRoot, f));
    let highIssues = 0;
    for (const sf of specFiles) {
      const r = lintSpecMarkdown(sf, readFileSync(sf, 'utf-8'));
      if (!r.ok) highIssues += r.issues.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length;
    }
    if (specFiles.length > 0) {
      checks.push({
        id: 'specs:spec-lint',
        category: 'specs',
        passed: highIssues === 0,
        message:
          highIssues === 0
            ? `${specFiles.length} spec file(s) passed spec-lint with 0 HIGH/CRITICAL issues.`
            : `${highIssues} HIGH/CRITICAL spec-lint issue(s) across ${specFiles.length} file(s).`,
        details: { specFiles: specFiles.length, highIssues },
      });
    }
  }

  // 4. UI anti-slop & A11y check when src/ exists
  const srcRoot = join(opts.projectRoot, 'src');
  if (existsSync(srcRoot)) {
    const uiReport = lintUiPaths(['src'], opts.projectRoot);
    if (uiReport.filesScanned > 0) {
      checks.push({
        id: 'ui:anti-slop-a11y',
        category: 'ui',
        passed: uiReport.ok,
        message: uiReport.ok
          ? `${uiReport.filesScanned} UI file(s) passed with 0 HIGH/CRITICAL findings (${uiReport.issueCount} advisory).`
          : `${uiReport.bySeverity.HIGH ?? 0} HIGH / ${uiReport.bySeverity.CRITICAL ?? 0} CRITICAL UI/A11y findings.`,
        details: { filesScanned: uiReport.filesScanned, bySeverity: uiReport.bySeverity },
      });
    }
  }

  const total = checks.length;
  const passed = checks.filter((c) => c.passed).length;
  const failed = total - passed;
  const passRate = total === 0 ? 1 : Number((passed / total).toFixed(4));
  const { passAtK, passPowK } = computeReliabilityMetrics(total || 1, total ? passed : 1, opts.k ?? 3);

  return {
    ok: failed === 0,
    total,
    passed,
    failed,
    passRate,
    passAtK,
    passPowK,
    checks,
  };
}
