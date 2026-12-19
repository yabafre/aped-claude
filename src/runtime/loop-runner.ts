// Fresh-context autonomous iteration loop runner (v7.1.0+, Ralph Wiggum pattern).
// Drives bounded headless iterations via `claude -p` or `codex exec`, verifies
// each iteration with an objective command, trips a circuit breaker after N
// consecutive identical failures (default 3 → escalate to cadenz-debug), and
// appends conflict-free JSONL events via state.ts.

import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { z } from 'zod';
import { appendRunMetric, appendStoryEvent } from './state.js';

export const LoopRunnerOptionsSchema = z.object({
  story: z.string().min(1),
  cwd: z.string().min(1),
  outputDir: z.string().default('docs/cadenz'),
  cadenzDir: z.string().default('.cadenz'),
  runner: z.enum(['claude', 'codex']).default('claude'),
  maxIterations: z.number().int().min(1).max(20).default(5),
  circuitBreakerLimit: z.number().int().min(1).max(10).default(3),
  verifyCmd: z.string().optional(),
  permissionMode: z.enum(['auto', 'acceptEdits', 'bypassPermissions']).optional(),
  effort: z.enum(['low', 'medium', 'high']).optional(),
  model: z.string().optional(),
  maxTurns: z.number().int().min(1).max(200).optional(),
  dryRun: z.boolean().default(false),
});

export type LoopRunnerOptions = z.infer<typeof LoopRunnerOptionsSchema>;

export interface IterationOutcome {
  iteration: number;
  runnerExitCode: number;
  verifyExitCode: number | null;
  passed: boolean;
  failureSignature: string | null;
  summary: string;
}

export interface LoopRunnerResult {
  story: string;
  runner: 'claude' | 'codex';
  status: 'complete' | 'blocked' | 'dry-run';
  reason: string;
  iterations: IterationOutcome[];
  commandPreview: { bin: string; args: string[] };
}

export type CommandExecutor = (
  bin: string,
  args: string[],
  cwd: string,
) => { exitCode: number; stdout: string; stderr: string };

export function normalizeFailureSignature(raw: string): string {
  const cleaned = raw
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/\b\d+(\.\d+)?(ms|s)\b/g, '<t>')
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?Z?/g, '<ts>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
  return createHash('sha256').update(cleaned).digest('hex').slice(0, 12);
}

export function buildRunnerCommand(
  runner: 'claude' | 'codex',
  story: string,
  iteration: number,
  maxIterations: number,
  lastFailure?: string,
  extra?: {
    cadenzDir?: string;
    permissionMode?: 'auto' | 'acceptEdits' | 'bypassPermissions';
    effort?: 'low' | 'medium' | 'high';
    model?: string;
    maxTurns?: number;
  },
): { bin: string; args: string[] } {
  const cadenzDir = extra?.cadenzDir ?? '.cadenz';
  const feedback = lastFailure
    ? ` Previous iteration failed with: ${lastFailure.slice(0, 300)}.`
    : '';
  const prompt =
    `Run cadenz-build-auto for story ${story} (fresh-context iteration ${iteration}/${maxIterations}).` +
    feedback +
    ' Follow TDD Confirmed RED, verify with tests, and stop cleanly.' +
    ` If you hit an environment, missing-file, credential, or tool defect, report it via \`node ${cadenzDir}/scripts/cadenz-rt.mjs report-issue --story ${story} --kind <kind> --summary "<reason>"\`.`;

  if (runner === 'codex') {
    return { bin: 'codex', args: ['exec', prompt] };
  }
  const args: string[] = ['-p', prompt];
  if (extra?.permissionMode) args.push('--permission-mode', extra.permissionMode);
  if (extra?.effort) args.push('--effort', extra.effort);
  if (extra?.model) args.push('--model', extra.model);
  if (extra?.maxTurns) args.push('--max-turns', String(extra.maxTurns));
  return { bin: 'claude', args };
}

const defaultExecutor: CommandExecutor = (bin, args, cwd) => {
  const r = spawnSync(bin, args, { cwd, encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 });
  return {
    exitCode: r.status ?? 1,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
  };
};

