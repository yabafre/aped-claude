
---
tags: [cadenz, workflow, phases, reference]
---

# cadenz / Cadenz — Phases

Detail of every phase in the pipeline: **command**, **persona(s) involved**, **expected input**, **produced output**, **validation gate**. `cadenz` ships **45 skills** as of v7.3.0. Since v6.0.0, every phase skill is a directory (`cadenz-X/SKILL.md` + `workflow.md` + `steps/step-NN-*.md`) — Claude only loads the slice relevant to the active step.

> 🔗 Overview: [Workflow](./cadenz-workflow.md) · Personas & Native Agents: [Personas](./cadenz-personas.md) · Quickstart: [Quickstart](./cadenz-quickstart.md)

---

## 0. Upstream (optional)

### `cadenz-brainstorm [topic]`
- **Phase**: Upstream
- **Purpose**: generate 100+ ideas before convergence, diverge freely
- **Output**: session notes in `docs/cadenz/brainstorm/`
- **When**: idea is still fuzzy, you need to explore

### `cadenz-prfaq [--headless]`
- **Phase**: Upstream (Working Backwards, Amazon-style)
- **Purpose**: stress-test the concept via press release + customer FAQ + internal FAQ + verdict
- **Output**: `docs/cadenz/prfaq.md` (5-stage artifact)
- **When**: promising idea, you want to enforce "PR-first" discipline

---

## 1. Analyze — `cadenz-analyze`

- **Personas**: **Mary** (Market), **Derek** (Domain), **Tom** (Staff Eng) — parallel, no coordination
- **Input**: conversational idea (user describes the project)
- **Discovery**: 4 guided conversational rounds (not a questionnaire)
- **Output**: `docs/cadenz/product-brief.md` + seeded context for later phases
- **Gate** ⏸: brief validation before `cadenz-prd`
- 🔍 **Input Discovery** (since 3.10.2): the skill globs `docs/cadenz/**` at entry and loads every upstream artefact present (brief, context, research). Greenfield vs brownfield is detected from `project-context.md` presence, not declared — `cadenz-context` is no longer an exclusive alternative; both can run on the same project. In brownfield mode, Discovery rounds reframe as "what's *new* relative to the existing system".

## 2. PRD — `cadenz-prd [--headless]`

- **Purpose**: generate the PRD section by section with the **A/P/C menu** at every section gate (Foundation / Scope / Domain / Requirements). `--headless` skips the menus and produces the PRD straight-through, equivalent to the pre-3.9 autonomous behaviour, for CI / scripted workflows.
- **Input**: validated `product-brief.md`
- **Output**: `docs/cadenz/prd.md` with FRs, NFRs, validation-ready structure
- **Oracle**: `oracle-prd.sh` — automated validation of PRD structure and FR/NFR completeness
- **Gate** ⏸: PRD review before `cadenz-ux`

## 3. UX — `cadenz-ux`

- **Framework**: **ANF** (Assemble design system → Normalize with React preview → Fill all screens) + **anti-slop craft** (v7.0+: 5-line Direction, 9 ordered visual polish passes, deterministic `cadenz-rt.mjs ui-lint`, Visual Verification Receipt, optional `skills.sh` design packs via `cadenz add-design-skills`)
- **Input**: validated PRD
- **Output**: `docs/cadenz/ux/` (spec + flows + React preview app)
- **Gate** ⏸: UX spec + prototype approved before `cadenz-arch`
- **Runs between** PRD and Epics

## 4. Architecture — `cadenz-arch`

- **Normal mode**: 5 collaborative phases, decisions consistent with the PRD
- **"Architecture Council" mode** (high-stakes decisions): **Winston, Lena, Raj, Nina, Maya** dispatched in parallel, each thinks independently and returns a structured verdict. Trigger for: primary DB, auth model, API paradigm, frontend framework, infra platform.
- **Output**: `docs/cadenz/architecture.md` (rolling decisions + patterns + structure) + `docs/cadenz/adr/000N-{slug}.md` (sharded ADRs since 6.0.0 — Pocock pattern: short, citable, written when a decision passes hard-to-reverse + surprising + real-trade-off)
- **Oracle**: `oracle-arch.sh` — HALT-bearing; validates that every PRD FR is referenced in architecture decisions, checks ADR field completeness (Status / Context / Decision / Consequences) and Component metadata (Owner / Tech stack)
- **Structural validator** (since 6.11.0): `scripts/validate-architecture.sh` — WARN-only; cohort-3b schema checks the 9 Phase L2 sections, fixed L3 sub-sections under Phase 2/3/4, plus regex allowlists for `## ADR-N: <title>` at L2 and `### Component: <name>` at L3 under Phase 4. Runs in step-08 self-review before the oracle.
- **Gate** ⏸: architecture validated before `cadenz-epics`

## 5. Epics — `cadenz-epics`

- **Purpose**: break the PRD into epics + story list, **without creating story files** (that's `cadenz-story`'s job)
- **Input**: PRD + architecture
- **Output**:
  - `docs/cadenz/epics.md` (map + stories with sizes S/M/L + `depends_on:`)
  - Seeded tickets in Linear/Jira/GitHub/GitLab with labels 🆕 / 🔄 / 🔁
- **Oracle**: `oracle-epics.sh` — validates FR coverage, detects `depends_on` cycles, checks story granularity
- **Schema validator** (since 6.3.0, WARN-only): `validate-epics.sh` runs immediately after the file write at step-07; surfaces missing `## FR Coverage Map` and structural drift; blocks the state.yaml advance on non-zero. Escalates to ERROR in 7.0.0.
- **MCP**: `cadenz_ticket` — programmatic ticket creation and sync with the configured provider
- **Gate** ⏸: FR coverage validated (`validate-coverage.sh`)

## 6. Story — `cadenz-story [story-key]`

