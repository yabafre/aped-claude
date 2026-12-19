import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import Ajv from 'ajv/dist/2019.js';
import addFormats from 'ajv-formats';
import { configFiles } from '../src/templates/config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// 6.7.5 contract — the seeded state.yaml emitted by configFiles() must
// validate clean against the canonical v4 schema. v4 adds sprint.mode +
// sprint.stack_order (and sprint.shared_worktree for sequential mode).
// The seed IS the canonical example: any divergence is either a schema
// bug or a seed bug. WARN-only at runtime; this test is the build-time gate.

const schemaPath = join(
  __dirname,
  '..',
  'src',
  'templates',
  'data',
  'state.yaml.schema.v4.json',
);
const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'));

const AjvCtor = (Ajv as any).default ?? Ajv;
const addFormatsFn = (addFormats as any).default ?? addFormats;
const ajv = new AjvCtor({ allErrors: true, strict: false });
addFormatsFn(ajv);
const validate = ajv.compile(schema);

const baseConfig = {
  cadenzDir: '.cadenz',
  outputDir: 'docs/cadenz',
  projectName: 'demo',
  authorName: 'tester',
  communicationLang: 'english',
  documentLang: 'english',
  ticketSystem: 'none',
  gitProvider: 'github',
  cliVersion: '6.7.5',
};

function getSeededState(overrides = {}) {
  const cfgFiles = configFiles({ ...baseConfig, ...overrides });
  const stateFile = cfgFiles.find((f) => f.path === 'docs/cadenz/state.yaml');
  if (!stateFile) throw new Error('seeded state.yaml not found in configFiles');
  return yaml.load(stateFile.content);
}

