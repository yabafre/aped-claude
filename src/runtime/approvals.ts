// Risk-Based PR Approval Policy Evaluator (v7.4).
// Reads `.claude/approvals.yml` (strictly from the immutable base branch by default)
// and classifies a list of changed files into risk tiers:
//   - tier 0 (`auto`): 0 human approvals required when CI + AI review pass
//   - tier 1 (`one-human`): 1 human reviewer required
//   - tier 2 (`two-humans`): 2 human reviewers required (sensitive/security paths)
//
// Starts in `mode: observe` by default so teams can audit decisions before switching
// to `mode: enforce`. Also computes a deterministic shape hash so minor follow-up
// fix commits within the same file scope & tier do not trigger redundant re-approval.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBaseBranchFile } from './verify-diff.js';

export type ApprovalMode = 'off' | 'observe' | 'enforce';

export interface ApprovalRule {
  name: string;
  tier: 0 | 1 | 2;
  required_humans: number;
  paths: string[];
  reason?: string;
}

export interface ApprovalsPolicy {
  version: number;
  mode: ApprovalMode;
  default_tier: 0 | 1 | 2;
  rules: ApprovalRule[];
}

export interface ApprovalEvaluation {
  mode: ApprovalMode;
  policySource: 'base-branch' | 'local' | 'default';
  tier: 0 | 1 | 2;
  requiredHumans: number;
  autoApproveEligible: boolean;
  wouldBlockMerge: boolean;
  matchedRules: Array<{ rule: string; tier: 0 | 1 | 2; files: string[]; reason?: string }>;
  unmatchedFiles: string[];
  shapeHash: string;
  policyTampered: boolean;
}

export const DEFAULT_APPROVALS_POLICY: ApprovalsPolicy = {
  version: 1,
  mode: 'observe',
  default_tier: 1,
  rules: [
    {
      name: 'security-and-policy',
      tier: 2,
      required_humans: 2,
      paths: [
        '.claude/approvals.yml',
        '.claude/approvals.yaml',
        '.github/workflows/**',
        '**/REVIEW.md',
        '**/auth/**',
        '**/security/**',
        '**/migrations/**',
        '**/payments/**',
        '**/billing/**',
      ],
      reason: 'Security boundaries, CI pipelines, migrations, and review/approval policies always require two human approvals.',
    },
    {
      name: 'docs-and-safe-chores',
      tier: 0,
      required_humans: 0,
      paths: ['docs/**', '*.md', 'README.md', 'CHANGELOG.md', 'LICENSE'],
      reason: 'Documentation-only changes are eligible for automated approval once checks pass.',
    },
  ],
};