- **Purpose**: produce a detailed story file **right before implementation**, with full context compilation
- **Input**: ticket from chosen system (Linear/Jira/GH/GL) — **the ticket wins** on divergence
- 🔍 **Input Discovery** (since 3.10.2): loads every upstream artefact present (PRD, UX, architecture, brief, project-context, lessons scoped `cadenz-story | all`, completed stories of the current epic). Lessons are applied to the draft (cited in Discussion Points, used to adjust scope per prior-epic rules); previous stories of the same epic are loaded for continuity (decisions reused, not re-litigated).
- **Cache**: checks `docs/cadenz/epics-context/epic-{N}-context.md`; if missing/stale, a sub-agent compiles it once from PRD / arch / UX / `project-context.md` (brownfield only) / `lessons.md` (`Scope: cadenz-dev | all`) / completed stories / codebase patterns
- **Schema validators** (since 6.3.0, WARN-only): `validate-epic-context.sh` runs at step-02 right after the cache write/refresh (surfaces drift in the strict template that `cadenz-review` appends to); `validate-story.sh` runs at step-06 self-review (catches invented sections, missing required headings, malformed AC bullets without `Given/When/Then`). Both fail-soft on missing walker. Escalates to ERROR in 7.0.0.
- **Output**: `docs/cadenz/stories/{story-key}.md` (implementation-ready)
- **Gate** ⏸: story ready before `cadenz-dev`

## 7. Dev — `cadenz-dev [story-key]`

- **Cycle**: TDD red → green → refactor
- **Fullstack mode** (optional): story spanning ≥ 2 layers → team of **Kenji** (API contract) / **Amelia** (backend) / **Leo** (frontend) coordinated via `SendMessage`
- **Visual check**: every frontend GREEN pass → `mcp__react-grab-mcp__get_element_context`
- **Re-fetch the ticket** before implementation; divergence = HALT
- 🔍 **Input Discovery** (since 3.10.2): loads PRD + arch + UX + `project-context.md` + `lessons.md` (`Scope: cadenz-dev | all`) at entry. Lessons are added to the Pre-Implementation Checklist and interpolated into the `epic-{N}-context.md` cache so they're surfaced inline during TDD cycles.
- **Oracle**: `oracle-dev.sh` — validates TDD cycle completion, test coverage thresholds, and commit hygiene
- **MCP**: `cadenz_state.advance` — programmatic state transition on story completion
- **Completion-gate checklist** (since 5.0.0): structured checklist that must be satisfied before a story can leave dev — covers test evidence, AC coverage, no forbidden phrases, no skipped tasks
- **Commit-gate hook** (since 5.0.0): pre-commit hook that rejects commits missing test evidence or containing TODO/FIXME markers in production code
- **RED witness enforcement** (since 5.2.0): `tdd-red-marker` hook — every GREEN pass must have a preceding RED on record; commits without a witnessed RED phase are rejected. Prevents "write code first, backfill test later" shortcuts
- **Verbatim AC spec-quote rule** (since 5.3.0): each AC must be quoted verbatim from the story spec in the test file (as a comment or describe block); paraphrased ACs are flagged at review
- **Output**: code + tests + execution notes updated in the story
- **Gate** ⏸: tests GREEN + visual check OK → `cadenz-review`

## 8. Review — `cadenz-review [story-key]`

- **Slim model (since 6.2.0)**: three method-driven auditors dispatched in a single parallel `Agent` message + Aria conditional for visual.
  - **Spec auditor** — every AC has a verbatim test, every `[x]` task has code evidence (folds the previous Eva + Aaron).
  - **Code auditor** — file-surface aware (backend / frontend / infra / cross-layer). Security, performance, reliability, test quality, the 5 testing anti-patterns (folds Marcus + Diego + Lucas + Kai + Sam).
  - **Edge & hallucination auditor** — boundary conditions + production identifiers absent from the diff context (folds Hannah + Eli).
  - **Aria** — visual & anti-slop review (runs `cadenz-rt.mjs ui-lint` + optional React Grab MCP when available, frontend stories with a preview app). Validates dev's pass; doesn't redo it.
  - **Declarative review policy (v7.0+)**: reads `docs/cadenz/REVIEW.md` (`Always check`, `Style`, `Skip`) before dispatching auditors.
  - The Lead runs `bash {{CADENZ_DIR}}/cadenz-review/scripts/git-audit.sh` inline (no longer a Rex subagent).
- **No minimum-findings floor** (since 6.2.0): if the auditors found fewer than three and the evidence is genuine, that's the answer. Padding produces false positives under pressure.
- **Spec NACK gate**: if Spec auditor flags AC gaps, the Lead presents `[F]ix → return story to dev` / `[O]verride → proceed with reason recorded` before merging the rest. Same UX as the pre-6.2.0 Eva-NACK gate.
- **Binary outcomes**: `review → done` (all resolved/dismissed) or stay `review` (you fix and re-run).
- 🔍 **Input Discovery** (since 6.2.0): consumer-only — story + `epics-context/epic-{N}-context.md` + `architecture.md` + `lessons.md` (`Scope: cadenz-review | all`) + the last `done` story of the epic. **Does NOT load** raw PRD / UX / project-context — those live in the cache. HALTs if the cache is missing (re-run `cadenz-story`).
- **`merge-findings.mjs`**: deduplicates and merges findings from all auditors into a single consolidated report. Reviewer-name agnostic — handles the slim 3-auditor set or the legacy 11-specialist set the same way.
- **`config.review.parallel_reviewers`** (deprecated in 6.2.0): inert in the slim model — Edge & hallucination is always-on. Kept in the seed for backwards-compat with v6.0/6.1 configs.
- **Output**: report posted as ticket comment + status updated
- **Ticket**: source of truth, git audit via `git-audit.sh`

---

## Sprint (optional, after epics)


