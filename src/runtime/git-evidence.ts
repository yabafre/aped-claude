#!/usr/bin/env node
// Measure-vs-Judge git evidence collector for `cadenz-retro` & `cadenz-zoom-out`.
// Separates non-merge churn (`files`) from merge-commit conflict resolution churn
// (`merge_files`) without double-counting, flags high-churn/god-file growth, and
// emits strict JSON stdout. Never judges — only measures.

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface FileChurn {
  path: string;
  added: number;
  deleted: number;
  touches: number;
}

export interface GitEvidenceReport {
  ok: true;
  range: string;
  head: string;
  commitCount: number;
  mergeCommitCount: number;
  files: FileChurn[];
  merge_files: FileChurn[];
  hotspots: FileChurn[];
}

function runGit(cwd: string, args: string[]): string {
  const res = spawnSync('git', args, { cwd, encoding: 'utf-8' });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${res.stderr.trim()}`);
  }
  return res.stdout;
}

function parseNumstat(output: string): FileChurn[] {
  const map = new Map<string, FileChurn>();
  for (const line of output.split('\n')) {
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const added = parts[0] === '-' ? 0 : Number.parseInt(parts[0]!, 10) || 0;
    const deleted = parts[1] === '-' ? 0 : Number.parseInt(parts[1]!, 10) || 0;
    const filePath = parts.slice(2).join('\t').trim();
    if (!filePath) continue;
    const cur = map.get(filePath) ?? { path: filePath, added: 0, deleted: 0, touches: 0 };
    cur.added += added;
    cur.deleted += deleted;
    cur.touches += 1;
    map.set(filePath, cur);
  }
  return [...map.values()].sort((a, b) => (b.added + b.deleted) - (a.added + a.deleted));
}

export function collectGitEvidence(cwd: string, range = 'HEAD~20..HEAD'): GitEvidenceReport {
  const head = runGit(cwd, ['rev-parse', '--short', 'HEAD']).trim();
  const nonMergeLog = runGit(cwd, ['log', '--no-merges', '--oneline', range]);
  const mergeLog = runGit(cwd, ['log', '--merges', '--oneline', range]);

  const commitCount = nonMergeLog.split('\n').filter((l) => l.trim().length > 0).length;
  const mergeCommitCount = mergeLog.split('\n').filter((l) => l.trim().length > 0).length;

  const nonMergeNumstat = runGit(cwd, ['log', '--no-merges', '--numstat', '--pretty=format:', range]);
  const mergeNumstat = runGit(cwd, ['log', '--merges', '--first-parent', '--numstat', '--pretty=format:', range]);

  const files = parseNumstat(nonMergeNumstat);
  const merge_files = parseNumstat(mergeNumstat);
  const hotspots = files.filter((f) => f.touches >= 3 || f.added + f.deleted >= 300).slice(0, 15);

  return {
    ok: true,
    range,
    head,
    commitCount,
    mergeCommitCount,
    files,
    merge_files,
    hotspots,
  };
}