// Lightweight zero-dep parser for `.claude/approvals.yml` (handles the exact
// structured subset without requiring js-yaml in the bundled runtime).
export function parseApprovalsYaml(raw: string): ApprovalsPolicy {
  const modeMatch = raw.match(/^\s*mode:\s*(off|observe|enforce)\b/m);
  const defTierMatch = raw.match(/^\s*default_tier:\s*([012])\b/m);
  const versionMatch = raw.match(/^\s*version:\s*(\d+)\b/m);

  const rules: ApprovalRule[] = [];
  const rulesSection = raw.match(/^\s*rules:\s*\n([\s\S]*)/m);
  if (rulesSection) {
    let cur: ApprovalRule | null = null;
    let inPaths = false;
    for (const line of rulesSection[1]!.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const nameMatch = trimmed.match(/^-\s+name:\s*(.+)$/);
      if (nameMatch) {
        if (cur) rules.push(cur);
        cur = {
          name: nameMatch[1]!.trim().replace(/^["']|["']$/g, ''),
          tier: 1,
          required_humans: 1,
          paths: [],
        };
        inPaths = false;
        continue;
      }
      if (!cur) continue;
      if (/^tier:\s*([012])\b/.test(trimmed)) {
        const t = Number.parseInt(trimmed.match(/^tier:\s*([012])\b/)![1]!, 10) as 0 | 1 | 2;
        cur.tier = t;
        cur.required_humans = t;
        inPaths = false;
      } else if (/^required_humans:\s*(\d+)\b/.test(trimmed)) {
        cur.required_humans = Number.parseInt(trimmed.match(/^required_humans:\s*(\d+)\b/)![1]!, 10);
        inPaths = false;
      } else if (/^reason:\s*(.+)$/.test(trimmed)) {
        cur.reason = trimmed.match(/^reason:\s*(.+)$/)![1]!.trim().replace(/^["']|["']$/g, '');
        inPaths = false;
      } else if (/^paths:\s*\[(.*)\]$/.test(trimmed)) {
        const inner = trimmed.match(/^paths:\s*\[(.*)\]$/)![1]!;
        cur.paths.push(
          ...inner
            .split(',')
            .map((s) => s.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean),
        );
        inPaths = false;
      } else if (/^paths:\s*$/.test(trimmed)) {
        inPaths = true;
      } else if (inPaths && /^-\s+(.+)$/.test(trimmed)) {
        cur.paths.push(trimmed.match(/^-\s+(.+)$/)![1]!.trim().replace(/^["']|["']$/g, ''));
      }
    }
    if (cur) rules.push(cur);
  }

  return {
    version: versionMatch ? Number.parseInt(versionMatch[1]!, 10) : 1,
    mode: (modeMatch?.[1] as ApprovalMode | undefined) ?? 'observe',
    default_tier: (defTierMatch ? Number.parseInt(defTierMatch[1]!, 10) : 1) as 0 | 1 | 2,
    rules: rules.length > 0 ? rules : DEFAULT_APPROVALS_POLICY.rules,
  };
}

function globToRegex(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\//g, '(?:.*/)?')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*');
  return new RegExp(`^${escaped}$`);
}

export function matchApprovalGlob(filePath: string, pattern: string): boolean {
  const norm = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  return globToRegex(pattern).test(norm);
}

export function computeDiffShapeHash(files: string[], tier: number): string {
  const canonical = [...files].map((f) => f.replace(/\\/g, '/')).sort().join('\n') + `\ntier:${tier}`;
  return createHash('sha256').update(canonical).digest('hex').slice(0, 12);
}

export function loadApprovalsPolicy(opts: {
  cwd: string;
  baseBranch?: string;
  allowLocalFallback?: boolean;
}): { policy: ApprovalsPolicy; source: 'base-branch' | 'local' | 'default' } {
  const baseBranch = opts.baseBranch ?? 'main';
  const fromBase = readBaseBranchFile(opts.cwd, baseBranch, '.claude/approvals.yml');
  if (fromBase.found) {
    return { policy: parseApprovalsYaml(fromBase.content), source: 'base-branch' };
  }
  if (opts.allowLocalFallback !== false) {
    const localPath = join(opts.cwd, '.claude', 'approvals.yml');
    if (existsSync(localPath)) {
      return { policy: parseApprovalsYaml(readFileSync(localPath, 'utf-8')), source: 'local' };
    }
  }
  return { policy: DEFAULT_APPROVALS_POLICY, source: 'default' };
}

export function evaluateApprovals(opts: {
  changedFiles: string[];
  policy: ApprovalsPolicy;
  policySource?: 'base-branch' | 'local' | 'default';
}): ApprovalEvaluation {
  const files = opts.changedFiles.map((f) => f.replace(/\\/g, '/').replace(/^\.\//, '')).filter(Boolean);
  const policyTampered = files.some((f) => /(^|\/)(\.claude\/approvals\.ya?ml|REVIEW\.md)$/i.test(f));

  const matchedMap = new Map<string, { rule: ApprovalRule; files: string[] }>();
  const unmatchedFiles: string[] = [];

  for (const file of files) {
    let highestMatch: ApprovalRule | null = null;
    for (const rule of opts.policy.rules) {
      if (rule.paths.some((p) => matchApprovalGlob(file, p))) {
        if (!highestMatch || rule.tier > highestMatch.tier) {
          highestMatch = rule;
        }
      }
    }
    if (highestMatch) {
      const entry = matchedMap.get(highestMatch.name) ?? { rule: highestMatch, files: [] };
      entry.files.push(file);
      matchedMap.set(highestMatch.name, entry);
    } else {
      unmatchedFiles.push(file);
    }
  }

  let effectiveTier: 0 | 1 | 2 = files.length === 0 ? 0 : 0;
  let requiredHumans = 0;

  for (const { rule } of matchedMap.values()) {
    if (rule.tier > effectiveTier) effectiveTier = rule.tier;
    if (rule.required_humans > requiredHumans) requiredHumans = rule.required_humans;
  }
  if (unmatchedFiles.length > 0 && opts.policy.default_tier > effectiveTier) {
    effectiveTier = opts.policy.default_tier;
    requiredHumans = Math.max(requiredHumans, opts.policy.default_tier);
  }
  if (policyTampered) {
    effectiveTier = 2;
    requiredHumans = Math.max(requiredHumans, 2);
  }

  const autoApproveEligible = effectiveTier === 0 && requiredHumans === 0 && !policyTampered;
  const wouldBlockMerge = opts.policy.mode === 'enforce' && !autoApproveEligible;

  return {
    mode: opts.policy.mode,
    policySource: opts.policySource ?? 'default',
    tier: effectiveTier,
    requiredHumans,
    autoApproveEligible,
    wouldBlockMerge,
    matchedRules: [...matchedMap.values()].map(({ rule, files: f }) => ({
      rule: rule.name,
      tier: rule.tier,
      files: f,
      ...(rule.reason ? { reason: rule.reason } : {}),
    })),
    unmatchedFiles,
    shapeHash: computeDiffShapeHash(files, effectiveTier),
    policyTampered,
  };
}
