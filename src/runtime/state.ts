#!/usr/bin/env node
// Beads-inspired conflict-free multi-worktree state engine for Cadenz v7.
//
// Each story records immutable append-only events in:
//   <outputDir>/events/<story-key>.jsonl
// Because parallel worktrees only append to their OWN story file, squash-merges
// and git rebases NEVER collide on a monolithic state.yaml.
//
// `computeState()` deterministically folds all event logs into a validated
// StateV5 object, resolves DAG readiness (`nextReadyStories`), and writes/reads
// under a single coordinated lock `<cadenzDir>/.state.lock`. Zero yq/jq needed.

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  statSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ComputedStoryStateSchema,
  HarnessIssueSchema,
  PHASE_ENUM,
  PipelineEventSchema,
  RunMetricSchema,
  StateV5Schema,
  STORY_STATUS_ENUM,
  StoryEventSchema,
  type ComputedStoryState,
  type HarnessIssue,
  type PhaseName,
  type PipelineEvent,
  type RunMetric,
  type StateV5,
  type StoryEvent,
  type StoryStatus,
} from './schemas.js';

const RESERVED_EVENT_FILES = new Set([
  '_pipeline.jsonl',
  'harness-issues.jsonl',
  'metrics.jsonl',
]);

const LOCK_TTL_MS = 30_000;

export function acquireLock(lockDir: string, ttlMs = LOCK_TTL_MS): void {
  if (existsSync(lockDir)) {
    try {
      const age = Date.now() - statSync(lockDir).mtimeMs;
      if (age > ttlMs) {
        rmdirSync(lockDir);
      }
    } catch {
      // race with another process reaping stale lock
    }
  }
  mkdirSync(lockDir);
}

export function releaseLock(lockDir: string): void {
  try {
    rmdirSync(lockDir);
  } catch {
    // already released
  }
}

export function withStateLock<T>(projectRoot: string, cadenzDir: string, fn: () => T): T {
  const lockDir = join(projectRoot, cadenzDir, '.state.lock');
  mkdirSync(join(projectRoot, cadenzDir), { recursive: true });
  acquireLock(lockDir);
  try {
    return fn();
  } finally {
    releaseLock(lockDir);
  }
}

export function appendStoryEvent(
  eventsDir: string,
  partial: Omit<StoryEvent, 'id' | 'ts'> & { id?: string; ts?: string },
): StoryEvent {
  mkdirSync(eventsDir, { recursive: true });
  const event = StoryEventSchema.parse({
    ...partial,
    id: partial.id ?? `evt_${Date.now()}_${randomBytes(3).toString('hex')}`,
    ts: partial.ts ?? new Date().toISOString(),
  });
  const safeKey = event.story.replace(/[^a-zA-Z0-9._-]/g, '_');
  const logFile = join(eventsDir, `${safeKey}.jsonl`);
  appendFileSync(logFile, JSON.stringify(event) + '\n', 'utf-8');
  return event;
}

export function appendPipelineEvent(
  eventsDir: string,
  partial: Omit<PipelineEvent, 'id' | 'ts'> & { id?: string; ts?: string },
): PipelineEvent {
  mkdirSync(eventsDir, { recursive: true });
  const event = PipelineEventSchema.parse({
    ...partial,
    id: partial.id ?? `pevt_${Date.now()}_${randomBytes(3).toString('hex')}`,
    ts: partial.ts ?? new Date().toISOString(),
  });
  appendFileSync(join(eventsDir, '_pipeline.jsonl'), JSON.stringify(event) + '\n', 'utf-8');
  return event;
}

export function readPipelineEvents(eventsDir: string): PipelineEvent[] {
  const file = join(eventsDir, '_pipeline.jsonl');
  if (!existsSync(file)) return [];
  const raw = readFileSync(file, 'utf-8');
  const events: PipelineEvent[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    events.push(PipelineEventSchema.parse(JSON.parse(trimmed)));
  }
  events.sort((a, b) => a.ts.localeCompare(b.ts));
  return events;
}

export function appendHarnessIssue(
  eventsDir: string,
  partial: Omit<HarnessIssue, 'id' | 'ts'> & { id?: string; ts?: string },
): HarnessIssue {
  mkdirSync(eventsDir, { recursive: true });
  const issue = HarnessIssueSchema.parse({
    ...partial,
    id: partial.id ?? `iss_${Date.now()}_${randomBytes(3).toString('hex')}`,
    ts: partial.ts ?? new Date().toISOString(),
  });
  appendFileSync(join(eventsDir, 'harness-issues.jsonl'), JSON.stringify(issue) + '\n', 'utf-8');
  return issue;
}

