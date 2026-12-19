# Skills classification — hard-dep vs soft-dep

This matrix classifies every shipped `cadenz` / Cadenz skill by its dependence on `.cadenz/config.yaml` keys and `docs/cadenz/state.yaml` machinery. The distinction tells the agent (and the human reader) which skills run anywhere vs which need pipeline state to be initialized first.

**v7.5.0+:** every skill is a directory (`cadenz-X/SKILL.md` ± `workflow.md` ± `steps/`). The total catalog is **45 skills**, cleanly partitioned in `.cadenz/retired.toml` into **20 canonical skills** (auto-routed by the model) and **25 superseded compatibility aliases** (marked `disable-model-invocation: true`, prunable via `cadenz --update --prune-retired` or `cadenz --canonical-only`). Run `cadenz skills` to inspect the live mapping. Since v6.6.0, skill bodies sharing boilerplate are generated from `.tmpl` sources via `scripts/gen-skill-docs.ts`.

> Inspired by [Matt Pocock's ADR 0001](https://github.com/mattpocock/skills/blob/main/docs/adr/0001-explicit-setup-pointer-only-for-hard-dependencies.md): hard-deps carry an explicit setup pointer; soft-deps stay token-light and reference config in vague prose only.

## Criteria

A skill is **hard-dep** if at least one of:

1. **Ticket-aware** — its documented behaviour changes when `ticket_system` is configured (fetch / sync / comment / close). The skill keeps working with `ticket_system: none` (internal-markdown mode), but the integration path is one of its first-class outputs.
2. **Sprint-state-bound** — it requires `state.yaml.sprint` populated by an upstream phase (typically `cadenz-epics` → `cadenz-sprint`) and operates inside git worktrees, or coordinates across them.

A skill is **soft-dep** if it works on any project with default config and no upstream Cadenz phase output. It may reference config in prose but degrades gracefully without setup.

## Matrix

### Hard-dep — ticket-aware (6)

| Skill | Why |
|-------|-----|
| `cadenz-from-ticket` | Cannot run without `ticket_system != 'none'`. Pickup is the whole point. |
| `cadenz-epics` | Writes tickets to the configured tracker when not `none`. Still emits the internal markdown plan otherwise. |
| `cadenz-story` | Fetches the ticket as the source of truth before drafting; syncs refined ACs back via comment. |
| `cadenz-ship` | Opens the umbrella PR via `git_provider` and closes the matching tickets via `ticket_system`. |
| `cadenz-receive-review` | Reads PR / ticket review comments to derive the fix-with-test queue. |
| `cadenz-quick` | Labels the hotfix on the ticket tracker so the team sees the bypass. |

### Hard-dep — sprint-state (2)

| Skill | Why |
|-------|-----|
| `cadenz-sprint` | Reads `sprint.stories` from `state.yaml`, dispatches each into a `git worktree`. Without an epics phase output, there's nothing to dispatch. |
| `cadenz-lead` | Coordinates across the worktrees produced by `cadenz-sprint`. Standalone invocation has no worktrees to lead. |

### Soft-dep (37)

| Skill | Notes |
|-------|-------|
| `cadenz-analyze` | Brief from scratch — runs greenfield or alongside `cadenz-context`. |
| `cadenz-brainstorm` | Horizontal — invokable at any phase, no upstream needed. |
| `cadenz-prfaq` | Optional upstream of `cadenz-analyze`; runs anywhere. |
| `cadenz-grill` | Pocock-style alignment grilling. Reads `config.yaml` (`user_name`, `communication_language`, `document_output_language`); HALTs if missing but no ticket/sprint dependency. Writes `grill-summary.md`. |
| `cadenz-context` | Brownfield analysis — produces context, doesn't consume Cadenz state. |
| `cadenz-prd` | Requires a brief but HALTs gracefully with a clear message. |
| `cadenz-arch` | Requires a PRD but HALTs gracefully. |
| `cadenz-arch-audit` | Audit skill — produces a deepening-candidate report at `{{OUTPUT_DIR}}/architecture-audit.md` and HALTs; never mutates code. Read-only on artefacts. |
| `cadenz-design-twice` | Dual design exploration — generates two competing designs before committing. Reads `prd.md` / `architecture.md`; writes `design-alternatives.md`. No config or state dependency. |
| `cadenz-ux` | Requires a PRD but HALTs gracefully. |
| `cadenz-pre-mortem` | Structured pre-mortem before implementation. Reads `prd.md`, `architecture.md`, `epics.md` from output dir. Writes `pre-mortem.md`. No config.yaml or state.yaml dependency. |
| `cadenz-dev` | Reads a story file but doesn't itself need ticket sync. |
| `cadenz-debug` | Diagnostic loop — runs anywhere. |
| `cadenz-qa` | Generates tests for a story; reads the story file, no config needed. |
| `cadenz-review` | Adversarial code review — runs on any code. |
| `cadenz-retro` | Reads epic state but presents what's there even if partial. |
| `cadenz-course` | Mid-sprint pivot — best when sprint exists, but writes to corrections log either way. |
| `cadenz-triage` | Issue triage state machine. Reads `state.yaml` (`pipeline.current_phase`) and `epics.md` for scope check, but handles missing files gracefully ("scope unknown — ask user"). Writes `triage-decision.md` and `.out-of-scope/` records. |
| `cadenz-status` | Reads `state.yaml` — shows what's there, no requirement on contents. |
| `cadenz-checkpoint` | Human-in-the-loop review — runs anywhere. |
| `cadenz-claude` | Syncs CLAUDE.md — only needs `project_name` / `user_name`. |
| `cadenz-elicit` | Deep critique toolkit — horizontal, runs on any artefact. |
| `cadenz-iterate` | Post-ship router — classifies a delta and recommends the right downstream skill. Read-only; HALTs and redirects to `cadenz-course` if a worktree is in-flight. |
| `cadenz-write-skill` | Meta-skill for writing Cadenz-style skills. Reads `config.yaml` (`user_name`, `communication_language`, `document_output_language`, `ticket_system`, `git_provider`) but only for context — no ticket I/O, no state mutation. HALTs if config missing. |
| `cadenz-zoom-out` | Horizontal re-orientation. Reads `state.yaml` and `lessons.md` if present but treats missing artefacts as signal, not error. Produces no artefact — only a 4-bullet re-orientation message. |
| `cadenz-glossary` | Project-wide domain dictionary maintenance. Reads upstream artefacts (PRD, architecture, stories) and writes `{{OUTPUT_DIR}}/glossary.md`. Pocock-style CONTEXT.md analog. No config or state.yaml dependency beyond `user_name` / language settings. |
| `cadenz-purge` | Doc hygiene + `INDEX.md` regeneration (6.2.0+). Scans `{{OUTPUT_DIR}}/` for stale/orphaned artefacts; no ticket or sprint dependency. |
| `cadenz-discuss-epic` | SPIDR-led per-epic decision lock between Epics and Story (6.9.0+). Writes `epic-{N}-decisions.md`; runs even without ticket sync. |
| `cadenz-facilitate` | Adaptive coaching engine (v7.0+). Turns rough goals into structured deliverables using document-as-state `<!-- open -->` gates via `cadenz-rt.mjs progress`. |
| `cadenz-build` | Unified end-to-end single-story/feature loop (v7.0+): plan → implement → review → verify with fresh evidence. |
| `cadenz-build-auto` | Headless/unattended variant of `cadenz-build` (v7.0+) designed for orchestrators and CI pipelines. |
| `cadenz-orchestrate` | Multi-story DAG coordinator (v7.0+) using `cadenz-rt.mjs state` JSONL event logs to dispatch independent stories in parallel without state conflicts. |
| `cadenz-recon` | Evidence-backed codebase/technical recon (v7.0+) with `path:line (symbol) @ sha` citations verified by `cadenz-rt.mjs recon-citations`. |
| `cadenz-forge` | Multi-persona adversarial idea pressure-tester (v7.0+) that hardens or kills half-formed concepts before planning. |
| `cadenz-ingest` | Cited note synthesizer (v7.0+) that converts transcripts, threads, and voice memos into structured actionable notes. |
| `cadenz-walkthrough` | Guided human review (v7.0+) of commits, PRs, files, or directories with risk-first ordering. |
| `cadenz-customize` | 5-layer `.cadenz/custom/*.toml` override manager & AAIF v7 custom skill scaffolder (`--new-skill`, v7.1+). |

## Reading hard-dep setup pointers

Each hard-dep skill carries an explicit `> Setup pointer:` line right after its Iron Law block. The pointer names the config key (or upstream phase) the skill expects, and the command to run if the project isn't initialized. This costs ~1 line per hard-dep and is worth it: the agent gets an explicit signal instead of guessing why a skill behaves oddly.

Soft-deps stay token-light by design — no setup pointer, no preamble. Their bodies still reference config in prose where relevant.

## BMAD micro-file split (v6.0.0+)

Orthogonal to the hard/soft classification: every skill ships in directory form. Three layouts exist:

| Layout | Skills | When |
|---|---|---|
| `SKILL.md` only | 25 small skills (`cadenz-checkpoint`, `cadenz-status`, `cadenz-quick`, `cadenz-claude`, `cadenz-context`, `cadenz-course`, `cadenz-elicit`, `cadenz-qa`, `cadenz-write-skill`, `cadenz-grill`, `cadenz-triage`, `cadenz-pre-mortem`, `cadenz-design-twice`, `cadenz-zoom-out`, `cadenz-glossary`, `cadenz-purge`, `cadenz-discuss-epic`, `cadenz-facilitate`, `cadenz-build`, `cadenz-build-auto`, `cadenz-orchestrate`, `cadenz-recon`, `cadenz-forge`, `cadenz-ingest`, `cadenz-walkthrough`) | Skill body fits in one file (<250 lines) — no split needed. |
| `SKILL.md` + `workflow.md` | 9 medium skills (`cadenz-arch-audit`, `cadenz-from-ticket`, `cadenz-sprint`, `cadenz-retro`, `cadenz-ship`, `cadenz-prfaq`, `cadenz-receive-review`, `cadenz-lead`, `cadenz-iterate`) | Skill has structured phases but no per-step micro-files. |
| `SKILL.md` + `workflow.md` + `steps/step-NN-*.md` | 10 phase skills — `cadenz-story` (8 steps), `cadenz-dev` (8), `cadenz-review` (5 since 6.2.0 slim redesign), `cadenz-epics` (9), `cadenz-arch` (10), `cadenz-ux` (7), `cadenz-prd` (6), `cadenz-debug` (9), `cadenz-brainstorm` (7), `cadenz-analyze` (6) | Long workflows that benefit from progressive disclosure — Claude only loads the slice relevant to the current step. |

Total: 26 + 9 + 10 = **45 skills** (6 ticket hard-dep + 2 sprint hard-dep + 37 soft-dep). The phase-skill `cadenz-review` was 12 steps in 6.1.x; the slim redesign in 6.2.0 brought it down to 5 steps (Spec / Code / Edge auditors merged the 11-persona Stage 1 / 1.5 / 2 split). Layout choice is purely about file size, not capability — a `SKILL.md`-only skill is no less capable than a fully-decomposed one.