### `cadenz-sprint [story-keys...]`
- **Creates the sprint umbrella branch** `sprint/epic-{N}` from `origin/<base_branch>` at sprint start (records it in `state.yaml` at `sprint.umbrella_branch`). `base_branch` is read from `config.yaml` (default `main`); `push_umbrella_on_create` (default true) gates the auto-push to origin.
- Resolves the dependency DAG (`depends_on:` in `epics.md` and `state.yaml`).
- Reconciles state.yaml ↔ disk via `check-active-worktrees.sh` before computing capacity (a `rm -rf`'d worktree no longer blocks a slot).
- Dispatches up to `parallel_limit` stories (default 3, read from `config.yaml.sprint.parallel_limit` since 6.1.0; state.yaml fallback for v2 scaffolds), each in its worktree `../{project}-{ticket}-{story-key}` on branch `feature/{ticket}-{story-key}` **cut from the umbrella** (not from base). Path includes the story key since 6.1.0 to prevent collisions when multiple stories share a parent ticket.
- Posts `story-ready` check-in per story (handled by `cadenz-story` inside each worktree).
- Ticket-side mutations happen **after** worktree creation (transactional). On ticket-sync failure → story marked `ticket_sync_status: failed`, retry via `cadenz-lead`.
- `--plan-only`: dry-run, no mutations.
- **Runs from the main project only**.

### `cadenz-lead`
- Lead Dev hub — batch-processes Story Leaders' check-ins (4 kinds: `story-ready`, `dev-done`, `review-done`, `dev-blocked`).
- **Programmatic verdicts**: calls `.cadenz/scripts/check-auto-approve.sh <kind> <story-key>` (exit 0 = AUTO, 1 = ESCALATE + reasons on stderr). No LLM judgement.
- On `review-done` approval → **merges the story PR into the umbrella au-fil-de-l'eau** with merge-completion polling (since 6.1.0). Sequence: capture worktree+PR → `gh pr merge --squash` → poll `gh pr view --json state` until MERGED (timeout `sprint.merge_poll_timeout_seconds`, default 120s) → set `merged_into_umbrella: true` → `mark-story-done` → teardown the worktree (`workmux merge` or `worktree-cleanup.sh --delete-branch`). Order is load-bearing: prior versions flipped status before merging, leaving state inconsistent on merge failure.
- `dev-blocked` always ESCALATEs (no auto-approve path) — surfaces the reason for user input.
- Pushes the next command via `workmux send` (preferred) or `tmux send-keys` (fallback). `checkin.sh push` accepts `--target` to disambiguate; refuses ambiguity (exit 3) instead of silently picking the first match.

### `cadenz-ship`
- **Sprint umbrella → base PR opener.** Does NOT batch-merge stories — those merges happen au-fil-de-l'eau in `cadenz-lead`.
- **MCP**: `cadenz_state.advance` (marks sprint as shipped), `cadenz_ticket` (bulk-closes tickets on ship)
- Verifies all done stories of the active epic are merged into the umbrella (both `git branch --merged $UMBRELLA` and `merged_into_umbrella: true` in state.yaml agree).
- Runs the composite review on `umbrella vs origin/<base>`: secret scan, debug/TODO scan, typecheck, lint, `db:generate`, `state.yaml` consistency on the umbrella tip, leftover worktrees/branches. The typecheck/lint/db-regen blocks **trap-protect** the `git checkout "$UMBRELLA"` since 6.1.0 so an interrupted run cannot strand the user on the umbrella branch.
- Pushes the umbrella branch and prints `gh pr create --base <base> --head sprint/epic-{N}` (with the composite summary as PR body) for the user to run. **Base only ever sees commits via that one PR.**
- Archives `.cadenz/checkins/*.jsonl` to `archive/{date}/` after the PR is opened (`checkin.sh archive`).
- `--plan-only`: dry-run, no mutations.

### `cadenz-status`
- Dashboard: per-story progress, blockers, next actions.
- Surfaces `check-active-worktrees.sh` drift (`✗ MISSING` rows for stories whose worktree is gone).
- Surfaces `ticket_sync_status: failed` rows (retry via `cadenz-lead`).
- Surfaces pending check-ins from `checkin.sh poll`.
- Ticket-sync results cached 60s in `.cadenz/.cache/tickets.json` to avoid hammering provider APIs on every dashboard render.

### `cadenz-course [change description]`
- Manages scope changes / pivots during dev.
- **Only way to unlock the upstream-lock** (prd/arch/ux) during a sprint.
- Notifies every active worktree ticket before + after the change.
- Impact analysis + coordinated plan.

## v7 AI-Native SDLC & Orchestration Skills (7.0.0+)

Nine new skills ship in `cadenz` v7.0+ powered by `.cadenz/scripts/cadenz-rt.mjs` and the 6 native `.claude/agents/cadenz-*.md` subagents:

### `cadenz-facilitate`
- **Purpose**: adaptive coaching engine that turns raw goals into structured deliverables using 6 declarative document-as-state templates (`.cadenz/templates/facilitate/{intent,prd,arch,adr,security,spec}.md`) and `<!-- open -->` gates verified by `cadenz-rt.mjs progress`.

### `cadenz-customize` (7.1.0+)
- **Purpose**: manages the 5-layer `.cadenz/custom/*.toml` override stack (team + personal, global + per-skill, Zod-validated) and scaffolds project-local custom skills (`--new-skill`).

### `cadenz-build` & `cadenz-build-auto`
- **Purpose**: unified single-story / feature end-to-end loop (`plan → implement → review → verify` with fresh evidence). `cadenz-build` is interactive; `cadenz-build-auto` runs unattended for orchestrators, CI pipelines, and `cadenz run <story>`.

### `cadenz-orchestrate`
- **Purpose**: multi-story DAG coordinator reading conflict-free JSONL event logs via `cadenz-rt.mjs state` to dispatch independent stories in parallel without `state.yaml` merge conflicts.

### `cadenz-recon`
- **Purpose**: evidence-backed codebase/technical recon emitting verifiable `path:line (symbol) @ sha` citations checked by `cadenz-rt.mjs recon-citations`.

### `cadenz-forge`
- **Purpose**: multi-persona adversarial idea pressure-tester that probes weak points and leaves a short surviving record before planning.

### `cadenz-ingest`
- **Purpose**: cited note synthesizer converting transcripts, threads, and voice memos into structured, actionable notes.

### `cadenz-walkthrough`
- **Purpose**: guided human review of commits, PRs, files, or directories ordered by risk and architectural impact.

---

## Utilities

### `cadenz-context`
- Analyzes an existing codebase to produce `project-context.md`, which every downstream Cadenz skill discovers automatically when present (since 3.10.2)
- Runs **alongside** `cadenz-analyze`, not exclusive of it — hybrid projects (new feature in legacy system) benefit from running both

### `cadenz-qa [story-key]`
- Generates E2E + integration tests from ACs of a completed feature
- **Oracle**: `oracle-qa.sh` — validates test coverage against ACs, checks for missing edge-case scenarios

### `cadenz-quick <title> [fix|feature|refactor]`
- Quick fix / small feature — bypasses the full pipeline
- **Spec isolation**: each quick spec is an independent file with a status (`draft → in-progress → done`). Multiple can run in parallel. Auto-resume.

### `cadenz-from-ticket <ticket-id-or-url>`
- **External ticket intake** — single-shot bridge for tickets that bypass `cadenz-epics` planning (production bugs, partner asks, mid-sprint requests).
- Reads `ticket_system` from `.cadenz/config.yaml`; refuses early if `none`. Provider parity is mandatory: `gh` / `glab` CLI for github / gitlab; Linear MCP for Linear; Jira/Atlassian MCP for Jira.
- **Flow**: parse argument (bare ID or full URL — host must match `ticket_system`) → fetch ticket → compile project context (PRD overlap, architecture constraints, related stories, codebase patterns) → draft story collaboratively with ⏸ GATE → persist under `external-tickets` bucket or auto-matched epic → register in `state.yaml` with `source: from_ticket` (out-of-sprint by default — explicit promotion required) → 3-option handoff prompt (`[D]` run cadenz-dev / `[P]` promote to active sprint / `[S]` stop).
- **Optional comment-back** to the source ticket (opt-in via `from_ticket.ticket_comment.enabled`).
- **All knobs** under `from_ticket:` in `.cadenz/config.yaml`: `story_placement.{mode, bucket_epic}`, `ticket_comment.{enabled, template}`, `sprint_integration.auto_add`, `handoff.after_story`. Sensible defaults — works out-of-the-box without config edits.

### `cadenz-triage [ticket-id | description]`
- **Purpose**: rapid severity/priority assessment of an incoming issue before it enters the pipeline
- Routes to the appropriate entry point: `cadenz-quick` (trivial), `cadenz-from-ticket` (external), or full pipeline (`cadenz-analyze`) based on complexity score
- Produces a one-page triage card with severity, blast radius, recommended path, and estimated effort

### `cadenz-pre-mortem [artifact-path]`
- **Purpose**: prospective failure analysis on any Cadenz artifact (PRD, architecture, epic plan, story spec) before it reaches the next gate
- Enumerates the top failure modes ("how could this go wrong?"), assigns likelihood and impact, and produces mitigations
- Complements `cadenz-elicit` (which is broader) — `cadenz-pre-mortem` is specifically structured around risk registers

### `cadenz-discuss-epic [epic-number]` (since 6.9.0)
- **Purpose**: lock per-epic implementation decisions BEFORE `cadenz-story` starts spawning story files — fills the gap between `cadenz-arch` (system-level) and `cadenz-story` (per-story)
- **Slot**: optional, between phases 5 (Epics) and 6 (Story). Runs once per epic, ideally right after `cadenz-epics` and before the first `cadenz-story` of that epic
- **SPIDR axes**: walks Spike / Paths / Interfaces / Data / Rules as a 5-line checklist — each axis gets one decision or `N/A — <reason>`
- **Output**: appends `## Implementation decisions` to `docs/cadenz/epics-context/epic-{N}-context.md`. Downstream skills (`cadenz-story`, `cadenz-dev`, `cadenz-review`) consume the cache as today — zero new wiring
- **Iron Laws** (3): decisions are concrete (not aspirational); SPIDR walks all five axes; runs BEFORE `cadenz-story` for the target epic
- **Spec-reviewer dispatch**: mirrors `cadenz-epics/step-06` — verifies decisions are concrete, consistent with `architecture.md`, and cross-cutting (≥2 stories)
- Triggers: "discuss epic", "lock decisions for epic", "epic implementation decisions", "SPIDR for epic"

### `cadenz-design-twice [topic]`
- **Purpose**: generates two competing designs for the same problem, then evaluates trade-offs
- Forces genuine alternatives (not strawman vs. real) — each design must be independently viable
- Produces a comparison matrix and a recommendation with dissenting-opinion section

### `cadenz-grill [artifact-path | story-key]`
- **Purpose**: adversarial stress-test of a completed artifact or implementation
- Goes beyond review — actively tries to break assumptions, find contradictions, and expose implicit dependencies
- Produces a findings report with severity tiers (structural / significant / cosmetic)

### `cadenz-glossary` (since 6.0.0)
- **Purpose**: maintains a project-wide canonical domain glossary at `docs/cadenz/glossary.md` so PRD / architecture / stories / code use the same vocabulary
- **Iron Law**: ONE WORD, ONE MEANING, ONE PLACE — synonyms live under `_Avoid:_` so future skill checks can flag drift
- **Workflow**: discover candidate terms from upstream artefacts (PRD, architecture, stories) → bucket as NEW / DRIFT / STALE → per-term loop with one-question-at-a-time confirmation → write/revise (append + revise, never rewrite)
- Pocock CONTEXT.md analog. Triggers: "build glossary", "update glossary", "domain dictionary", "shared language"

### `cadenz-check`
- Human-in-the-loop checkpoint — summarizes recent changes, highlights concerns, HALTs for review

### `cadenz-retro [epic-number]`
- Post-epic retrospective with **Mia** (Struggle), **Leo** (Velocity/Quality), **Ava** (Previous-Retro Auditor)
- Output: `docs/cadenz/retros/epic-{N}.md` + `lessons.md` (cross-epic continuity, consumed by `cadenz-story` / `cadenz-dev` / `cadenz-review` since 3.10.2)

### `cadenz-elicit [method | target-file]`
- Horizontal critique toolkit (19 methods: socratic, first principles, pre-mortem, red team, tree of thoughts…)
- Invokable **at any phase**

### `cadenz-claude`
- Smart-merges `CLAUDE.md` with Cadenz rules + project config — preserves user content

---

## Maintenance (outside Claude Code)

```bash
cadenz doctor                # verifies scaffold, hooks, state, commands, symlinks
cadenz audit-harness         # audits CLAUDE.md/AGENTS.md budget, permissions, safe-bash & TOML (7.0+)
cadenz rt <cmd>              # runs bundled TypeScript/Zod runtime engines (7.0+)
cadenz eval                  # runs deterministic skill/harness evals with pass@k & pass^k (7.0+)
cadenz add-design-skills     # composes skills.sh design packs (unslop, ui-taste, ...) (7.0+)
cadenz statusline            # installs the cadenz/Cadenz status line
cadenz symlink               # repairs cross-tool symlinks
cadenz codex                 # projects the Codex surface — .agents/skills + .codex/config.toml + hooks.json + AGENTS.md (6.14.0+)
cadenz compact-hooks         # PreCompact + PostCompact recovery hooks (7.0+)
cadenz task-completed        # TaskCompleted exit-code-2 verification gate (7.0+)
cadenz auto-format           # PostToolUse Biome/Prettier/Ruff/gofmt hook (7.0+)
cadenz ui-lint-hook          # PostToolUse anti-slop UI/A11y linter hook (7.0+)
cadenz post-edit-typescript  # TS post-edit hook (optional)
```

---

## What changed in 3.11.0 → 3.12.0

Cumulative changes from Tier 4 (3.11.0) and Tier 5+6 (3.12.0). Only deltas from the per-phase sections above. Nothing breaking — every existing skill behaves identically without configuration changes.

### `cadenz-analyze`
- 🛡️ **Spec-reviewer dispatch** (since 3.12.0) — adversarial subagent reviews the produced `product-brief.md` for research consistency (no contradictions across market / domain / tech findings), evidence quality (claims have citations), scope-of-product clarity, non-falsifiable claims. NACK → `[F]ix + redispatch once` / `[O]verride`.
- 📊 **`## Self-review (run before user gate)`** added (since 3.12.0) — Tier 1 missed it for `cadenz-analyze`. Now in line with the other artefact-producing skills.

### `cadenz-prd [--headless]`
- 🛡️ **Spec-reviewer dispatch** (since 3.12.0) — calibration: FR/NFR contradictions, missing ACs, ambiguous metrics, scope creep.
- 📊 **State.yaml record** (since 3.12.0): writes `pipeline.phases.prd.{fr_count, mode}` — `fr_count` parsed from PRD's FR section, `mode: interactive | headless`.

### `cadenz-ux`
- 🛡️ **Spec-reviewer dispatch** (since 3.12.0) — calibration: screen/flow inconsistency, missing component inventory entries, accessibility gaps (focus order, aria-labels, contrast tokens, touch targets ≥44pt), viewport assumptions explicit.

### `cadenz-arch`
- 📊 **State.yaml structured records** (since 3.12.0): writes `pipeline.phases.architecture.{mode, councils_dispatched, adrs, watch_items, residual_gaps, epic_zero_stories}`. Council verdicts persisted as `[{id, subject, specialists, verdict}]`; ADRs as `[{id, subject, path, author}]`; watch items, residual gaps, and Epic 0 stories as string ID arrays (`["W-1", …]`, `["G-1", …]`, `["E0.1", …]`).

### `cadenz-epics`
- 🛡️ **Spec-reviewer dispatch** (since 3.12.0) — calibration: story granularity (split / merge), orphan FRs (no story covers them), `depends_on` cycles, FR-coverage gap vs PRD.
- 📊 **Sync-logs** (since 3.12.0; retention since 4.1.0) — Ticket System Setup wraps every step (`auth_check`, `projects`, `labels`, `milestones`, `modified_tickets`, `out_of_scope_moves`) with `cadenz/scripts/sync-log.sh phase $LOG <name> <status>`. `record api_calls_total` per provider call. Final path emitted to user + recorded in state.yaml. **Opt-in retention** via `sync_logs.retention.{mode, keep_last_n}` in `config.yaml` prunes the oldest provider-scoped logs on every successful `end`; `cadenz sync-logs prune [--apply] [--provider=NAME]` runs a one-shot manual sweep (default dry-run). The `meta` subcommand (4.1.0) is the helper-blessed way to write top-level extension keys (`trigger`, `scope`, `source_pr`, etc.) without hand-rolling JSON.
- 📊 **State.yaml `ticket_sync` block** (since 3.12.0) — provider-agnostic record after sync: `{provider, sync_id, sync_log, projects, milestones, modified_tickets, totals}`. Re-syncs append to `modified_tickets`.
- 📊 **`backlog_future_scope` block** (since 3.12.0) — writes `{project_id, tickets: [{id, category}]}` when M2 buckets exist.
- 📊 **Phase record** (since 3.12.0): `pipeline.phases.epics.{epic_count, story_count, fr_coverage, ticket_sync, synced_at}`.

### `cadenz-story`
- 📂 **File structure design (upfront)** (since 3.11.0) — new section before tasks: maps files with single-responsibility rule (split by responsibility, not layer), 3-bullet decision template per file. Better task decomposition.
- 📐 **Task granularity contract** (since 3.11.0) — 5 must-haves per task: exact file path, full code block, exact test command, expected output, literal commit step. 2-5 minute target runtime per task. Reader persona: "enthusiastic junior with poor taste" — granularity testable against that lens.
- 🔥 **Iron Law / Red Flags / Rationalizations** triplet under `## Critical Rules` (since 3.11.0).

### `cadenz-dev`
- 🚧 **Blocker-halt gate** (since 3.11.0) — explicit STOP conditions: missing dep, test fail, unclear instruction, repeated verification fail, never start on main without consent.
- 🛡️ **Verification-before-completion gate** (since 3.11.0) — forbidden phrases (`should work`, `looks good`, `Done!`, `probably fine` …) + 3 accepted evidence forms (captured command output, diff with test output, screenshot reference).
- 🔥 **Iron Law**: "NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST — code-before-test must be deleted, not adapted." Red Flags + Rationalizations targeted at TDD shortcuts.
- 🐛 **Cross-ref to `cadenz-debug`** — on persistent test red (≥3 failed attempts), HALT and pivot to `cadenz-debug` rather than try fix #4.

### `cadenz-review`
- 🪜 **Two-stage review** (since 3.11.0) — Eva (AC validator) runs first as a synchronous blocking gate. On Eva PASS, dispatch Marcus + Rex + conditionals in parallel. On Eva NACK, HALT → `[F]ix → return story to dev` / `[O]verride → proceed with reason recorded`. No more wasted dispatches on doomed reviews.
- 🧪 **Marcus testing-anti-patterns checklist** (since 3.11.0) — 5 patterns + gate functions verbatim from Superpowers' `testing-anti-patterns.md` (test mock behavior, test-only methods in prod, mock without understanding, incomplete mocks, integration-test-as-afterthought). Catches mock-as-test fraud at review time.
- 🛡️ **Verification-before-completion gate** (Tier 2) — same forbidden-phrases set as `cadenz-dev`.

### `cadenz-debug` (NEW since 3.11.0)
- **Phase**: Debug (utility, invoked from `cadenz-dev` on persistent test red, from `cadenz-review` on root-cause findings, or standalone)
- **Iron Law**: "NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST."
- **4 phases**: Reproduce → Root-cause-trace → Fix-with-test → Verify
- **3-failed-fixes rule** (verbatim Superpowers): after 3 attempts that didn't move the failure forward, STOP and question the architecture/spec/test, not try fix #4.
- **Sub-disciplines** (since 3.11.0):
  - `root-cause-tracing` (Phase 1) — backward call-stack tracing + `console.error` instrumentation at component boundaries + `cadenz/scripts/find-polluter.sh` bisection script for "which test pollutes state".
  - `condition-based-waiting` (Phase 2) — replace arbitrary `setTimeout`/sleep with `waitFor()` polling (10ms, timeout-bounded, fresh getter inside loop). Reference TypeScript impl shipped with the skill.
  - `defense-in-depth` (Phase 4) — after fix lands, add validation at all 4 layers (entry / business logic / environment guards / debug instrumentation) so the bug becomes structurally impossible.

### `cadenz-receive-review` (NEW since 3.11.0)
- **Phase**: Review-discipline (utility, invoked from `cadenz-dev` after `cadenz-review` reports issues, or standalone when user pastes external review feedback)
- **Iron Law**: "NO PERFORMATIVE AGREEMENT — TECHNICAL VERIFICATION FIRST."
- **Forbidden responses**: "you're absolutely right!", "Great point!", "Excellent feedback!", "Let me implement that now" (before verification). Performative agreement = explicit CLAUDE.md violation.
- **6-step Response Pattern**: READ (complete feedback without reacting) → UNDERSTAND (restate requirement in own words) → VERIFY (check against codebase reality) → EVALUATE (technically sound for THIS codebase?) → RESPOND (technical acknowledgment or reasoned pushback) → IMPLEMENT (one item at a time, test each).
- **Multi-item clarification gate**: HALT before implementing partial feedback if any item is unclear. Items may be related; partial understanding = wrong implementation.
- **YAGNI gate**: if reviewer suggests "implementing properly" on an unused endpoint, `grep` codebase first; if unused, propose removal instead.
- **Acknowledgment templates**: ✅ "Fixed. [brief]." / "Good catch — [issue]. Fixed in [location]." / [just fix it and show in the code]. ❌ "Thanks for catching that!" / ANY gratitude expression.

### `cadenz-from-ticket`, `cadenz-ship`, `cadenz-course`
- 📊 **Sync-logs** (since 3.12.0) — every ticket-system operation now wraps with `cadenz/scripts/sync-log.sh`. Phase names per skill: `auth_check`, `ticket_fetch`, `story_drafted`, `state_registered`, `ticket_commented` (`cadenz-from-ticket`); `branch_close`, `tickets_closed`, `comments_posted` (`cadenz-ship`); `tickets_modified`, `tickets_moved`, `descope_recorded` (`cadenz-course`).
- 📜 **`corrections` log** (since 3.12.0; split out of state.yaml in 4.1.0 / schema v2) — `cadenz-course` appends an entry `{date, type, reason, artifacts_updated, affected_stories}` whenever a scope change touches an upstream artefact mid-sprint. Distinct from `lessons.md` (post-epic retros) and CHANGELOG (product-level). Append-only. **Schema v2** (4.1.0+): the array lives in the file at `corrections_pointer` (default tracks `output_path` from config.yaml — `docs/cadenz/state-corrections.yaml` for the standard scaffold; overridable via `state.corrections_path`). state.yaml carries `corrections_pointer` (runtime source of truth) + `corrections_count` (length cache so readers don't open the sister file just to know whether anything's logged). Writer: `bash {{CADENZ_DIR}}/scripts/sync-state.sh <<< 'append-correction <json>'` — validates required keys, locks the file, updates the count atomically. **Schema v1 fallback**: unmigrated 3.x scaffolds keep using top-level `corrections:` in state.yaml until `cadenz --update` runs `migrate-state.sh`.
- 📦 **`backlog_future_scope`** (since 3.12.0) — `cadenz-course` appends descoped tickets here `{id, category}`.

### `cadenz-context`
- 📊 **State.yaml record** (since 3.12.0): writes `pipeline.phases.context.{generated, path, type, generated_at, refreshed_at}` — `type ∈ {brownfield, greenfield, hybrid}` derived from discovery. Re-runs preserve `generated_at`, update `refreshed_at`.

### `cadenz-brainstorm`
- 🛡️ **Spec-reviewer dispatch** (since 3.11.0) — Phase 4/5 dispatches an adversarial subagent on the brainstorm spec output before the user gate (the original Tier 4 implementation; replicated to PRD/UX/Epics/Analyze in 3.12.0).
- 📊 **Optional visual companion** (since 3.11.0) — opt-in `cadenz visual-companion` ships a bash + python3 HTTP server (default port 3737) for browser-based mockup/diagram rendering.

### `cadenz-claude` (3.11+ Skill Invocation Discipline delta)
- 📜 **Section 7 — Skill Invocation Discipline** (since 3.11.0) — the `## Cadenz Block Template` injected into the project's CLAUDE.md contains the **1% rule** (verbatim from Superpowers' `using-superpowers`) + 12-row rationalization table + instruction priority (user > Cadenz skills > defaults) + skill priority order (process first, implementation second). Section 8 cheat sheet uses bare skill names; the legacy slash-command subsection was replaced by a "Skill invocation (post-4.0.0)" note in 4.0.0.

