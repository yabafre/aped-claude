// Composable Review Lens Pipeline (`[[workflow.lenses]]` + `after:` DAG)
// and base-branch immutable REVIEW.md loader for Cadenz v7.6.
//
// Models Anthropic's two-stage review architecture (Parallel Hunters ->
// Independent Verifier-Voter) with topological wave scheduling, conditional
// file triggers, and immutable base-branch rule enforcement.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { readBaseBranchFile } from './verify-diff.js';

export const LensWhenSchema = z.enum(['always', 'ui-files', 'security-files']).default('always');

export const LensDefinitionSchema = z.object({
  name: z.string().min(1),
  agent: z.string().min(1),
  after: z.array(z.string()).default([]),
  when: LensWhenSchema,
  model: z.enum(['haiku', 'sonnet', 'opus']).optional(),
  effort: z.enum(['low', 'medium', 'high']).optional(),
  description: z.string().optional(),
});

export type LensDefinition = z.infer<typeof LensDefinitionSchema>;

export interface PlannedWave {
  wave: number;
  lenses: LensDefinition[];
}

export interface LensPlanResult {
  ok: boolean;
  activeLenses: string[];
  skippedLenses: Array<{ name: string; reason: string }>;
  waves: PlannedWave[];
  error?: string;
}

export interface BaseReviewRulesResult {
  ok: boolean;
  baseBranch: string;
  reviewPath: string;
  source: 'base-branch' | 'working-tree-unverified' | 'absent';
  tampered: boolean;
  content: string;
  ruleCount: number;
}

export const DEFAULT_REVIEW_LENSES: LensDefinition[] = [
  {
    name: 'blind-hunter',
    agent: 'cadenz-blind-hunter',
    after: [],
    when: 'always',
    effort: 'high',
    description: 'Diff-only adversarial bug hunter (context isolated from author rationale)',
  },
  {
    name: 'edge-case-hunter',
    agent: 'cadenz-edge-case-hunter',
    after: [],
    when: 'always',
    effort: 'high',
    description: 'Boundary, nullability, concurrency, and failure-path auditor',
  },
  {
    name: 'verification-gap',
    agent: 'cadenz-verify-app',
    after: [],
    when: 'always',
    effort: 'medium',
    description: 'Audits tests, E2E/property coverage, and anti-gaming claims',
  },
  {
    name: 'ui-auditor',
    agent: 'cadenz-ui-auditor',
    after: [],
    when: 'ui-files',
    effort: 'medium',
    description: 'Anti-slop UI, accessibility, and design-system coherence check',
  },
  {
    name: 'verifier-voter',
    agent: 'cadenz-verifier-voter',
    after: ['blind-hunter', 'edge-case-hunter', 'verification-gap'],
    when: 'always',
    effort: 'high',
    description: 'Independent post-hunt verifier assigning Important | Nit | Pre-existing + 4-bucket triage',
  },
];

const UI_FILE_RE = /\.(tsx|jsx|vue|svelte|css|scss|less|html)$/i;
const SECURITY_FILE_RE = /(auth|oauth|jwt|crypto|secret|token|security|middleware|policy|rbac|acl|approvals\.yml)/i;

function matchesWhen(when: LensDefinition['when'], changedFiles: string[]): boolean {
  if (when === 'always') return true;
  if (changedFiles.length === 0) return false;
  if (when === 'ui-files') return changedFiles.some((f) => UI_FILE_RE.test(f));
  if (when === 'security-files') return changedFiles.some((f) => SECURITY_FILE_RE.test(f));
  return true;
}