describe('state.yaml.schema.v4 — seeded state validates clean', () => {
  it('compiles without errors', () => {
    expect(validate.errors).toBeNull();
  });

  it('seeded state.yaml validates against the v4 schema', () => {
    const state = getSeededState();
    const ok = validate(state);
    expect(ok, JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('reports schema_version === 4 on the seeded state', () => {
    const state = getSeededState();
    expect(state.schema_version).toBe(4);
  });

  it('seeds sprint.mode: parallel and sprint.stack_order: []', () => {
    const state = getSeededState();
    expect(state.sprint.mode).toBe('parallel');
    expect(state.sprint.stack_order).toEqual([]);
  });
});

describe('state.yaml.schema.v4 — drift fields are rejected', () => {
  it('rejects an invented sub-block under pipeline.phases.<phase>', () => {
    const state = getSeededState();
    state.pipeline.phases.ux = {
      status: 'in-progress',
      design_system: { primary: 'blue' },
    };
    expect(validate(state)).toBe(false);
  });

  it('rejects an out-of-taxonomy story status', () => {
    const state = getSeededState();
    state.sprint.stories['1-1-setup'] = { status: 'complete' };
    expect(validate(state)).toBe(false);
  });

  it('rejects sprint.parallel_limit / sprint.review_limit (moved to config.yaml in v3+)', () => {
    const state = getSeededState();
    state.sprint.parallel_limit = 3;
    expect(validate(state)).toBe(false);
  });

  it('rejects an invalid sprint.mode value', () => {
    const state = getSeededState();
    state.sprint.mode = 'distributed';
    expect(validate(state)).toBe(false);
  });

  it('rejects an unknown top-level block', () => {
    const state = getSeededState();
    state.councils_retired = ['security'];
    expect(validate(state)).toBe(false);
  });

  it('rejects invented story fields (review_requested_at, note) — hand-edit signal', () => {
    const state = getSeededState();
    state.sprint.stories['1-1-setup'] = {
      status: 'done',
      completed_at: '2026-05-25T01:40:00Z',
      review_requested_at: '2026-05-25T12:00:00Z',
      note: 'hand-written',
    };
    expect(validate(state)).toBe(false);
  });

  it('rejects an invented dev-phase tracking field (story_in_progress)', () => {
    const state = getSeededState();
    state.pipeline.phases.dev = { status: 'in-progress', story_in_progress: '1-2-auth' };
    expect(validate(state)).toBe(false);
  });
});

// The runtime-written transient story fields are deliberately allow-listed:
// stripping them would make the schema reject the engine's own output. See
// mark-story-done (completed_at) and cadenz-sprint deferred-sync bookkeeping
// (ticket_sync_status / ticket_sync_error) in sync-state.sh.
describe('state.yaml.schema.v4 — runtime-written story fields validate clean', () => {
  it('accepts a done story carrying completed_at (mark-story-done output)', () => {
    const state = getSeededState();
    state.sprint.stories['1-1-setup'] = {
      status: 'done',
      ticket: 'LIN-123',
      completed_at: '2026-05-25T01:40:00Z',
    };
    expect(validate(state), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('accepts a story carrying ticket_sync_status: failed + ticket_sync_error', () => {
    const state = getSeededState();
    state.sprint.stories['1-1-setup'] = {
      status: 'in-progress',
      ticket: 'LIN-123',
      worktree: '/tmp/wt',
      ticket_sync_status: 'failed',
      ticket_sync_error: 'linear API 429',
    };
    expect(validate(state), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('rejects an out-of-enum ticket_sync_status', () => {
    const state = getSeededState();
    state.sprint.stories['1-1-setup'] = { status: 'in-progress', ticket_sync_status: 'pending' };
    expect(validate(state)).toBe(false);
  });
});

describe('state.yaml.schema.v4 — provider-shape latitude on ticket_sync', () => {
  it('accepts Linear-shaped projects + arbitrary keys (additionalProperties: true)', () => {
    const state = getSeededState();
    state.ticket_sync = {
      provider: 'linear',
      sync_id: 'abc',
      synced_at: '2026-05-07T00:00:00Z',
      sync_log: 'docs/sync-logs/2026-05-07.json',
      projects: { 'project-a': { name: 'Project A', id: 'lin_123', lead: 'alex' } },
      milestones: { 'epic-1': 'lin_milestone_1' },
      modified_tickets: [],
      totals: { issues_created: 5 },
      cycle_id: 'lin_cycle_42',
    };
    expect(validate(state)).toBe(true);
  });

  it('accepts a populated sprint.stories + sequential-mode metadata', () => {
    const state = getSeededState();
    state.sprint = {
      project: 'demo',
      active_epic: 1,
      umbrella_branch: 'sprint/epic-1',
      mode: 'sequential',
      stack_order: ['1-1-setup', '1-2-auth'],
      shared_worktree: '/tmp/demo-stack-epic-1',
      stories: {
        '1-1-setup': {
          status: 'in-progress',
          ticket: 'LIN-123',
          worktree: '/tmp/demo-stack-epic-1',
          branch: 'feature/lin-123-1-1-setup',
          depends_on: [],
          started_at: '2026-05-07T10:00:00Z',
          merged_into_umbrella: false,
        },
        '1-2-auth': {
          status: 'pending',
          ticket: 'LIN-124',
          worktree: null,
          depends_on: ['1-1-setup'],
          started_at: null,
          merged_into_umbrella: false,
        },
      },
    };
    expect(validate(state), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('accepts sprint.scope_change_active boolean (#77)', () => {
    const state = getSeededState();
    state.sprint.scope_change_active = true;
    expect(validate(state), JSON.stringify(validate.errors, null, 2)).toBe(true);
    state.sprint.scope_change_active = false;
    expect(validate(state), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('accepts cadenz-ux step-07 state shape and cadenz-arch step-09 ID arrays (#77, #81)', () => {
    const state = getSeededState();
    state.pipeline.phases.ux = {
      status: 'done',
      output: 'docs/cadenz/ux/',
    };
    state.pipeline.phases.architecture = {
      status: 'done',
      output: 'docs/cadenz/architecture.md',
      watch_items: ['W-1', 'W-2'],
      residual_gaps: ['G-1'],
      epic_zero_stories: ['E0.1'],
    };
    expect(validate(state), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('rejects integer watch_items / residual_gaps / epic_zero_stories (#81)', () => {
    const state = getSeededState();
    state.pipeline.phases.architecture = {
      status: 'done',
      watch_items: 2,
      residual_gaps: 1,
      epic_zero_stories: 3,
    };
    expect(validate(state)).toBe(false);
  });
});