### Maintenance (outside Claude Code)

Three new opt-in subcommands shipped since 3.11.0–3.12.0:

```bash
cadenz verify-claims         # PostToolUse advisory hook (Tier 2/3.11.0) — scans Bash output for forbidden completion phrases without evidence
cadenz session-start         # SessionStart skill-index hook (Tier 4/3.11.0) — injects cadenz/skills/SKILL-INDEX.md as additionalContext at session boot
cadenz visual-companion      # bash + python3 HTTP server (Tier 4/3.11.0) for cadenz-brainstorm browser-based mockup/diagram rendering
```

Each subcommand also accepts `--uninstall` to remove its installed bits.

### `cadenz-skills/` reference directory (NEW since 3.11.0)

Three reference docs callable on demand from any skill:

- **`anthropic-best-practices.md`** — CSO description principle (description = triggers only, not workflow summary), gerund naming, third-person, no-placeholders rule, progressive disclosure.
- **`persuasion-principles.md`** — 7-principle table verbatim (Authority, Commitment, Scarcity, Social Proof, Unity, avoid Liking, avoid Reciprocity), Meincke et al. 2025 attribution (N=28k LLM conversations, compliance 33%→72% under research-grounded patterns), ethical-use test.
- **`testing-skills-with-subagents.md`** — RED-GREEN-REFACTOR runner methodology for skills (baseline pressure scenarios → write skill → close loopholes), 7-pressure-type table, rationalization-table template, bulletproof checklist. This methodology wakes up the Tier 3 skill-triggering harness placeholder.