export function readHarnessIssues(eventsDir: string): HarnessIssue[] {
  const file = join(eventsDir, 'harness-issues.jsonl');
  if (!existsSync(file)) return [];
  const raw = readFileSync(file, 'utf-8');
  const out: HarnessIssue[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(HarnessIssueSchema.parse(JSON.parse(trimmed)));
    } catch {
      // Skip malformed line
    }
  }
  return out;
}

export function appendRunMetric(
  eventsDir: string,
  partial: Omit<RunMetric, 'id' | 'ts'> & { id?: string; ts?: string },
): RunMetric {
  mkdirSync(eventsDir, { recursive: true });
  const metric = RunMetricSchema.parse({
    ...partial,
    id: partial.id ?? `met_${Date.now()}_${randomBytes(3).toString('hex')}`,
    ts: partial.ts ?? new Date().toISOString(),
  });
  appendFileSync(join(eventsDir, 'metrics.jsonl'), JSON.stringify(metric) + '\n', 'utf-8');
  return metric;
}

export function readRunMetrics(eventsDir: string): RunMetric[] {
  const file = join(eventsDir, 'metrics.jsonl');
  if (!existsSync(file)) return [];
  const raw = readFileSync(file, 'utf-8');
  const out: RunMetric[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(RunMetricSchema.parse(JSON.parse(trimmed)));
    } catch {
      // Skip malformed line
    }
  }
  return out;
}

export function readStoryEvents(eventsDir: string): StoryEvent[] {
  if (!existsSync(eventsDir)) return [];
  const files = readdirSync(eventsDir)
    .filter((f) => f.endsWith('.jsonl') && !RESERVED_EVENT_FILES.has(f))
    .sort();
  const events: StoryEvent[] = [];
  for (const f of files) {
    const raw = readFileSync(join(eventsDir, f), 'utf-8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      events.push(StoryEventSchema.parse(JSON.parse(trimmed)));
    }
  }
  events.sort((a, b) => a.ts.localeCompare(b.ts));
  return events;
}

export function computeState(
  eventsDir: string,
  meta: Partial<Pick<StateV5, 'project' | 'current_phase' | 'active_epic' | 'umbrella_branch' | 'scope_change_active' | 'mode' | 'corrections_count'>> = {},
): StateV5 {
  const pipelineEvents = readPipelineEvents(eventsDir);
  let project = '';
  let current_phase: PhaseName = 'none';
  let active_epic: number | string | null = null;
  let umbrella_branch: string | null = null;
  let scope_change_active = false;
  let mode: 'parallel' | 'sequential' = 'parallel';
  let corrections_count = 0;

  for (const pe of pipelineEvents) {
    if (pe.project !== undefined) project = pe.project;
    if (pe.phase !== undefined) current_phase = pe.phase;
    if (pe.epic !== undefined) active_epic = pe.epic;
    if (pe.umbrella_branch !== undefined) umbrella_branch = pe.umbrella_branch;
    if (pe.scope_change_active !== undefined) scope_change_active = pe.scope_change_active;
    if (pe.mode !== undefined) mode = pe.mode;
    if (pe.kind === 'correction') corrections_count += 1;
  }

  const events = readStoryEvents(eventsDir);
  const stories: Record<string, ComputedStoryState> = {};

  for (const evt of events) {
    let cur = stories[evt.story];
    if (!cur) {
      cur = ComputedStoryStateSchema.parse({ key: evt.story });
      stories[evt.story] = cur;
    }
    if (evt.epic !== undefined) cur.epic = evt.epic;
    if (evt.branch !== undefined) cur.branch = evt.branch;
    if (evt.worktree !== undefined) cur.worktree = evt.worktree;
    if (evt.ticket !== undefined) cur.ticket = evt.ticket;
    if (evt.depends_on !== undefined) cur.depends_on = [...evt.depends_on];
    if (evt.note) cur.notes.push(evt.note);
    cur.last_event_ts = evt.ts;

    if (evt.status) {
      cur.status = evt.status;
      if (evt.status === 'in-progress' && !cur.started_at) {
        cur.started_at = evt.ts;
      }
      if (evt.status === 'done' && !cur.completed_at) {
        cur.completed_at = evt.ts;
      }
    }
    if (evt.kind === 'merged') {
      cur.merged_into_umbrella = true;
    }
    if (evt.kind === 'done') {
      cur.status = 'done';
      if (!cur.completed_at) cur.completed_at = evt.ts;
    }
    if (evt.kind === 'blocked') {
      cur.status = 'blocked';
    }
  }

  return StateV5Schema.parse({
    schema_version: 5,
    project: meta.project ?? project,
    current_phase: meta.current_phase ?? current_phase,
    active_epic: meta.active_epic !== undefined ? meta.active_epic : active_epic,
    umbrella_branch: meta.umbrella_branch !== undefined ? meta.umbrella_branch : umbrella_branch,
    scope_change_active: meta.scope_change_active ?? scope_change_active,
    mode: meta.mode ?? mode,
    corrections_count: meta.corrections_count ?? corrections_count,
    stories,
  });
}

