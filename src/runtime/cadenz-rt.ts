#!/usr/bin/env node
// Unified Cadenz v7 zero-dependency runtime CLI (`cadenz-rt.mjs`).
// Bundles all deterministic TypeScript/Zod engines into one tiny (~80 KB)
// self-contained ESM executable scaffolded at `.cadenz/scripts/cadenz-rt.mjs`:
//   cadenz-rt state <status|next|append> ...
//   cadenz-rt custom-config --skill <name> ...
//   cadenz-rt render-skill --skill <name> --template <file> ...
//   cadenz-rt progress <markdown-file>
//   cadenz-rt spec-lint <markdown-file> [--strict]
//   cadenz-rt ui-lint <paths...> [--strict]
//   cadenz-rt merge-findings [findings.json]
//   cadenz-rt git-evidence [--range HEAD~20..HEAD]
//   cadenz-rt recon-citations <markdown-file> [--cwd <repo>]
//   cadenz-rt find-polluter --target <test> <candidates...>

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveCustomization } from './custom-config.js';
import {
  appendHarnessIssue,
  appendPipelineEvent,
  appendStoryEvent,
  cleanLegacyStateYaml,
  computeState,
  migrateYamlToJsonl,
  nextReadyStories,
  renderStateMarkdown,
  withStateLock,
} from './state.js';
import { migrateApedProject } from './migrate-aped.js';
import { shardMarkdownLossless, verifyShardsAgainstSource, writeShardedDocument } from './shard-pro.js';
import { renderSkill } from './render-skill.js';
import { analyzeProgress } from './progress.js';
import { lintSpecMarkdown } from './spec-lint.js';
import { lintUiPaths } from './ui-lint.js';
import { mergeReviewFindings } from './merge-findings.js';
import { collectGitEvidence } from './git-evidence.js';
import { verifyCitations } from './recon-citations.js';
import { bisectPolluter } from './find-polluter.js';
import { compareAbEvalRuns, evaluateSkillTriggers, runHarnessEvals, type AbTrialObservation } from './eval-runner.js';
import { runFreshContextLoop } from './loop-runner.js';
import { runUnhobbleAudit } from './unhobble-audit.js';
import { verifyDiffIntegrity } from './verify-diff.js';
import { evaluateApprovals, loadApprovalsPolicy } from './approvals.js';
import { runDreamConsolidation } from './dream.js';
import {
  DEFAULT_REVIEW_LENSES,
  loadBaseBranchReviewRules,
  parseLensesFromToml,
  planLensWaves,
} from './lens-pipeline.js';
import {
  appendTicketEvent,
  computeTicketTree,
  extractUpstreamContinuity,
  type TicketKind,
  type TicketStatus,
} from './ticket-tree.js';
import { spawnSync } from 'node:child_process';
import type { HarnessIssue, PhaseName, StoryEvent } from './schemas.js';

export const RUNTIME_COMMANDS = [
  'state',
  'custom-config',
  'render-skill',
  'progress',
  'spec-lint',
  'ui-lint',
  'merge-findings',
  'git-evidence',
  'recon-citations',
  'find-polluter',
  'eval',
  'run',
  'unhobble-audit',
  'verify-diff',
  'approvals',
  'dream',
  'report-issue',
  'lens-plan',
  'review-rules',
  'ticket-tree',
  'migrate-aped',
  'shard-pro',
] as const;