### state.yaml schema (v1 since 3.12.0, v2 since 4.1.0, v3 since 6.1.0)

- **Oracle**: `oracle-state.sh` — validates state.yaml integrity, checks for schema conformance, detects stale entries and orphaned references

Existing scaffolds keep working without changes (missing `schema_version` is treated as implicit 1). `validate-state.sh` accepts `1`, `2`, `3`, and `4`. Migration is **automatic and idempotent** — `cadenz --update` runs `migrate-state.sh` which chains v1 → v2 → v3 → v4 in a single pass as a Phase-3 task, writing per-step backups (`state.yaml.pre-v2-migration.bak` … `state.yaml.pre-v4-migration.bak`) before any mutation.

#### Schema v3 (6.1.0+)

- `schema_version: 3` at top.
- `sprint.parallel_limit` and `sprint.review_limit` move out of state.yaml to `config.yaml.sprint.*`. State.yaml retains only runtime sprint state (active_epic, umbrella_branch, stories with their per-story fields).
- `validate-state.sh` refuses v3/v4 state files that still contain those fields (incomplete migration) or that have `sprint.active_epic` set without a `sprint.umbrella_branch`.
- The migration also seeds `base_branch:`, `sprint.push_umbrella_on_create`, `sprint.merge_poll_timeout_seconds`, and `review.parallel_reviewers` in `config.yaml` if absent.

