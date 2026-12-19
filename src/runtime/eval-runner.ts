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
  /** True only when multi-trial observations were supplied; false for single-shot static checks. */
  multiTrialGrounded: boolean;
  checks: EvalCheckResult[];
}

export interface AbTrialObservation {
  passed: boolean;
  tokens: number;
  costUsd?: number;
  durationMs?: number;
}

export interface AbSkillComparison {
  baselinePassRate: number;
  withSkillPassRate: number;
  accuracyDelta: number;
  tokenDeltaPct: number;
  costDeltaPct: number;
  latencyDeltaPct: number;
  verdict: 'KEEP' | 'SIMPLIFY' | 'REMOVE';
  reason: string;
}

// Compare a skill against vanilla baseline across paired trial observations
// (with-vs-without skill eval). Flags skills that inflate token/cost overhead
// without measurable accuracy improvement.
export function compareAbEvalRuns(
  baseline: AbTrialObservation[],
  withSkill: AbTrialObservation[],
): AbSkillComparison {
  const rate = (arr: AbTrialObservation[]) =>
    arr.length === 0 ? 0 : arr.filter((t) => t.passed).length / arr.length;
  const avg = (arr: number[]) => (arr.length === 0 ? 0 : arr.reduce((a, b) => a + b, 0) / arr.length);
  const pctDelta = (baseVal: number, nextVal: number) =>
    baseVal <= 0 ? 0 : Number((((nextVal - baseVal) / baseVal) * 100).toFixed(1));

  const baselinePassRate = Number(rate(baseline).toFixed(4));
  const withSkillPassRate = Number(rate(withSkill).toFixed(4));
  const accuracyDelta = Number((withSkillPassRate - baselinePassRate).toFixed(4));

  const tokenDeltaPct = pctDelta(
    avg(baseline.map((t) => t.tokens)),
    avg(withSkill.map((t) => t.tokens)),
  );
  const costDeltaPct = pctDelta(
    avg(baseline.map((t) => t.costUsd ?? 0)),
    avg(withSkill.map((t) => t.costUsd ?? 0)),
  );
  const latencyDeltaPct = pctDelta(
    avg(baseline.map((t) => t.durationMs ?? 0)),
    avg(withSkill.map((t) => t.durationMs ?? 0)),
  );

  let verdict: AbSkillComparison['verdict'] = 'KEEP';
  let reason = 'Skill improves task accuracy with acceptable overhead.';
  if (accuracyDelta <= 0 && (tokenDeltaPct > 15 || costDeltaPct > 15)) {
    verdict = 'REMOVE';
    reason = `No accuracy gain (${accuracyDelta}) while increasing tokens by ${tokenDeltaPct}% / cost by ${costDeltaPct}%.`;
  } else if (accuracyDelta < 0) {
    verdict = 'REMOVE';
    reason = `Skill regressed accuracy by ${Math.abs(accuracyDelta * 100).toFixed(1)} points vs vanilla baseline.`;
  } else if (accuracyDelta === 0 || tokenDeltaPct > 40) {
    verdict = 'SIMPLIFY';
    reason = `Marginal gain (${accuracyDelta}) or high token overhead (${tokenDeltaPct}%) — trim scaffolding and re-evaluate.`;
  }

  return {
    baselinePassRate,
    withSkillPassRate,
    accuracyDelta,
    tokenDeltaPct,
    costDeltaPct,
    latencyDeltaPct,
    verdict,
    reason,
  };
}

export interface ReviewStageIncident {
  id: string;
  caughtByRawHunters: boolean;
  survivedVerifierVoting: boolean;
  reportedInFinalReview: boolean;
}

export interface ReviewStageRecallReport {
  totalIncidents: number;
  rawHunterRecall: number;
  postVerifierRecall: number;
  finalReviewRecall: number;
  verifierDropRate: number;
}

// Measure review recall separately at each stage so drops introduced by
// verifier voting are never masked inside a single end-to-end score.
export function computeReviewRecallByStage(incidents: ReviewStageIncident[]): ReviewStageRecallReport {
  const n = incidents.length;
  if (n === 0) {
    return {
      totalIncidents: 0,
      rawHunterRecall: 0,
      postVerifierRecall: 0,
      finalReviewRecall: 0,
      verifierDropRate: 0,
    };
  }
  const rawCaught = incidents.filter((i) => i.caughtByRawHunters).length;
  const postVer = incidents.filter((i) => i.survivedVerifierVoting).length;
  const finalCaught = incidents.filter((i) => i.reportedInFinalReview).length;
  const droppedByVerifier = incidents.filter((i) => i.caughtByRawHunters && !i.survivedVerifierVoting).length;
  return {
    totalIncidents: n,
    rawHunterRecall: Number((rawCaught / n).toFixed(4)),
    postVerifierRecall: Number((postVer / n).toFixed(4)),
    finalReviewRecall: Number((finalCaught / n).toFixed(4)),
    verifierDropRate: rawCaught === 0 ? 0 : Number((droppedByVerifier / rawCaught).toFixed(4)),
  };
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
    multiTrialGrounded: false,
    checks,
  };
}

