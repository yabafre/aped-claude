#!/usr/bin/env node
// Deterministic EARS + ASD-STE100 + Placeholder Spec Linter for Cadenz v7.
// Fence-aware markdown parser checking requirement clauses without LLM guesswork.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LintIssue } from './schemas.js';

const VAGUE_QUALIFIERS = [
  'fast',
  'quickly',
  'seamlessly',
  'seamless',
  'robust',
  'gracefully',
  'user-friendly',
  'intuitive',
  'easily',
  'efficiently',
  'etc.',
  'and so on',
];

const VAGUE_RE = new RegExp(`\\b(${VAGUE_QUALIFIERS.map((w) => w.replace('.', '\\.')).join('|')})\\b`, 'i');
const PLACEHOLDER_RE = /\b(TODO|TBD|FIXME|XXX|PLACEHOLDER)\b|\[\s*(?:TBD|TODO|INSERT|FILL)\b/i;
const REQ_LINE_RE = /^\s*(?:[-*]\s*)?(?:\*\*)?(?:FR|NFR|REQ|INV|AC)-\d+(?:\.\d+)*(?:\*\*)?[:\s]+(.+)$/;
const EARS_PREFIX_RE = /^(?:When\b|While\b|Where\b|If\b|The\s+\S+.*\bshall\b)/i;

export interface SpecLintReport {
  ok: boolean;
  file: string;
  issueCount: number;
  issues: LintIssue[];
}

export function lintSpecMarkdown(filePath: string, content: string): SpecLintReport {
  const issues: LintIssue[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let inFrontmatter = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i]!;
    const trimmed = line.trim();

    if (i === 0 && trimmed === '---') {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === '---') inFrontmatter = false;
      continue;
    }
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (inFence || trimmed.startsWith('<!--')) continue;

    // 1. Unresolved placeholders anywhere outside code fences
    if (PLACEHOLDER_RE.test(line)) {
      issues.push({
        rule: 'spec-no-placeholder',
        severity: 'HIGH',
        file: filePath,
        line: lineNum,
        message: 'Unresolved placeholder (TODO/TBD/FIXME) in specification.',
        snippet: trimmed.slice(0, 120),
      });
    }

    // 2. Requirement clauses (FR-*, NFR-*, REQ-*, INV-*, AC-*)
    const reqMatch = line.match(REQ_LINE_RE);
    if (!reqMatch) continue;
    const body = reqMatch[1]!.trim();

    // EARS pattern check
    if (!EARS_PREFIX_RE.test(body) && /\bshall\b/i.test(body) === false) {
      issues.push({
        rule: 'ears-missing-pattern',
        severity: 'MEDIUM',
        file: filePath,
        line: lineNum,
        message: 'Requirement clause does not follow EARS syntax (When/While/Where/If ... shall ...).',
        snippet: trimmed.slice(0, 120),
      });
    }

    // Multiple `shall` in a single requirement
    const shallMatches = body.match(/\bshall\b/gi);
    if (shallMatches && shallMatches.length > 1) {
      issues.push({
        rule: 'ears-multiple-shall',
        severity: 'MEDIUM',
        file: filePath,
        line: lineNum,
        message: `Requirement contains ${shallMatches.length} "shall" verbs; split into atomic clauses.`,
        snippet: trimmed.slice(0, 120),
      });
    }

    // Passive voice `shall be <past-participle>`
    if (/\bshall\s+be\s+[a-z]+ed\b/i.test(body)) {
      issues.push({
        rule: 'ste-passive-shall',
        severity: 'LOW',
        file: filePath,
        line: lineNum,
        message: 'Passive voice ("shall be <verb>ed"); name the system/actor explicitly.',
        snippet: trimmed.slice(0, 120),
      });
    }

    // Sentence length > 25 words (ASD-STE100)
    const words = body.split(/\s+/).filter(Boolean);
    if (words.length > 25) {
      issues.push({
        rule: 'ste-sentence-length',
        severity: 'LOW',
        file: filePath,
        line: lineNum,
        message: `Requirement clause is ${words.length} words (max recommended: 25 words).`,
        snippet: trimmed.slice(0, 120),
      });
    }

    // Vague qualifiers without measurable thresholds
    const vague = body.match(VAGUE_RE);
    if (vague) {
      issues.push({
        rule: 'ste-vague-qualifier',
        severity: 'MEDIUM',
        file: filePath,
        line: lineNum,
        message: `Vague qualifier "${vague[1]}" detected; replace with a verifiable metric or observable condition.`,
        snippet: trimmed.slice(0, 120),
      });
    }
  }

  const hasHigh = issues.some((x) => x.severity === 'HIGH' || x.severity === 'CRITICAL');
  return {
    ok: !hasHigh,
    file: filePath,
    issueCount: issues.length,
    issues,
  };
}