#### Schema v4 (6.7.5+)

- `schema_version: 4` at top. `migrate-state.sh` v3 → v4 seeds `sprint.mode: parallel` and `sprint.stack_order: []` (sequential-mode metadata; ignored when mode is parallel). The current scaffold seeds v4 directly.
- The strict JSON Schema (`state.yaml.schema.v4.json`) allow-lists the runtime-written transient story fields — `completed_at` (mark-story-done), `ticket_sync_status` + `ticket_sync_error` (cadenz-sprint deferred-sync bookkeeping) — so the engine's own output validates clean. Invented fields (e.g. `review_requested_at`, `note`) still error as drift. `validate-state.sh` picks the v4 schema by `schema_version`.

#### Schema v1 (3.12.0 → 4.0.x)

- `schema_version: 1` at top.
- Optional top-level slots populated by skills: `ticket_sync` (provider-agnostic, by `cadenz-epics`), `backlog_future_scope` (by `cadenz-epics` + `cadenz-course`), `corrections` (append-only, by `cadenz-course`).
- Phase-specific structured records under `pipeline.phases.<phase>` (see per-phase deltas above).
- `validate-state.sh` recognises the new top-level blocks; unknown blocks warn-only (forward-compat).
- `migrate-state.sh` was a stub reserving the call site for the next bump.