export interface TriggerCase {
  phrase: string;
  expectedSkill: string;
  forbiddenSkill?: string;
}

export interface TriggerEvalReport {
  ok: boolean;
  total: number;
  matched: number;
  precision: number;
  targetPrecision: number;
  results: Array<{
    phrase: string;
    expectedSkill: string;
    matched: boolean;
    forbiddenHit?: boolean;
  }>;
}

export const DEFAULT_CANONICAL_TRIGGER_CASES: TriggerCase[] = [
  { phrase: 'build this', expectedSkill: 'cadenz-build' },
  { phrase: 'build auto', expectedSkill: 'cadenz-build-auto' },
  { phrase: 'orchestrate epic', expectedSkill: 'cadenz-orchestrate' },
  { phrase: 'deep recon', expectedSkill: 'cadenz-recon' },
  { phrase: 'forge idea', expectedSkill: 'cadenz-forge' },
  { phrase: 'ingest this', expectedSkill: 'cadenz-ingest' },
  { phrase: 'facilitate', expectedSkill: 'cadenz-facilitate' },
  { phrase: 'create prd', expectedSkill: 'cadenz-prd', forbiddenSkill: 'cadenz-story' },
  { phrase: 'design ux', expectedSkill: 'cadenz-ux' },
  { phrase: 'create architecture', expectedSkill: 'cadenz-arch' },
  { phrase: 'create epics', expectedSkill: 'cadenz-epics' },
  { phrase: 'create story', expectedSkill: 'cadenz-story', forbiddenSkill: 'cadenz-review' },
  { phrase: 'from ticket', expectedSkill: 'cadenz-from-ticket', forbiddenSkill: 'cadenz-prd' },
  { phrase: 'debug', expectedSkill: 'cadenz-debug' },
  { phrase: 'review code', expectedSkill: 'cadenz-review' },
  { phrase: 'e2e tests', expectedSkill: 'cadenz-qa' },
  { phrase: 'walkthrough', expectedSkill: 'cadenz-walkthrough' },
  { phrase: 'retrospective', expectedSkill: 'cadenz-retro' },
  { phrase: 'sprint status', expectedSkill: 'cadenz-status' },
  { phrase: 'customize cadenz', expectedSkill: 'cadenz-customize' },
];

export function evaluateSkillTriggers(
  skillsRoot: string,
  cases: TriggerCase[] = DEFAULT_CANONICAL_TRIGGER_CASES,
  targetPrecision = 0.9,
): TriggerEvalReport {
  const descriptions = new Map<string, string>();
  if (existsSync(skillsRoot)) {
    for (const entry of readdirSync(skillsRoot)) {
      if (!entry.startsWith('cadenz-') || entry === 'cadenz-skills') continue;
      const mdPath = join(skillsRoot, entry, 'SKILL.md');
      if (!existsSync(mdPath)) continue;
      const content = readFileSync(mdPath, 'utf-8');
      const desc = content.match(/^description:\s*(.+)$/m)?.[1]?.toLowerCase() ?? '';
      descriptions.set(entry, desc);
    }
  }

  const results = cases.map((tc) => {
    const phrase = tc.phrase.toLowerCase();
    const expectedDesc = descriptions.get(tc.expectedSkill) ?? '';
    const matched = expectedDesc.includes(phrase);
    const forbiddenHit = tc.forbiddenSkill
      ? (descriptions.get(tc.forbiddenSkill) ?? '').includes(phrase)
      : false;
    return {
      phrase: tc.phrase,
      expectedSkill: tc.expectedSkill,
      matched: matched && !forbiddenHit,
      ...(tc.forbiddenSkill ? { forbiddenHit } : {}),
    };
  });

  const total = results.length;
  const matched = results.filter((r) => r.matched).length;
  const precision = total === 0 ? 1 : Number((matched / total).toFixed(4));

  return {
    ok: precision >= targetPrecision,
    total,
    matched,
    precision,
    targetPrecision,
    results,
  };
}
