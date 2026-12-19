#!/usr/bin/env node
// Merge findings from parallel review sub-agents (4.18.0).
// Reads YAML findings from stdin (one per reviewer), deduplicates by
// file:line + category, assigns severity, outputs the merged report.
//
// Usage: echo "$FINDINGS_YAML" | node merge-findings.mjs
//
// Input format (per reviewer, concatenated):
// ---
// reviewer: hannah
// findings:
//   - file: src/auth.ts
//     line: 42
//     category: hallucinated-identifier
//     severity: BLOCKER
//     message: "identifier 'authService' not in spec"
// ---
//
// Output: merged YAML report to stdout.

import { readFileSync } from 'node:fs';

interface ParsedFinding {
  file: string;
  line: number;
  category: string;
  severity: string;
  message: string;
  reviewer: string;
}

interface ReviewerSummary {
  name: string;
  finding_count: number;
}

interface FindingBuckets {
  blockers: ParsedFinding[];
  majors: ParsedFinding[];
  minors: ParsedFinding[];
  nits: ParsedFinding[];
}

function parseFindingsFromStdin(input: string): { allFindings: ParsedFinding[]; reviewers: ReviewerSummary[] } {
  const lines = input.split('\n');
  const allFindings: ParsedFinding[] = [];
  const reviewers: ReviewerSummary[] = [];
  let currentReviewer: string | null = null;
  let currentFinding: ParsedFinding | null = null;

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line === '---') continue;

    const reviewerMatch = line.match(/^reviewer:\s*(.+)/);
    if (reviewerMatch && reviewerMatch[1]) {
      currentReviewer = reviewerMatch[1].trim();
      reviewers.push({ name: currentReviewer, finding_count: 0 });
      currentFinding = null;
      continue;
    }
    if (line.match(/^findings:/)) continue;

    const itemStart = line.match(/^\s+-\s+file:\s*"?(.+?)"?\s*$/);
    if (itemStart && itemStart[1]) {
      currentFinding = { file: itemStart[1], line: 0, category: 'uncategorized', severity: 'MINOR', message: '', reviewer: currentReviewer || 'unknown' };
      allFindings.push(currentFinding);
      const lastRev = reviewers[reviewers.length - 1];
      if (lastRev) lastRev.finding_count++;
      continue;
    }

    if (currentFinding) {
      const lineMatch = line.match(/^\s+line:\s*(\d+)/);
      const catMatch = line.match(/^\s+category:\s*(.+)/);
      const sevMatch = line.match(/^\s+severity:\s*(.+)/);
      const msgMatch = line.match(/^\s+message:\s*"?(.+?)"?\s*$/);
      if (lineMatch && lineMatch[1]) currentFinding.line = parseInt(lineMatch[1], 10);
      if (catMatch && catMatch[1]) currentFinding.category = catMatch[1].trim();
      if (sevMatch && sevMatch[1]) currentFinding.severity = sevMatch[1].trim().toUpperCase();
      if (msgMatch && msgMatch[1]) currentFinding.message = msgMatch[1].trim();
    }
  }

  return { allFindings, reviewers };
}

function deduplicateFindings(findings: ParsedFinding[]): ParsedFinding[] {
  const seen = new Map<string, ParsedFinding>();
  const SEVERITY_ORDER: Record<string, number> = { BLOCKER: 0, MAJOR: 1, MINOR: 2, NIT: 3 };
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.category}`;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, f);
    } else if ((SEVERITY_ORDER[f.severity] ?? 3) < (SEVERITY_ORDER[existing.severity] ?? 3)) {
      seen.set(key, f);
    }
  }
  return [...seen.values()];
}

function categorize(findings: ParsedFinding[]): FindingBuckets {
  const buckets: FindingBuckets = { blockers: [], majors: [], minors: [], nits: [] };
  for (const f of findings) {
    if (f.severity === 'BLOCKER') buckets.blockers.push(f);
    else if (f.severity === 'MAJOR') buckets.majors.push(f);
    else if (f.severity === 'NIT') buckets.nits.push(f);
    else buckets.minors.push(f);
  }
  return buckets;
}

function formatYaml(buckets: FindingBuckets, reviewers: ReviewerSummary[]): string {
  const lines = ['review:'];
  lines.push(`  summary: "${buckets.blockers.length} blockers, ${buckets.majors.length} majors, ${buckets.minors.length} minors, ${buckets.nits.length} nits"`);

  for (const [key, items] of Object.entries(buckets) as Array<[keyof FindingBuckets, ParsedFinding[]]>) {
    lines.push(`  ${key}:`);
    if (items.length === 0) {
      lines.push(`    []`);
    } else {
      for (const f of items) {
        lines.push(`    - file: "${f.file}"`);
        lines.push(`      line: ${f.line}`);
        lines.push(`      category: ${f.category}`);
        lines.push(`      severity: ${f.severity}`);
        lines.push(`      message: "${f.message}"`);
        lines.push(`      reviewer: ${f.reviewer}`);
      }
    }
  }

  lines.push(`  reviewers:`);
  for (const r of reviewers) {
    lines.push(`    - name: ${r.name}`);
    lines.push(`      finding_count: ${r.finding_count}`);
  }

  return lines.join('\n') + '\n';
}

export function mergeFindings(input: string): string {
  const { allFindings, reviewers } = parseFindingsFromStdin(input);
  const deduped = deduplicateFindings(allFindings);
  const buckets = categorize(deduped);
  return formatYaml(buckets, reviewers);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const input = readFileSync('/dev/stdin', 'utf-8');
  process.stdout.write(mergeFindings(input));
}