#### Schema v2 (4.1.0+)

- `schema_version: 2` at top. `migrate-state.sh` 1 → 2 implements the bump; idempotent on v2.
- **`corrections` is split out of state.yaml** into a sibling file at the path stored in `corrections_pointer`. The default tracks the project's `output_path` from config.yaml — for the standard scaffold (`output_path: docs/cadenz`) the pointer is `docs/cadenz/state-corrections.yaml`; for a custom `output_path: docs` it would be `docs/state-corrections.yaml`. Overridable via `state.corrections_path` in `config.yaml` (since 4.1.2 — the 4.1.0 / 4.1.1 scaffolds hardcoded the literal `docs/state-corrections.yaml`, which migrate-state.sh now self-heals on upgrade). state.yaml carries `corrections_count` as a length cache.
- All other top-level slots from v1 are unchanged: `ticket_sync`, `backlog_future_scope`, `pipeline`, `sprint`.
- `validate-state.sh` errors (exit 4) on schema v2 with a residual top-level `corrections:` — that's the unambiguous signal that migration didn't complete or was reverted manually. Hint points at `migrate-state.sh`.
- New `sync-state.sh` subcommands shipped with v2: `mark-story-done <key>` (atomic flip + runtime trim — clears `worktree`, `started_at`, `dispatched_at`, `ticket_sync_status`; preserves permanent fields) and `append-correction <json>` (writes to the corrections file + bumps the state.yaml count atomically). yq is hard-required for `migrate-state.sh` and recommended for full `mark-story-done` cleanup; without yq, `mark-story-done` falls back to setting status + completed_at and leaves runtime fields with a warn-stderr.

