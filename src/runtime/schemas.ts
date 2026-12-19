// Single source of truth for Cadenz v7 schemas (Zod -> runtime validation + TS types + JSON Schema).
import { z } from 'zod';

export const PHASE_ENUM = z.enum([
  'none',
  'brainstorm',
  'analyze',
  'context',
  'prd',
  'ux',
  'arch',
  'architecture',
  'epics',
  'stories',
  'sprint',
  'dev',
  'review',
  'ship',
  'retro',
]);
export type PhaseName = z.infer<typeof PHASE_ENUM>;

export const PHASE_STATUS_ENUM = z.enum([
  'not-started',
  'in-progress',
  'ready-for-dev',
  'review',
  'complete',
  'done',
  'blocked',
]);
export type PhaseStatus = z.infer<typeof PHASE_STATUS_ENUM>;

export const STORY_STATUS_ENUM = z.enum([
  'pending',
  'ready-for-dev',
  'in-progress',
  'dev-done',
  'review-queued',
  'review',
  'review-done',
  'done',
  'blocked',
]);
export type StoryStatus = z.infer<typeof STORY_STATUS_ENUM>;

// Append-only per-story event record (Beads-inspired conflict-free worktree state).
export const StoryEventSchema = z.object({
  id: z.string().min(1),
  ts: z.string().min(1),
  story: z.string().min(1),
  epic: z.union([z.number().int().nonnegative(), z.string()]).optional(),
  kind: z.enum([
    'created',
    'status',
    'assign',
    'checkin',
    'note',
    'blocked',
    'merged',
    'done',
  ]),
  status: STORY_STATUS_ENUM.optional(),
  branch: z.string().nullable().optional(),
  worktree: z.string().nullable().optional(),
  ticket: z.string().nullable().optional(),
  depends_on: z.array(z.string()).optional(),
  agent_status: z.enum(['DONE', 'DONE_WITH_CONCERNS', 'NEEDS_CONTEXT', 'BLOCKED']).optional(),
  note: z.string().optional(),
  actor: z.string().optional(),
});
export type StoryEvent = z.infer<typeof StoryEventSchema>;

export const ComputedStoryStateSchema = z.object({
  key: z.string().min(1),
  epic: z.union([z.number().int().nonnegative(), z.string()]).nullable().default(null),
  status: STORY_STATUS_ENUM.default('pending'),
  branch: z.string().nullable().default(null),
  worktree: z.string().nullable().default(null),
  ticket: z.string().nullable().default(null),
  depends_on: z.array(z.string()).default([]),
  started_at: z.string().nullable().default(null),
  completed_at: z.string().nullable().default(null),
  merged_into_umbrella: z.boolean().default(false),
  notes: z.array(z.string()).default([]),
  last_event_ts: z.string().nullable().default(null),
});
export type ComputedStoryState = z.infer<typeof ComputedStoryStateSchema>;

export const StateV5Schema = z.object({
  schema_version: z.literal(5),
  project: z.string().default(''),
  current_phase: PHASE_ENUM.default('none'),
  active_epic: z.union([z.number().int().nonnegative(), z.string()]).nullable().default(null),
  umbrella_branch: z.string().nullable().default(null),
  scope_change_active: z.boolean().default(false),
  mode: z.enum(['parallel', 'sequential']).default('parallel'),
  corrections_count: z.number().int().nonnegative().default(0),
  stories: z.record(z.string(), ComputedStoryStateSchema).default({}),
});
export type StateV5 = z.infer<typeof StateV5Schema>;

// Append-only pipeline metadata event record (`<outputDir>/events/_pipeline.jsonl`).
export const PipelineEventSchema = z.object({
  id: z.string().min(1),
  ts: z.string().min(1),
  kind: z.enum([
    'project_init',
    'phase_change',
    'epic_set',
    'umbrella_set',
    'scope_change',
    'mode_set',
    'correction',
    'migrated_from_yaml',
  ]),
  project: z.string().optional(),
  phase: PHASE_ENUM.optional(),
  epic: z.union([z.number().int().nonnegative(), z.string()]).nullable().optional(),
  umbrella_branch: z.string().nullable().optional(),
  scope_change_active: z.boolean().optional(),
  mode: z.enum(['parallel', 'sequential']).optional(),
  note: z.string().optional(),
  actor: z.string().optional(),
});
export type PipelineEvent = z.infer<typeof PipelineEventSchema>;

