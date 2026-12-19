
---
tags:
  - cadenz
  - onboarding
  - quickstart
  - en
---

# cadenz (Cadenz) — Team Quickstart

**5 minutes to get started with `cadenz`.** For the detail: [Workflow](./cadenz-workflow.md), [Phases](./cadenz-phases.md), [Personas & Native Agents](./cadenz-personas.md).

---

## 1. What is `cadenz`?

A harness-first, AI-native SDLC pipeline for [Claude Code](https://claude.ai/download) & Codex, scaffolded by `npx cadenz` (legacy alias: `npx cadenz`). It turns your coding agent into a **user-driven, deterministic process**: each phase produces a verified artifact, asks for your validation, and enforces invariants through hooks and a bundled TypeScript/Zod runtime (`cadenz-rt.mjs`).

**The flow**: `Analyze → PRD → UX → Arch → Epics → Story → Dev → Review`

**45 skills** (20 canonical + 25 non-auto-routed compatibility aliases tracked in `retired.toml`) cover it all as of **v7.6.0** (`npx cadenz`, opt-in `--canonical-only` / `--prune-retired`): ideation, critique, adaptive facilitation (`cadenz-facilitate`), 5-layer customization (`cadenz-customize`), unified build/orchestration (`cadenz-build`, `cadenz-build-auto`, `cadenz-orchestrate`), deep recon (`cadenz-recon`), idea forging (`cadenz-forge`), transcript ingestion (`cadenz-ingest`), guided walkthroughs (`cadenz-walkthrough`), anti-slop UX, external ticket intake, retrospective, pre-mortem, design exploration, issue triage, and maintenance. Invoked via natural-language triggers or the Skill tool. Since v6.0.0, every skill is a directory with at least a `SKILL.md` (the entry the loader reads) — the 10 phase skills also carry `workflow.md` + `steps/step-NN-*.md` files so Claude only loads the slice relevant to the current operation.

---

## 2. Install `cadenz` in a project

Prereqs: **Claude Code** (or **Codex**) + **Node 20+** + `git`.

```bash
cd your-project
npx cadenz
```

Answer the interactive prompts (project name, author, languages, ticket system, git provider).

Or non-interactive:

```bash
npx cadenz --yes \
  --project=my-app --author=Jane \
  --lang=english --tickets=linear --git=github
```

On Windows or non-symlink filesystems, add `--copy`:

```bash
npx cadenz --yes --copy
```

**Optional but recommended**:

```bash
brew install raine/workmux/workmux  # for parallel sprint mode
```

---

## 3. First commands in Claude Code

Open Claude Code in the project, then (in order, **no auto-chaining**):

```
cadenz-brainstorm     # (optional) diverge if the idea is fuzzy
cadenz-prfaq          # (optional) Working Backwards
cadenz-analyze        # guided discovery — 4 conversational rounds
cadenz-prd            # generates the PRD
cadenz-ux             # ANF framework + React preview
cadenz-arch           # architecture (Council mode for high-stakes decisions)
cadenz-epics          # break into epics + seed tickets
cadenz-story          # one story at a time
cadenz-dev            # TDD red-green-refactor
cadenz-review         # adversarial slim review (Spec / Code / Edge + Aria anti-slop UI lens)
```

**On existing codebase** (since 3.10.2): run `cadenz-context` first to produce `project-context.md`, then `cadenz-analyze` (it auto-detects brownfield mode from the context file and reframes Discovery accordingly). They are no longer exclusive — both can run on the same project, and every downstream skill auto-consumes `project-context.md` when present.

**Quick fix / hotfix**: `cadenz-quick <title> [fix|feature|refactor]` — bypasses the whole pipeline.

**Mid-sprint ticket** (production bug, partner ask, anything not planned via `cadenz-epics`): `cadenz-from-ticket <ticket-id-or-url>` — fetches the ticket from your configured `ticket_system`, drafts a project-conformant story, registers it in `state.yaml` (out-of-sprint by default — explicit promotion required), and ends with a 3-option handoff (`[D]` run cadenz-dev / `[P]` promote to sprint / `[S]` stop). Refuses early if `ticket_system: none`.

---

## 4. The 5 golden rules

### 🚪 Gates (⏸) are mandatory
Every phase ends with "Run `cadenz-X` when ready". **Never skip a step** — the guardrail hook blocks and warns you. If you must skip (edge case), do it knowingly.

### 🎯 The ticket is the source of truth
Linear / Jira / GitHub / GitLab — whatever the provider, **the ticket wins** on divergence with the local story. `cadenz-story`, `cadenz-dev` and `cadenz-review` re-fetch the ticket and HALT on divergence. Consequence: if the human team edited the ticket, the AI must align — not the other way around.

### 🔒 No upstream edits during a sprint
The `upstream-lock` hook **denies** any edit on `prd.md` / `architecture.md` / `ux/` while a story is `in-progress`. To fix scope: `cadenz-course <description>` — it's the only way, and it notifies every active worktree.

### 👁️ Binary review outcomes
`cadenz-review` has two outcomes: **`done`** (all resolved/dismissed) or stay in **`review`** (you fix and re-run). No `[AI-Review]` limbo. Evidence-driven findings only (the legacy "minimum 3 findings" floor was retired in 6.2.0 to prevent padding) — custom project rules live in `docs/cadenz/REVIEW.md`.

### ⚡ One story at a time (nominal)
`cadenz-epics` plans the big picture. `cadenz-story` creates **one** detailed story file, right before implementation. This prevents drift between plan and reality. For parallelization → switch to sprint mode.

---

## 5. Parallel sprint mode (once an epic is ready)

Useful when several stories are **independent** (no cross-dependencies).

```
cadenz-sprint             # from main project: creates the umbrella + dispatches DAG + worktrees
cadenz-lead               # batch-approve check-ins (periodic return); merges story PRs into umbrella au-fil-de-l'eau
cadenz-ship               # end-of-sprint: composite review + umbrella → base PR
```

- Up to **3 stories** in parallel by default (`sprint.parallel_limit`), **2 reviews** max (`sprint.review_limit`) — both read from `{{CADENZ_DIR}}/config.yaml` since 6.1.0 (state.yaml fallback for v2 scaffolds)
- Each story runs in `../{project}-{ticket}-{story-key}` on branch `feature/{ticket}-{story-key}` (path includes the story key since 6.1.0 to prevent collisions when multiple stories share a parent ticket)
- With **workmux**: auto-tmux + Claude pre-launched. Without: commands printed for you to run manually.
- Story Leaders HALT at every transition (`story-ready`, `dev-done`, `review-done`) and wait for the Lead Dev
- A **sprint umbrella branch** (`sprint/epic-{N}`) parents every story branch and is the only thing that ships to base. `cadenz-lead` merges each story PR into the umbrella the moment it approves the `review-done` check-in (au-fil-de-l'eau, with merge-completion polling); `cadenz-ship` opens the umbrella → base PR with a composite review.

**Golden rule**: you are the Lead Dev. `cadenz-lead` auto-approves what is clearly safe (tests 100%, git clean, no blockers) and **escalates everything else to you**. No story on autopilot.

### Sprint config knobs (config.yaml)

```yaml
base_branch: main                # umbrella is cut from this ref; cadenz-ship targets it
sprint:
  parallel_limit: 3              # max stories dispatched concurrently
  review_limit: 2                # max parallel reviews (specialists are token-heavy)
  push_umbrella_on_create: true  # set false on offline / branch-protected workflows
  merge_poll_timeout_seconds: 120 # cadenz-lead polls gh pr view until MERGED
review:
  parallel_reviewers: false      # deprecated in 6.2.0 — slim model folds Edge & hallucination
                                  # into the always-on auditor set, so this flag is now inert
```

---

## 6. Quick troubleshooting & v7 CLI commands

```bash
cadenz doctor               # verifies scaffold, hooks, state, commands, symlinks
cadenz audit-harness        # (7.0.0+) audit CLAUDE.md/AGENTS.md budget, permissions hygiene, safe-bash, and custom TOML config
cadenz rt <cmd>             # (7.0.0+) run deterministic TypeScript/Zod runtime engines (state, spec-lint, ui-lint, custom-config, ...)
cadenz eval                 # (7.0.0+) run deterministic skill routing & regression eval suite (pass@k & pass^k)
cadenz add-design-skills    # (7.0.0+) compose external skills.sh design packs (unslop, ui-taste, frontend-design, ...)
cadenz compact-hooks        # (7.0.0+) install PreCompact + PostCompact context recovery hooks
cadenz task-completed       # (7.0.0+) install TaskCompleted exit-code-2 verification gate
cadenz auto-format          # (7.0.0+) install PostToolUse Biome/Prettier/Ruff/gofmt hook
cadenz ui-lint-hook         # (7.0.0+) install PostToolUse anti-slop UI/A11y linter hook
cadenz symlink              # repairs cross-tool symlinks if needed
cadenz codex                # (6.14.0+) project the Codex surface (.agents/skills + .codex/config.toml + hooks.json + AGENTS.md)
cadenz-status                 # sprint dashboard (inside Claude Code)
cadenz status               # (6.2.0+) check whether Cadenz routing is enabled
cadenz disable [--local]    # (6.2.0+) suppress Cadenz routing in this project
cadenz enable               # (6.2.0+) restore Cadenz routing
```

### 6.1 Strict state.yaml schema (6.2.0+, WARN-only — ERROR in 7.0.0)

Cadenz ships a draft 2019-09 JSON Schema for `state.yaml` — one file per schema version (`.cadenz/data/state.yaml.schema.v3.json`, `state.yaml.schema.v4.json`). `validate-state.sh` selects the file matching your state file's own `schema_version` and runs it via `npx -y ajv-cli@^5`, surfacing drift as stderr `WARN` lines. (The current scaffold seeds v4; the v4 schema allow-lists the runtime-written story fields `completed_at`, `ticket_sync_status`, and `ticket_sync_error`.)

- Invented sub-blocks under `pipeline.phases.<phase>` (e.g. `design_system`, `councils_retired`).
- Free-form story fields (e.g. `verdict`, `review_notes`, `dev_completed_at`) — those belong in the story file's Review Record, not state.yaml.
- Out-of-taxonomy phase statuses.
- `sprint.parallel_limit` / `sprint.review_limit` (moved to `config.yaml.sprint.*` in v3 — run `migrate-state.sh` to relocate).

**Rollout.** 6.2.0 is **WARN-only** — your skills keep working. **7.0.0 escalates to ERROR**: validate-state.sh exits non-zero on drift, blocking the skills that call it at Setup. The 6.x cycle is the grace window to clean drift.

**Skip.** If `yq` / `npx` / network is unavailable, the schema check skips gracefully with a single `WARN: schema check skipped (...)` and exits 0. No CI break in air-gapped pipelines.

See `docs/TROUBLESHOOTING.md` §27 for fix patterns.

### 6.2 Artefact contracts (6.3.0 cohort-1; 6.9.0 cohort-2; 6.10.0 cohort-3a PRD; 6.11.0 cohort-3b architecture — 5/5 closed, WARN-only — ERROR in 7.0.0)

v6.3.0 extended the structural-validation pattern from `state.yaml` (chantier S, 6.2.0) to three pipeline-critical markdown artefacts: `story.md`, `epics.md`, and `epics-context/epic-{N}-context.md`. v6.9.0 added **cohort-2** — recursive `sub_sections` in the DSL — so `## Review Record` and `## Dev Agent Record` inside `story.md` now enforce a parent-scoped level-3 allowlist (`### Findings`, `### Verification`, `### Ticket sync` under Review Record; `### Summary`, `### Files changed`, `### Deviations`, `### Test output` under Dev Agent Record). v6.10.0 ships **cohort-3a PRD** (`prd.schema.json` with 7 required level-2 sections + `lines_match` regex on FR / NFR bullet shapes). v6.11.0 ships **cohort-3b architecture** (`architecture.schema.json` validates 9 Phase L2 headings + fixed L3 sub-sections under Phase 2/3/4) and grows the DSL with two optional regex slots: `top_level_patterns` (`^ADR-\d+:\s+.+$` at L2 in any position / count) and `sub_sections_heading_pattern` (`^Component:\s+.+$` at L3 under Phase 4 alongside the 4 fixed L3). **5/5 artefact-contract coverage closed.** JSON schemas ship at `.cadenz/data/{artefact}.schema.json`; the DSL spec is at `.cadenz/data/markdown-schema.dsl.md`.

**Producer-side gates run automatically:**

- `cadenz-story` step-06 invokes `validate-story.sh` after the file write — drift surfaces as stderr WARN, state stays at `pending`.
- `cadenz-story` step-02 invokes `validate-epic-context.sh` after the cache is written or refreshed — drift surfaces, the cache is engine-owned (re-run cadenz-story to fix).
- `cadenz-epics` step-07 invokes `validate-epics.sh` between the file write and the state.yaml advance — drift blocks the state advance until fixed.

**What gets caught.** Invented sections (`### Verdict` outside the contract), missing required headings, malformed AC bullets (no `Given/When/Then`), missing `## FR Coverage Map` in `epics.md`, missing `## Previous stories — outcomes` in the cache (which would silently break `cadenz-review`'s append).

**Manual run:**

```bash
bash .cadenz/scripts/validate-story.sh docs/cadenz/stories/1-1-foo.md
bash .cadenz/scripts/validate-epics.sh docs/cadenz/epics.md
bash .cadenz/scripts/validate-epic-context.sh docs/cadenz/epics-context/epic-1-context.md
```

Exit `0` = conformant. Exit `1` = drift (stderr names file:line and class). Exit `2` = unreadable schema/target.

**Rollout.** 6.3.0 is **WARN-only** — drift surfaces but doesn't block state advance (except for `cadenz-epics` step-07, which holds before the state.yaml mutation since the FR Coverage Map is consumed downstream). **7.0.0 escalates to ERROR.** See `docs/TROUBLESHOOTING.md` §29-31 for fix patterns per validator.

### 6.3 `--update` orphan cleanup (6.3.0+)

`cadenz --update` (formerly `cadenz --update`) surfaces orphaned engine files when templates are renamed or removed between releases, while preserving your customized `.cadenz/config.yaml` (since 6.14.2) and `.cadenz/custom/` overrides (since 7.0.0):

```bash
npx cadenz --update              # interactive: [D]elete all / [K]eep+allowlist / [C]ancel
npx cadenz --update --yes        # non-interactive: auto-Delete
```

Per-project escape hatch: `.cadenz/.update-allowlist` (one path per line, `#` comments allowed). `[K]eep + allowlist` appends paths so future `--update` runs respect them. Engine paths only — `outputDir/` artefacts, `config.yaml`, `custom/`, `render/`, `.disable-snapshot.json`, `.DISABLED`, `.archive/`, `checkins/`, `logs/`, `WORKTREE` are never in scope. Audit log at `.cadenz/.update-orphans-{ISO}.log`. See `docs/TROUBLESHOOTING.md` §32.

### 6.4 Disabling Cadenz (6.2.0+)

If you want Claude Code without Cadenz auto-routing in a project:

```bash
npx cadenz disable           # team-wide (commits the change)
npx cadenz disable --local   # per-developer (gitignored, 6.3.2+)
```

**Full mode (default).** Flips `disable-model-invocation: true` on every `.cadenz/cadenz-*/SKILL.md`, snapshots the originally-unflagged skill names to `.cadenz/.disable-snapshot.json`, writes a `.cadenz/.DISABLED` marker. Committing propagates the disable to the team.

**Local mode (`--local`, 6.3.2+; extended in 6.3.3).** Writes two **gitignored** artefacts: `.cadenz/.DISABLED` (marker, `mode: local`) AND `.cadenz/config.local.yaml` (override with `cadenz.enabled: false` + `skill_invocation_discipline.enabled: false`). Auto-appends both paths to the project root `.gitignore`. **No frontmatter changes on `SKILL.md`, no snapshot.** The activation guard `check-enabled.sh` reads `config.local.yaml` **with precedence over `config.yaml`**, so the team-shared config can stay `enabled: true` while the per-developer override flips the runtime check. Two gitignored files vs committing frontmatter flips in full mode.

Both modes are reversible: `cadenz enable` reads the marker mode and either consumes the snapshot (full) or removes the marker (local). The `.gitignore` line is left in place so a future `disable --local` doesn't risk a commit. Even if you type `/cadenz-X` explicitly, the guard reads the marker / `cadenz.enabled` config knob and HALTs silently when disabled.

**Mode switching.** `--local` against a full-disabled install (or vice-versa) exits with a clear "run `cadenz enable` first" message. No hybrid states.

**`cadenz status`** reports `enabled` / `disabled` / `disabled-local` / `disabled-stale` (legacy marker without `mode:` line, recover with `cadenz enable`).

**Common symptoms**
- *The hook blocks a phase I thought I'd completed* → check `docs/cadenz/state.yaml` (pipeline state source of truth)
- *The ticket diverges from my local story* → normal if the team edited the ticket. Sync to the story, resolve the HALT.
- *A worktree stays `in-progress` with no activity* → `cadenz-lead` to see the latest check-in; `cadenz-course` if scope has changed.

Full resource: [`docs/TROUBLESHOOTING.md`](https://github.com/yabafre/cadenz/blob/main/docs/TROUBLESHOOTING.md) in the repo.

---

## 7. Read next

1. [Workflow](./cadenz-workflow.md) — overview + Mermaid diagrams (pipeline + parallel sprint)
2. [Phases](./cadenz-phases.md) — phase-by-phase detail (command, persona, input, output, gate)
3. [Personas & Native Agents](./cadenz-personas.md) — who does what, native `.claude/agents/`, and coordination models
4. [MIGRATING.md](../MIGRATING.md) — upgrading from `cadenz` 6.x to `cadenz` 7.0+

---

## 8. Useful links

- 📦 [npm: cadenz](https://www.npmjs.com/package/cadenz) (legacy alias: `cadenz`)
- 💻 [github.com/yabafre/cadenz](https://github.com/yabafre/cadenz)
- 🧰 [workmux](https://github.com/raine/workmux) — recommended tmux orchestrator for sprints

---

## What changed in 7.0.0 (`cadenz` — Harness-First AI-Native SDLC)

- **Rebrand to `cadenz`** (`npx cadenz`, repository `yabafre/cadenz`, backward-compatible `cadenz` CLI alias) with Concept A Terminal/Arcade brand kit (`assets/brand/`).
- **Strict TypeScript + Zod bundled runtime (`.cadenz/scripts/cadenz-rt.mjs`)**: 11 deterministic engines (`state`, `custom-config`, `render-skill`, `progress`, `spec-lint`, `ui-lint`, `merge-findings`, `git-evidence`, `recon-citations`, `find-polluter`, `eval`) runnable via `cadenz rt <cmd>`.
- **5-layer TOML customization (`.cadenz/custom/*.toml`)** + update-safe `config.yaml` merge (`--update` preserves user edits).
- **Native `.claude/agents/cadenz-*.md` (6 subagents)**, **`.claude/rules/cadenz-*.md` (4 path-scoped rules)**, and **`docs/cadenz/REVIEW.md`** declarative review rubric.
- **Security-first defaults**: scoped Bash allowlist + `safe-bash.js` promoted to core hooks, plus `cadenz audit-harness` and 4 new 2026 lifecycle hook subcommands (`compact-hooks`, `task-completed`, `auto-format`, `ui-lint-hook`).
- **8 new v7 skills** (44 total): `cadenz-facilitate`, `cadenz-build`, `cadenz-build-auto`, `cadenz-orchestrate`, `cadenz-recon`, `cadenz-forge`, `cadenz-ingest`, `cadenz-walkthrough`, plus anti-slop UX craft (`cadenz-ux`, `cadenz-review`, `cadenz add-design-skills`) and `cadenz eval` (`pass@k` / `pass^k`).
- **Windows / non-symlink `--copy` mode** (`npx cadenz --copy`).

---

## What changed in 3.11.0 → 3.12.0

If you scaffolded Cadenz before 3.11.0, the quickstart above still works — nothing breaking. But you now have a few new tools, a new invocation surface, and richer state.yaml tracking. Highlights:

### 25 skills, slash commands removed in 4.0.0

What was "**23 slash commands**" in 3.10.x is now **25 skills**. The slash-command shells (`/cadenz-X`, scaffolded as `.claude/commands/cadenz-*.md`) were retired in **4.0.0**; skills are the only invocation surface. The two skills added in 3.11 (still present and stable):

- **`cadenz-debug`** — systematic debugging skill: 4 phases (Reproduce → Root-cause-trace → Fix-with-test → Verify) with the **3-failed-fixes rule** (after 3 attempts that didn't move the failure forward, STOP and question the architecture, not try fix #4). Sub-disciplines: backward call-stack tracing + `find-polluter.sh` bisection, `waitFor()` replacing arbitrary timeouts, 4-layer defense-in-depth.
- **`cadenz-receive-review`** — discipline for **receiving** code review (the asymmetry to `cadenz-review`). Iron Law: "NO PERFORMATIVE AGREEMENT — TECHNICAL VERIFICATION FIRST." 6-step Response Pattern, YAGNI grep gate, multi-item clarification gate. Forbids "you're absolutely right!" capitulation; requires technical verification before implementing.

**Skill-first invocation** — primary entry point is the **Skill tool** or **natural language** matching the skill `description:` triggers (say *"create the prd"*, *"run an architecture review"*, *"address the review feedback"*). The CLAUDE.md template ships a "Skill Invocation Discipline" section with the **1% rule** (*"if there's even a 1% chance a skill applies, invoke it"*) + a 12-row rationalization table that makes invocation reflexive.

### Spec-reviewer dispatch on every artefact-producing skill (since 3.12.0)

`cadenz-prd`, `cadenz-ux`, `cadenz-epics`, `cadenz-analyze`, `cadenz-brainstorm` now dispatch an **adversarial subagent** before the user gate that validates the produced artefact for completeness / consistency / clarity / scope / YAGNI. Calibrated per artefact type. NACK behaviour: HALT → `[F]ix + redispatch once` / `[O]verride with reason recorded`. Catches FR/NFR contradictions, ambiguous metrics, screen/flow inconsistency, orphan FRs, depends_on cycles — before downstream skills burn cycles on flawed inputs.

### Sync-logs natifs (since 3.12.0; retention since 4.1.0)

Every ticket-system operation in `cadenz-epics`, `cadenz-from-ticket`, `cadenz-ship`, `cadenz-course` emits a structured JSON audit log at `docs/sync-logs/<provider>-sync-<ISO>.json` via `cadenz/scripts/sync-log.sh`. Fields: `sync_id`, `started_at`, `ended_at`, `operator` (git config user.email), `directive_version` (env override), `phases.<name>` (auth_check, projects, labels, milestones, etc.), `totals` (api_calls_total, issues_created, etc.). Atomic writes; concurrent calls protected by mkdir-lock with stale-recovery. Configurable via `sync_logs.{enabled, dir, retention}` in `config.yaml`.

**Retention** (4.1.0, opt-in) — set `sync_logs.retention.mode: keep_last_n` + `keep_last_n: 50` in `config.yaml` and the helper prunes the oldest provider-scoped logs after every successful `end`. Provider isolation is enforced via filename pattern matching, so a Linear sync never touches GitHub logs. For one-shot manual sweeps: `cadenz sync-logs prune [--apply] [--provider=NAME]` (default dry-run). The new `meta` subcommand (4.1.0) is the helper-blessed way to write top-level extension keys (`trigger`, `scope`, `source_pr`, etc.) without hand-rolling JSON in skill bodies.

Useful for: forensic audit when a sync goes wrong, postmortem analysis, cross-machine reproducibility, compliance trails.

### state.yaml schema (v1 since 3.12.0; v2 since 4.1.0; v3 since 6.1.0; v4 since 6.7.5)

`validate-state.sh` accepts `schema_version` 1, 2, 3, or 4. **Migration is automatic** — `cadenz --update` runs `migrate-state.sh` which chains v1 → v2 → v3 → v4 in a single pass, idempotent on the head version, with per-step backups (`state.yaml.pre-v2-migration.bak`, … `state.yaml.pre-v4-migration.bak`) before any mutation. Existing scaffolds without `schema_version` are treated as implicit 1.

Top-level slots:

- **`ticket_sync`** (v1+) — provider-agnostic sync metadata after `cadenz-epics` Ticket System Setup. Replaces project-specific `linear_sync` / `github_sync` / etc. patterns. Re-syncs append to `modified_tickets`.
- **`backlog_future_scope`** (v1+) — explicitly-punted tickets with category buckets. Written by `cadenz-epics` and `cadenz-course`.
- **`corrections_pointer` + `corrections_count`** (v2; in v1 was a top-level `corrections:` array) — append-only log of artefact revisions (PRD edit, FR descope, etc.) split into a sister file at the path tracked by `output_path` (default `docs/cadenz/state-corrections.yaml`; overridable via `state.corrections_path` in config.yaml). state.yaml carries the pointer + count cache. Writer: `bash {{CADENZ_DIR}}/scripts/sync-state.sh <<< 'append-correction <json>'`. Distinct from `lessons.md` and CHANGELOG.

Plus richer per-phase records under `pipeline.phases.<phase>` (PRD `fr_count` / `mode`, architecture `councils_dispatched` / `adrs` / `watch_items` / `residual_gaps`, epics `epic_count` / `story_count` / `fr_coverage`, context `type` ∈ {brownfield, greenfield, hybrid}, etc.).

`mark-story-done <key>` (4.1.0) is the new atomic helper for the review-done flip — sets status to done + completed_at, deletes runtime fields (`worktree`, `started_at`, `dispatched_at`, `ticket_sync_status`), preserves permanent fields (`merged_into_umbrella`, `ticket`, `depends_on`, custom user fields). **Since 4.1.2, hard-requires `yq`** — refuses loudly on absence (the previous awk fallback claimed to land status + completed_at but silently dropped the latter, since `set_story_field`'s awk path can only rewrite existing fields, not insert).

### `cadenz-skills/` reference directory (since 3.11.0)

Three reference docs callable on demand from any skill: `anthropic-best-practices.md` (CSO description principle, gerund naming, no-placeholders), `persuasion-principles.md` (Meincke 2025 attribution, why Iron Laws work — research showing 33%→72% compliance lift under Authority + Commitment + Scarcity), `testing-skills-with-subagents.md` (RED-GREEN-REFACTOR runner methodology for skills).

### Three new opt-in subcommands

```bash
cadenz verify-claims         # PostToolUse advisory hook (since 3.11.0) — scans Bash output for forbidden completion phrases without evidence
cadenz session-start         # SessionStart skill-index hook (since 3.11.0) — injects cadenz/skills/SKILL-INDEX.md as additionalContext at session boot
cadenz visual-companion      # bash + python3 HTTP server (since 3.11.0) for cadenz-brainstorm browser-based mockup/diagram rendering
```

Each accepts `--uninstall` to remove its installed bits. Default scaffold doesn't install any of them — they're explicit opt-ins.

### Updated Iron Laws / Verification gates (since 3.11.0)

- **`cadenz-dev`** Iron Law: "NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST — code-before-test must be deleted, not adapted."
- **`cadenz-review`** Iron Law: "NO PASS WITHOUT FRESH EVIDENCE IN THIS MESSAGE — `should work` / `looks good` / `probably fine` are not evidence."
- **`cadenz-debug`** Iron Law: "NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST."
- **`cadenz-receive-review`** Iron Law: "NO PERFORMATIVE AGREEMENT — TECHNICAL VERIFICATION FIRST."
- **`cadenz-story`** Iron Law: "NO STORY WITHOUT EXACT FILE PATHS, FULL CODE BLOCKS, EXACT TEST COMMANDS — the persona reading this story is the enthusiastic junior with poor taste."

`cadenz-dev` and `cadenz-review` enforce the **Verification gate** with 9 forbidden phrases (`should work`, `looks good`, `probably fine`, `tests should pass`, `Done!`, `Great!`, `Perfect!`, `All set`, `should be ok`) and 3 accepted evidence forms (captured command output, diff with test output, screenshot reference). Optional `verify-claims.js` PostToolUse hook scans Bash output for the same phrases.

### Two-stage review (since 3.11.0)

`cadenz-review` no longer fan-outs all specialists in parallel. **Eva runs first as a synchronous blocking gate.** On Eva PASS, Marcus + Rex + conditionals dispatch in parallel. On Eva NACK, HALT → `[F]ix → return story to dev` / `[O]verride → proceed with reason recorded`. Spec-compliance precedes quality.

### Subagent status protocol (since 3.11.0)

`checkin.sh post --status DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED`. Only `DONE` runs auto-approve in `cadenz-lead`; the other three escalate with priority hints (BLOCKED = always escalates, DONE_WITH_CONCERNS = surface concern with `[A]pprove despite / [R]eturn-to-dev` choices, NEEDS_CONTEXT = priority HIGH + question surfaced).

### File structure design upfront in `cadenz-story` and `cadenz-epics` (since 3.11.0)

New section before tasks: maps files with single-responsibility rule (split by responsibility, not layer), 3-bullet decision template per file (file-name / single-responsibility / inputs+outputs). Better task decomposition; coherent file boundaries across stories.

## What changed in 6.2.0

> Released 2026-05-07. Five fixes shipped together: external-attribution purge (R), `cadenz disable / enable / status` (D), strict JSON Schema for state.yaml v3 (S), epic-context cache becomes canonical (C), `cadenz-review` slim redesign + writing discipline + `cadenz-purge` (35th skill).

### `cadenz-review` slim — 11 specialists → 3 auditors

The previous review surface was 1456 lines, 12 sequential steps, 11 specialists with overlapping scopes (Eva/Aaron on AC, Marcus/Diego/Lucas/Kai/Sam on code quality, Hannah/Eli on adversarial). Replaced with **Spec / Code / Edge & hallucination** — three method-driven auditors dispatched in a single parallel `Agent` message. Aria stays for visual review (frontend + preview app only). `git-audit.sh` runs inline by the Lead.

Spec NACK gate replaces Eva-NACK gate (same `[F]ix / [O]verride` UX). Minimum-3-findings floor dropped — padding produces false positives under pressure. `review.parallel_reviewers` config flag is now inert (kept for backwards-compat). 1456 → 602 lines (−59%).

### `cadenz disable / enable / status` — kill switch with memory

```bash
npx cadenz disable      # 20 newly suppressed, 14 already opt-out
npx cadenz status       # Cadenz is disabled — last toggle: 2026-05-07T...
npx cadenz enable       # restored 20 skills, 14 kept opt-out
```

`disable` snapshots which skills were originally opt-out (`.cadenz/.disable-snapshot.json`) so `enable` restores the exact pre-disable state. Defense-in-depth activation guard at the top of every skill body catches the explicit `/cadenz-X` path even when natural-language routing is off.

### Epic-context cache becomes canonical, moves to `epics-context/`

`cadenz-dev` and `cadenz-review` no longer load raw PRD + UX + project-context. The cache (compiled by `cadenz-story`, appended-to by `cadenz-review` on `done`) is the consumer-side source for cross-cutting epic knowledge. Cache moves from `docs/cadenz/epic-{N}-context.md` to `docs/cadenz/epics-context/epic-{N}-context.md`.

Architecture stays primordial (full load — patterns are LAW for dev). Only PRD / UX / project-context move into the cache.

### Strict JSON Schema for state.yaml (WARN-only)

Both `{{CADENZ_DIR}}/data/state.yaml.schema.v3.json` and `state.yaml.schema.v4.json` ship with the scaffold. `validate-state.sh` picks the file matching your `schema_version` and invokes `npx -y ajv-cli@^5` against it, surfacing drift (invented sub-blocks, free-form story fields, out-of-taxonomy phase shapes) as stderr WARN lines. **WARN-only; ERROR in 7.0.0.** Skips silently when yq/npx/network is missing.

### `cadenz-purge` (35th skill) — doc hygiene + INDEX

Walks `{{OUTPUT_DIR}}/`, classifies each entry canonical / archived / allowlisted / unknown, regenerates `INDEX.md` as the single entry point. Per-file triage menu for unknowns: `[A]rchive` / `[I]nline into a canonical artefact` / `[K]eep+allowlist` (with rationale) / `[D]elete` (typed confirmation) / `[S]kip`. Read-only by default — moves and deletes only on explicit user choice.

### External attribution purge

Skill bodies cited Pocock / BMAD / Anthropic context-engineering / Adapted from / Translation of / Lifted from Superpowers / superpowers issue / verbatim Superpowers / BMAD pattern. Those sources don't ship with user projects — Claude wasted context looking them up. 17+ citations purged across 16 skills; `tests/no-external-attributions.test.js` blocks regressions.

### Writing discipline

New `cadenz-skills/writing-discipline.md` codifies the rule for commits, PRs, code comments, review reports, ticket comments: short, sharp, slightly human — diff proves the work, prose adds the *why*. Pointers added at every producing surface (`cadenz-dev`, `cadenz-debug`, `cadenz-ship`, `cadenz-review`, `cadenz-receive-review`, `cadenz-quick`, `cadenz-course`, `cadenz-from-ticket`).

PRDs / stories / architecture / retros stay out of scope — those are structured specs by design.

## What changed in 6.1.0 (sprint mode hardening)

> Released 2026-05-05. Schema bump v2 → v3; migration is automatic (`cadenz --update` runs `migrate-state.sh` 2 → 3 idempotently, with a backup at `docs/cadenz/state.yaml.pre-v3-migration.bak`).

### config.yaml gains four blocks (B5/B4 + new sprint knobs)

- `base_branch: main` — single source of truth for the ref the umbrella is cut from and the ref `cadenz-ship` PRs against. Previously documented but never seeded; readers always silently fell back to `main`. Override per project for `develop` / `master` / `trunk` workflows.
- `sprint.parallel_limit` / `sprint.review_limit` — moved from `state.yaml.sprint.*` (where they conflated preferences with runtime state) to `config.yaml.sprint.*`. Readers: config wins, state is the v2 fallback for unmigrated scaffolds.
- `sprint.push_umbrella_on_create: true` — gate for the auto-push of the freshly-created umbrella to origin. Set false on offline / branch-protected / solo workflows.
- `sprint.merge_poll_timeout_seconds: 120` — `cadenz-lead` polls `gh pr view --json state` until MERGED before tearing down the worktree.
- `review.parallel_reviewers: false` — activates Hannah (Blind Hunter) / Eli (Edge Case Hunter) / Aaron (Acceptance Auditor) Stage 1.5 reviewers. Referenced by `cadenz-review/steps/step-03` since 4.x but never seeded; the trio silently never ran. 6.1.0 closes the gap.

### Sprint mode bug fixes

- **B1 ordering** — `cadenz-lead`'s `review-done` handler used to flip `mark-story-done` (status: done + delete worktree field) BEFORE merging the PR. On merge failure, state was left inconsistent (`status: done`, `merged_into_umbrella: false`, worktree on disk but field gone). New order: capture worktree+PR → merge → poll until MERGED → set `merged_into_umbrella: true` → mark-story-done → teardown.
- **B2 polling** — `gh pr merge --auto` returns success after enqueueing, not after merging. Lead now uses `gh pr merge --squash` and polls `gh pr view --json state` for `MERGED` (with the configurable timeout). On timeout / `CLOSED` / failure: state stays `review`, worktree stays on disk for recovery.
- **B3 idempotent PR open** — `cadenz-review` step-11 now probes `gh pr view` first; on hit, it `gh pr edit`s the existing PR (and silently corrects the base if it points elsewhere). Re-review of a story no longer crashes on "PR already exists".
- **B6 trap-protected git checkout** — `cadenz-ship`'s composite review (typecheck + lint + db-regen) now wraps the `git checkout "$UMBRELLA"` in a trap that returns to the base branch on any exit/interrupt. No more "stranded on the umbrella" after an interrupted run.
- **B7 worktree path collision** — `sprint-dispatch.sh` now keys `WORKTREE_PATH` on `<project>-<ticket>-<story-key>` instead of `<project>-<ticket>`. Stories sharing a parent ticket no longer collide on disk.
- **B8 structural validation** — `validate-state.sh` refuses state.yaml that has `sprint.parallel_limit`/`sprint.review_limit` (incomplete migration) or has `sprint.active_epic` set without a `sprint.umbrella_branch`. Surfaces broken state before downstream skills crash on it.

### Audit script overhaul

`scripts/check-pre-merge.sh` now validates:
- `[Unreleased]` non-empty when there are non-doc commits since the last tag.
- `/cadenz-` self-references walk SKILL.md + workflow.md + every `steps/*.md`.
- All 7 `docs/*.md` files are present + skills-classification skill count matches code + quickstart cites a version >= current minor.
- README counter regex tolerates more wording variants (was bold-only).
- SECURITY.md grep tolerates whitespace variations (was single-space).

`scripts/lint-bash-discipline.sh` now also lints the **~25 scaffolded scripts embedded as strings in `src/templates/scripts.js`** by materializing them to a tmp dir via the exported `scripts()` function. Previously these were uncovered — exactly the surface where production regressions in 4.7.5 / 4.10.0 / 4.11.0 / 4.13.0 originated.

## What changed in 6.0.0 (BREAKING)

> Released 2026-05-01. Five structural changes; the loader keeps backwards compat — existing 5.x scaffolds continue to work without re-running `--update`.

### BMAD-style skill decomposition

Every one of the (now 34) skills moved from flat `cadenz-X.md` to a directory: `cadenz-X/SKILL.md` (always) + `cadenz-X/workflow.md` (medium and large skills) + `cadenz-X/steps/step-NN-*.md` (the 10 phase skills, fully decomposed). Step files average <120 lines each, vs. the previous 600+ lines monoliths. Inspired by Anthropic's [code-execution-with-MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) progressive disclosure pattern and [Carlini's C compiler experiment](https://www.anthropic.com/engineering/building-c-compiler) (decomposition for the model, not the human).

The 10 fully decomposed skills: `cadenz-story` (8 steps), `cadenz-dev` (8), `cadenz-review` (12), `cadenz-epics` (9), `cadenz-arch` (10), `cadenz-ux` (7), `cadenz-prd` (6), `cadenz-debug` (9), `cadenz-brainstorm` (7), `cadenz-analyze` (6).

### Branch creation moved from `cadenz-dev` to `cadenz-story`

`cadenz-story/steps/step-01-init.md` is now the canonical place that refuses to operate on `main` / `master` / `prod` / `production` / `develop` / `release/*` / detached HEAD. Step 03 creates the feature branch following `feature/{ticket}-{slug}`. `cadenz-dev/steps/step-01-init.md` only verifies the branch — never creates it. The fix closes the `superpowers#1246` style issue (skill commits before creating dev branch). Existing `lessons.md` rules referencing `cadenz-dev` branch creation should be re-scoped to `cadenz-story`.

### Typed step I/O contracts

Every step file under `cadenz-X/steps/` ships a YAML frontmatter declaring `reads:` / `writes:` / `mutates_state:` with a documented prefix vocabulary (`{{OUTPUT_DIR}}/...`, `state.yaml#...`, `git/...`, `subagent/...`, `mcp/...`, `ticket/...`). Lint enforced (`tests/step-io-contract-lint.test.js`). Future tooling can verify cross-step contracts and route step execution through MCP.

### ADR sharding in `cadenz-arch`

Architectural decisions can persist as separate `docs/cadenz/adr/000N-{slug}.md` files (Pocock pattern: short, citable, survive `architecture.md` rewrites). Triggers when a decision is hard-to-reverse + surprising-without-context + a real trade-off. Council-dispatched decisions always qualify. Template at `.cadenz/templates/adr.md`; directory ships with `.gitkeep`.

### `cadenz-glossary` — 34th skill

New soft-dep skill maintaining `docs/cadenz/glossary.md` (canonical domain dictionary). Iron Law: ONE WORD, ONE MEANING, ONE PLACE. Synonyms live under `_Avoid:_` so future skill checks can flag drift. Pocock CONTEXT.md analog. Discovers candidate terms from upstream artefacts (PRD, architecture, stories) — never invents.

### Migration

`cadenz --update` migrates in place. No state.yaml change. Story files preserved. ADR directory + glossary.md created lazily (only when the skills actually fire).

## What changed in 4.7 → 5.5

Major evolution across 30+ releases. Highlights:

### MCP companion servers (4.13.0+)

Cadenz now ships **two MCP servers** (opt-in via `cadenz enable-mcp`):
- **cadenz-state** — 8 typed tools for state.yaml: `get`, `update`, `advance` (state-machine validated transitions), `lock`/`unlock` (cross-call mutex), `describe` (schema introspection), `context.load` (phase artefact bundle), `validate.phase` (oracle gate).
- **cadenz-ticket** — 4 provider-routed tools: `create_issue`, `get_status`, `list_open`, `link_pr`. Reads `ticket_system` from config.yaml and dispatches to GitHub/Linear/Jira/GitLab. Closes the "agent invents CLI flags for the wrong provider" class.

### 6 oracle scripts (4.12.0+, 4.16.0+)

Deterministic bash verifiers with `ERROR <code>: <reason>` output:
- **oracle-prd.sh** (E001-E007), **oracle-arch.sh** (E010-E013), **oracle-epics.sh** (E020-E021) — shipped 4.12.0
- **oracle-dev.sh** (E030-E036), **oracle-qa.sh** (E042-E044), **oracle-state.sh** (E050-E055) — shipped 4.16.0+

### Anti-rationalization (5.5.0)

Informed by BMAD, Superpowers, Pocock, and Anthropic engineering:
- **16 completion-gate checklists** — separate files at `cadenz-skills/checklist-<name>.md`. Each skill's final section forces a `Read` of its checklist before DONE, re-injecting completion criteria into context when attention is lowest.
- **commit-gate hook** — PostToolUse advisory after 5+ uncommitted changes. Structural enforcement: compliance detectable by artifact, not honor system.
- **session-start CLAUDE.md check** — warns when `CLAUDE.md` is missing the `<!-- CADENZ:START -->` block (catches worktree visibility issue with gitignored `CLAUDE.local.md`).

### 45 skills (was 25 at 3.12)

New since 3.12: `cadenz-grill` (4.8.0), `cadenz-write-skill` (4.6.0, meta), `cadenz-triage` (4.19.0), `cadenz-pre-mortem` (5.4.0), `cadenz-design-twice` (5.4.0), `cadenz-arch-audit` (4.5.0), `cadenz-iterate` (4.4.0), `cadenz-zoom-out` (4.6.0), `cadenz-glossary` (6.0.0), `cadenz-discuss-epic` (6.9.0, SPIDR-led per-epic decisions), plus **9 v7 skills**: `cadenz-facilitate`, `cadenz-customize`, `cadenz-build`, `cadenz-build-auto`, `cadenz-orchestrate`, `cadenz-recon`, `cadenz-forge`, `cadenz-ingest`, and `cadenz-walkthrough`.

### Pipeline hardening (4.14.0)

- `scripts/cut-release.sh` — validates 8 preconditions, bumps version, rewrites CHANGELOG, prints 5 manual steps
- `scripts/check-pre-merge.sh` — automates the 4-file pre-merge checklist
- `scripts/lint-bash-discipline.sh` — flags `grep -c` and unwrapped grep under pipefail
- `.github/workflows/smoke.yml` — full tarball scaffold on every PR + daily cron
- `.github/workflows/nightly-npm.yml` — daily npm@latest probe

### v5.0.0+ — `allowed-paths` frontmatter

All 45 skills declare `allowed-paths` frontmatter with `write` and `read-only` scopes, verified by automated frontmatter lint tests.

### 2,260+ tests in strict TypeScript (was ~100 at 4.0)

93 TypeScript test suites (`tests/**/*.ts`, 0 errors under strict `tsc --noEmit`) covering: strict Zod runtime engines, CLI subcommands, skill frontmatter lint, routing rubric, bash discipline, oracle scripts, MCP protocol, review output schema, allowed-paths, FR-ID format, error-swallow discipline, and end-to-end scaffold idempotency.

### Read next

If you want the full per-phase delta, see [Cadenz — Phases](cadenz-phases.md).  
If you want to understand which discipline ships with which persona, see [Cadenz — Personas & Teams](cadenz-personas.md).

---


