
---
tags: [cadenz, workflow, process]
---

# cadenz (Cadenz) — Workflow
**`cadenz`** is a harness-first, AI-native SDLC pipeline for [Claude Code](https://claude.ai/download) & Codex. Every phase produces a verified **artifact**, requires **explicit user validation**, and enforces invariants through **core hooks** and the bundled TypeScript/Zod runtime (**`cadenz-rt.mjs`**).

> 📦 Product: `npx cadenz` (legacy alias: `npx cadenz`) — scaffolds **45 skills**, `cadenz-rt.mjs`, native `.claude/agents/`, path-scoped `.claude/rules/`, `REVIEW.md`, `.cadenz/custom/*.toml`, and security-first hooks into any Claude Code or Codex project. Latest stable: **v7.3.0** — ships a **100% strict TypeScript CLI (`src/core/*.ts`) + bundled Zod runtime (`cadenz-rt.mjs`, 12 engines)**, 5-layer TOML customization (`cadenz-customize`), 6 declarative `cadenz-facilitate` templates, fresh-context autonomous loop runner (`cadenz run <story>`), 6 native subagents + 4 path-scoped rules, 2026 lifecycle hooks (`compact-hooks`, `task-completed`, `auto-format`, `ui-lint-hook`, `stop-verify`, `subagent-stop`), Dumb Zone FIC mode in `context-monitor`, 9 new v7 skills (`cadenz-facilitate`, `cadenz-customize`, `cadenz-build`, `cadenz-build-auto`, `cadenz-orchestrate`, `cadenz-recon`, `cadenz-forge`, `cadenz-ingest`, `cadenz-walkthrough`), anti-slop UX craft (`ui-lint` + `add-design-skills`), deterministic `cadenz eval` (`pass@k` / `pass^k`), and Windows `--copy` deployment. Builds on the 6.x foundation (Codex projection in 6.14.0, 5/5 artefact-contract coverage in 6.11.0, `cadenz-discuss-epic` in 6.9.0, `prompt-injection` in 6.8.0, sequential git-spice sprint mode in 6.7.5, `context-monitor` in 6.7.0, BMAD skill decomposition in 6.0.0).
> 🔗 See also: [Phases](./cadenz-phases.md), [Personas & Native Agents](./cadenz-personas.md), [Team Quickstart](./cadenz-quickstart.md), [MIGRATING.md](../MIGRATING.md)

> ℹ️ **Slash commands removed in 4.0.0** — the 3.x `/cadenz-X` shells (scaffolded as `.claude/commands/cadenz-*.md`) were retired. Skills are the only invocation surface — use the **Skill tool** directly or rely on **natural-language triggers** that match each skill's `description:` (say *"create the prd"*, *"run an architecture review"*, etc.).

---

## Main pipeline

Nominal flow, from idea to shipping:

```mermaid
flowchart LR
    B["cadenz-brainstorm<br/>(optional)"] -.-> A
    P["cadenz-prfaq<br/>(optional)"] -.-> A
    A["cadenz-analyze<br/>📄 product-brief.md"] --> PRD["cadenz-prd<br/>📄 prd.md"]
    PRD --> UX["cadenz-ux<br/>📄 ux/ + preview app"]
    UX --> ARCH["cadenz-arch<br/>📄 architecture.md"]
    ARCH --> EP["cadenz-epics<br/>📄 epics.md + tickets"]
    EP --> ST["cadenz-story<br/>📄 stories/{key}.md"]
    ST --> DEV["cadenz-dev<br/>💻 code + tests (TDD)"]
    DEV --> RV["cadenz-review<br/>✅ verdict done/return"]
    RV -->|done| NEXT["Next story<br/>or cadenz-ship"]
    RV -->|return| RR["cadenz-receive-review<br/>(since 3.11.0)"]
    RR --> DEV

    classDef upstream fill:#e8f0ff,stroke:#4a90e2
    classDef phase fill:#f5f5f5,stroke:#333
    classDef gate fill:#fff4e0,stroke:#e67e22
    classDef discipline fill:#fde8e8,stroke:#c0392b
    class B,P upstream
    class A,PRD,UX,ARCH,EP,ST,DEV phase
    class RV gate
    class RR discipline
```

**Key rules**
- ⏸ **No auto-chaining** between phases — every skill ends with "Run `cadenz-X` when ready"
- 🚪 **Gates (⏸)** mark every write / state change requiring your approval
- 🎯 **The Linear/Jira/GitHub ticket is the source of truth** shared between the AI and the human team
- 🔒 **Upstream-lock hook**: denies any edit to `prd.md` / `architecture.md` / `ux/` while a story is in-progress (only `cadenz-course` can unlock)
- 🛡️ **Spec-reviewer dispatch** (since 3.12.0) — `cadenz-prd`, `cadenz-ux`, `cadenz-epics`, `cadenz-analyze`, `cadenz-brainstorm` each dispatch an adversarial subagent before the user gate that validates the produced artefact for completeness / consistency / clarity / scope / YAGNI. Calibrated per artefact type. NACK behaviour: HALT → `[F]ix → revise + redispatch once` / `[O]verride → proceed with reason recorded`.
- 🔍 **Skill-first invocation** (since 3.12.0) — primary invocation is via the Skill tool or natural language matching the skill `description:` triggers. The CLAUDE.md template now ships a "Skill Invocation Discipline" section with the **1% rule** (*"if there's even a 1% chance a skill applies, invoke it"*) and a 12-row rationalization table.

---

## Sequential dev loop (default mode)

Without sprint mode, you run the implementation phases one story at a time — no worktrees, no umbrella branch, no `cadenz-lead`. State.yaml is written directly in main; the loop is entirely user-paced.

```mermaid
flowchart LR
    EP["cadenz-epics<br/>📄 epics.md"] --> ST["cadenz-story<br/>📄 stories/{key}.md<br/>status: ready-for-dev"]
    ST -->|story-ready| DEV["cadenz-dev<br/>💻 TDD red→green→refactor<br/>status: in-progress"]
    DEV -->|dev-done| RV["cadenz-review<br/>✅ min 3 findings"]
    RV -->|review → done| LOOP{"Epic done?"}
    RV -->|stay in review| FIX["fix + re-run cadenz-review"]
    FIX --> RV
    LOOP -->|no — next story| ST
    LOOP -->|yes| RETRO["cadenz-retro<br/>📄 lessons.md"]

    classDef phase fill:#f5f5f5,stroke:#333
    classDef gate fill:#fff4e0,stroke:#e67e22
    classDef terminal fill:#e8f5e9,stroke:#2e7d32
    class EP,ST,DEV,FIX phase
    class RV gate
    class RETRO terminal
```

**Per story:**

1. **`cadenz-story [story-key]`** — picks the next `pending` story, re-fetches the ticket (source of truth), drafts the story file with full context compilation (PRD / arch / UX / project-context / lessons / previous stories of the epic), HALTs on the A/P/C menu before writing. Output: `docs/cadenz/stories/{story-key}.md`, status flipped to `ready-for-dev`.
2. **`cadenz-dev [story-key]`** — re-fetches the ticket, runs the TDD red → green → refactor cycle one task at a time, visual check via React Grab MCP on every frontend GREEN pass, status `in-progress` while running. **Blocker-halt gate** (since 3.11.0): explicit STOP conditions (missing dep / test fail / unclear instruction / repeated verification fail / never start on main without consent). Lessons scoped `cadenz-dev | all` are added to the Pre-Implementation Checklist.
3. **`cadenz-review [story-key]`** — slim model since 6.2.0: three method-driven auditors (**Spec / Code / Edge & hallucination**) dispatched in a single parallel `Agent` message + Aria conditional for visual. The Lead runs `git-audit.sh` inline. Spec NACK gate replaces the previous Eva-NACK gate (same `[F]ix / [O]verride` UX). No minimum-findings floor — padding produces false positives. Lessons scoped `cadenz-review | all` augment auditors' criteria. The 5 testing anti-patterns are part of the Code auditor's prompt.
4. **`cadenz-receive-review`** (since 3.11.0) — when review finds issues, runs the dev-side discipline: forbidden performative responses ("you're absolutely right!"), 6-step Response Pattern (READ → UNDERSTAND → VERIFY → EVALUATE → RESPOND → IMPLEMENT), YAGNI grep gate on "implement properly" suggestions, multi-item clarification gate (HALT before implementing partial feedback).
5. **Loop**: pick the next story with `cadenz-story`, or close the epic with `cadenz-retro` once the last one is `done`.

**Same guarantees as sprint mode** — HALT at every load-bearing gate, ticket as source of truth, `upstream-lock` hook, lessons feedback loop, sync-logs on ticket-touching ops.

---

## Sprint mode (parallel + sequential, optional)

Once `cadenz-epics` is done, stories ship through a sprint. Two modes are supported (since 6.7.5):

- **Parallel** (default — `sprint.mode: parallel` in `.cadenz/config.yaml`): one git worktree per story, branches cut from the umbrella, dispatched concurrently via `workmux` or hand-launched terminals. Two-tier architecture: **Lead Dev** (you, in the main project) ↔ **Story Leaders** (Claude sessions inside each worktree).
- **Sequential** (opt-in — `sprint.mode: sequential`): ONE shared worktree at sprint start. Stories stack on top of each other via [git-spice](https://github.com/abhinav/git-spice) (`gs branch create`). The user works one story at a time; `gs branch checkout <name>` switches the active branch in place. Lighter on disk + `node_modules`. Requires `gs --version` to surface a git-spice signature at sprint start (HALT with install link if missing).

Both modes share the same **sprint umbrella branch** (`sprint/epic-{N}`) cut from the base branch at sprint start. `cadenz-ship` opens one final PR from umbrella to the base branch regardless of mode — the difference is purely how stories are assembled inside the umbrella. Production teams with branch protection on the base branch ship safely either way.

```mermaid
flowchart TB
    subgraph Main["Main project (base branch)"]
        direction TB
        SP["cadenz-sprint"]
        LD["cadenz-lead"]
        SH["cadenz-ship"]
    end

    UMB(["sprint/epic-N<br/>umbrella branch"])

    subgraph WT1["feature/TEAM-12-a"]
        direction LR
        S1["cadenz-story"] --> D1["cadenz-dev"] --> R1["cadenz-review"]
    end
    subgraph WT2["feature/TEAM-13-b"]
        direction LR
        S2["cadenz-story"] --> D2["cadenz-dev"] --> R2["cadenz-review"]
    end

    SP -->|creates + pushes| UMB
    UMB -->|cut from| WT1
    UMB -->|cut from| WT2

    WT1 -.->|story-ready / dev-done /<br/>review-done / dev-blocked| LD
    WT2 -.->|check-ins| LD

    LD ==>|merges story PR<br/>au-fil-de-l'eau| UMB
    LD -.->|pushes cadenz-dev<br/>or cadenz-review| WT1

    UMB ==>|gh pr create<br/>--base &lt;base&gt;| SH
    SH --> BASE([base — prod, protected])

    classDef main fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20
    classDef worktree fill:#fff4e0,stroke:#e67e22,color:#b35900
    classDef umbrella fill:#e3f2fd,stroke:#1565c0,stroke-width:2px,color:#0d47a1
    classDef base fill:#fce4ec,stroke:#ad1457,color:#880e4f
    class SP,LD,SH main
    class S1,D1,R1,S2,D2,R2 worktree
    class UMB umbrella
    class BASE base
```

**Roles in one line each**
- `cadenz-sprint` — creates the umbrella branch + dispatches stories. Emits a sync-log on any ticket-touching op.
- `cadenz-lead` — approves check-ins, pushes the next command, merges each story PR into the umbrella au-fil-de-l'eau on `review-done`. **Status protocol** (since 3.11.0): `--status DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED` — only `DONE` runs auto-approve; the other three escalate with priority hints.
- `cadenz-ship` — opens the final umbrella → base PR with the composite review attached. Emits a sync-log per ticket close.

**Default limits** (`config.yaml.sprint.*` since 6.1.0; state.yaml fallback for v2 scaffolds): `parallel_limit: 3`, `review_limit: 2`. Other sprint knobs in 6.1.0+: `push_umbrella_on_create: true`, `merge_poll_timeout_seconds: 120` (used by `cadenz-lead` to poll `gh pr view --json state` until MERGED before tearing down the worktree). `review.parallel_reviewers` is deprecated (6.2.0+) — the slim review model folds Edge & hallucination into the always-on auditor set, so the flag is inert. Check-ins (4 kinds): `story-ready`, `dev-done`, `review-done`, `dev-blocked`. Programmatic verdicts via `check-auto-approve.sh`. Audit log at `.cadenz/logs/sprint-{date}.jsonl`.

**State.yaml authority lives in main** — worktrees write divergent copies; `cadenz-ship` resolves with `--ours` by design.

**Dispatch** — with [workmux](https://github.com/raine/workmux) → tmux window auto-created. Without → `sprint-dispatch.sh` prints the commands.

**Dry-run** — `cadenz-sprint` and `cadenz-ship` accept `--plan-only`.

---

## Design principles

> Terminology canonicalised in [GLOSSARY.md](./GLOSSARY.md): phase, artefact, cohort, oracle vs structural validator, council dispatch, ADR, W-/G-/E0.x items, sprint mode, worktree, ETHOS.md, allowed-paths, completion-gate checklist.

1. **User controls the pace** — no auto-chaining, each phase ends with "Run `cadenz-X` when ready".
2. **A/P/C menu at every load-bearing gate** — `[A]` invokes `cadenz-elicit` (advanced critique toolkit), `[P]` dispatches a multi-specialist sub-team, `[C]` continues. Direct user feedback always accepted as a fallback.
3. **Skill-first invocation** — primary (and, since 4.0.0, only) invocation is the Skill tool or natural language matching `description:` triggers. The CLAUDE.md template ships the **1% rule** + a 12-row rationalization table to make skill invocation reflexive.
4. **Spec-reviewer dispatch** (since 3.12.0) — adversarial subagent gate before the user gate on every artefact-producing skill (`cadenz-prd`, `cadenz-ux`, `cadenz-epics`, `cadenz-analyze`, `cadenz-brainstorm`). Calibrated per artefact type. Catches FR/NFR contradictions, missing ACs, ambiguous metrics, scope creep, screen/flow inconsistency, orphan FRs, depends_on cycles, weak evidence — before downstream skills burn cycles on flawed inputs.
5. **Verification-before-completion gate** (since 3.11.0) — `cadenz-dev` and `cadenz-review` enforce "NO PASS WITHOUT FRESH EVIDENCE IN THIS MESSAGE" with a forbidden-phrases list (`should work` / `looks good` / `Done!` / `probably fine` …) and 3 accepted evidence forms (captured command output, diff with test output, screenshot reference). Optional `verify-claims.js` PostToolUse hook scans Bash output for the same phrases.
6. **`cadenz-debug` 4-phase systematic debugging** (since 3.11.0) — Reproduce → Root-cause-trace → Fix-with-test → Verify. **3-failed-fixes rule** verbatim from Superpowers: after 3 attempts that didn't move the failure forward, STOP and question the architecture/spec, not try fix #4. Sub-disciplines: `root-cause-tracing` (backward call-stack tracing + `find-polluter.sh`), `condition-based-waiting` (`waitFor()` replacing arbitrary timeouts), `defense-in-depth` (4-layer validation: entry / business / environment / debug).
7. **Iron Law / Red Flags / Rationalizations triplet** (since 3.11.0) — phase-specific named failure modes in `cadenz-{prd,dev,review,story,debug,receive-review}`. Modelled on Superpowers' rhetorical pattern, grounded in Meincke 2025 persuasion research (Authority + Commitment + Scarcity → 33%→72% compliance lift).
8. **Conversational coaching, not silent generation** — `cadenz-brainstorm` Phase 3 surfaces ideas one at a time with explicit HALTs and three coaching patterns (basic answer → dig; detailed answer → build; stuck → seed).
9. **Headless mode** — `cadenz-prd --headless` and `cadenz-prfaq --headless` for CI / scripts. `--plan-only` on `cadenz-sprint` and `cadenz-ship`: dry-run.
10. **Binary review outcomes** — `done` (all resolved) or stay in `review`. No `[AI-Review]` limbo.
11. **Visual check first-class** — every frontend GREEN pass → `mcp__react-grab-mcp__get_element_context`.
12. **Ticket = source of truth** — divergence = HALT.
13. **Stories created one at a time** — `cadenz-epics` writes the plan; `cadenz-story` produces one story file right before implementation.
14. **Epic context cache** — `docs/cadenz/epics-context/epic-{N}-context.md` compiled once, reused.
15. **External ticket intake** — `cadenz-from-ticket <ticket-id-or-url>` for tickets bypassing `cadenz-epics` planning.
16. **Input discovery — consume-everything-found** — every skill globs `docs/cadenz/**` at entry and loads upstream artefacts.
17. **Lessons feedback loop** — `cadenz-retro` writes scoped rules to `lessons.md`; `cadenz-story`, `cadenz-dev`, `cadenz-review` consume them at runtime.
18. **Sync-logs auditability** (since 3.12.0) — `cadenz/scripts/sync-log.sh` (start / phase / record / end) emits structured JSON audit logs at `docs/sync-logs/<provider>-sync-<ISO>.json` for every ticket-system operation. Atomic writes; concurrent calls protected by mkdir-lock with stale-recovery. Configurable per project.
19. **Anti-rationalization architecture** (since 4.7.0) — structural enforcement over prose. Three layers: (a) **completion-gate checklists** as separate files per BMAD pattern (one per phase/gate, not inline prose the LLM can skip); (b) **hooks for deterministic enforcement** per Anthropic guidance (`commit-gate.sh` blocks commits missing required evidence, `allowed-paths-scope.sh` rejects edits outside the story's declared scope); (c) **oracle scripts** for pre-checks that must not depend on LLM judgment (e.g., "are all tests green?" is a script call, not a question). The principle: anything the LLM can rationalize away must be enforced by code, not by instruction.
20. **BMAD micro-file architecture** (since 6.0.0) — every skill is a directory: `cadenz-X/SKILL.md` (entry), optional `cadenz-X/workflow.md` (high-level phases), optional `cadenz-X/steps/step-NN-*.md` (one micro-step per file). The 10 phase skills are fully decomposed (6–12 step files each, averaging <120 lines per step); the other 26 skills ship `SKILL.md` only (small) or `SKILL.md` + `workflow.md` (medium). Claude only loads the slice relevant to the current operation, instead of paging through a 600-line monolith. Validates Anthropic's [code-execution-with-MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) (progressive disclosure of typed tools) and [Carlini's C compiler experiment](https://www.anthropic.com/engineering/building-c-compiler) (decomposition for the model, not the human). Branch creation discipline moved here too: `cadenz-story/steps/step-01-init.md` is the canonical place that refuses `main`/`master`/`prod`/`develop`/`release/*`/detached HEAD; `cadenz-dev/steps/step-01-init.md` only verifies — never creates.
21. **Typed step I/O contracts** (since 6.0.0) — every step file under `cadenz-X/steps/` ships a YAML frontmatter declaring `reads:` / `writes:` / `mutates_state:` with a documented prefix vocabulary (`{{OUTPUT_DIR}}/...`, `state.yaml#...`, `git/...`, `subagent/...`, `mcp/...`, `ticket/...`). Lint test (`tests/step-io-contract-lint.test.js`) enforces schema + prefix validity on all 82 step files. Direction-of-travel: a future `cadenz-step.execute(name, inputs)` MCP server can route step execution typed once the contracts stabilise.
22. **ADR sharding** (since 6.0.0, in `cadenz-arch`) — architectural decisions persist as separate `docs/cadenz/adr/000N-{slug}.md` files (Pocock pattern: short, cite-able, survive `architecture.md` rewrites). Triggers when a decision passes all three of (hard-to-reverse + surprising + real trade-off). Council-dispatched decisions always qualify. Template ships at `.cadenz/templates/adr.md`.
23. **Domain glossary** (since 6.0.0, `cadenz-glossary`) — single-file dictionary at `docs/cadenz/glossary.md` maintained by the `cadenz-glossary` skill. Append + revise, never rewrite. Synonyms live under `_Avoid:_` so future skill checks can flag drift. Pocock CONTEXT.md analog. Discovers candidate terms from PRD, architecture, stories — the glossary doesn't invent terms.

---

## What gets scaffolded

A `npx cadenz` run drops:

- **`.cadenz/`** — update-safe engine: `config.yaml` (preserved across `--update`), `.cadenz/custom/` (5-layer TOML customization: `rules.toml`, `<skill>.toml`, `*.user.toml`), **3 core hooks** (`guardrail.sh`, `upstream-lock.sh`, `safe-bash.js`), the zero-dependency bundled TypeScript/Zod runtime **`scripts/cadenz-rt.mjs`** (12 engines), scripts (`sync-state`, `sync-log`, `validate-*`, `migrate-state`, `check-auto-approve`, `check-active-worktrees`, `log`, `find-polluter`, `lint-placeholders`, `cadenz-review/merge-findings.mjs`), shared markdown structural-schema walker `scripts/lib/markdown-schema-walk.mjs`, **6 oracle scripts**, templates (including 6 declarative `templates/facilitate/*.md` gates), **16 completion-gate checklists**, and **45 skills** (10 phase-decomposed + 9 medium + 26 inline).
- **`.cadenz/cadenz-skills/`** — reference docs callable on demand (`anthropic-best-practices.md`, `persuasion-principles.md`, `testing-skills-with-subagents.md`, `writing-discipline.md`).
- **`.cadenz/data/`** — shipped schema & DSL files: `state.yaml.schema.v3.json` + `state.yaml.schema.v4.json`, `markdown-schema.dsl.md`, `story.schema.json`, `epics.schema.json`, `epic-context.schema.json`, `prd.schema.json`, `architecture.schema.json` (5/5 cohort-3 coverage).
- **`.claude/agents/cadenz-*.md` & `.claude/rules/cadenz-*.md`** (v7.0+) — 6 native Claude Code subagents (`cadenz-locator`, `cadenz-code-simplifier`, `cadenz-verify-app`, `cadenz-blind-hunter`, `cadenz-edge-case-hunter`, `cadenz-ui-auditor`) and 4 path-scoped modular rules (`tdd-and-tests`, `ui-craft`, `security`, `writing-discipline`).
- **`.claude/skills/cadenz-*`** — symlinks back to `.cadenz/cadenz-*/` (or copies via `--copy` on Windows/non-symlink filesystems).
- **`.claude/settings.local.json`** — `UserPromptSubmit` + `PreToolUse` core hooks + scoped Bash allowlist (security-first defaults, no blanket shell wildcards).
- **`docs/cadenz/`** — evolving output: `REVIEW.md` (user-owned review policy, preserved across `--update`), `state.yaml`, `state-corrections.yaml`, `product-brief.md`, `prd.md`, `ux/`, `architecture.md`, `adr/000N-{slug}.md`, `epics.md`, `stories/`, `retros/`, `glossary.md`, `lessons.md`, `epics-context/epic-{N}-context.md`.
- **`docs/sync-logs/`** — structured JSON audit logs `<provider>-sync-<ISO>.json` emitted by `cadenz-epics`, `cadenz-from-ticket`, `cadenz-ship`, `cadenz-course`. Configurable via `sync_logs.{enabled, dir, retention}` in `config.yaml`; `cadenz sync-logs prune [--apply]` runs a manual retention sweep.
- **Cross-tool distribution** (auto-detected): `.claude/skills/`, `.opencode/skills/`, `.agents/skills/` → `.cadenz/cadenz-*` (symlinked on POSIX, copied with `--copy` on Windows). A `.codex/` marker maps to `.agents/skills/`.
- **Codex config surface** (since 6.14.0; generated when a `.codex/` or `.agents/` marker exists): `.codex/config.toml`, `.codex/hooks.json`, and root `AGENTS.md`. Projected from the wired Claude config by `cadenz codex`.

### Harness & optional add-ons

```bash
cadenz doctor                # verify scaffold, hooks, state, skills, symlinks
cadenz audit-harness         # audit CLAUDE.md/AGENTS.md budget, permissions, safe-bash & TOML (7.0+)
cadenz rt <cmd>              # run bundled TypeScript/Zod runtime engines (7.0+)
cadenz eval                  # run deterministic skill/harness evals with pass@k & pass^k (7.0+)
cadenz add-design-skills     # compose skills.sh design packs (unslop, ui-taste, ...) (7.0+)
cadenz compact-hooks         # PreCompact + PostCompact context recovery hooks (7.0+)
cadenz task-completed        # TaskCompleted exit-code-2 verification gate (7.0+)
cadenz auto-format           # PostToolUse Biome/Prettier/Ruff/gofmt hook (7.0+)
cadenz ui-lint-hook          # PostToolUse anti-slop UI/A11y linter hook (7.0+)
cadenz statusline            # status line showing phase, epic, story, worktrees & context
cadenz symlink               # repair cross-tool skill symlinks
cadenz codex                 # project the Codex surface (.agents/skills + .codex/ + AGENTS.md)
cadenz post-edit-typescript  # TS post-edit quality hook
cadenz verify-claims         # PostToolUse advisory hook scanning Bash output for unverified claims
cadenz session-start         # SessionStart skill-index hook
cadenz visual-companion      # browser-based mockup/diagram companion for cadenz-brainstorm
cadenz enable-mcp            # install cadenz-state & cadenz-ticket MCP companion servers
```

Each opt-in subcommand also accepts `--uninstall`.

---

## Integrations

| Ticket system | PR provider | Commit format | Sync-log provider tag |
|---|---|---|---|
| Linear (CLI / API) | GitHub (`gh`) | `feat(TEAM-XX): …` | `linear` |
| Jira (curl) | GitLab (`glab`) | `feat(PROJ-XX): …` | `jira` |
| GitHub Issues (`gh`) | Bitbucket (Web UI) | `feat(#XX): …` | `github` |
| GitLab Issues (`glab`) | | `feat(#XX): …` | `gitlab` |
| `none` (JSONL fallback) | | `feat: …` | n/a (no sync-log emitted) |

### MCP integration layer (since 5.0.0)

Two MCP servers ship with the scaffold and are auto-registered in `.claude/settings.local.json`:

- **`cadenz_state`** — typed state operations (`read_phase`, `write_phase`, `transition`, `validate`) on `state.yaml` with schema v2 validation. Replaces raw file edits that previously caused schema drift and partial writes. Skills call `mcp__cadenz_state__*` tools instead of writing YAML directly.
- **`cadenz_ticket`** — provider-routed ticket management. A single tool surface (`create_ticket`, `update_ticket`, `transition_ticket`, `get_ticket`) dispatches to the configured provider (Linear / Jira / GitHub Issues / GitLab Issues) via the install-time `ticket_system` choice in `config.yaml`. Removes provider-specific branching from skill code.

---

## Resources

- 📚 Skill source: `src/templates/skills/cadenz-*/SKILL.md` in [the source repo](https://github.com/yabafre/cadenz/tree/main/src/templates/skills) — every skill is a BMAD-style directory carrying its own `description:`, triggers, and (for the 10 phase skills) micro-step files under `steps/`.
- 🆘 Troubleshooting: [`docs/TROUBLESHOOTING.md`](https://github.com/yabafre/cadenz/blob/main/docs/TROUBLESHOOTING.md)
- 📦 npm: [`cadenz`](https://www.npmjs.com/package/cadenz) — latest **7.0.1** with provenance attestation.
- 💻 Source: [github.com/yabafre/cadenz](https://github.com/yabafre/cadenz)

---

## What changed in 4.7 → 7.3

Key evolution milestones since the 4.0 skill-only invocation model:

| Version | Highlight |
|---|---|
| **4.7** | Anti-rationalization architecture: completion-gate checklists extracted to separate files (BMAD pattern), `commit-gate.sh` and `allowed-paths-scope.sh` hooks for deterministic enforcement per Anthropic guidance, 6 oracle scripts for pre-checks that must not depend on LLM judgment. |
| **5.0** | MCP integration layer: `cadenz-state` server for typed state ops (replaces raw `state.yaml` edits), `cadenz-ticket` server for provider-routed ticket management. Single tool surface across Linear/Jira/GitHub/GitLab. |
| **5.1–5.3** | Release tooling: `cut-release.sh`, `check-pre-merge.sh`, `lint-bash-discipline.sh`. 16 completion-gate checklists covering all phases. |
| **5.4–5.5** | Skill count reaches 33. Scaffold includes MCP servers, oracle scripts, release scripts, and gate checklists as first-class artifacts. |
| **6.0–6.14** | **BMAD-style skill decomposition** (`SKILL.md` + `workflow.md` + `steps/`), 5/5 artefact schema contracts, slim `cadenz-review`, `cadenz-discuss-epic`, `context-monitor` & `prompt-injection` hooks, sequential `git-spice` sprint mode, OpenAI Codex config projection (`cadenz codex`), and `--update` `config.yaml` preservation. |
| **7.0 (`cadenz`)** | **Harness-First AI-Native SDLC & rebrand to `cadenz`**: bundled TypeScript + Zod runtime (`cadenz-rt.mjs`), 5-layer `.cadenz/custom/*.toml` overrides, 6 native `.claude/agents/` + 4 path-scoped `.claude/rules/` + `REVIEW.md`, security-first default permissions + core `safe-bash.js`, 2026 lifecycle hooks (`compact-hooks`, `task-completed`, `auto-format`, `ui-lint-hook`), 8 new v7 skills, anti-slop UX craft + `skills.sh` bridge (`add-design-skills`), deterministic `cadenz eval` (`pass@k` / `pass^k`), and Windows `--copy` deployment. |
| **7.1–7.3** | **Full v7 blueprint & 100% strict TypeScript CLI + test suite**: 6 declarative `cadenz-facilitate` templates, `cadenz-customize` (45th skill), fresh-context Ralph loop runner (`cadenz run <story>`), `stop-verify` & `subagent-stop` hooks, Dumb Zone FIC mode in `context-monitor`, `context: fork` on `review`/`retro`/`qa`, `cadenz-context` v7 governance, Linux `flock(2)` hardening in `sync-log.sh`, and 100% strict TypeScript migration across all `src/core/*.ts` CLI modules and all 93 `tests/**/*.ts` suites. |

**Theme**: the 4.7 → 5.5 arc moved enforcement from prose instructions (that the LLM can rationalize away) to structural code (hooks, oracles, MCP-typed ops, file-per-gate checklists). v6.0.0 extends the same logic to skill structure itself: small files Claude can fully load > monoliths it has to skim. Validates Anthropic's [code-execution-with-MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) (progressive disclosure of typed tools) and [building a C compiler](https://www.anthropic.com/engineering/building-c-compiler) (decomposition for the model, not the human).

---

