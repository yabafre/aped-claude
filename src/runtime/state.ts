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
  writeFileSync,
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

export interface CleanStateYamlReport {
  changed: boolean;
  dryRun: boolean;
  totalRemoved: number;
  removedByField: Record<string, number>;
}

const LEGACY_STATE_OUT_OF_SCHEMA_FIELDS = ['reviewed_at', 'source'] as const;

function stripInlineComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1]!)) return line.slice(0, i);
    }
  }
  return line;
}

function unquoteYaml(v: string): string {
  const t = v.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function normalizeStoryStatus(raw: string): StoryStatus | undefined {
  const lower = unquoteYaml(raw).toLowerCase().trim();
  const direct = STORY_STATUS_ENUM.safeParse(lower);
  if (direct.success) return direct.data;
  const aliases: Record<string, StoryStatus> = {
    'review-done': 'done',
    complete: 'done',
    completed: 'done',
    'in_progress': 'in-progress',
    wip: 'in-progress',
    dev: 'in-progress',
    'in_review': 'review',
    'in-review': 'review',
    ready: 'ready-for-dev',
    backlog: 'pending',
    todo: 'pending',
    draft: 'pending',
  };
  return aliases[lower];
}

// Split a YAML flow mapping body (inside `{ ... }`) into top-level `key: value` pairs,
// respecting nested `[ ... ]`, `{ ... }`, and single/double quoted strings.
function parseYamlFlowObject(flowBody: string): Record<string, string> {
  const inner = flowBody.trim().replace(/^\{/, '').replace(/\}$/, '').trim();
  const entries: string[] = [];
  let cur = '';
  let depthBracket = 0;
  let depthBrace = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
      else if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace = Math.max(0, depthBrace - 1);
      else if (ch === ',' && depthBracket === 0 && depthBrace === 0) {
        if (cur.trim()) entries.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) entries.push(cur.trim());

  const out: Record<string, string> = {};
  for (const item of entries) {
    const colonIdx = item.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = unquoteYaml(item.slice(0, colonIdx)).trim();
    const val = item.slice(colonIdx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

function parseYamlArray(rawVal: string): string[] {
  const trimmed = rawVal.trim();
  if (!trimmed.startsWith('[')) return [];
  const inner = trimmed.replace(/^\[/, '').replace(/\]$/, '').trim();
  if (!inner) return [];
  return inner
    .split(',')
    .map((s) => unquoteYaml(s))
    .filter(Boolean);
}

// Deterministically removes known out-of-schema legacy fields (e.g. `reviewed_at`, `source`)
// from state.yaml story entries (supports both block-style lines and inline `{ ... }` flow maps).
export function cleanLegacyStateYaml(
  yamlPath: string,
  options: { dryRun?: boolean; fields?: readonly string[] } = {},
): CleanStateYamlReport {
  const dryRun = options.dryRun === true;
  const fields = new Set<string>(options.fields ?? LEGACY_STATE_OUT_OF_SCHEMA_FIELDS);
  if (!existsSync(yamlPath)) {
    return { changed: false, dryRun, totalRemoved: 0, removedByField: {} };
  }

  const raw = readFileSync(yamlPath, 'utf-8');
  const lines = raw.split('\n');
  const outLines: string[] = [];
  const removedByField: Record<string, number> = {};
  let totalRemoved = 0;

  let inStories = false;
  let storiesBaseIndent = -1;

  for (const line of lines) {
    const trimmed = line.trim();
    const indent = trimmed ? line.search(/\S/) : -1;

    if (!inStories) {
      if (/^\s*stories:\s*$/.test(line)) {
        inStories = true;
        storiesBaseIndent = indent;
      }
      outLines.push(line);
      continue;
    }

    if (trimmed && !trimmed.startsWith('#') && indent <= storiesBaseIndent) {
      inStories = false;
      outLines.push(line);
      continue;
    }

    // Case 1: block-style out-of-schema field line (e.g. `      reviewed_at: "2026-10-01"`)
    const blockField = line.match(/^\s+([a-zA-Z0-9_-]+):\s*/);
    if (blockField && blockField[1] && fields.has(blockField[1]) && !line.includes('{')) {
      removedByField[blockField[1]] = (removedByField[blockField[1]] ?? 0) + 1;
      totalRemoved++;
      continue;
    }

    // Case 2: inline flow mapping on a story line (e.g. `  11-7-sync: { status: done, reviewed_at: ..., source: linear }`)
    const flowMatch = line.match(/^(\s*(?:["'][^"']+["']|[a-zA-Z0-9._-]+):\s*)\{([\s\S]*)\}(\s*(?:#.*)?)$/);
    if (flowMatch && flowMatch[1] !== undefined && flowMatch[2] !== undefined) {
      const parsed = parseYamlFlowObject(`{${flowMatch[2]}}`);
      const keptPairs: string[] = [];
      let lineChanged = false;
      for (const [k, v] of Object.entries(parsed)) {
        if (fields.has(k)) {
          removedByField[k] = (removedByField[k] ?? 0) + 1;
          totalRemoved++;
          lineChanged = true;
        } else {
          keptPairs.push(`${k}: ${v}`);
        }
      }
      if (lineChanged) {
        outLines.push(`${flowMatch[1]}{ ${keptPairs.join(', ')} }${flowMatch[3] ?? ''}`);
        continue;
      }
    }

    outLines.push(line);
  }

  const next = outLines.join('\n');
  const changed = next !== raw;
  if (changed && !dryRun) {
    writeFileSync(yamlPath, next, 'utf-8');
  }

  return { changed, dryRun, totalRemoved, removedByField };
}

// Pure zero-dependency migrator from legacy state.yaml into append-only JSONL
// (`events/_pipeline.jsonl` + `events/<story>.jsonl`). Supports block mappings,
// inline YAML flow mappings (`1-1-auth: { status: done, ... }`), multi-line
// flow mappings, quoted keys, scalar shorthands, and block `depends_on` lists.
// Idempotent per story.
export function migrateYamlToJsonl(yamlPath: string, eventsDir: string): MigrationReport {
  if (!existsSync(yamlPath)) {
    return { migrated: false, pipelineEventsWritten: 0, storyEventsWritten: 0, skippedExistingStories: [], phase: 'none' };
  }
  const raw = readFileSync(yamlPath, 'utf-8');

  const projectMatch = raw.match(/^\s*project:\s*(.+)$/m);
  const phaseMatch = raw.match(/^\s*current_phase:\s*(.+)$/m);
  const epicMatch = raw.match(/^\s*active_epic:\s*(.+)$/m);
  const umbrellaMatch = raw.match(/^\s*umbrella_branch:\s*(.+)$/m);
  const modeMatch = raw.match(/^\s*mode:\s*(parallel|sequential)\b/m);
  const scopeMatch = raw.match(/^\s*scope_change_active:\s*(true|false)\b/m);

  const rawPhase = phaseMatch ? unquoteYaml(stripInlineComment(phaseMatch[1]!)) : 'none';
  const phaseParsed = PHASE_ENUM.safeParse(rawPhase);
  const phase: PhaseName = phaseParsed.success ? phaseParsed.data : 'none';

  const rawEpic = epicMatch ? unquoteYaml(stripInlineComment(epicMatch[1]!)) : '';
  const epicVal = rawEpic && rawEpic !== 'null' ? (/^\d+$/.test(rawEpic) ? Number.parseInt(rawEpic, 10) : rawEpic) : null;
  const rawUmbrella = umbrellaMatch ? unquoteYaml(stripInlineComment(umbrellaMatch[1]!)) : '';
  const umbrellaVal = rawUmbrella && rawUmbrella !== 'null' ? rawUmbrella : null;

  let pipelineEventsWritten = 0;
  const existingPipeline = readPipelineEvents(eventsDir);
  if (!existingPipeline.some((e) => e.kind === 'migrated_from_yaml')) {
    appendPipelineEvent(eventsDir, {
      kind: 'migrated_from_yaml',
      project: projectMatch ? unquoteYaml(stripInlineComment(projectMatch[1]!)) : '',
      phase,
      epic: epicVal,
      umbrella_branch: umbrellaVal,
      mode: (modeMatch?.[1] as 'parallel' | 'sequential' | undefined) ?? 'parallel',
      scope_change_active: scopeMatch?.[1] === 'true',
      note: `Migrated from ${yamlPath}`,
    });
    pipelineEventsWritten = 1;
  }

  const existingState = computeState(eventsDir);
  let storyEventsWritten = 0;
  const skippedExistingStories: string[] = [];

  const storiesSection = raw.match(/^([ \t]*)stories:[ \t]*(?:#.*)?\n([\s\S]*)/m);
  if (storiesSection) {
    const baseIndent = storiesSection[1]!.length;
    const lines = storiesSection[2]!.split('\n');
    let storyIndent: number | null = null;
    let currentKey: string | null = null;
    let inDependsList = false;
    let currentStory: {
      status?: StoryStatus;
      epic?: number | string;
      branch?: string | null;
      worktree?: string | null;
      ticket?: string | null;
      depends_on: string[];
      ts?: string;
    } | null = null;

    const applyField = (
      target: NonNullable<typeof currentStory>,
      fk: string,
      fv: string,
    ): void => {
      const cleanVal = unquoteYaml(stripInlineComment(fv));
      if (fk === 'status') {
        const normalized = normalizeStoryStatus(cleanVal);
        if (normalized) target.status = normalized;
      } else if (fk === 'epic' && cleanVal && cleanVal !== 'null') {
        target.epic = /^\d+$/.test(cleanVal) ? Number.parseInt(cleanVal, 10) : cleanVal;
      } else if (fk === 'branch' && cleanVal && cleanVal !== 'null') {
        target.branch = cleanVal;
      } else if (fk === 'worktree' && cleanVal && cleanVal !== 'null') {
        target.worktree = cleanVal;
      } else if (fk === 'ticket' && cleanVal && cleanVal !== 'null') {
        target.ticket = cleanVal;
      } else if ((fk === 'completed_at' || fk === 'started_at') && cleanVal && cleanVal !== 'null') {
        if (/^\d{4}-\d{2}-\d{2}/.test(cleanVal) && !target.ts) {
          target.ts = cleanVal.includes('T') ? cleanVal : `${cleanVal}T00:00:00.000Z`;
        }
      } else if (fk === 'depends_on' && fv.includes('[')) {
        target.depends_on = parseYamlArray(stripInlineComment(fv));
      }
    };

    const flush = () => {
      if (!currentKey || !currentStory) return;
      if (existingState.stories[currentKey]) {
        skippedExistingStories.push(currentKey);
        currentKey = null;
        currentStory = null;
        return;
      }
      appendStoryEvent(eventsDir, {
        ...(currentStory.ts ? { ts: currentStory.ts } : {}),
        story: currentKey,
        kind: currentStory.status === 'done' ? 'done' : 'status',
        status: currentStory.status ?? 'pending',
        ...(currentStory.epic !== undefined ? { epic: currentStory.epic } : {}),
        branch: currentStory.branch ?? null,
        worktree: currentStory.worktree ?? null,
        ticket: currentStory.ticket ?? null,
        depends_on: currentStory.depends_on,
        note: 'Migrated from state.yaml',
      });
      storyEventsWritten += 1;
      currentKey = null;
      currentStory = null;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = line.search(/\S/);
      if (indent <= baseIndent) break;

      if (storyIndent === null) storyIndent = indent;

      // Story-level entry (at storyIndent)
      if (indent === storyIndent) {
        inDependsList = false;
        const keyMatch = line.match(/^\s*(?:"([^"]+)"|'([^']+)'|([a-zA-Z0-9._-]+)):\s*(.*)$/);
        if (!keyMatch) continue;
        const key = keyMatch[1] ?? keyMatch[2] ?? keyMatch[3]!;
        let rest = stripInlineComment(keyMatch[4] ?? '').trim();

        flush();
        currentKey = key;
        currentStory = { depends_on: [] };

        if (!rest) {
          // Block mapping follows on subsequent indented lines
          continue;
        }

        if (rest.startsWith('{')) {
          // Inline (or multi-line) YAML flow mapping
          let flowBuf = rest;
          while (!flowBuf.includes('}') && i + 1 < lines.length) {
            i++;
            flowBuf += ' ' + stripInlineComment(lines[i]!).trim();
          }
          const fields = parseYamlFlowObject(flowBuf);
          for (const [fk, fv] of Object.entries(fields)) {
            applyField(currentStory, fk, fv);
          }
          flush();
          continue;
        }

        // Scalar status shorthand: e.g. `1-1-auth: done`
        const scalarStatus = normalizeStoryStatus(rest);
        if (scalarStatus) currentStory.status = scalarStatus;
        flush();
        continue;
      }

      if (!currentStory) continue;

      // Block-style list item under `depends_on:`
      if (inDependsList && trimmed.startsWith('-')) {
        const dep = unquoteYaml(stripInlineComment(trimmed.slice(1)));
        if (dep) currentStory.depends_on.push(dep);
        continue;
      }

      const fieldMatch = line.match(/^\s+([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (fieldMatch && fieldMatch[1]) {
        const fk = fieldMatch[1];
        const fv = fieldMatch[2] ?? '';
        inDependsList = fk === 'depends_on' && !stripInlineComment(fv).trim();
        applyField(currentStory, fk, fv);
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