// Resolve stories whose DAG prerequisites (`depends_on`) are all `done`.
export function nextReadyStories(state: StateV5): ComputedStoryState[] {
  const ready: ComputedStoryState[] = [];
  for (const story of Object.values(state.stories)) {
    if (story.status !== 'pending' && story.status !== 'ready-for-dev') continue;
    const unmet = story.depends_on.filter((dep) => state.stories[dep]?.status !== 'done');
    if (unmet.length === 0) {
      ready.push(story);
    }
  }
  return ready.sort((a, b) => a.key.localeCompare(b.key));
}

export interface MigrationReport {
  migrated: boolean;
  pipelineEventsWritten: number;
  storyEventsWritten: number;
  skippedExistingStories: string[];
  phase: PhaseName;
}

// Pure zero-dependency migrator from legacy state.yaml into append-only JSONL
// (`events/_pipeline.jsonl` + `events/<story>.jsonl`). Idempotent per story.
export function migrateYamlToJsonl(yamlPath: string, eventsDir: string): MigrationReport {
  if (!existsSync(yamlPath)) {
    return { migrated: false, pipelineEventsWritten: 0, storyEventsWritten: 0, skippedExistingStories: [], phase: 'none' };
  }
  const raw = readFileSync(yamlPath, 'utf-8');
  const unquote = (v: string): string => v.trim().replace(/^["']|["']$/g, '');

  const projectMatch = raw.match(/^\s*project:\s*(.+)$/m);
  const phaseMatch = raw.match(/^\s*current_phase:\s*(.+)$/m);
  const epicMatch = raw.match(/^\s*active_epic:\s*(.+)$/m);
  const umbrellaMatch = raw.match(/^\s*umbrella_branch:\s*(.+)$/m);
  const modeMatch = raw.match(/^\s*mode:\s*(parallel|sequential)\b/m);
  const scopeMatch = raw.match(/^\s*scope_change_active:\s*(true|false)\b/m);

  const rawPhase = phaseMatch ? unquote(phaseMatch[1]!) : 'none';
  const phaseParsed = PHASE_ENUM.safeParse(rawPhase);
  const phase: PhaseName = phaseParsed.success ? phaseParsed.data : 'none';

  const rawEpic = epicMatch ? unquote(epicMatch[1]!) : '';
  const epicVal = rawEpic && rawEpic !== 'null' ? (/^\d+$/.test(rawEpic) ? Number.parseInt(rawEpic, 10) : rawEpic) : null;
  const rawUmbrella = umbrellaMatch ? unquote(umbrellaMatch[1]!) : '';
  const umbrellaVal = rawUmbrella && rawUmbrella !== 'null' ? rawUmbrella : null;

  let pipelineEventsWritten = 0;
  const existingPipeline = readPipelineEvents(eventsDir);
  if (!existingPipeline.some((e) => e.kind === 'migrated_from_yaml')) {
    appendPipelineEvent(eventsDir, {
      kind: 'migrated_from_yaml',
      project: projectMatch ? unquote(projectMatch[1]!) : '',
      phase,
      epic: epicVal,
      umbrella_branch: umbrellaVal,
      mode: (modeMatch?.[1] as 'parallel' | 'sequential' | undefined) ?? 'parallel',
      scope_change_active: scopeMatch?.[1] === 'true',
      note: `Migrated from ${yamlPath}`,
    });
    pipelineEventsWritten = 1;
  }

  // Parse sprint.stories block if present (indented map of storyKey -> fields)
  const existingState = computeState(eventsDir);
  let storyEventsWritten = 0;
  const skippedExistingStories: string[] = [];

  const storiesSection = raw.match(/^(\s*)stories:\s*\n([\s\S]*)/m);
  if (storiesSection) {
    const baseIndent = storiesSection[1]!.length;
    const lines = storiesSection[2]!.split('\n');
    let currentKey: string | null = null;
    let currentStory: {
      status?: StoryStatus;
      branch?: string | null;
      worktree?: string | null;
      ticket?: string | null;
      depends_on: string[];
    } | null = null;

    const flush = () => {
      if (!currentKey || !currentStory) return;
      if (existingState.stories[currentKey]) {
        skippedExistingStories.push(currentKey);
        return;
      }
      appendStoryEvent(eventsDir, {
        story: currentKey,
        kind: currentStory.status === 'done' ? 'done' : 'status',
        status: currentStory.status ?? 'pending',
        branch: currentStory.branch ?? null,
        worktree: currentStory.worktree ?? null,
        ticket: currentStory.ticket ?? null,
        depends_on: currentStory.depends_on,
        note: 'Migrated from state.yaml',
      });
      storyEventsWritten += 1;
    };

    for (const line of lines) {
      if (!line.trim() || line.trim().startsWith('#')) continue;
      const indent = line.search(/\S/);
      if (indent <= baseIndent) break;
      const keyMatch = line.match(/^(\s+)([a-zA-Z0-9._-]+):\s*(.*)$/);
      if (keyMatch && indent === baseIndent + 2 && !keyMatch[3]?.trim()) {
        flush();
        currentKey = keyMatch[2]!;
        currentStory = { depends_on: [] };
        continue;
      }
      if (!currentStory) continue;
      const fieldMatch = line.match(/^\s+([a-z_]+):\s*(.*)$/);
      if (fieldMatch) {
        const [, fk, fv] = fieldMatch;
        const val = unquote(fv!);
        if (fk === 'status') {
          const parsed = STORY_STATUS_ENUM.safeParse(val);
          if (parsed.success) currentStory.status = parsed.data;
        } else if (fk === 'branch' && val && val !== 'null') {
          currentStory.branch = val;
        } else if (fk === 'worktree' && val && val !== 'null') {
          currentStory.worktree = val;
        } else if (fk === 'ticket' && val && val !== 'null') {
          currentStory.ticket = val;
        } else if (fk === 'depends_on' && fv!.includes('[')) {
          const inner = fv!.replace(/^\[|\]$/g, '');
          currentStory.depends_on = inner
            .split(',')
            .map((s) => unquote(s))
            .filter(Boolean);
        }
      }
    }
    flush();
  }

  return {
    migrated: true,
    pipelineEventsWritten,
    storyEventsWritten,
    skippedExistingStories,
    phase,
  };
}

// Render human-readable Markdown digest directly from JSONL StateV5 (zero yq/bash).
export function renderStateMarkdown(state: StateV5, ready: ComputedStoryState[] = nextReadyStories(state)): string {
  const storyList = Object.values(state.stories).sort((a, b) => a.key.localeCompare(b.key));
  const counts: Record<string, number> = {};
  for (const s of storyList) {
    counts[s.status] = (counts[s.status] ?? 0) + 1;
  }

  const lines: string[] = [
    '# Cadenz Pipeline Snapshot (JSONL)',
    '',
    `- **Project:** \`${state.project || 'unnamed'}\``,
    `- **Phase:** \`${state.current_phase}\``,
    `- **Active epic:** \`${state.active_epic ?? 'none'}\``,
    `- **Sprint mode:** \`${state.mode}\``,
    `- **Umbrella branch:** \`${state.umbrella_branch ?? 'none'}\``,
    `- **Scope change active:** \`${state.scope_change_active}\``,
    `- **Corrections recorded:** ${state.corrections_count}`,
    `- **Stories:** ${storyList.length} total · ${counts['done'] ?? 0} done · ${counts['in-progress'] ?? 0} in-progress · ${counts['blocked'] ?? 0} blocked · ${ready.length} ready`,
    '',
  ];

  if (ready.length > 0) {
    lines.push('## Ready to Start (DAG satisfied)', '');
    for (const r of ready) {
      lines.push(`- \`${r.key}\` (${r.status})${r.ticket ? ` · ${r.ticket}` : ''}`);
    }
    lines.push('');
  }

  if (storyList.length > 0) {
    lines.push('## Stories', '', '| Story | Status | Branch | Depends On | Last Event |', '|---|---|---|---|---|');
    for (const s of storyList) {
      lines.push(
        `| \`${s.key}\` | \`${s.status}\` | ${s.branch ? `\`${s.branch}\`` : '—'} | ${s.depends_on.length ? s.depends_on.join(', ') : '—'} | ${s.last_event_ts ?? '—'} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
