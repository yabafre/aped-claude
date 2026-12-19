#!/usr/bin/env node
// Cross-platform Node/TS test-polluter bisector for `cadenz-debug`.
// Given a failing target test and a list of candidate tests, binary-searches
// for the smallest subset that reproduces the state pollution failure.

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface PolluterResult {
  ok: true;
  target: string;
  polluter: string | null;
  steps: number;
  note: string;
}

export type TestRunnerFn = (files: string[]) => boolean;

export function bisectPolluter(
  target: string,
  candidates: string[],
  passes: TestRunnerFn,
): PolluterResult {
  let steps = 0;

  // Verify target passes in isolation first
  steps++;
  if (!passes([target])) {
    return {
      ok: true,
      target,
      polluter: null,
      steps,
      note: 'Target test fails even in isolation — not a cross-test polluter.',
    };
  }

  // Verify failure reproduces with full candidate list
  steps++;
  if (passes([...candidates, target])) {
    return {
      ok: true,
      target,
      polluter: null,
      steps,
      note: 'Target test passes with all candidates — pollution did not reproduce.',
    };
  }

  let pool = [...candidates];
  while (pool.length > 1) {
    const mid = Math.floor(pool.length / 2);
    const left = pool.slice(0, mid);
    const right = pool.slice(mid);
    steps++;
    if (!passes([...left, target])) {
      pool = left;
    } else {
      pool = right;
    }
  }

  return {
    ok: true,
    target,
    polluter: pool[0] ?? null,
    steps,
    note: pool[0]
      ? `Isolated polluter "${pool[0]}" in ${steps} test runs.`
      : 'No single polluter isolated (may require multi-file interaction).',
  };
}
