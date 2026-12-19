#!/usr/bin/env node
// Deterministic review-findings aggregator & root-cause deduplicator for Cadenz v7.
// Accepts JSON array (stdin or file) of reviewer findings, deduplicates by shared
// root_cause (or normalized file:line+issue key), preserves multi-lens provenance
// (e.g. "blind-hunter+edge-case-hunter"), and ranks by severity.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ReviewFindingSchema, type ReviewFinding, type Severity } from './schemas.js';

const SEVERITY_ORDER: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

export interface MergedFinding {
  id: string;
  severity: Severity;
  file: string;
  line: number;
  root_cause: string;
  issue: string;
  provenance: string[];
  evidence: string[];
  suggested_fix?: string;
}

export interface MergeFindingsReport {
  ok: true;
  rawCount: number;
  mergedCount: number;
  bySeverity: Record<Severity, number>;
  findings: MergedFinding[];
}

function normalizeRootCause(f: ReviewFinding): string {
  if (f.root_cause && f.root_cause.trim()) {
    return f.root_cause.trim().toLowerCase().replace(/\s+/g, ' ');
  }
  const normalizedIssue = f.issue
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${f.file}:${f.line}:${normalizedIssue}`;
}

export function mergeReviewFindings(rawItems: unknown[]): MergeFindingsReport {
  const parsed = rawItems.map((item) => ReviewFindingSchema.parse(item));
  const byCause = new Map<string, MergedFinding>();

  for (const f of parsed) {
    const key = normalizeRootCause(f);
    const sev: Severity = f.severity ?? 'MEDIUM';
    const existing = byCause.get(key);
    if (!existing) {
      byCause.set(key, {
        id: '',
        severity: sev,
        file: f.file,
        line: f.line,
        root_cause: f.root_cause ?? key,
        issue: f.issue,
        provenance: [f.auditor],
        evidence: f.evidence ? [f.evidence] : [],
        suggested_fix: f.suggested_fix,
      });
    } else {
      if (!existing.provenance.includes(f.auditor)) {
        existing.provenance.push(f.auditor);
      }
      if (f.evidence && !existing.evidence.includes(f.evidence)) {
        existing.evidence.push(f.evidence);
      }
      if (SEVERITY_ORDER[sev] < SEVERITY_ORDER[existing.severity]) {
        existing.severity = sev;
      }
      if (!existing.suggested_fix && f.suggested_fix) {
        existing.suggested_fix = f.suggested_fix;
      }
    }
  }

  const merged = [...byCause.values()].sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    const fileDiff = a.file.localeCompare(b.file);
    if (fileDiff !== 0) return fileDiff;
    return a.line - b.line;
  });

  const bySeverity: Record<Severity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
    INFO: 0,
  };
  merged.forEach((item, idx) => {
    item.id = `F${idx + 1}`;
    bySeverity[item.severity]++;
  });

  return {
    ok: true,
    rawCount: parsed.length,
    mergedCount: merged.length,
    bySeverity,
    findings: merged,
  };
}