export function runFreshContextLoop(
  rawOpts: Partial<LoopRunnerOptions> & { story: string; cwd: string },
  executor: CommandExecutor = defaultExecutor,
): LoopRunnerResult {
  const opts = LoopRunnerOptionsSchema.parse(rawOpts);
  const cmdExtra = {
    cadenzDir: opts.cadenzDir,
    permissionMode: opts.permissionMode,
    effort: opts.effort,
    model: opts.model,
    maxTurns: opts.maxTurns,
  };
  const preview = buildRunnerCommand(opts.runner, opts.story, 1, opts.maxIterations, undefined, cmdExtra);

  if (opts.dryRun) {
    return {
      story: opts.story,
      runner: opts.runner,
      status: 'dry-run',
      reason: `Dry run: would execute up to ${opts.maxIterations} fresh-context iteration(s) via ${opts.runner}.`,
      iterations: [],
      commandPreview: preview,
    };
  }

  const startedMs = Date.now();
  const eventsDir = join(opts.cwd, opts.outputDir, 'events');
  const iterations: IterationOutcome[] = [];
  let consecutiveSameFailure = 0;
  let lastSig: string | null = null;
  let lastFailureText = '';

  appendStoryEvent(eventsDir, {
    story: opts.story,
    kind: 'status',
    status: 'in-progress',
    note: `Started fresh-context loop (runner=${opts.runner}, max=${opts.maxIterations})`,
  });

  for (let i = 1; i <= opts.maxIterations; i++) {
    const cmd = buildRunnerCommand(opts.runner, opts.story, i, opts.maxIterations, lastFailureText || undefined, cmdExtra);
    const runRes = executor(cmd.bin, cmd.args, opts.cwd);

    let verifyExitCode: number | null = null;
    let verifyOutput = '';
    if (runRes.exitCode === 0 && opts.verifyCmd) {
      const vRes = executor('sh', ['-c', opts.verifyCmd], opts.cwd);
      verifyExitCode = vRes.exitCode;
      verifyOutput = `${vRes.stderr}\n${vRes.stdout}`.trim();
    }

    const passed = runRes.exitCode === 0 && (verifyExitCode === null || verifyExitCode === 0);
    if (passed) {
      iterations.push({
        iteration: i,
        runnerExitCode: runRes.exitCode,
        verifyExitCode,
        passed: true,
        failureSignature: null,
        summary: 'Iteration passed verification.',
      });
      appendStoryEvent(eventsDir, {
        story: opts.story,
        kind: 'done',
        status: 'done',
        note: `Completed in ${i}/${opts.maxIterations} iteration(s) via ${opts.runner}`,
      });
      appendRunMetric(eventsDir, {
        story: opts.story,
        runner: opts.runner,
        status: 'complete',
        iterations: i,
        duration_ms: Date.now() - startedMs,
        failure_signature: null,
        ...(opts.effort ? { effort: opts.effort } : {}),
        ...(opts.model ? { model: opts.model } : {}),
      });
      return {
        story: opts.story,
        runner: opts.runner,
        status: 'complete',
        reason: `Story ${opts.story} passed on iteration ${i}/${opts.maxIterations}.`,
        iterations,
        commandPreview: preview,
      };
    }

    const rawErr =
      verifyExitCode !== null && verifyExitCode !== 0
        ? verifyOutput
        : `${runRes.stderr}\n${runRes.stdout}`.trim() || `exit ${runRes.exitCode}`;
    const sig = normalizeFailureSignature(rawErr);
    if (sig === lastSig) {
      consecutiveSameFailure += 1;
    } else {
      lastSig = sig;
      consecutiveSameFailure = 1;
    }
    lastFailureText = rawErr;

    iterations.push({
      iteration: i,
      runnerExitCode: runRes.exitCode,
      verifyExitCode,
      passed: false,
      failureSignature: sig,
      summary: rawErr.slice(0, 200),
    });

    if (consecutiveSameFailure >= opts.circuitBreakerLimit) {
      const reason = `Circuit breaker tripped after ${consecutiveSameFailure} identical failures (sig=${sig}). Escalate to cadenz-debug.`;
      appendStoryEvent(eventsDir, {
        story: opts.story,
        kind: 'blocked',
        status: 'blocked',
        note: reason,
      });
      appendRunMetric(eventsDir, {
        story: opts.story,
        runner: opts.runner,
        status: 'blocked',
        iterations: i,
        duration_ms: Date.now() - startedMs,
        failure_signature: sig,
        ...(opts.effort ? { effort: opts.effort } : {}),
        ...(opts.model ? { model: opts.model } : {}),
      });
      return {
        story: opts.story,
        runner: opts.runner,
        status: 'blocked',
        reason,
        iterations,
        commandPreview: preview,
      };
    }
  }

  const reason = `Reached max iterations (${opts.maxIterations}) without passing verification.`;
  appendStoryEvent(eventsDir, {
    story: opts.story,
    kind: 'blocked',
    status: 'blocked',
    note: reason,
  });
  appendRunMetric(eventsDir, {
    story: opts.story,
    runner: opts.runner,
    status: 'blocked',
    iterations: opts.maxIterations,
    duration_ms: Date.now() - startedMs,
    failure_signature: lastSig,
    ...(opts.effort ? { effort: opts.effort } : {}),
    ...(opts.model ? { model: opts.model } : {}),
  });
  return {
    story: opts.story,
    runner: opts.runner,
    status: 'blocked',
    reason,
    iterations,
    commandPreview: preview,
  };
}
