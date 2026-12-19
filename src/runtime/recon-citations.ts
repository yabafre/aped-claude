#!/usr/bin/env node
// Git-anchored citation verifier & staleness detector for `cadenz-recon` and `cadenz-context`.
// Parses citations of shape: `path/to/file.ts:42 (symbolName) @ abc1234`
// or `path/to/file.ts:42 @ abc1234`, verifies existence at <sha>, and checks
// whether the cited file has changed between <sha> and HEAD.

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface CitationCheck {
  raw: string;
  file: string;
  line: number;
  symbol?: string;
  sha: string;
  validAtSha: boolean;
  stale: boolean;
  reason?: string;
}

export interface CitationReport {
  ok: boolean;
  total: number;
  valid: number;
  invalid: number;
  stale: number;
  citations: CitationCheck[];
}

const CITATION_RE =
  /`?([A-Za-z0-9_./-]+\.[A-Za-z0-9]+):(\d+)(?:\s*\(([^)]+)\))?\s*@\s*([0-9a-f]{7,40})`?/g;

export function extractCitations(markdown: string): Array<{
  raw: string;
  file: string;
  line: number;
  symbol?: string;
  sha: string;
}> {
  const out: Array<{ raw: string; file: string; line: number; symbol?: string; sha: string }> = [];
  CITATION_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CITATION_RE.exec(markdown)) !== null) {
    out.push({
      raw: m[0],
      file: m[1]!,
      line: Number.parseInt(m[2]!, 10),
      symbol: m[3]?.trim(),
      sha: m[4]!,
    });
  }
  return out;
}

export function verifyCitations(cwd: string, markdown: string): CitationReport {
  const parsed = extractCitations(markdown);
  const results: CitationCheck[] = [];

  for (const c of parsed) {
    const show = spawnSync('git', ['show', `${c.sha}:${c.file}`], { cwd, encoding: 'utf-8' });
    if (show.status !== 0) {
      results.push({
        ...c,
        validAtSha: false,
        stale: true,
        reason: `File ${c.file} not found at ${c.sha}`,
      });
      continue;
    }

    const lines = show.stdout.split('\n');
    if (c.line < 1 || c.line > lines.length) {
      results.push({
        ...c,
        validAtSha: false,
        stale: true,
        reason: `Line ${c.line} out of bounds (file has ${lines.length} lines at ${c.sha})`,
      });
      continue;
    }

    // Check symbol presence near cited line (±3 lines window)
    let validAtSha = true;
    let reason: string | undefined;
    if (c.symbol) {
      const start = Math.max(0, c.line - 4);
      const end = Math.min(lines.length, c.line + 3);
      const windowText = lines.slice(start, end).join('\n');
      if (!windowText.includes(c.symbol)) {
        validAtSha = false;
        reason = `Symbol "${c.symbol}" not found near line ${c.line} at ${c.sha}`;
      }
    }

    // Staleness check against HEAD
    const diff = spawnSync('git', ['diff', '--name-only', `${c.sha}..HEAD`, '--', c.file], {
      cwd,
      encoding: 'utf-8',
    });
    const stale = diff.status === 0 && diff.stdout.trim().length > 0;

    results.push({
      ...c,
      validAtSha,
      stale,
      reason,
    });
  }

  const valid = results.filter((r) => r.validAtSha).length;
  const invalid = results.length - valid;
  const stale = results.filter((r) => r.stale).length;

  return {
    ok: invalid === 0,
    total: results.length,
    valid,
    invalid,
    stale,
    citations: results,
  };
}