export function parseLensesFromToml(rawToml: string): LensDefinition[] {
  const blocks = rawToml.split(/^\[\[workflow\.lenses\]\]\s*$/m).slice(1);
  const parsed: LensDefinition[] = [];
  for (const block of blocks) {
    // Stop at next top-level TOML section header if present
    const body = block.split(/^\[/m)[0] ?? block;
    const name = body.match(/^\s*name\s*=\s*"([^"]+)"/m)?.[1];
    const agent = body.match(/^\s*agent\s*=\s*"([^"]+)"/m)?.[1];
    if (!name || !agent) continue;
    const afterRaw = body.match(/^\s*after\s*=\s*\[([^\]]*)\]/m)?.[1] ?? '';
    const after = afterRaw
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
    const when = (body.match(/^\s*when\s*=\s*"([^"]+)"/m)?.[1] ?? 'always') as LensDefinition['when'];
    const model = body.match(/^\s*model\s*=\s*"([^"]+)"/m)?.[1] as LensDefinition['model'] | undefined;
    const effort = body.match(/^\s*effort\s*=\s*"([^"]+)"/m)?.[1] as LensDefinition['effort'] | undefined;
    const description = body.match(/^\s*description\s*=\s*"([^"]+)"/m)?.[1];

    parsed.push(
      LensDefinitionSchema.parse({
        name,
        agent,
        after,
        when,
        ...(model ? { model } : {}),
        ...(effort ? { effort } : {}),
        ...(description ? { description } : {}),
      }),
    );
  }
  return parsed;
}

export function planLensWaves(
  lenses: LensDefinition[] = DEFAULT_REVIEW_LENSES,
  changedFiles: string[] = [],
): LensPlanResult {
  const validated = lenses.map((l) => LensDefinitionSchema.parse(l));
  const allNames = new Set(validated.map((l) => l.name));

  // Validate unknown dependencies before scheduling
  for (const lens of validated) {
    for (const dep of lens.after) {
      if (!allNames.has(dep)) {
        return {
          ok: false,
          activeLenses: [],
          skippedLenses: [],
          waves: [],
          error: `Lens "${lens.name}" depends on unknown lens "${dep}" in after: [...]`,
        };
      }
    }
  }

  const active: LensDefinition[] = [];
  const skippedLenses: Array<{ name: string; reason: string }> = [];

  for (const lens of validated) {
    if (matchesWhen(lens.when, changedFiles)) {
      active.push(lens);
    } else {
      skippedLenses.push({ name: lens.name, reason: `condition when="${lens.when}" did not match changed files` });
    }
  }

  const activeSet = new Set(active.map((l) => l.name));
  const completed = new Set<string>();
  const remaining = new Map(active.map((l) => [l.name, l]));
  const waves: PlannedWave[] = [];
  let waveNum = 1;

  while (remaining.size > 0) {
    const ready: LensDefinition[] = [];
    for (const lens of remaining.values()) {
      // Dependencies that were skipped by `when:` are treated as satisfied
      const effectiveDeps = lens.after.filter((d) => activeSet.has(d));
      if (effectiveDeps.every((d) => completed.has(d))) {
        ready.push(lens);
      }
    }

    if (ready.length === 0) {
      return {
        ok: false,
        activeLenses: [],
        skippedLenses,
        waves: [],
        error: `Cycle detected in lens after: dependencies involving: ${[...remaining.keys()].join(', ')}`,
      };
    }

    waves.push({ wave: waveNum++, lenses: ready });
    for (const lens of ready) {
      completed.add(lens.name);
      remaining.delete(lens.name);
    }
  }

  return {
    ok: true,
    activeLenses: active.map((l) => l.name),
    skippedLenses,
    waves,
  };
}

export function loadBaseBranchReviewRules(
  cwd: string,
  baseBranch = 'main',
  reviewPath = 'REVIEW.md',
): BaseReviewRulesResult {
  const baseRead = readBaseBranchFile(cwd, baseBranch, reviewPath);
  const localAbs = join(cwd, reviewPath);
  const localContent = existsSync(localAbs) ? readFileSync(localAbs, 'utf-8') : null;

  if (baseRead.found) {
    const baseContent = baseRead.content;
    const tampered = localContent !== null && localContent.trim() !== baseContent.trim();
    const ruleCount = baseContent
      .split('\n')
      .filter((l: string) => /^\s*[-*]\s+\S/.test(l)).length;
    return {
      ok: true,
      baseBranch,
      reviewPath,
      source: 'base-branch',
      tampered,
      content: baseContent,
      ruleCount,
    };
  }

  if (localContent !== null) {
    const ruleCount = localContent
      .split('\n')
      .filter((l) => /^\s*[-*]\s+\S/.test(l)).length;
    return {
      ok: true,
      baseBranch,
      reviewPath,
      source: 'working-tree-unverified',
      tampered: false,
      content: localContent,
      ruleCount,
    };
  }

  return {
    ok: true,
    baseBranch,
    reviewPath,
    source: 'absent',
    tampered: false,
    content: '',
    ruleCount: 0,
  };
}