### Slash-commands removal (4.0.0)

The 3.x slash-command shells (`/cadenz-X`, scaffolded as `.claude/commands/cadenz-*.md`) were retired in 4.0.0. Skills are the only invocation surface — call them by name via Claude Code's Skill tool, or let the runtime route from a phrase that matches the skill's `description:`. `cadenz doctor` flags any leftover `.claude/commands/cadenz-*.md` stubs and a leftover `commands_path:` key in `cadenz/config.yaml` as warn-level diagnostics (non-blocking — exitCode stays 0) until the user removes them.

---

## What changed in 4.7.0 → 5.5.1

Cumulative changes from v4.7.0 through v5.5.1. Only deltas not already covered in per-phase sections above. Nothing breaking from 4.x — every existing scaffold continues to work without configuration changes.

### Oracle scripts (5.0.0+)

Six oracle scripts shipped as automated validation gates, each runnable standalone or invoked by its parent skill:

| Script | Phase | Purpose |
|---|---|---|
| `oracle-prd.sh` | PRD | FR/NFR structure, AC completeness, metric unambiguity |
| `oracle-arch.sh` | Architecture | ADR consistency, PRD constraint alignment, pattern conflicts |
| `oracle-epics.sh` | Epics | FR coverage, dependency cycle detection, story granularity |
| `oracle-dev.sh` | Dev | TDD cycle completeness, coverage thresholds, commit hygiene |
| `oracle-qa.sh` | QA | AC coverage in tests, edge-case scenario completeness |
| `oracle-state.sh` | State | Schema conformance, stale entries, orphaned references |

All oracles exit 0 (pass) / 1 (findings, non-blocking) / 2 (structural failure, blocking). Findings are appended to the skill's report output.

### Review Stage 1.5 (4.7.0)

- Three new specialists — **Hannah** (dependency audit), **Eli** (error-path coverage), **Aaron** (API contract consistency) — run synchronously between Eva (Stage 1) and the full parallel dispatch (Stage 2).
- `merge-findings.mjs` deduplicates cross-specialist overlap into a single ranked report.
- See the updated Review phase section (section 8) for details.

### MCP tool integration (5.0.0+)

- `cadenz_state.advance` — programmatic state machine transitions, used in Dev (story completion) and Ship (sprint closure).
- `cadenz_ticket` — programmatic ticket CRUD, used in Epics (ticket seeding) and Ship (bulk close).

### Dev phase hardening (5.0.0 → 5.3.0)

- **Completion-gate checklist** (5.0.0): structured exit criteria for dev phase.
- **Commit-gate hook** (5.0.0): pre-commit validation for test evidence and TODO markers.
- **RED witness enforcement** (5.2.0): `tdd-red-marker` hook rejects GREEN commits without a preceding RED on record.
- **Verbatim AC spec-quote rule** (5.3.0): ACs must be quoted verbatim from the story spec in test files.

### Review enhancements (4.7.0 → 5.0.0)

- **Stage 1.5** with Hannah/Eli/Aaron (4.7.0).
- **`merge-findings.mjs`** for cross-specialist deduplication (4.7.0).
- **`config.review.parallel_reviewers`** — configurable Stage 2 reviewer cap, default 4 (5.0.0).

### New utilities (5.1.0 → 5.4.0)

- **`cadenz-triage`** (5.1.0): rapid severity/priority assessment and pipeline routing.
- **`cadenz-pre-mortem`** (5.2.0): prospective failure analysis on any Cadenz artifact.
- **`cadenz-design-twice`** (5.3.0): competing-designs generator with trade-off matrix.
- **`cadenz-grill`** (5.4.0): adversarial stress-test beyond standard review.

### Historical skill count (5.x → 6.0)

Cadenz shipped **35 skills** at v6.0.0 (up from 25 at v3.12.0; `cadenz` v7.3.0 now ships **45 skills** — see the v7 section above and [docs/skills-classification.md](./skills-classification.md)).

---

## What changed in 6.0.0 (BREAKING)

> Released 2026-05-01.

### BMAD-style skill decomposition

Every skill moved from flat `cadenz-X.md` to a directory layout. Two tiers:

- **10 phase skills fully decomposed** into `SKILL.md` + `workflow.md` + 6–12 step files: `cadenz-story` (8 steps), `cadenz-dev` (8), `cadenz-review` (12), `cadenz-epics` (9), `cadenz-arch` (10), `cadenz-ux` (7), `cadenz-prd` (6), `cadenz-debug` (9), `cadenz-brainstorm` (7), `cadenz-analyze` (6).
- **23 utility skills converted to directory + workflow.md split** (no per-step decomposition; content preserved): `cadenz-arch-audit`, `cadenz-from-ticket`, `cadenz-sprint`, `cadenz-retro`, `cadenz-ship`, `cadenz-prfaq`, `cadenz-receive-review`, `cadenz-lead`, `cadenz-iterate`, plus 14 small skills (`cadenz-checkpoint`, `cadenz-claude`, `cadenz-context`, etc.) that ship as `cadenz-X/SKILL.md` only.

The Claude Code skill loader has supported both layouts since v4.4.0 — flat 5.x scaffolds keep working without re-running `--update`.

### Branch creation moved from `cadenz-dev` to `cadenz-story`

`cadenz-story/steps/step-01-init.md` is the canonical place that refuses `main`/`master`/`prod`/`production`/`develop`/`release/*`/detached HEAD. Step 03 creates `feature/{ticket}-{slug}`. `cadenz-dev/steps/step-01-init.md` only verifies — never creates. The ` story-must-not-run-on-main` gate is now structural, not advisory.

### `cadenz-review` Review Record location

Bug fix: `cadenz-review` no longer creates a separate `docs/reviews/{story-key}-review.md` file. The Review Record is appended to the story file at `docs/cadenz/stories/{story-key}.md` under a `## Review Record` section. Step 12's completion gate has a hard `[ ] **NO separate review file created** anywhere` item.

---

