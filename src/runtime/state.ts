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
  StateV5Schema,
  StoryEventSchema,
  type ComputedStoryState,
  type StateV5,
  type StoryEvent,
} from './schemas.js';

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

export function readStoryEvents(eventsDir: string): StoryEvent[] {
  if (!existsSync(eventsDir)) return [];
  const files = readdirSync(eventsDir)
    .filter((f) => f.endsWith('.jsonl'))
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
  meta: Partial<Pick<StateV5, 'project' | 'current_phase' | 'active_epic' | 'umbrella_branch' | 'scope_change_active' | 'mode'>> = {},
): StateV5 {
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
    project: meta.project ?? '',
    current_phase: meta.current_phase ?? 'none',
    active_epic: meta.active_epic ?? null,
    umbrella_branch: meta.umbrella_branch ?? null,
    scope_change_active: meta.scope_change_active ?? false,
    mode: meta.mode ?? 'parallel',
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
