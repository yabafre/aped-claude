// 4-Tier Offline Memory Consolidation & Rule Promotion Engine ("Dreaming", v7.4).
//
// Reads Tier 1 raw signals (JSONL events, harness-issues, metrics) + Tier 2 notes
// (lessons.md, deferred-work.md) + Tier 4 injected context (AGENTS.md, CLAUDE.md,
// REVIEW.md) and produces a structured consolidation plan:
//   1. Recurring failure/issue patterns seen in >= 2 distinct stories -> REVIEW.md
//      rule candidates (tagged for 3-pass disproval before human PR approval).
//   2. Stale file-path references in AGENTS.md / CLAUDE.md / REVIEW.md pointing to
//      files that no longer exist -> pruning candidates.
//   3. Harness issues & autonomous-run telemetry summary (bottleneck detection).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readHarnessIssues, readRunMetrics, readStoryEvents } from './state.js';

export interface RuleCandidate {
  signature: string;
  occurrences: number;
  stories: string[];
  sampleSummary: string;
  promotionStatus: 'ready-for-3-pass-disproval' | 'needs-more-evidence';
}

export interface StaleReference {
  doc: string;
  line: number;
  referencedPath: string;
  snippet: string;
}

export interface DreamReport {
  ok: boolean;
  generatedAt: string;
  tiers: {
    storyEvents: number;
    harnessIssues: number;
    runMetrics: number;
    lessonsEntries: number;
    deferredItems: number;
  };
  ruleCandidates: RuleCandidate[];
  staleReferences: StaleReference[];
  bottleneckSummary: {
    totalRuns: number;
    blockedRuns: number;
    avgIterations: number;
    topIssueKinds: Array<{ kind: string; count: number }>;
  };
}

const BACKTICK_PATH_RE = /`((?:src|tests|docs|scripts|bin|\.claude|\.cadenz)\/[a-zA-Z0-9._/-]+\.[a-zA-Z0-9]+)`/g;

function countMarkdownBullets(filePath: string): number {
  if (!existsSync(filePath)) return 0;
  return readFileSync(filePath, 'utf-8')
    .split('\n')
    .filter((l) => /^\s*-\s+\S/.test(l)).length;
}

export function runDreamConsolidation(opts: {
  projectRoot: string;
  outputDir?: string;
}): DreamReport {
  const outputDir = opts.outputDir ?? 'docs/cadenz';
  const eventsDir = join(opts.projectRoot, outputDir, 'events');

  const storyEvents = readStoryEvents(eventsDir);
  const harnessIssues = readHarnessIssues(eventsDir);
  const runMetrics = readRunMetrics(eventsDir);

  // 1. Identify recurring failure signatures across >= 2 distinct stories
  const sigMap = new Map<string, { stories: Set<string>; count: number; sample: string }>();
  for (const m of runMetrics) {
    if (!m.failure_signature) continue;
    const cur = sigMap.get(m.failure_signature) ?? { stories: new Set(), count: 0, sample: `Blocked run (${m.runner})` };
    cur.stories.add(m.story);
    cur.count += 1;
    sigMap.set(m.failure_signature, cur);
  }
  for (const iss of harnessIssues) {
    const sig = `issue:${iss.kind}`;
    const cur = sigMap.get(sig) ?? { stories: new Set(), count: 0, sample: iss.summary };
    cur.stories.add(iss.story ?? 'global');
    cur.count += 1;
    sigMap.set(sig, cur);
  }

  const ruleCandidates: RuleCandidate[] = [];
  for (const [signature, data] of sigMap.entries()) {
    const distinctStories = [...data.stories].sort();
    ruleCandidates.push({
      signature,
      occurrences: data.count,
      stories: distinctStories,
      sampleSummary: data.sample,
      promotionStatus: distinctStories.length >= 2 ? 'ready-for-3-pass-disproval' : 'needs-more-evidence',
    });
  }
  ruleCandidates.sort((a, b) => b.occurrences - a.occurrences);

  // 2. Scan Tier 4 injected context docs for stale file references
  const staleReferences: StaleReference[] = [];
  for (const docRel of ['CLAUDE.md', 'AGENTS.md', `${outputDir}/REVIEW.md`]) {
    const abs = join(opts.projectRoot, docRel);
    if (!existsSync(abs)) continue;
    const lines = readFileSync(abs, 'utf-8').split('\n');
    lines.forEach((line, idx) => {
      let m: RegExpExecArray | null;
      const re = new RegExp(BACKTICK_PATH_RE.source, 'g');
      while ((m = re.exec(line)) !== null) {
        const refPath = m[1]!;
        if (refPath.includes('*') || refPath.includes('<') || refPath.includes('{')) continue;
        if (!existsSync(join(opts.projectRoot, refPath))) {
          staleReferences.push({
            doc: docRel,
            line: idx + 1,
            referencedPath: refPath,
            snippet: line.trim().slice(0, 120),
          });
        }
      }
    });
  }

  // 3. Bottleneck & issue summary
  const issueKindCounts = new Map<string, number>();
  for (const iss of harnessIssues) {
    issueKindCounts.set(iss.kind, (issueKindCounts.get(iss.kind) ?? 0) + 1);
  }
  const topIssueKinds = [...issueKindCounts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count);

  const totalRuns = runMetrics.length;
  const blockedRuns = runMetrics.filter((m) => m.status === 'blocked').length;
  const avgIterations =
    totalRuns > 0
      ? Number((runMetrics.reduce((acc, m) => acc + m.iterations, 0) / totalRuns).toFixed(2))
      : 0;

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    tiers: {
      storyEvents: storyEvents.length,
      harnessIssues: harnessIssues.length,
      runMetrics: runMetrics.length,
      lessonsEntries: countMarkdownBullets(join(opts.projectRoot, outputDir, 'lessons.md')),
      deferredItems: countMarkdownBullets(join(opts.projectRoot, outputDir, 'deferred-work.md')),
    },
    ruleCandidates,
    staleReferences,
    bottleneckSummary: {
      totalRuns,
      blockedRuns,
      avgIterations,
      topIssueKinds,
    },
  };
}