export function runRuntimeCli(argv: string[]): number {
  const [sub, ...args] = argv;
  if (!sub || sub === '--help' || sub === '-h') {
    process.stdout.write(
      JSON.stringify({ ok: true, commands: RUNTIME_COMMANDS }, null, 2) + '\n',
    );
    return 0;
  }

  try {
    switch (sub) {
      case 'state': {
        const action = args[0] ?? 'status';
        let projectRoot = process.cwd();
        let cadenzDir = '.cadenz';
        let outputDir = 'docs/cadenz';
        let story = '';
        let kind: StoryEvent['kind'] = 'status';
        let status: StoryEvent['status'];
        let note: string | undefined;
        let branch: string | undefined;
        let worktree: string | undefined;
        let dependsOn: string[] | undefined;
        let phase: PhaseName | undefined;
        let writeFile = false;

        for (let i = 1; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--cadenz-dir' && args[i + 1]) cadenzDir = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--story' && args[i + 1]) story = args[++i]!;
          else if (a === '--kind' && args[i + 1]) kind = args[++i]! as StoryEvent['kind'];
          else if (a === '--status' && args[i + 1]) status = args[++i]! as StoryEvent['status'];
          else if (a === '--phase' && args[i + 1]) phase = args[++i]! as PhaseName;
          else if (a === '--note' && args[i + 1]) note = args[++i]!;
          else if (a === '--branch' && args[i + 1]) branch = args[++i]!;
          else if (a === '--worktree' && args[i + 1]) worktree = args[++i]!;
          else if (a === '--write') writeFile = true;
          else if (a === '--depends-on' && args[i + 1]) {
            dependsOn = args[++i]!.split(',').map((s) => s.trim()).filter(Boolean);
          }
        }
        const eventsDir = join(projectRoot, outputDir, 'events');
        if (action === 'append') {
          if (!story) throw new Error('--story is required for state append');
          const event = withStateLock(projectRoot, cadenzDir, () =>
            appendStoryEvent(eventsDir, { story, kind, status, note, branch, worktree, depends_on: dependsOn }),
          );
          process.stdout.write(JSON.stringify({ ok: true, event }, null, 2) + '\n');
          return 0;
        }
        if (action === 'phase') {
          if (!phase) throw new Error('--phase <name> is required for state phase');
          const event = withStateLock(projectRoot, cadenzDir, () =>
            appendPipelineEvent(eventsDir, { kind: 'phase_change', phase, note }),
          );
          process.stdout.write(JSON.stringify({ ok: true, event }, null, 2) + '\n');
          return 0;
        }
        if (action === 'clean-yaml') {
          const yamlPath = join(projectRoot, outputDir, 'state.yaml');
          const dryRun = args.includes('--dry-run');
          const report = cleanLegacyStateYaml(yamlPath, { dryRun });
          process.stdout.write(JSON.stringify({ ok: true, ...report }, null, 2) + '\n');
          return 0;
        }
        if (action === 'migrate') {
          const yamlPath = join(projectRoot, outputDir, 'state.yaml');
          const cleanFirst = args.includes('--clean-state');
          const cleaned = cleanFirst ? cleanLegacyStateYaml(yamlPath, { dryRun: false }) : undefined;
          const report = withStateLock(projectRoot, cadenzDir, () => migrateYamlToJsonl(yamlPath, eventsDir));
          process.stdout.write(
            JSON.stringify({ ok: true, ...report, ...(cleaned ? { stateCleaned: cleaned } : {}) }, null, 2) + '\n',
          );
          return 0;
        }
        const state = computeState(eventsDir);
        const ready = nextReadyStories(state);
        if (action === 'digest') {
          const md = renderStateMarkdown(state, ready);
          if (writeFile) {
            const outPath = join(projectRoot, 'STATE.md');
            writeFileSync(outPath, md, 'utf-8');
            process.stderr.write(`Wrote ${outPath}\n`);
          } else {
            process.stdout.write(md);
          }
          return 0;
        }
        process.stdout.write(
          JSON.stringify(action === 'next' ? { ok: true, ready } : { ok: true, state, ready }, null, 2) + '\n',
        );
        return 0;
      }

      case 'custom-config': {
        let skillName = 'global';
        let projectRoot = process.cwd();
        let cadenzDir = '.cadenz';
        let defaultsPath: string | undefined;
        let strict = true;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--skill' && args[i + 1]) skillName = args[++i]!;
          else if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--cadenz-dir' && args[i + 1]) cadenzDir = args[++i]!;
          else if (a === '--defaults' && args[i + 1]) defaultsPath = args[++i]!;
          else if (a === '--lenient') strict = false;
        }
        const res = resolveCustomization({ projectRoot, cadenzDir, skillName, defaultsPath, strict });
        process.stdout.write(JSON.stringify({ ok: true, ...res }, null, 2) + '\n');
        return 0;
      }

      case 'render-skill': {
        let skillName = '';
        let templateFile = '';
        let projectRoot = process.cwd();
        let cadenzDir = '.cadenz';
        let includeGitStatus = false;
        let writeSnapshot = true;
        const vars: Record<string, string> = {};
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--skill' && args[i + 1]) skillName = args[++i]!;
          else if (a === '--template' && args[i + 1]) templateFile = args[++i]!;
          else if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--cadenz-dir' && args[i + 1]) cadenzDir = args[++i]!;
          else if (a === '--git-status') includeGitStatus = true;
          else if (a === '--no-snapshot') writeSnapshot = false;
          else if (a === '--set' && args[i + 1]) {
            const kv = args[++i]!;
            const eq = kv.indexOf('=');
            if (eq !== -1) vars[kv.slice(0, eq)] = kv.slice(eq + 1);
          }
        }
        if (!skillName || !templateFile) throw new Error('--skill and --template are required');
        const templateContent = readFileSync(templateFile, 'utf-8');
        const res = renderSkill({ projectRoot, cadenzDir, skillName, templateContent, vars, includeGitStatus, writeSnapshot });
        process.stdout.write(JSON.stringify({ ok: true, ...res }, null, 2) + '\n');
        return 0;
      }

      case 'progress': {
        const target = args[0];
        if (!target) throw new Error('progress requires <markdown-file>');
        const report = analyzeProgress(target, readFileSync(target, 'utf-8'));
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return 0;
      }

      case 'spec-lint': {
        let strict = false;
        let target = '';
        for (const a of args) {
          if (a === '--strict') strict = true;
          else if (!a.startsWith('-')) target = a;
        }
        if (!target) throw new Error('spec-lint requires <markdown-file>');
        const report = lintSpecMarkdown(target, readFileSync(target, 'utf-8'));
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return (strict ? report.issueCount > 0 : !report.ok) ? 1 : 0;
      }

      case 'ui-lint': {
        let strict = false;
        const targets: string[] = [];
        for (const a of args) {
          if (a === '--strict') strict = true;
          else if (!a.startsWith('-')) targets.push(a);
        }
        if (targets.length === 0) targets.push('src');
        const report = lintUiPaths(targets);
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return (strict ? report.issueCount > 0 : !report.ok) ? 1 : 0;
      }

      case 'merge-findings': {
        const fileArg = args[0];
        const rawText = fileArg ? readFileSync(fileArg, 'utf-8') : readFileSync(0, 'utf-8');
        const parsed: unknown = JSON.parse(rawText);
        if (!Array.isArray(parsed)) throw new Error('Input must be a JSON array');
        const report = mergeReviewFindings(parsed);
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return 0;
      }

      case 'git-evidence': {
        let cwd = process.cwd();
        let range = 'HEAD~20..HEAD';
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--cwd' && args[i + 1]) cwd = args[++i]!;
          else if (a === '--range' && args[i + 1]) range = args[++i]!;
        }
        const report = collectGitEvidence(cwd, range);
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return 0;
      }

      case 'recon-citations': {
        let cwd = process.cwd();
        let file = '';
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--cwd' && args[i + 1]) cwd = args[++i]!;
          else if (!a.startsWith('-')) file = a;
        }
        if (!file) throw new Error('recon-citations requires <markdown-file>');
        const report = verifyCitations(cwd, readFileSync(file, 'utf-8'));
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return report.ok ? 0 : 1;
      }

      case 'find-polluter': {
        let target = '';
        let runnerCmd = 'npx vitest run';
        const candidates: string[] = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--target' && args[i + 1]) target = args[++i]!;
          else if (a === '--runner' && args[i + 1]) runnerCmd = args[++i]!;
          else if (!a.startsWith('-')) candidates.push(a);
        }
        if (!target || candidates.length === 0) throw new Error('find-polluter requires --target <test> <candidates...>');
        const [bin, ...baseArgs] = runnerCmd.split(/\s+/).filter(Boolean);
        const result = bisectPolluter(target, candidates, (files) => {
          const r = spawnSync(bin!, [...baseArgs, ...files], { stdio: 'ignore' });
          return r.status === 0;
        });
        process.stdout.write(JSON.stringify(result, null, 2) + '\n');
        return 0;
      }

      case 'eval': {
        let projectRoot = process.cwd();
        let cadenzDir = '.cadenz';
        let outputDir = 'docs/cadenz';
        let k = 3;
        let triggersMode = false;
        let abMode = false;
        const positional: string[] = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--cadenz-dir' && args[i + 1]) cadenzDir = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--k' && args[i + 1]) k = Number.parseInt(args[++i]!, 10) || 3;
          else if (a === '--triggers') triggersMode = true;
          else if (a === '--ab') abMode = true;
          else if (!a.startsWith('-')) positional.push(a);
        }
        if (triggersMode) {
          const skillsDir = join(projectRoot, cadenzDir);
          const report = evaluateSkillTriggers(skillsDir);
          process.stdout.write(JSON.stringify(report, null, 2) + '\n');
          return report.ok ? 0 : 1;
        }
        if (abMode) {
          if (positional.length < 2) {
            throw new Error('eval --ab requires <baseline.json> <candidate.json>');
          }
          const baseline = JSON.parse(readFileSync(positional[0]!, 'utf-8')) as AbTrialObservation[];
          const candidate = JSON.parse(readFileSync(positional[1]!, 'utf-8')) as AbTrialObservation[];
          const comparison = compareAbEvalRuns(baseline, candidate);
          process.stdout.write(
            JSON.stringify(
              { ok: comparison.verdict !== 'REMOVE', skill: positional[2] ?? 'candidate-skill', ...comparison },
              null,
              2,
            ) + '\n',
          );
          return comparison.verdict === 'REMOVE' ? 1 : 0;
        }
        const report = runHarnessEvals({ projectRoot, cadenzDir, outputDir, k });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return report.ok ? 0 : 1;
      }

      case 'run': {
        let story = '';
        let cwd = process.cwd();
        let outputDir = 'docs/cadenz';
        let cadenzDir = '.cadenz';
        let runner: 'claude' | 'codex' = 'claude';
        let maxIterations = 5;
        let circuitBreakerLimit = 3;
        let verifyCmd: string | undefined;
        let permissionMode: 'auto' | 'acceptEdits' | 'bypassPermissions' | undefined;
        let effort: 'low' | 'medium' | 'high' | undefined;
        let model: string | undefined;
        let maxTurns: number | undefined;
        let dryRun = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--story' && args[i + 1]) story = args[++i]!;
          else if (a === '--cwd' && args[i + 1]) cwd = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--cadenz-dir' && args[i + 1]) cadenzDir = args[++i]!;
          else if (a === '--runner' && args[i + 1]) {
            const val = args[++i]!;
            if (val === 'claude' || val === 'codex') runner = val;
          } else if (a === '--max-iterations' && args[i + 1]) {
            maxIterations = Number.parseInt(args[++i]!, 10) || 5;
          } else if (a === '--circuit-breaker' && args[i + 1]) {
            circuitBreakerLimit = Number.parseInt(args[++i]!, 10) || 3;
          } else if (a === '--verify' && args[i + 1]) verifyCmd = args[++i]!;
          else if (a === '--permission-mode' && args[i + 1]) {
            const val = args[++i]!;
            if (val === 'auto' || val === 'acceptEdits' || val === 'bypassPermissions') permissionMode = val;
          } else if (a === '--effort' && args[i + 1]) {
            const val = args[++i]!;
            if (val === 'low' || val === 'medium' || val === 'high') effort = val;
          } else if (a === '--model' && args[i + 1]) model = args[++i]!;
          else if (a === '--max-turns' && args[i + 1]) maxTurns = Number.parseInt(args[++i]!, 10) || undefined;
          else if (a === '--dry-run') dryRun = true;
          else if (!a.startsWith('-') && !story) story = a;
        }
        if (!story) throw new Error('run requires a story key (e.g. cadenz-rt run 1-1-auth --dry-run)');
        const result = runFreshContextLoop({
          story,
          cwd,
          outputDir,
          cadenzDir,
          runner,
          maxIterations,
          circuitBreakerLimit,
          ...(verifyCmd ? { verifyCmd } : {}),
          ...(permissionMode ? { permissionMode } : {}),
          ...(effort ? { effort } : {}),
          ...(model ? { model } : {}),
          ...(maxTurns ? { maxTurns } : {}),
          dryRun,
        });
        process.stdout.write(JSON.stringify(result, null, 2) + '\n');
        return result.status === 'blocked' ? 1 : 0;
      }

      case 'unhobble-audit': {
        let projectRoot = process.cwd();
        let cadenzDir = '.cadenz';
        let outputDir = 'docs/cadenz';
        let includeLedger = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--cadenz-dir' && args[i + 1]) cadenzDir = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--ledger') includeLedger = true;
        }
        const report = runUnhobbleAudit({ projectRoot, cadenzDir, outputDir, includeLedger });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return report.ok ? 0 : 1;
      }

      case 'verify-diff': {
        let diffFile = '';
        let baseBranch = '';
        let cwd = process.cwd();
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--diff' && args[i + 1]) diffFile = args[++i]!;
          else if (a === '--base' && args[i + 1]) baseBranch = args[++i]!;
          else if (a === '--cwd' && args[i + 1]) cwd = args[++i]!;
          else if (!a.startsWith('-') && !diffFile) diffFile = a;
        }
        let diffText = '';
        if (diffFile) {
          diffText = readFileSync(diffFile, 'utf-8');
        } else if (baseBranch) {
          const r = spawnSync('git', ['diff', `${baseBranch}...HEAD`], { cwd, encoding: 'utf-8', maxBuffer: 20 * 1024 * 1024 });
          diffText = r.stdout ?? '';
        } else {
          const r = spawnSync('git', ['diff', 'HEAD'], { cwd, encoding: 'utf-8', maxBuffer: 20 * 1024 * 1024 });
          diffText = r.stdout ?? '';
        }
        const report = verifyDiffIntegrity(diffText);
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return report.ok ? 0 : 1;
      }

      case 'approvals': {
        let cwd = process.cwd();
        let baseBranch = 'main';
        const files: string[] = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--cwd' && args[i + 1]) cwd = args[++i]!;
          else if (a === '--base' && args[i + 1]) baseBranch = args[++i]!;
          else if (a === '--files' && args[i + 1]) {
            files.push(...args[++i]!.split(',').map((s) => s.trim()).filter(Boolean));
          } else if (!a.startsWith('-')) {
            files.push(a);
          }
        }
        const changedFiles =
          files.length > 0
            ? files
            : (spawnSync('git', ['diff', '--name-only', `${baseBranch}...HEAD`], { cwd, encoding: 'utf-8' }).stdout ?? '')
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean);
        const { policy, source } = loadApprovalsPolicy({ cwd, baseBranch });
        const result = evaluateApprovals({ changedFiles, policy, policySource: source });
        process.stdout.write(JSON.stringify({ ok: !result.wouldBlockMerge, ...result }, null, 2) + '\n');
        return result.wouldBlockMerge ? 1 : 0;
      }

      case 'dream': {
        let projectRoot = process.cwd();
        let outputDir = 'docs/cadenz';
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
        }
        const report = runDreamConsolidation({ projectRoot, outputDir });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return 0;
      }

      case 'report-issue': {
        let projectRoot = process.cwd();
        let outputDir = 'docs/cadenz';
        let kind: HarnessIssue['kind'] = 'other';
        let story: string | undefined;
        let summary = '';
        let command: string | undefined;
        let evidence: string | undefined;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--kind' && args[i + 1]) kind = args[++i]! as HarnessIssue['kind'];
          else if (a === '--story' && args[i + 1]) story = args[++i]!;
          else if (a === '--summary' && args[i + 1]) summary = args[++i]!;
          else if (a === '--command' && args[i + 1]) command = args[++i]!;
          else if (a === '--evidence' && args[i + 1]) evidence = args[++i]!;
        }
        if (!summary) throw new Error('report-issue requires --summary "<description>"');
        const eventsDir = join(projectRoot, outputDir, 'events');
        const issue = appendHarnessIssue(eventsDir, { kind, story, summary, command, evidence });
        process.stdout.write(JSON.stringify({ ok: true, issue }, null, 2) + '\n');
        return 0;
      }

      case 'lens-plan': {
        let configPath = '';
        const files: string[] = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--config' && args[i + 1]) configPath = args[++i]!;
          else if (a === '--files' && args[i + 1]) {
            files.push(...args[++i]!.split(',').map((s) => s.trim()).filter(Boolean));
          } else if (!a.startsWith('-')) {
            files.push(a);
          }
        }
        const lenses = configPath ? parseLensesFromToml(readFileSync(configPath, 'utf-8')) : DEFAULT_REVIEW_LENSES;
        const plan = planLensWaves(lenses.length > 0 ? lenses : DEFAULT_REVIEW_LENSES, files);
        process.stdout.write(JSON.stringify(plan, null, 2) + '\n');
        return plan.ok ? 0 : 1;
      }

      case 'review-rules': {
        let cwd = process.cwd();
        let baseBranch = 'main';
        let reviewPath = 'REVIEW.md';
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--cwd' && args[i + 1]) cwd = args[++i]!;
          else if (a === '--base' && args[i + 1]) baseBranch = args[++i]!;
          else if (a === '--path' && args[i + 1]) reviewPath = args[++i]!;
        }
        const res = loadBaseBranchReviewRules(cwd, baseBranch, reviewPath);
        process.stdout.write(JSON.stringify(res, null, 2) + '\n');
        return res.tampered ? 1 : 0;
      }

      case 'ticket-tree': {
        const action = args[0] ?? 'status';
        let projectRoot = process.cwd();
        let outputDir = 'docs/cadenz';
        let id = '';
        let kind: TicketKind = 'story';
        let title = '';
        let parent: string | null = null;
        let status: TicketStatus = 'draft';
        let dependsOn: string[] = [];
        let planPath: string | undefined;
        let epicPrefix: string | undefined;
        for (let i = 1; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--id' && args[i + 1]) id = args[++i]!;
          else if (a === '--kind' && args[i + 1]) kind = args[++i]! as TicketKind;
          else if (a === '--title' && args[i + 1]) title = args[++i]!;
          else if (a === '--parent' && args[i + 1]) parent = args[++i]!;
          else if (a === '--status' && args[i + 1]) status = args[++i]! as TicketStatus;
          else if (a === '--plan' && args[i + 1]) planPath = args[++i]!;
          else if (a === '--epic' && args[i + 1]) epicPrefix = args[++i]!;
          else if (a === '--depends-on' && args[i + 1]) {
            dependsOn = args[++i]!.split(',').map((s) => s.trim()).filter(Boolean);
          }
        }
        const eventsDir = join(projectRoot, outputDir, 'events');
        if (action === 'append') {
          if (!id || !title) throw new Error('ticket-tree append requires --id and --title');
          const event = appendTicketEvent(eventsDir, {
            id,
            kind,
            title,
            parent,
            status,
            depends_on: dependsOn,
            plan_path: planPath,
          });
          process.stdout.write(JSON.stringify({ ok: true, event }, null, 2) + '\n');
          return 0;
        }
        if (action === 'continuity') {
          const snippets = extractUpstreamContinuity(projectRoot, outputDir, epicPrefix);
          process.stdout.write(JSON.stringify({ ok: true, snippets }, null, 2) + '\n');
          return 0;
        }
        const tree = computeTicketTree(eventsDir);
        process.stdout.write(JSON.stringify({ ok: true, ...tree }, null, 2) + '\n');
        return 0;
      }

      case 'migrate-aped': {
        let projectRoot = process.cwd();
        let outputDir = 'docs/cadenz';
        let apply = false;
        let cleanState = false;
        let migrateJsonl = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--root' && args[i + 1]) projectRoot = args[++i]!;
          else if (a === '--output-dir' && args[i + 1]) outputDir = args[++i]!;
          else if (a === '--apply') apply = true;
          else if (a === '--clean-state') cleanState = true;
          else if (a === '--migrate-jsonl') migrateJsonl = true;
        }
        const report = migrateApedProject({ projectRoot, outputDir, apply, cleanState, migrateJsonl });
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return 0;
      }

      case 'shard-pro': {
        const subAction = args[0] === 'verify' ? 'verify' : 'shard';
        let file = '';
        let outDir = '';
        let apply = false;
        const startIdx = args[0] === 'verify' || args[0] === 'shard' ? 1 : 0;
        for (let i = startIdx; i < args.length; i++) {
          const a = args[i]!;
          if (a === '--file' && args[i + 1]) file = args[++i]!;
          else if ((a === '--out-dir' || a === '--shard-dir') && args[i + 1]) outDir = args[++i]!;
          else if (a === '--apply') apply = true;
          else if (!a.startsWith('-') && !file) file = a;
        }
        if (!file) throw new Error('shard-pro requires a markdown file path (e.g. cadenz-rt shard-pro docs/cadenz/prd.md)');
        if (subAction === 'verify') {
          if (!outDir) throw new Error('shard-pro verify requires --shard-dir <dir>');
          const res = verifyShardsAgainstSource(file, outDir);
          process.stdout.write(JSON.stringify(res, null, 2) + '\n');
          return res.ok ? 0 : 1;
        }
        if (apply) {
          const targetDir = outDir || file.replace(/\.md$/i, '');
          const plan = writeShardedDocument(file, targetDir);
          process.stdout.write(
            JSON.stringify(
              {
                ok: plan.ok,
                writtenTo: targetDir,
                sourceFile: plan.sourceFile,
                totalLines: plan.totalLines,
                shardCount: plan.shardCount,
                losslessVerified: plan.losslessVerified,
                files: plan.shards.map((s) => s.fileName),
              },
              null,
              2,
            ) + '\n',
          );
          return plan.ok ? 0 : 1;
        }
        const plan = shardMarkdownLossless(file, readFileSync(file, 'utf-8'));
        process.stdout.write(
          JSON.stringify(
            {
              ok: plan.ok,
              dryRun: true,
              sourceFile: plan.sourceFile,
              totalLines: plan.totalLines,
              shardCount: plan.shardCount,
              losslessVerified: plan.losslessVerified,
              files: plan.shards.map((s) => ({ fileName: s.fileName, heading: s.heading, lineCount: s.lineCount })),
            },
            null,
            2,
          ) + '\n',
        );
        return plan.ok ? 0 : 1;
      }

      default:
        throw new Error(`Unknown cadenz-rt command "${sub}". Known: ${RUNTIME_COMMANDS.join(', ')}`);
    }
  } catch (err) {
    console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return 1;
  }
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  const resolvedHref = pathToFileURL(resolve(process.argv[1])).href;
  if (import.meta.url === resolvedHref) return true;
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  process.exit(runRuntimeCli(process.argv.slice(2)));
}
