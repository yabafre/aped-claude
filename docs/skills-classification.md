# Skills classification — hard-dep vs soft-dep

This matrix classifies every shipped `cadenz` / APED skill by its dependence on `.aped/config.yaml` keys and `docs/aped/state.yaml` machinery. The distinction tells the agent (and the human reader) which skills run anywhere vs which need pipeline state to be initialized first.

**v7.1.0+:** every skill is a directory (`aped-X/SKILL.md` ± `workflow.md` ± `steps/`). The count is **45 skills** (36 in v6.9.0 + 9 v7 skills: `aped-facilitate`, `aped-customize`, `aped-build`, `aped-build-auto`, `aped-orchestrate`, `aped-recon`, `aped-forge`, `aped-ingest`, `aped-walkthrough`). The hard-dep "setup pointer" line lives in each skill's `SKILL.md`. Since v6.6.0, skill bodies that share boilerplate are generated from `.tmpl` sources via `scripts/gen-skill-docs.mjs`.

> Inspired by [Matt Pocock's ADR 0001](https://github.com/mattpocock/skills/blob/main/docs/adr/0001-explicit-setup-pointer-only-for-hard-dependencies.md): hard-deps carry an explicit setup pointer; soft-deps stay token-light and reference config in vague prose only.

## Criteria

A skill is **hard-dep** if at least one of:

1. **Ticket-aware** — its documented behaviour changes when `ticket_system` is configured (fetch / sync / comment / close). The skill keeps working with `ticket_system: none` (internal-markdown mode), but the integration path is one of its first-class outputs.
2. **Sprint-state-bound** — it requires `state.yaml.sprint` populated by an upstream phase (typically `aped-epics` → `aped-sprint`) and operates inside git worktrees, or coordinates across them.

A skill is **soft-dep** if it works on any project with default config and no upstream APED phase output. It may reference config in prose but degrades gracefully without setup.

## Matrix

### Hard-dep — ticket-aware (6)

| Skill | Why |
|-------|-----|
| `aped-from-ticket` | Cannot run without `ticket_system != 'none'`. Pickup is the whole point. |
| `aped-epics` | Writes tickets to the configured tracker when not `none`. Still emits the internal markdown plan otherwise. |
| `aped-story` | Fetches the ticket as the source of truth before drafting; syncs refined ACs back via comment. |
| `aped-ship` | Opens the umbrella PR via `git_provider` and closes the matching tickets via `ticket_system`. |
| `aped-receive-review` | Reads PR / ticket review comments to derive the fix-with-test queue. |
| `aped-quick` | Labels the hotfix on the ticket tracker so the team sees the bypass. |

### Hard-dep — sprint-state (2)

| Skill | Why |
|-------|-----|
| `aped-sprint` | Reads `sprint.stories` from `state.yaml`, dispatches each into a `git worktree`. Without an epics phase output, there's nothing to dispatch. |
| `aped-lead` | Coordinates across the worktrees produced by `aped-sprint`. Standalone invocation has no worktrees to lead. |

### Soft-dep (37)

| Skill | Notes |
|-------|-------|
| `aped-analyze` | Brief from scratch — runs greenfield or alongside `aped-context`. |
| `aped-brainstorm` | Horizontal — invokable at any phase, no upstream needed. |
| `aped-prfaq` | Optional upstream of `aped-analyze`; runs anywhere. |
| `aped-grill` | Pocock-style alignment grilling. Reads `config.yaml` (`user_name`, `communication_language`, `document_output_language`); HALTs if missing but no ticket/sprint dependency. Writes `grill-summary.md`. |
| `aped-context` | Brownfield analysis — produces context, doesn't consume APED state. |
| `aped-prd` | Requires a brief but HALTs gracefully with a clear message. |
| `aped-arch` | Requires a PRD but HALTs gracefully. |
| `aped-arch-audit` | Audit skill — produces a deepening-candidate report at `{{OUTPUT_DIR}}/architecture-audit.md` and HALTs; never mutates code. Read-only on artefacts. |
| `aped-design-twice` | Dual design exploration — generates two competing designs before committing. Reads `prd.md` / `architecture.md`; writes `design-alternatives.md`. No config or state dependency. |
| `aped-ux` | Requires a PRD but HALTs gracefully. |
| `aped-pre-mortem` | Structured pre-mortem before implementation. Reads `prd.md`, `architecture.md`, `epics.md` from output dir. Writes `pre-mortem.md`. No config.yaml or state.yaml dependency. |
| `aped-dev` | Reads a story file but doesn't itself need ticket sync. |
| `aped-debug` | Diagnostic loop — runs anywhere. |
| `aped-qa` | Generates tests for a story; reads the story file, no config needed. |
| `aped-review` | Adversarial code review — runs on any code. |
| `aped-retro` | Reads epic state but presents what's there even if partial. |
| `aped-course` | Mid-sprint pivot — best when sprint exists, but writes to corrections log either way. |
| `aped-triage` | Issue triage state machine. Reads `state.yaml` (`pipeline.current_phase`) and `epics.md` for scope check, but handles missing files gracefully ("scope unknown — ask user"). Writes `triage-decision.md` and `.out-of-scope/` records. |
| `aped-status` | Reads `state.yaml` — shows what's there, no requirement on contents. |
| `aped-checkpoint` | Human-in-the-loop review — runs anywhere. |
| `aped-claude` | Syncs CLAUDE.md — only needs `project_name` / `user_name`. |
| `aped-elicit` | Deep critique toolkit — horizontal, runs on any artefact. |
| `aped-iterate` | Post-ship router — classifies a delta and recommends the right downstream skill. Read-only; HALTs and redirects to `aped-course` if a worktree is in-flight. |
| `aped-write-skill` | Meta-skill for writing APED-style skills. Reads `config.yaml` (`user_name`, `communication_language`, `document_output_language`, `ticket_system`, `git_provider`) but only for context — no ticket I/O, no state mutation. HALTs if config missing. |
| `aped-zoom-out` | Horizontal re-orientation. Reads `state.yaml` and `lessons.md` if present but treats missing artefacts as signal, not error. Produces no artefact — only a 4-bullet re-orientation message. |
| `aped-glossary` | Project-wide domain dictionary maintenance. Reads upstream artefacts (PRD, architecture, stories) and writes `{{OUTPUT_DIR}}/glossary.md`. Pocock-style CONTEXT.md analog. No config or state.yaml dependency beyond `user_name` / language settings. |
| `aped-purge` | Doc hygiene + `INDEX.md` regeneration (6.2.0+). Scans `{{OUTPUT_DIR}}/` for stale/orphaned artefacts; no ticket or sprint dependency. |
| `aped-discuss-epic` | SPIDR-led per-epic decision lock between Epics and Story (6.9.0+). Writes `epic-{N}-decisions.md`; runs even without ticket sync. |
| `aped-facilitate` | Adaptive coaching engine (v7.0+). Turns rough goals into structured deliverables using document-as-state `<!-- open -->` gates via `aped-rt.mjs progress`. |
| `aped-build` | Unified end-to-end single-story/feature loop (v7.0+): plan → implement → review → verify with fresh evidence. |
| `aped-build-auto` | Headless/unattended variant of `aped-build` (v7.0+) designed for orchestrators and CI pipelines. |
| `aped-orchestrate` | Multi-story DAG coordinator (v7.0+) using `aped-rt.mjs state` JSONL event logs to dispatch independent stories in parallel without state conflicts. |
| `aped-recon` | Evidence-backed codebase/technical recon (v7.0+) with `path:line (symbol) @ sha` citations verified by `aped-rt.mjs recon-citations`. |
| `aped-forge` | Multi-persona adversarial idea pressure-tester (v7.0+) that hardens or kills half-formed concepts before planning. |
| `aped-ingest` | Cited note synthesizer (v7.0+) that converts transcripts, threads, and voice memos into structured actionable notes. |
| `aped-walkthrough` | Guided human review (v7.0+) of commits, PRs, files, or directories with risk-first ordering. |
| `aped-customize` | 5-layer `.aped/custom/*.toml` override manager & AAIF v7 custom skill scaffolder (`--new-skill`, v7.1+). |

## Reading hard-dep setup pointers

Each hard-dep skill carries an explicit `> Setup pointer:` line right after its Iron Law block. The pointer names the config key (or upstream phase) the skill expects, and the command to run if the project isn't initialized. This costs ~1 line per hard-dep and is worth it: the agent gets an explicit signal instead of guessing why a skill behaves oddly.

Soft-deps stay token-light by design — no setup pointer, no preamble. Their bodies still reference config in prose where relevant.

## BMAD micro-file split (v6.0.0+)

Orthogonal to the hard/soft classification: every skill ships in directory form. Three layouts exist:

| Layout | Skills | When |
|---|---|---|
| `SKILL.md` only | 25 small skills (`aped-checkpoint`, `aped-status`, `aped-quick`, `aped-claude`, `aped-context`, `aped-course`, `aped-elicit`, `aped-qa`, `aped-write-skill`, `aped-grill`, `aped-triage`, `aped-pre-mortem`, `aped-design-twice`, `aped-zoom-out`, `aped-glossary`, `aped-purge`, `aped-discuss-epic`, `aped-facilitate`, `aped-build`, `aped-build-auto`, `aped-orchestrate`, `aped-recon`, `aped-forge`, `aped-ingest`, `aped-walkthrough`) | Skill body fits in one file (<250 lines) — no split needed. |
| `SKILL.md` + `workflow.md` | 9 medium skills (`aped-arch-audit`, `aped-from-ticket`, `aped-sprint`, `aped-retro`, `aped-ship`, `aped-prfaq`, `aped-receive-review`, `aped-lead`, `aped-iterate`) | Skill has structured phases but no per-step micro-files. |
| `SKILL.md` + `workflow.md` + `steps/step-NN-*.md` | 10 phase skills — `aped-story` (8 steps), `aped-dev` (8), `aped-review` (5 since 6.2.0 slim redesign), `aped-epics` (9), `aped-arch` (10), `aped-ux` (7), `aped-prd` (6), `aped-debug` (9), `aped-brainstorm` (7), `aped-analyze` (6) | Long workflows that benefit from progressive disclosure — Claude only loads the slice relevant to the current step. |

Total: 26 + 9 + 10 = **45 skills** (6 ticket hard-dep + 2 sprint hard-dep + 37 soft-dep). The phase-skill `aped-review` was 12 steps in 6.1.x; the slim redesign in 6.2.0 brought it down to 5 steps (Spec / Code / Edge auditors merged the 11-persona Stage 1 / 1.5 / 2 split). Layout choice is purely about file size, not capability — a `SKILL.md`-only skill is no less capable than a fully-decomposed one.
