import type { FileTemplateEntry, TemplateConfig } from './resolve-root.js';

export function configFiles(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  const o = c.outputDir;
  const ts = c.ticketSystem || 'none';
  const gp = c.gitProvider || 'github';
  const ver = c.cliVersion || '0.0.0';
  return [
    {
      path: `${a}/config.yaml`,
      content: `# Cadenz Project Configuration
project_name: ${c.projectName}
user_name: ${c.authorName}
communication_language: ${c.communicationLang}
document_output_language: ${c.documentLang}
cadenz_path: ${a}
output_path: ${o}
cadenz_version: ${ver}

# Integrations
ticket_system: ${ts}
git_provider: ${gp}

# Skill catalog mode (7.5.0).
#   compat    — scaffolds all 45 skills (20 canonical + 25 non-auto-routed compat aliases)
#   canonical — scaffolds ONLY the 20 canonical skills (switch via \`cadenz --update --prune-retired\`)
skills:
  mode: ${c.canonicalOnly ? 'canonical' : 'compat'}

# Default base branch for ship/sprint mode. The sprint umbrella is cut from
# this ref, and cadenz-ship opens its umbrella → base PR against it.
# Override per-project if you trunk-deploy from \`develop\`, \`master\`,
# \`trunk\`, etc. (Read by cadenz-sprint, cadenz-ship, sprint-dispatch.sh.)
base_branch: main

# Sprint-mode preferences (6.1.0). These were seeded under
# state.yaml.sprint in 4.1.x–6.0.x — schema v3 migration moves them here so
# they survive sprint resets and aren't conflated with runtime state.
# Readers check config.yaml first, then fall back to state.yaml.sprint for
# scaffolds that have not yet run \`cadenz --update\` to bump v2 → v3.
sprint:
  # Max stories dispatched concurrently (one worktree per story).
  parallel_limit: 3
  # Max reviews running concurrently. spec-teams are token-heavy so the
  # default is intentionally lower than parallel_limit.
  review_limit: 2
  # Push the freshly-created sprint umbrella branch to origin at sprint
  # start. Default true (matches 6.0 behaviour). Set false on solo or
  # offline projects, or where push to origin requires a PR (branch
  # protection on uncreated branches).
  push_umbrella_on_create: true
  # Polling timeout (seconds) for cadenz-lead's "merge story PR into umbrella"
  # step. After enqueuing the merge with \`gh pr merge --squash\`, the lead
  # polls \`gh pr view --json state\` until MERGED or this timeout elapses.
  # Surfaces a clear error instead of fire-and-forget teardown.
  merge_poll_timeout_seconds: 120
  # Post-dispatch bootstrap (6.7.5). When empty, sprint-dispatch.sh runs
  # smart defaults: detect package-runner (pnpm/yarn/bun/npm), run install,
  # and copy .env from project root if \`.env.example\` exists in the worktree.
  # Set to a non-empty array to override — each entry runs in the worktree
  # via \`bash -c\`, smart defaults are skipped entirely. Best-effort: failures
  # log but never block dispatch.
  post_dispatch_hook: []
  # Sprint mode (6.7.5). \`parallel\` (default) creates one worktree per story
  # under the umbrella. \`sequential\` creates ONE shared worktree at sprint
  # start and stacks stories on top via git-spice — requires \`gs --version\`
  # at dispatch time, HALTs with install link if missing.
  mode: parallel

# Review-stage knobs.
# \`parallel_reviewers\` (6.1.0) — flag for the Stage 1.5 opt-in trio
# (Hannah / Eli / Aaron). **Deprecated in 6.2.0**: the slim review model
# folds Edge & hallucination into the always-on auditor set, so this
# flag is now inert. Kept in the seed for backwards-compat.
review:
  parallel_reviewers: false

# cadenz-from-ticket — external ticket intake
# All keys are optional; defaults shown below kick in when absent.
from_ticket:
  story_placement:
    # mode: bucket | auto_match | ask
    #   bucket     — always place under bucket_epic
    #   auto_match — score against existing epics, fallback to bucket
    #   ask        — present candidates + bucket, let user pick
    mode: ask
    # Epic key used when placement falls back to (or chooses) the bucket.
    bucket_epic: external-tickets
  ticket_comment:
    # When true, post a comment on the source ticket after the story is drafted.
    # Off by default to avoid noisy notifications during initial use.
    enabled: false
    # Template for the comment body. {story_path} is substituted at runtime.
    template: "Picked up — story drafted at {story_path}"
  sprint_integration:
    # When true, the new story is appended to the active sprint's ordering.
    # Off by default — the user explicitly promotes the story when ready.
    auto_add: false
  handoff:
    # after_story: ask | stop | continue_to_dev
    #   ask              — present [D]ev / [P]romote / [S]top options
    #   stop             — report path and exit
    #   continue_to_dev  — invoke cadenz-dev directly (no confirmation)
    after_story: ask

# Artefact placeholder lint — runs from the Self-review block of every
# artefact-producing skill (PRD, architecture, story, epics, UX, retro,
# brainstorm, prfaq, project-context, from-ticket).
# Set enabled: false to opt out across all skills (e.g. for projects that
# legitimately use TODO/TBD as in-document trackers).
placeholder_lint:
  enabled: true

# Cadenz runtime activation (6.2.0). Manual kill switch the activation guard
# (.cadenz/scripts/check-enabled.sh) reads at the top of every skill body.
# When false, the guard exits 1 and the skill HALTs with "Cadenz disabled —
# run cadenz enable" — even when the user explicitly typed /cadenz-X.
#
# How disable / enable interact with this knob (6.3.3):
# - \`cadenz disable\` (full mode) — writes the .cadenz/.DISABLED marker
#   + flips disable-model-invocation: true on every SKILL.md + writes a
#   snapshot. **Does not** flip this value: the marker is the runtime
#   signal, this value stays as your manual override slot.
# - \`cadenz disable --local\` (per-developer) — writes the marker AND
#   .cadenz/config.local.yaml (gitignored) with cadenz.enabled: false. The
#   guard reads config.local.yaml with precedence over this file, so the
#   team-shared config.yaml can stay enabled: true while the per-developer
#   override flips the runtime check.
# - Hand-flipping this value to false works (the guard reads it as a
#   third fallback) but propagates to the team on commit. Prefer
#   \`disable --local\` if that's not what you want.
cadenz:
  enabled: true

# Skill-invocation discipline (Tier 4). Governs whether the
# "## Skill Invocation Discipline" block is rendered into CLAUDE.md by the
# scaffold/update flow. Defaults on — it carries the 1%-rule and the
# rationalization table that keep \`cadenz-*\` skill triggers honest.
skill_invocation_discipline:
  enabled: true   # If false, the CLAUDE.md "Skill Invocation Discipline" block is omitted.

# Visual companion server for cadenz-brainstorm (opt-in, Tier 4).
# Installation is gated on \`cadenz visual-companion\` so the default
# scaffold ships nothing on disk; this block only configures the server
# once the user opts in.
visual_companion:
  enabled: false  # Opt-in. Install via 'cadenz visual-companion'.
  port: 3737      # HTTP port for the brainstorm visual companion server.

# Sync-log audit trail (Tier 6, 3.12.0). Ticket-system operations in
# cadenz-epics, cadenz-from-ticket, cadenz-ship and cadenz-course emit a
# structured JSON log per sync via cadenz/scripts/sync-log.sh. Set
# enabled: false to make the helper a silent no-op (every subcommand
# exits 0 with empty stdout — useful when you don't want forensic logs
# committed alongside the project, e.g. on personal scratch repos).
# \`dir\` is project-relative and auto-created on first \`start\`.
#
# Retention (4.1.0+, opt-in). When \`mode: keep_last_n\`, every successful
# \`sync-log.sh end\` prunes the oldest provider-scoped logs beyond \`keep_last_n\`
# (newest by mtime are kept). Default \`mode: none\` preserves the previous
# behaviour (logs accumulate forever). Use \`cadenz sync-logs prune\` for
# a one-shot cleanup; default is dry-run, \`--apply\` actually deletes.
sync_logs:
  enabled: true
  dir: "docs/sync-logs/"
  # retention:
  #   mode: keep_last_n      # none | keep_last_n
  #   keep_last_n: 50        # used when mode = keep_last_n

# State files (4.1.0+, schema v2). The corrections log was split out of
# state.yaml to bound its growth. \`corrections_path\` is project-relative
# and overrides the default below; state.yaml itself carries a
# \`corrections_pointer\` that wins at runtime, so a config edit cannot
# desync from already-written corrections. To move the file safely,
# edit BOTH this key and the pointer inside state.yaml in lock-step.
# Default tracks \`output_path\` so the sister file lives next to state.yaml.
state:
  # Primary state backend (v7.4+): append-only JSONL under \`${o}/events/*.jsonl\`.
  # Zero merge conflicts across parallel worktrees and zero yq dependency.
  # Run \`cadenz state --migrate\` to import an existing legacy \`state.yaml\`.
  backend: "jsonl"
  events_dir: "${o}/events"
  corrections_path: "${o}/state-corrections.yaml"
`,
    },
    {
      path: `${o}/events/_pipeline.jsonl`,
      content: `${JSON.stringify({
        id: 'pevt_init',
        ts: '1970-01-01T00:00:00.000Z',
        kind: 'project_init',
        project: c.projectName || '',
        phase: 'none',
        mode: 'parallel',
      })}\n`,
    },
    {
      path: `${o}/state.yaml`,
      content: `# Cadenz state.yaml schema version.
#   v1 — 3.x line: corrections live in a top-level \`corrections:\` array.
#   v2 — 4.1.0+: corrections are split out to a sister file at the path
#        read from \`state.corrections_path\` in config.yaml (default
#        \`\${output_path}/state-corrections.yaml\`). state.yaml carries
#        the pointer + count mirror.
#   v3 — 6.1.0+: \`sprint.parallel_limit\` and \`sprint.review_limit\` move
#        from state.yaml to \`config.yaml.sprint.{parallel_limit,review_limit}\`
#        (preferences, not runtime state). state.yaml keeps only runtime
#        sprint state (active_epic, umbrella_branch, stories).
# validate-state.sh refuses unknown versions; migrate-state.sh runs
# automatically on \`cadenz --update\` to bump v1 → v2 → v3.
# Missing schema_version is treated as implicit 1 (backwards compat with
# pre-3.12 scaffolds).
schema_version: 4

# Corrections pointer (4.1.0+, schema v2). Append-only log of artefact
# corrections lives in the file below; \`corrections_count\` is a length
# cache so reader skills don't have to open the corrections file just to
# learn whether anything's been logged. Both fields are maintained by
# \`bash {{CADENZ_DIR}}/scripts/sync-state.sh <<< "append-correction <json>"\`.
# Path is project-relative; tracks \`output_path\` from config.yaml so the
# sister file lives in the same directory as this state.yaml.
corrections_pointer: "${o}/state-corrections.yaml"
corrections_count: 0

# Cadenz Pipeline State
# Phases: none → analyze → prd → ux → architecture → sprint
# "sprint" is the final phase — covers story/dev/review cycle
#
# Per-phase tracking (populated by each cadenz-* skill, additive — none required):
#   pipeline.phases.<phase>.status:               "in-progress" | "done"
#   pipeline.phases.<phase>.output:               path to the produced artefact
#   pipeline.phases.<phase>.started_at:           ISO 8601 when phase began
#   pipeline.phases.<phase>.last_updated:         ISO 8601 of last write
#   pipeline.phases.<phase>.current_subphase:     name of the active sub-step
#   pipeline.phases.<phase>.completed_subphases:  list of finished sub-steps
#
# Per-phase structured fields (Tier 6 — written by the corresponding skill
# at completion; absent fields just mean "skill hasn't recorded that yet"):
#
#   phases.context.{generated, path, type, generated_at, refreshed_at}
#     type ∈ {brownfield, greenfield, hybrid} — derived by cadenz-context.
#     refreshed_at is set on every re-run; generated_at is set once.
#
#   phases.prd.{status, output, completed_at, fr_count, mode}
#     fr_count is parsed from the FR section of prd.md.
#     mode ∈ {interactive, headless} based on cadenz-prd invocation.
#
#   phases.architecture.{status, output, completed_at, mode,
#                        councils_dispatched, adrs, watch_items,
#                        residual_gaps, epic_zero_stories}
#     councils_dispatched: list of {id, subject, specialists, verdict}.
#     adrs: list of {id, subject, path, author}.
#     Counts come from architecture.md sections at Phase 5 validation.
#
#   phases.epics.{status, output, completed_at, epic_count, story_count,
#                 fr_coverage, ticket_sync, synced_at}
#     ticket_sync ∈ {synced, skipped, failed}.
#     synced_at is the ISO timestamp of the most recent successful sync.
#
# cadenz-arch uses the subphase fields to track incremental progress through
# context-analysis → technology-decisions → council-dispatches →
# implementation-patterns → structure-mapping → validation → done.
# Other phases may adopt the same pattern as they grow.
pipeline:
  current_phase: "none"
  phases: {}

# Sprint runtime state (generated by cadenz-epics, consumed by cadenz-story /
# cadenz-dev / cadenz-review / cadenz-sprint / cadenz-ship). Note: \`parallel_limit\`
# and \`review_limit\` moved to config.yaml in schema v3 (6.1.0). Readers
# fall back to state.yaml.sprint.{parallel_limit,review_limit} when the
# config keys are absent so v2 scaffolds keep working until they migrate.
#
# active_epic    — number of the epic currently in sprint (only one at a time)
# umbrella_branch — the \`sprint/epic-{N}\` branch parenting all story branches
#                   for the active epic (set by cadenz-sprint at sprint start)
#
# Per-story status values (ordered): pending → ready-for-dev → in-progress → review-queued → review → done
# Per-story fields:
#   ticket:       external ticket ID (Linear/Jira/GitHub/GitLab), optional
#   worktree:     path to the git worktree hosting this story, set by cadenz-sprint
#   depends_on:   list of story keys that must be "done" before this one can dispatch
#   started_at:   ISO 8601 timestamp set when status flips to in-progress (null until then)
#   merged_into_umbrella: bool — set true after cadenz-lead merges the story PR
sprint:
  project: ""
  active_epic: null
  # Sprint topology (v4, 6.7.5+):
  #   mode ∈ {parallel, sequential} — see config.yaml.sprint.mode for semantics
  #   stack_order — ordered list of story keys (sequential mode only)
  #   shared_worktree — path to the shared worktree (sequential mode only)
  mode: parallel
  stack_order: []
  stories: {}

# Optional top-level blocks (Tier 6, 3.12.0). Skills populate these as
# needed — they are NOT scaffolded with an empty value to keep greenfield
# state.yaml minimal. validate-state.sh recognises them; unknown blocks
# emit a warn-only stderr message (forward-compat). Re-syncs APPEND;
# never rewrite existing entries.
#
# # Provider-agnostic ticket sync metadata, written by cadenz-epics
# # Ticket System Setup. Re-syncs append to modified_tickets.
# ticket_sync:
#   provider: "linear"        # linear | github | gitlab | jira | clickup
#   sync_id: "<from sync-log>"
#   synced_at: "<ISO>"
#   sync_log: "docs/sync-logs/<file>.json"
#   directive_version: "<optional>"
#   projects: {}              # provider-shape (e.g. Linear: {name, id, lead, target_date})
#   milestones: {}            # epic key → provider milestone id
#   modified_tickets: []      # {id, fields, reason, original_description_sha256, labels_added, project_moved}
#   totals: {}                # api_calls_total, issues_created, etc.
#
# # Tickets explicitly punted to a future scope, written by cadenz-epics
# # (initial sync) and cadenz-course (mid-sprint descopes).
# backlog_future_scope:
#   project_id: "<provider project id, optional>"
#   tickets:
#     - { id: "<ticket-id>", category: "<bucket>" }
#
# # Corrections live in \`corrections_pointer\` (top-level above) — schema v2.
# # See the file referenced by that pointer (default
# # \`\${output_path}/state-corrections.yaml\`) for the canonical shape and
# # \`bash {{CADENZ_DIR}}/scripts/sync-state.sh <<< "append-correction <json>"\`
# # for the writer.
`,
    },
    {
      path: `${o}/state-corrections.yaml`,
      content: `# Cadenz state corrections — append-only log of mid-sprint scope changes
# (PRD edits, FR descopes, story descopes, decision amendments, etc.).
# Schema v2 split this out of state.yaml in 4.1.0 to bound the latter's
# growth on long-running projects.
#
# Writer: \`bash {{CADENZ_DIR}}/scripts/sync-state.sh <<< "append-correction <json>"\`.
# The helper validates required keys, appends to the array atomically,
# and updates \`corrections_count\` in state.yaml in the same call.
#
# Required keys per entry:
#   date                ISO 8601 date (YYYY-MM-DD)
#   type                "major" | "minor" | "bug"
#   reason              one-liner — why this correction was made
#   artifacts_updated   list of file paths touched
#   affected_stories    list of story keys impacted
#
# Additional project-specific keys are preserved as-is (forward-compat).
# Reader skills (cadenz-retro, cadenz-status) read this file via
# \`corrections_pointer\` in state.yaml; they fall back to top-level
# \`corrections:\` in state.yaml when running against an unmigrated v1 scaffold.
corrections: []
`,
    },
    {
      path: `${a}/templates/product-brief.md`,
      content: `# Product Brief: {{project_name}}

## Executive Summary

<!-- 2-3 sentences: what we're building and why it matters -->

## Core Vision

### Problem Statement

<!-- What specific problem exists today? -->

### Problem Impact

<!-- Who is affected and how? Quantify where possible. -->

### Proposed Solution

<!-- High-level description of the solution approach -->

### Key Differentiators

<!-- What makes this different from existing solutions? -->

## Target Users

### Primary Users

<!-- Who are the main users? Demographics, behaviors, technical level -->

### Secondary Users

<!-- Other stakeholders who interact with the product -->

### User Journey

<!-- Key touchpoints from discovery to daily usage -->

## Success Metrics

### Business Objectives

<!-- What business outcomes define success? -->

### KPIs

<!-- Measurable indicators with targets and timeframes -->

## MVP Scope

### Core Features

<!-- Minimum feature set for first viable release -->

### Out of Scope

<!-- Explicitly excluded from MVP -->

### Success Criteria

<!-- How we know MVP succeeded -->

### Future Vision

<!-- Post-MVP direction and growth areas -->
`,
    },
    {
      path: `${a}/templates/prd.md`,
      content: `# Product Requirements Document — {{project_name}}

**Author:** {{user_name}}
**Date:** {{date}}

## Executive Summary

## Success Criteria

### User Outcomes

### Business Outcomes

### Technical Outcomes

### Measurable Outcomes

## Product Scope

### MVP (Phase 1)

### Growth (Phase 2)

### Vision (Phase 3)

## Out of Scope

<!-- Capabilities explicitly excluded from this PRD. Prevents scope creep in epics/arch downstream. List the things you considered and decided NOT to do, and one-line why. -->

## User Journeys

## Domain Requirements

<!-- Conditional: only if domain-complexity.csv flags high/medium complexity -->

## Functional Requirements

<!-- Format: FR#: [Actor] can [capability] [context/constraint] -->
<!-- Target: 10-80 FRs -->

## Non-Functional Requirements

### Performance

### Security

### Scalability

### Accessibility

### Integration
`,
    },
    {
      path: `${a}/templates/epics.md`,
      content: `# Epics & Stories — {{project_name}}

**Generated:** {{date}}
**Source PRD:** {{prd_path}}

## Requirements Inventory

### Functional Requirements

### Non-Functional Requirements

### Additional Requirements

## FR Coverage Map

<!-- Every FR mapped to exactly one epic. Format: FR# -> Epic N -->

## Epics

### Epic 1: {{epic_title}}

**Goal:** {{user-value-focused goal}}

#### Story 1.1: {{story_title}}

**Depends on:** {{comma-separated story keys, e.g. "1-2, 1-3", or "none"}}

**As a** {{role}}, **I want** {{capability}}, **so that** {{benefit}}.

**Acceptance Criteria:**
- **Given** {{context}}, **When** {{action}}, **Then** {{outcome}}

**Tasks:**
- [ ] {{task description}} [AC: {{ac_ref}}]

**Dev Notes:**
- Architecture: {{relevant patterns}}
- Files: {{files to create/modify}}
- Testing: {{test approach}}
`,
    },
    {
      path: `${a}/templates/story.md`,
      content: `# Story: {{story_key}} — {{story_title}}

**Epic:** {{epic_title}}
**Status:** {{status}}

## User Story

**As a** {{role}}, **I want** {{capability}}, **so that** {{benefit}}.

## Acceptance Criteria

- **Given** {{context}}, **When** {{action}}, **Then** {{outcome}}

## Tasks

- [ ] {{task description}} [AC: {{ac_ref}}]

## Dev Notes

- **Architecture:** {{relevant architecture decisions and patterns}}
- **Files:** {{files to create or modify}}
- **Testing:** {{test approach and framework}}
- **Dependencies:** {{external libs, APIs, services}}

## Dev Agent Record

- **Model:** {{model used}}
- **Started:** {{timestamp}}
- **Completed:** {{timestamp}}

### Debug Log

### Completion Notes

### File List
`,
    },
    {
      path: `${a}/templates/workmux.yaml.example`,
      content: `# Example .workmux.yaml — copy to your repo root if you use workmux
# (https://github.com/raine/workmux) alongside Cadenz. cadenz-sprint detects
# workmux automatically and will use it to spawn tmux windows with Claude
# Code pre-launched per story.
#
# Docs: https://workmux.raine.dev/

# Pane layout inside each worktree window.
#
# We hardcode \`claude --permission-mode bypassPermissions\` instead of the
# generic \`<agent>\` placeholder for two reasons:
#   1. Parallel sprints launch N worktrees at once; stopping to approve
#      every tool call would defeat the whole point of parallelism.
#   2. The project's \`.claude/settings.local.json\` (copied via files.copy
#      below) already captures the allow/deny rules — bypassPermissions
#      trusts that inventory. Keep that settings file honest.
#
# If you prefer interactive permissions per worktree, swap the command to
# \`claude\` (or \`<agent>\` with \`agent: claude\` in global config).
#
# Alternative — named agent in global config (~/.config/workmux/config.yaml):
#     agents:
#       claude-yolo: "claude --permission-mode bypassPermissions"
# Then here: \`command: <claude-yolo>\` (placeholder syntax). The agents map
# is global-only (no project override), so hardcoding here keeps the project
# self-contained — no user setup required beyond \`workmux setup\` for
# status hooks + companion skills.
#
# Workmux auto-detects built-in agents (claude/gemini/codex/opencode/…) in
# the pane command even with flags, so prompt injection via \`workmux add -p\`
# still works.
panes:
  - command: claude --permission-mode bypassPermissions
    focus: true
  # Uncomment a dev-server pane if you want one automatically:
  # - command: pnpm dev
  #   split: horizontal
  #   size: 30

# Copy these paths into every new worktree.
#
# We copy \`.claude/\` and \`.cadenz/\` in full on purpose: many Cadenz users
# gitignore them as user-local tooling (the CloudVault setup, for instance,
# ignores both), so a fresh worktree on a feature branch has NEITHER the
# Cadenz skill/hook machinery NOR the Claude settings. Without the copy, the
# worktree's Claude Code session would fail on the very first prompt — the
# UserPromptSubmit hook tries to invoke \`.cadenz/hooks/guardrail.sh\` and
# misses.
#
# If your project tracks these paths (rare), the copy is a harmless duplicate
# — git's tracked content is already there, workmux copies the same bytes on
# top. No conflict, no divergence concern.
#
# Paths:
#   .env*                       project secrets and per-env configs
#   .mcp.json                   project-scoped Claude Code MCP servers
#                               (Linear, Stripe, etc. — critical for
#                               cadenz-story ticket fetches and cadenz-dev)
#   .claude/                    commands, skills, settings (including
#                               settings.local.json for permission sharing)
#   .cadenz/                      full Cadenz pipeline: skills, hooks, scripts,
#                               templates, config.yaml. Includes hooks/
#                               so guardrail.sh / upstream-lock.sh resolve
#                               in the worktree
#
# Globs are supported. Add more entries if your project has extra files
# (e.g., .vscode/settings.json, credentials, local overrides).
files:
  copy:
    - .env*
    - .mcp.json
    - .claude/
    - .cadenz/
  # Symlink heavy dirs instead of copying — saves disk and install time.
  symlink:
    - node_modules

# Commands run once per worktree right after creation.
post_create:
  - pnpm install --frozen-lockfile || npm install

# Optional: automatic branch naming via LLM when you run \`workmux add -A\`.
# auto_name:
#   cli: claude
`,
    },
    {
      path: `${a}/templates/adr.md`,
      content: `# {{Short title of the decision}}

**Date:** {{date}}
**Status:** proposed | accepted | deprecated | superseded by ADR-NNNN
**Decided by:** {{decider}}

## Context

<!-- 1-2 sentences: what's the situation, what needed to be decided. -->

## Decision

<!-- 1-2 sentences: what we picked. -->

## Why

<!-- 1-3 sentences: the reason for picking it. Cite the PRD FR/NFR ID(s) if applicable. -->

<!-- Optional sections below — only include if they add real value. Most ADRs won't need them. -->

<!-- ## Considered options
     - Option A — rejected because {short reason}
     - Option B — rejected because {short reason}
-->

<!-- ## Consequences
     - Trade-off N+1 — what we accept by going this way
-->
`,
    },
    {
      path: `${o}/adr/.gitkeep`,
      content: '',
    },
    {
      path: `${a}/templates/quick-spec.md`,
      content: `# Quick Spec: {{title}}

**Date:** {{date}}
**Author:** {{user_name}}
**Type:** {{fix|feature|refactor}}
**Status:** draft | in-progress | done | abandoned

## What

<!-- 1-2 sentences: what needs to change -->

## Why

<!-- 1 sentence: why this change matters now -->

## Acceptance Criteria

- [ ] {{criterion}}

## Files to Change

- {{file_path}} — {{what to change}}

## Test Plan

- {{test description}}

## Result

<!-- Filled after implementation -->
<!-- Files changed, tests added, outcome -->
`,
    },
    {
      path: `${a}/.out-of-scope/README.md`,
      content: `# Out-of-scope knowledge base

This directory holds Cadenz's persistent rejection memory. Each \`<concept>.md\` file
captures a scope decision that should not be re-litigated next sprint.

## Format

Each entry is a markdown file named after the concept slug
(\`dark-mode.md\`, \`mobile-app.md\`, \`social-login.md\`):

\`\`\`markdown
---
concept: dark-mode
rejected_at: YYYY-MM-DD
decided_by: <name>
---

## Why this is out of scope

<!-- One paragraph. Reference the PRD section, FR ID, or design decision
     that establishes the scope boundary this concept would violate. -->

## Prior requests

<!-- Append-only. Most recent at top. Each entry:
     date -- source (issue ID / PR / conversation) -- one-line summary. -->

- YYYY-MM-DD -- initial decision (PRD section reference).
\`\`\`

## How Cadenz uses this directory

\`cadenz-from-ticket\` and \`cadenz-quick\` scan these entries before drafting a story
or quick-spec. If the incoming request matches a filename token (exact word
equality, see those skills for the heuristic), the user is offered:

- \`[K]\` Keep the refusal -- abort the draft with a clear refusal message.
- \`[O]\` Override -- append the new request to the entry's "Prior requests"
        list and continue with the draft.
- \`[U]\` Update -- the rejection is stale; rename the entry to
        \`<concept>-resolved-YYYY-MM-DD.md\` and continue with the draft.

\`cadenz-prd\` Section 2 (Out of Scope) lets you promote a per-PRD decision to
this KB for cross-PRD persistence.

## Conventions

- Resolved entries are renamed, never deleted -- the audit trail survives.
- This directory is committed to the repo; the KB is shared across the team.
- Empty KB (only this README present) is the default shape after \`npx cadenz\`.
`,
    },
    {
      path: `${a}/custom/README.md`,
      content: `# Cadenz 5-Layer Customization (\`${a}/custom/\`)

Shipped skills under \`${a}/cadenz-*/\` are immutable and safely overwritten on \`cadenz --update\`.
Put all team and personal overrides here:

1. **Shipped defaults** (\`<skill>/customize.toml\`)
2. **Team cross-skill rules** (\`${a}/custom/rules.toml\`, committed)
3. **Team per-skill override** (\`${a}/custom/<skill>.toml\`, committed)
4. **Personal cross-skill rules** (\`${a}/custom/rules.user.toml\`, gitignored)
5. **Personal per-skill override** (\`${a}/custom/<skill>.user.toml\`, gitignored)

In linked git worktrees, missing \`*.user.toml\` files automatically fall back read-only to the main checkout.
Verify overrides at any time with:

\`\`\`bash
node ${a}/scripts/cadenz-rt.mjs custom-config --skill cadenz-dev
npx cadenz audit-harness
\`\`\`
`,
    },
    {
      path: `${a}/custom/rules.toml`,
      content: `# Committed team cross-skill rules (Layer 2).
# Uncomment and adapt as needed — preserved across \`cadenz --update\`.
#
# [[rules]]
# match = "cadenz-*"
# persistent_facts = [
#   "Never edit generated files under src/gen/.",
# ]
# principles = [
#   "Prefer deterministic hooks/linters over prose rules.",
# ]
`,
    },
  ];
}