// Unattended harness issue telemetry (`<outputDir>/events/harness-issues.jsonl`).
export const HarnessIssueSchema = z.object({
  id: z.string().min(1),
  ts: z.string().min(1),
  kind: z.enum([
    'missing-file',
    'auth-credential',
    'tool-failure',
    'env-broken',
    'flaky-test',
    'permission-blocked',
    'other',
  ]),
  story: z.string().optional(),
  summary: z.string().min(1),
  command: z.string().optional(),
  evidence: z.string().optional(),
});
export type HarnessIssue = z.infer<typeof HarnessIssueSchema>;

// Autonomous run & SDLC telemetry (`<outputDir>/events/metrics.jsonl`).
export const RunMetricSchema = z.object({
  id: z.string().min(1),
  ts: z.string().min(1),
  story: z.string().min(1),
  runner: z.enum(['claude', 'codex']),
  status: z.enum(['complete', 'blocked', 'dry-run']),
  iterations: z.number().int().nonnegative(),
  duration_ms: z.number().int().nonnegative(),
  failure_signature: z.string().nullable().default(null),
  effort: z.enum(['low', 'medium', 'high']).optional(),
  model: z.string().optional(),
});
export type RunMetric = z.infer<typeof RunMetricSchema>;

// 5-layer customization schema (sparse .cadenz/custom/*.toml overrides).
export const KeyedLensOverrideSchema = z.object({
  id: z.string().min(1),
  instruction: z.string().optional(),
  model: z.string().optional(),
  after: z.string().optional(),
  enabled: z.boolean().optional(),
});

export const SkillCustomizeSchema = z.object({
  persona: z.string().optional(),
  tone: z.string().optional(),
  route_default: z.enum(['auto', 'oneshot', 'full']).optional(),
  review_depth: z.enum(['quick', 'standard', 'thorough']).optional(),
  max_review_loops: z.number().int().min(1).max(10).optional(),
  context_warn_pct: z.number().int().min(20).max(95).optional(),
  persistent_facts: z.array(z.string()).optional(),
  principles: z.array(z.string()).optional(),
  activation_steps_prepend: z.array(z.string()).optional(),
  activation_steps_append: z.array(z.string()).optional(),
  on_complete: z.array(z.string()).optional(),
  lenses: z.array(KeyedLensOverrideSchema).optional(),
  extra: z.record(z.string(), z.unknown()).optional(),
}).strict();
export type SkillCustomize = z.infer<typeof SkillCustomizeSchema>;

export const CrossSkillRuleSchema = z.object({
  match: z.string().min(1),
  persistent_facts: z.array(z.string()).optional(),
  principles: z.array(z.string()).optional(),
  activation_steps_prepend: z.array(z.string()).optional(),
  activation_steps_append: z.array(z.string()).optional(),
  on_complete: z.array(z.string()).optional(),
  tone: z.string().optional(),
  review_depth: z.enum(['quick', 'standard', 'thorough']).optional(),
});
export type CrossSkillRule = z.infer<typeof CrossSkillRuleSchema>;

export const RulesTomlSchema = z.object({
  rules: z.array(CrossSkillRuleSchema).default([]),
});
export type RulesToml = z.infer<typeof RulesTomlSchema>;

// Lint & Review Finding Schemas
export const SeveritySchema = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']);
export type Severity = z.infer<typeof SeveritySchema>;

export const LintIssueSchema = z.object({
  rule: z.string().min(1),
  severity: SeveritySchema,
  file: z.string().min(1),
  line: z.number().int().positive(),
  message: z.string().min(1),
  snippet: z.string().optional(),
  suggestion: z.string().optional(),
});
export type LintIssue = z.infer<typeof LintIssueSchema>;

export const ReviewFindingSchema = z.object({
  id: z.string().optional(),
  auditor: z.string().min(1),
  severity: SeveritySchema.optional(),
  file: z.string().min(1),
  line: z.number().int().nonnegative().default(0),
  root_cause: z.string().optional(),
  issue: z.string().min(1),
  evidence: z.string().optional(),
  suggested_fix: z.string().optional(),
});
export type ReviewFinding = z.infer<typeof ReviewFindingSchema>;
