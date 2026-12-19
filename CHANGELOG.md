# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [7.6.2] - 2026-12-19

### Added

- **Deterministic APED → Cadenz migrator (`cadenz migrate`, `cadenz-rt migrate-aped`).** Word-boundary-safe renamer (`aped`/`Aped`/`APED`/`.aped`/`aped-`/`APED_`) with zero false positives on words like `escaped`/`shaped`/`taped`/`scraped`, excluding `sync-logs/` and `ux-preview/`. Supports dry-run by default and `--apply --clean-state --migrate-jsonl` for single-shot project migration.
- **Lossless Markdown document sharder (`cadenz shard`, `cadenz-rt shard-pro`).** Splits long specs at level-2 headings (code-fence aware) into ordered shards + `index.md` with byte-exact round-trip verification (`verify`).
- **Legacy `state.yaml` out-of-schema cleaner (`cleanLegacyStateYaml`, `cadenz state --migrate --clean-state`).** Strips legacy `reviewed_at` and `source` fields from both block-style and inline `{ ... }` story mappings before migration so `validate-state.sh` passes cleanly.
- **Simplified, clearer `README.md` & refreshed docs.** Rewrote `README.md` (~160 lines, scannable quickstart, 20 canonical skills table, CLI reference, JSONL layout) and updated `MIGRATING.md`, `docs/cadenz-quickstart.md`, `docs/cadenz-workflow.md`, `docs/skills-classification.md`, and `cadenz-purge`.

### Fixed

- **Inline YAML flow-mapping parsing in `cadenz state --migrate` (`migrateYamlToJsonl`).** Fixed the parser so inline `{ status: done, ... }` mappings, multi-line flow maps, quoted story keys (`"11-7-sync"`), scalar status shorthands, block `depends_on` lists, and legacy status aliases (`ready`, `in_progress`, `review-done`) all migrate cleanly into `docs/cadenz/events/*.jsonl`.

## [7.6.1] - 2026-12-19

### Changed

- **Canonical skill ALL-CAPS booster dehobbling (-96.4%).** Replaced 107 redundant ALL-CAPS imperative boosters (`MANDATORY EXECUTION RULES`, `NEVER`, `ALWAYS`, `MUST`) across the 20 canonical skills with calm prose explaining intent, leaving <= 4 remaining non-language-directive occurrences across the entire canonical catalog (locked by a Vitest regression guard).
- **Real MCP ticket server providers & offline JSONL backend (`src/templates/mcp/cadenz-ticket-server.ts`).** Replaced the legacy `Coming in v4.18.0` stubs for `linear`, `jira`, and `gitlab` with real adapters (Linear GraphQL API, Jira REST API v3, GitLab `glab` CLI) plus a zero-credential offline `local` provider backed by `docs/cadenz/events/_tickets.jsonl`.
- **Upstream continuity & dreaming hooks in canonical skills.** Wired `cadenz-rt ticket-tree continuity` into `cadenz-build` and `cadenz-rt dream` into `cadenz-retro`; updated `doctor.ts` `yq` hint to clarify `yq` is legacy-only under JSONL state; updated `session-start.sh` missing-block hint from retired `cadenz-claude` to canonical `cadenz-customize`.

## [7.6.0] - 2026-12-19

### Added

- **Composable 2-Wave Review Lens Pipeline (`cadenz-rt lens-plan`, `cadenz-rt review-rules`).** Added `src/runtime/lens-pipeline.ts` supporting `[[workflow.lenses]]` TOML configs with `after:` DAG topological wave scheduling, cycle detection, conditional `when: "ui-files" | "security-files"` triggers, and base-branch immutable `REVIEW.md` loading (`git show <base>:REVIEW.md`) with PR tampering detection.
- **Fractal JSONL Ticket Tree & Upstream Plan Continuity (`cadenz-rt ticket-tree`).** Added `src/runtime/ticket-tree.ts` (`Program → Initiative → Epic → Story | Spike | Bug` on append-only `events/_tickets.jsonl`) with dependency-gated `readyLeaves`, orphan detection, and `extractUpstreamContinuity()` (`Code Map`, `Design Notes`, `Plan Change Log`).
- **Native Semantic Prompt/Agent Hooks & OS Sandbox Setup (`cadenz semantic-review-hook`, `cadenz sandbox-setup`).** Added native Claude Code `type: "prompt"` and `type: "agent"` semantic hooks plus Anthropic-recommended OS Sandbox (`sandbox.enabled`, `autoAllowBashIfSandboxed`) and hard `permissions.deny` rules in `src/templates/optional-features.ts`, with full `mergeSettings` deduplication and `--uninstall` support.
- **Trigger Precision Evals, A/B CLI & Instruction Ledger (`cadenz eval --triggers`, `cadenz eval --ab`, `cadenz audit-harness --ledger`).** Added `evaluateSkillTriggers()` (≥ 90% precision check across all 20 canonical skills), CLI wiring for `eval --ab <baseline.json> <candidate.json>`, and `buildInstructionLedger()` (`retain | rewrite | relocate | automate | delete` + dead backticked path detection in `CLAUDE.md`/`AGENTS.md`).
- **High-ROI QA Verification Modes.** Updated `cadenz-qa`, `cadenz-review`, and `cadenz-customize` templates with E2E Feature Map, Property-Based, and Differential testing modes, 2-wave `after:` review pipeline guidance, and `@AGENTS.md` Instruction Ledger hygiene.

### Fixed

- Fixed `mergeSettings` hook deduplication for `type: "prompt"` / `type: "agent"` hooks (which use `prompt` instead of `command`), added `permissions.deny` and `sandbox` merge support, and fixed remaining `"an Cadenz"` phrasing typos.

## [7.5.0] - 2026-12-19

### Added

- **Non-regressive v7.5 skill simplification (`retired.toml` + 20 canonical skills / 25 compatibility aliases).** Introduced `src/templates/skills/retired.toml` (scaffolded to `.cadenz/retired.toml`) cleanly partitioning all 45 skills into 20 canonical AI-native SDLC skills and 25 superseded compatibility aliases with `since = "7.5.0"` and `remove_in = "8.0.0"`, plus legacy pre-7.3 `aped-*` cleanup entries.
- **Automatic model-routing deduplication without regressions.** All 25 superseded compatibility skills now declare `disable-model-invocation: true`, `superseded-by: <canonical>`, and a compatibility banner — cutting the model's auto-routing catalog from 45 to 20 canonical skills immediately while keeping explicit `/cadenz-<alias>` invocations working throughout v7.x.
- **Canonical-only installs, safe custom-override migration & pruning (`--canonical-only`, `--prune-retired`, `cadenz skills`).** Added `src/core/retired-skills.ts`, `skills.mode: compat | canonical` in `config.yaml`, `cadenz --canonical-only`, `cadenz --update --prune-retired`, and `cadenz skills [--canonical | --retired | --prune-retired | --dry-run | --json]`. Upgrading or pruning automatically migrates `.cadenz/custom/<old>/` and `.cadenz/custom/<old>.toml` overrides to the canonical skill name (skipping conflicts without data loss) before removing retired directories and symlinks.
- **Doctor & Unhobble audit lifecycle checks.** `cadenz doctor` (`retired-skills`) and `cadenz audit-harness --unhobble` (`harness-substrate:auto-routable-retired-skills`) now detect any superseded skill accidentally left auto-routable or custom overrides still parked under a retired skill name.

## [7.4.0] - 2026-12-19

### Added

- **100% pure TypeScript repository (`allowJs: false`, zero `.js`/`.mjs` source files).** Migrated all 16 template builders (`src/templates/*.ts`, `src/templates/providers/*.ts`), 16 hook scripts (`src/templates/hooks/*.ts`), 2 template scripts (`statusline.ts`, `merge-findings.ts`), 3 MCP modules (`src/templates/mcp/*.ts`), CLI entrypoint (`src/bin/cadenz.ts`), and repo build/smoke scripts (`scripts/gen-skill-docs.ts`, `scripts/smoke-pack.ts`) to strict TypeScript compiled via `tsup` into `dist/`. Removed all 7 legacy `src/*.js` re-export shims and `bin/cadenz.js`.
- **Unified conflict-free JSONL state (`docs/cadenz/events/*.jsonl`) & zero-`yq` migration.** Added `_pipeline.jsonl` pipeline event tracking (`appendPipelineEvent`, `phase`, `correction`), `migrateYamlToJsonl()` (`cadenz state --migrate`), and `renderStateMarkdown()` (`cadenz state [--write]` directly from JSONL without `yq`/`bash`). Fresh scaffolds initialize `state.backend: "jsonl"` and `events/_pipeline.jsonl`.
- **Unhobble Prompt & Harness Audit (`cadenz audit-harness [--unhobble]`, `cadenz-rt unhobble-audit`).** Scans `CLAUDE.md`, `AGENTS.md`, `.claude/rules/`, `.claude/agents/`, and `.claude/settings.local.json` for ALL-CAPS booster density, reasoning scaffolds, verification rituals, static directory dumps, `CLAUDE.md`/`AGENTS.md` duplication, PostToolUse hook storms, missing deny rules, legacy YAML state, and orphan duplicate files, plus classifies prose rules into `deny-rule` / `hook` / `ci-check` / `prose-judgment`.
- **Risk-Based PR Approvals (`cadenz approvals`, `.claude/approvals.yml`).** Evaluates Tier `0 / 1 / 2` human approval policies strictly from the immutable base branch (`git show <base>:.claude/approvals.yml`), starting in `mode: observe` before switching to `mode: enforce`, with diff-shape hashing and policy-tampering escalation.
- **Anti-Gaming Diff Verifier (`cadenz verify-diff`).** Audits git diffs for skipped/focused tests, flaky sleeps, net assertion removals, swallowed exits, and `REVIEW.md`/`.claude/approvals.yml` tampering.
- **4-Tier Offline Memory Consolidation (`cadenz dream`).** Reconciles `events/*.jsonl`, `harness-issues.jsonl`, `metrics.jsonl`, `lessons.md`, and `deferred-work.md` to surface `>= 2`-story `REVIEW.md` rule candidates (for 3-pass disproval), stale path references for pruning, and run bottleneck summaries.
- **7th native subagent (`cadenz-verifier-voter.md`) + A/B Skill Evals + Unattended Telemetry.** Added post-hunt verifier-voter lens (`Important` / `Nit` / `Pre-existing` + `## Review Triage Log`), `compareAbEvalRuns()` (`KEEP` / `SIMPLIFY` / `REMOVE`) and `computeReviewRecallByStage()` in `eval-runner.ts`, `cadenz-rt report-issue`, `events/metrics.jsonl`, and headless `--permission-mode` / `--effort` / `--model` / `--max-turns` flags in `loop-runner.ts`.

### Fixed

- Removed 211 untracked `" 2."` duplicate files that could leak into scaffolds and npm tarballs.
- Fixed `allowed-paths-scope` hook crash (`import { minimatch } from 'node:path'`), `post-task-completed` `run-tests.sh` path, `stop-verify` running tests on clean Q&A turns, `context-monitor` 1M window detection for Opus/Sonnet/Fable 5, `commit-gate` 3-mode (`off | observe | enforce`) + 2-strike deadlock escape hatch, `cadenz-customize` optional `--skill` & duplicate trigger, `cadenz-forge` `.out-of-scope/` path, and `cadenz-claude` stale `state.yaml` / story-only contradictions.

## [7.3.2] - 2026-12-19

### Changed

- **Complete `cadenz` naming unification across all skills, runtime, CLI, hooks, MCP, env vars, and docs.** Renamed all 45 skills (`cadenz-*`), reference bundle (`cadenz-skills`), 6 native subagents (`.claude/agents/cadenz-*.md`), bundled runtime (`src/runtime/cadenz-rt.ts` → `dist/runtime/cadenz-rt.mjs`), default engine/output directories (`.cadenz/`, `docs/cadenz/`), config keys (`cadenz_version`, `cadenz_path`, `cadenz.enabled`), HTML markers (`<!-- CADENZ:START -->` / `<!-- CADENZ:END -->`), environment variables (`CADENZ_*`), MCP servers (`cadenz-state-server.mjs`, `cadenz-ticket-server.mjs`, tools `cadenz_state.*` / `cadenz_ticket.*` / `cadenz_context.*` / `cadenz_validate.*`), scripts (`cadenz-review/`), documentation (`docs/cadenz-*.md`), and all 93 TypeScript test suites.

### Removed

- **Legacy CLI binary aliases.** Removed `bin/aped-method.js` and `bin/create-aped.js`; `cadenz` (`bin/cadenz.js`) is now the sole CLI entrypoint.

## [7.3.1] - 2026-12-19

### Changed

- **Full `v7.3` documentation & Linguist alignment.** Updated `README.md`, `SECURITY.md`, `MIGRATING.md`, `docs/aped-phases.md`, `docs/aped-workflow.md`, `docs/aped-quickstart.md`, `docs/GLOSSARY.md`, and `docs/TROUBLESHOOTING.md` to reflect all 45 skills (`aped-customize`), 12 `aped-rt.mjs` engines (`run`), `stop-verify` & `subagent-stop` hooks, Dumb Zone FIC mode, 100% strict TypeScript CLI & 93-suite test architecture, and removed the obsolete `allowed-paths-scope` CLI entry. Refined `.gitattributes` with `linguist-detectable=false` on `src/templates/**` and `linguist-detectable=true` on `tests/**/*.ts`.

## [7.3.0] - 2026-12-19

### Changed

- **100% strict TypeScript CLI & test suite (`src/core/{index,subcommands}.ts` + `tests/*.ts`).** Completed the strict TypeScript migration of `src/index.js` and `src/subcommands.js` into `src/core/` (compiled via `tsup` to `dist/core/*.js` with 1-line ESM re-export shims), migrated all 89 Vitest test files from `tests/*.js` to `tests/*.ts`, added `.gitattributes` so GitHub Linguist excludes scaffolded template payloads (`src/templates/**`), and fixed the README license badge.

### Fixed

- **CLI boolean flags `--copy` and `--write` in `parseArgs`.** Wired `--copy` and `--write` boolean flag parsing in `src/core/index.ts` alongside their `VALID_ARG_KEYS` entries.

## [7.2.0] - 2026-12-19

### Changed

- **Strict TypeScript migration of core CLI modules (`src/core/*.ts` → `dist/core/*.js`).** Migrated `bash-safety`, `symlink-manager`, `codex-manager`, `doctor`, and `disable` to strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) compiled via `tsup` to `dist/core/*.js`, with 1-line ESM re-export shims in `src/*.js` preserving 100% backwards compatibility for all internal imports and tests.

## [7.1.0] - 2026-12-19

### Added

- **Declarative `aped-facilitate` templates (`.aped/templates/facilitate/{intent,prd,arch,adr,security,spec}.md`).** Six document-as-state templates with `not_for`, `forbid_id_prefixes`, and `<!-- open -->` markers tracked deterministically by `aped-rt.mjs progress`.
- **Fresh-context autonomous loop runner (`src/runtime/loop-runner.ts` → `cadenz run <story>` / `aped-rt.mjs run`).** Drives bounded headless iterations via `claude -p` or `codex exec` with `--dry-run`, `--verify`, 3-strike identical-failure circuit breaker, and JSONL event logging.
- **2026 Lifecycle hooks completed:** `cadenz stop-verify [--uninstall]` (`Stop` exit-code-2 verification loop with `stop_hook_active` guard) and `cadenz subagent-stop [--uninstall]` (`SubagentStop` evidence-contract advisory for review/audit subagents).
- **`aped-customize` skill (45th skill)** for managing 5-layer `.aped/custom/*.toml` overrides and scaffolding custom project skills (`--new-skill`).
- **Dumb Zone FIC mode in `context-monitor.js`** (`APED_DUMB_ZONE_MODE=1` raises thresholds to 55% remaining / 40% remaining; explicit `APED_CONTEXT_*_THRESHOLD` overrides supported).
- **`context: fork` extended** to `aped-review`, `aped-retro`, and `aped-qa` alongside `aped-recon`, `aped-orchestrate`, and `aped-walkthrough`.
- **`aped-context` v7 governance:** added `<= 100`-line Cost-of-Retrieval filter, git SHA provenance stamp, Mechanization Bias (`[MECHANIZED]`), and 4-Grounds Human-Rule Ledger.

## [7.0.3] - 2026-12-19

### Fixed

- **`sync-log.sh` kernel `flock(2)` locking on Linux.** Uses `flock -w` on fd 9 when `flock` is available (all Linux hosts/CI runners), falling back to the hardened POSIX `mkdir` lock on macOS/BSD — eliminating the intermittent parallel-writer CI flake in `tests/sync-log.test.js`.

## [7.0.2] - 2026-12-19

### Changed

- **Full `cadenz` v7 documentation refresh.** Updated `README.md`, `MIGRATING.md`, `src/index.js` CLI `--help` (`--copy` flag + `cadenz` examples), `docs/aped-quickstart.md`, `docs/aped-workflow.md`, `docs/aped-phases.md`, `docs/aped-personas.md`, `docs/skills-classification.md`, `docs/GLOSSARY.md`, `docs/TROUBLESHOOTING.md` (§3 `--copy`, §43–§46 v7 troubleshooting), and `docs/dev/discovery-pattern.md` to align with `cadenz` v7.0+, all 44 skills, 6 native `.claude/agents/`, 4 `.claude/rules/`, `aped-rt.mjs`, 5-layer `.aped/custom/*.toml`, 3 core hooks, and 2026 lifecycle hooks.

## [7.0.1] - 2026-12-19

### Changed

- **Canonical repository & npm metadata updated to `yabafre/cadenz` and `npmjs.com/package/cadenz`.** Updated `package.json` (`repository`, `homepage`, `bugs`), CLI help URL, `SECURITY.md`, `MIGRATING.md`, and `docs/*` links after renaming the GitHub repository from `yabafre/aped-claude` to `yabafre/cadenz`.

## [7.0.0] - 2026-12-19

### Changed

- **Rebrand to `cadenz` v7.0.0 (`npx cadenz` with backward-compatible `aped-method` alias).** Shipped `bin/cadenz.js` alongside `bin/aped-method.js`, updated CLI banner, README dual-theme header, and quickstart references to `7.0.0`.

### Added

- **Concept A (Stepped C) Terminal/Arcade brand identity kit (`assets/brand/`).** Added pixel-grid SVG logo suite (`cadenz-mark.svg`, `cadenz-favicon.svg`, `cadenz-logo-dark.svg`, `cadenz-logo-light.svg`) and raster hero banner (`cadenz-arcade-banner.png`).

## [6.17.0] - 2026-12-19

### Added

- **4 new AI-native SDLC skills:** `/aped-recon` (evidence-backed deep recon with `path:line (symbol) @ sha` citations verified by `aped-rt.mjs`), `/aped-forge` (multi-persona adversarial idea pressure-tester), `/aped-ingest` (cited note synthesis from transcripts, threads, and voice memos), and `/aped-walkthrough` (guided human review of commits, PRs, and files).
- **Upgraded `/aped-retro`** with measure-vs-judge separation (`git-evidence`), acceptance gate, and structured improvement tracking.
- **Deterministic skill eval runner (`aped-method eval`)** (`src/eval-runner.js`) validating routing rubrics, frontmatter, and anti-slop regressions across the skill suite.
- **Initial `cadenz` brand asset kit (`assets/brand/`).**

## [6.16.0] - 2026-12-18

### Added

- **Native `.claude/agents/*.md` & `.claude/rules/*.md` projection.** Scaffolds 5 specialized native Claude Code subagents (`aped-implementer`, `aped-reviewer`, `aped-verifier`, `aped-researcher`, `aped-designer`) and 4 path-scoped `.claude/rules/*.md` modules (`code-quality`, `security`, `testing`, `ui-craft`).
- **`REVIEW.md` declarative review policy** scaffolded at project root with `Always check`, `Style`, and `Skip` sections consumed by `/aped-review` and automated PR reviewers.
- **2026 Claude Code lifecycle hooks (`v7-hooks`).** Added `PostToolUse` (`post-edit-lint.sh`), `PostCompact` (`post-compact-rehydrate.sh`), `Stop` (`stop-verify.sh`), `TaskCompleted` (`task-completed-gate.sh`), and `ConfigChange` (`config-change-audit.sh`) hook emitters.
- **Unified v7 orchestration & build skills:** `/aped-facilitate`, `/aped-build`, `/aped-build-auto`, and `/aped-orchestrate` (multi-story DAG parallel coordinator using `aped-rt.mjs`).
- **Anti-slop UI craft upgrades:** Upgraded `/aped-ux` (taste direction, 9-step visual polish order, `skills.sh` composition) and `/aped-review` (anti-slop UI lens + `ui-lint` integration).

### Fixed

- **`aped-rt.ts` macOS `/var` symlink CLI entrypoint check.** Normalized `process.argv[1]` with `realpathSync` so direct invocation works identically inside `/var/folders/...` temporary directories.

## [6.15.0] - 2026-12-18

### Added

- **Strict TypeScript + Zod + `tsup` runtime engine (`src/runtime/*.ts` → `dist/runtime/aped-rt.mjs`).** Zero-dependency bundled CLI scaffolded at `.aped/scripts/aped-rt.mjs` providing 10 deterministic engines: `state` (Beads-inspired conflict-free per-story `.jsonl` event logs + DAG readiness), `custom-config` (5-layer `.aped/custom/*.toml` overrides with git worktree fallback), `render-skill` (JIT dead-branch elimination + content-addressed snapshots), `progress` (document-as-state `<!-- open -->` gate), `spec-lint` (EARS + ASD-STE100 + placeholders), `ui-lint` (anti-slop CSS/JSX/Tailwind + A11y linter), `merge-findings` (root-cause deduplication with multi-lens provenance), `git-evidence` (measure-vs-judge churn/merge split), `recon-citations` (`path:line (symbol) @ sha` verification + staleness), and `find-polluter` (cross-platform test-polluter bisector).
- **New CLI subcommands:** `aped-method rt <cmd>`, `aped-method audit-harness` (audits `CLAUDE.md`/`AGENTS.md` line budget, permissions hygiene, `safe-bash`, and custom TOML validity), and `aped-method add-design-skills` (`skills.sh` composition bridge for `unslop`, `ui-taste`, `frontend-design`, `web-design-guidelines`, `impeccable`).
- **5-layer customization starter (`.aped/custom/README.md`, `.aped/custom/rules.toml`)**, preserved across `--update` and protected from orphan cleanup alongside `.aped/render/`.
- **Windows / non-symlink `--copy` skill deployment mode** (`copySkills` / `copy-dir`).

### Fixed

- **POSIX lock hardening in `sync-log.sh` and `sync-state.sh`.** Replaced Linux/BSD `stat` fallback hazard, moved stale-lock checks behind first `mkdir` attempt, added owner-verified lock release, and widened default lock timeout for loaded CI environments.

### Security

- **Security-First default guardrails.** Replaced blanket shell wildcards (`Bash(bash:*)`, `Bash(node:*)`, `Bash(python3:*)`) in default `.claude/settings.local.json` with scoped allowlists and promoted `safe-bash.js` (`PreToolUse` on `Bash`) into core guardrails.

## [6.14.2] - 2026-12-18

### Fixed

- **`--update` config preservation (`mergeConfigYaml`).** Updates now preserve all user customizations in `.aped/config.yaml` (`base_branch`, `sprint.*`, `from_ticket.*`, `sync_logs.*`, etc.), bump `aped_version`, and append newly introduced template blocks.
- **`merge-findings.mjs` packaging.** Now scaffolded to `.aped/scripts/aped-review/merge-findings.mjs` and included in `package.json` `files`.
- **Hook `--uninstall` parity.** Wired `--uninstall` for `worktree-scope`, `tdd-red-marker`, `commit-gate`, `context-monitor`, and `prompt-injection` (in addition to `session-start` and `visual-companion`).
- **State schema & lock unification.** Aligned `guardrail.sh`, `state.yaml.schema.v4.json`, `state-schema.mjs`, and `aped-state-server.mjs` (unified phase enum + shared `.state.lock`).
- **Code-editing skill `allowed-paths` & portability.** Fixed `write` paths on `aped-dev`, `aped-debug`, `aped-quick`, `aped-qa`, and `aped-claude`, removed hardcoded `feature-dev:*` subagent types and `react-grab-mcp` hard BLOCKER, and removed unused `src/scaffold.js`.

## [6.14.1] - 2026-12-13

### Added

- **`.aped/scripts/lib-output-path.sh` shared runtime resolver (#75).** All 8 state/sprint scripts (`sync-state.sh`, `validate-state.sh`, `sprint-dispatch.sh`, `migrate-state.sh`, `check-active-worktrees.sh`, `check-auto-approve.sh`, `checkin.sh`, `digest-state.sh`) and both hooks (`guardrail.sh`, `upstream-lock.sh`) now resolve `output_path` from `.aped/config.yaml` at runtime (defaulting to the scaffold-time `outputDir` when absent), fixing non-default layouts such as `output_path: docs`.
- **`write-worktree-marker.sh --umbrella <ref>` (#75).** `sprint-dispatch.sh` now propagates `sprint.umbrella_branch` into the worktree marker so worktree sessions always know the sprint umbrella branch.

### Fixed

- **`upstream-lock.sh` false positives (#76).** Scoped the in-progress check strictly to `sprint.stories.*.status == "in-progress"` (via `yq` with an `awk` fallback) and ignored comment lines for `scope_change_active`. Fresh scaffolds and in-progress phases such as `aped-arch` no longer lock themselves out of writing upstream docs.
- **`state.yaml` schema v3/v4 drift (#77, #81).** Added `sprint.scope_change_active` (boolean) to `state.yaml.schema.v3.json` and `v4.json`, dropped non-schema `preview` / `design_system` fields from `aped-ux` step 07 fallback state (they live in `design-spec.md`), and updated `aped-arch` step 09 (plus docs) to write `watch_items`, `residual_gaps`, and `epic_zero_stories` as string ID arrays (`["W-1", …]`, `[]` when empty) matching schema v4.
- **Squash-merge sprint pipeline fixes (#75).** `aped-ship` Integration Check now respects `merged_into_umbrella: true` and checks merged PRs instead of false-halting on squash-merged / deleted local branches; `aped-lead` strips divergent worktree `state.yaml` changes from story branches before `gh pr merge --squash`; `aped-review` resolves `sprint.umbrella_branch` from the worktree marker or main worktree's `state.yaml` and halts if empty.
- **`sync-state.sh append-correction` schema guard (#66).** Hardened the v2+ check to a numeric `< 2` comparison.
- **Completion checklists alignment (#78).** Standardized all checklists in `src/templates/checklists.js` to `status = done` and `pipeline.phases.architecture.status = done`.
- **`aped-ux` workflow & validator polish (#79).** Moved `lint-placeholders.sh`, inline self-review, and `spec-reviewer` dispatch from step 06 to step 07 (after the 4 spec files are written); removed dead `SPEC_SECTIONS` in `validate-ux.sh` and added UI library + breakpoint checks; switched step 03 to non-interactive `npx shadcn@latest init -y -t vite -b radix -p nova --no-monorepo < /dev/null`.
- **Non-English `document_output_language` vs schema-pinned headings (#80).** Clarified across `aped-arch`, `aped-prd`, `aped-epics`, and `aped-story` that schema-pinned `##`/`###` skeleton headings stay verbatim in English while section bodies follow `{document_output_language}`, and clarified bold-label formatting (no `###` sub-headings) for `aped-arch` Phase 1.

## [6.14.0] - 2026-06-04

### **Codex is now a first-class scaffold target, not a broken symlink.**

APED has always claimed cross-tool support, but the Codex half was wrong: it symlinked skills into `.codex/skills/`, a path OpenAI Codex never reads, and emitted no `.codex/config.toml`, no `.codex/hooks.json`, and no `AGENTS.md` — so the `aped-state` MCP and every hook were invisible to Codex, and the agent got zero APED instructions. This release projects the real conventional Codex surface whenever a `.codex/` or `.agents/` marker is present: skills land in `.agents/skills/` (where Codex actually looks), the wired MCP servers and hooks are mirrored into `.codex/config.toml` + `.codex/hooks.json`, and a provider-neutral `AGENTS.md` carries the routing rules. The projection reads your already-materialized Claude config, so it stays in sync on install, `--update`, and after any opt-in feature — and a pure-Claude project still gets nothing. The shape was verified against OpenAI's own `migrate-to-codex` validator: valid TOML, MCP command on PATH, all 36 skill manifests recognized.

### The numbers that matter

Source: `git diff v6.13.2..HEAD` on `packages/create-aped/`, plus an end-to-end scaffold validated with `migrate-to-codex --validate-target`.

| Metric | Before | After | Δ |
|---|---|---|---|
| Codex config surfaces generated | 0 | 3 (`config.toml`, `hooks.json`, `AGENTS.md`) | +3 |
| Skill auto-detect target for the `.codex` marker | `.codex/skills` (Codex never reads it) | `.agents/skills` (Codex reads it) | fixed |
| `aped-state` MCP visible to Codex | no | yes (`[mcp_servers.aped-state]`, cwd-relative) | — |
| `migrate-to-codex --validate-target` findings | n/a (no surface) | all `ok` | — |

### What this means for builders

If you run Codex (or any AGENTS.md-aware tool) alongside Claude Code, create a `.codex/` directory and run `aped-method --update` (or the new `aped-method codex`). You get a conventional Codex project: skills discoverable under `.agents/skills/`, the state MCP and hooks wired in `.codex/`, and an `AGENTS.md` that points Codex at the pipeline. Re-running is safe — the config merge preserves your existing `personality`, `projects`, `notify`, and unrelated MCP servers, and is byte-stable on a second pass. Caveat carried verbatim from the Codex hook runtime: Codex fires `PreToolUse`/`PostToolUse` for shell commands only, so APED hooks matched on `Write`/`Edit` are advisory-inert under Codex; lean on the GREEN-gate discipline there.

### Added

- **`aped-method codex` subcommand** projects the conventional Codex surface on demand: skills → `.agents/skills/`, MCP + `personality` + hooks flag → `.codex/config.toml`, hooks → `.codex/hooks.json`, plus a root `AGENTS.md`. Runs automatically on install / `--update` and after any opt-in feature install when a `.codex/` or `.agents/` marker exists.
- **`src/templates/codex.js`** (pure builders) and **`src/codex-manager.js`** (`projectCodexSurface`, the single fs entry point) — mirror OpenAI's `migrate-to-codex` semantics: commands rewritten cwd-relative, SessionStart matcher mapped to Codex session events, `[features].codex_hooks = true` when hooks are wired, merge-safe TOML that never clobbers unrelated config.
- **Standalone `AGENTS.md`** for Codex when no `CLAUDE.md` exists; when a real `CLAUDE.md` is present, `AGENTS.md` becomes a relative symlink to it (single source of truth). A user-authored `AGENTS.md` is never overwritten.

### Changed

- **The `.codex` skill-symlink target moved from `.codex/skills` to `.agents/skills`.** Both the `.codex` and `.agents` markers now resolve to `.agents/skills` (deduped), the path Codex actually reads. `.codex/skills` is demoted to `TARGET_CATALOG` (cleanup-only), so `--fresh` / `aped-method symlink` tidy the orphan links a pre-6.14.0 install left behind.

### Fixed

- **The `aped-state` MCP and APED hooks were unreachable from Codex.** They were wired into Claude's `settings.local.json` only; Codex reads neither `.mcp.json` nor Claude settings. They are now projected into `.codex/config.toml` / `.codex/hooks.json` with cwd-relative commands (no broken `${CLAUDE_PROJECT_DIR}` literal).

## [6.13.2] - 2026-05-29

### Fixed — the shared `writing-discipline.md` doc is now scaffolded into projects

About ten skills tell the agent to read `{{APED_DIR}}/aped-skills/writing-discipline.md`, but that file was never copied into a scaffolded project — the skill installer skips the whole `aped-skills/` bucket, so the doc shipped inside the npm package only. Every "read the discipline" instruction pointed at a path that did not exist, and the 6.13.1 update to that doc never reached an installed project. The scaffolder now emits `writing-discipline.md` to the exact path the skills cite, so the references resolve. Also fixed the one skill (`aped-dev`) that still inlined the pre-6.13.1 body shape, and the stale comment claiming the bucket was read by `aped-claude`.

## [6.13.1] - 2026-05-29

### Changed — PR bodies follow a fixed Summary / Problems / Solution / Verification / Notes shape

Skills that open a PR now produce a five-section body — Summary (what shipped), Problems (the why), Solution (the how), Verification (the commands to run), Notes (omit if empty) — replacing the older themed-sections-plus-Tests-plus-Validation layout. The "no project jargon" rule grows teeth: the words `AC`, `story`, `umbrella`, `baseline`, and `FR` are now banned from the emitted prose, each with a plain-language substitute, so a reviewer reads the change without a glossary. Canonical guidance stays in `aped-skills/writing-discipline.md`; `aped-ship` and the `pr-draft-discipline` test track the new shape.

### Fixed — `communication_language` is now honored in the agent's own narration

The configured language drove artefacts but not the agent's conversation: progress lines, summaries, and questions kept defaulting to English even when `communication_language` said otherwise. The only always-on copy of the directive lived in the `CLAUDE.md` APED block — which is silently absent in un-injected projects and worktrees — so the model fell back to English for terse narration. The SessionStart hook now injects the language as an explicit directive into context every session, present regardless of the `CLAUDE.md` block, and the shared activation preamble was sharpened to cover short progress lines. The banner gains a `lang: <X>` segment so you can confirm the language was picked up. Skipped when the language is English (the default).

## [6.13.0] - 2026-05-28

### **Strict state.yaml validation finally runs on v4 — the check has been silently dead since 6.7.5.**

The canonical state.yaml shape moved to schema v4 in 6.7.5 (sprint `mode` / `stack_order`), but the strict ajv gate in `validate-state.sh` stayed pinned to `schema_version == 3` against the v3 schema file — and the v4 schema, though authored at the time, was never added to the install manifest. Net effect: every scaffold created or migrated since 6.7.5 skipped strict validation outright. A drifted `state.yaml` — invented story fields, out-of-taxonomy phase shapes — sailed through with `exit 0`. This release wires v4 end to end: the v4 schema ships, `validate-state.sh` selects the schema file by the state's own `schema_version`, and the v4 `$defs/story` is completed so the engine's own output validates clean.

The v4 story shape now allow-lists the three transient fields the engine actually writes — `completed_at` (mark-story-done), `ticket_sync_status` and `ticket_sync_error` (aped-sprint deferred-sync bookkeeping). Without that, turning the check on would have flagged every done story as drift. Genuinely invented fields (`review_requested_at`, `note`, `story_in_progress`, …) still error — that is the point of the gate, and it stays WARN-only until 7.0.0.

### The numbers that matter

Source: `git diff v6.12.5..HEAD` on `packages/create-aped/`.

| Metric | Before | After | Δ |
|---|---|---|---|
| schema_versions strictly validated | 1 (v3) | 2 (v3, v4) | +1 |
| state.yaml schemas shipped to scaffold | 1 (v3) | 2 (v3, v4) | +1 |
| v4 `$defs/story` allow-listed fields | 7 | 10 (+completed_at, +ticket_sync_status, +ticket_sync_error) | +3 |
| Scaffolds with live strict validation | 0 (every v4 skipped) | all | — |

### What this means for builders

If you are on a v4 scaffold (anything created or `--update`d since 6.7.5), `validate-state.sh` now actually checks your `state.yaml` instead of skipping. Run `aped-method --update` to pull the v4 schema + the fixed launcher; a clean state stays silent, a drifted one prints `WARN: state.yaml does not match schema v4` with the exact offending path. It is still WARN-only — nothing blocks — but the 6.x grace window is the time to clean drift before 7.0.0 turns it into an `exit` refusal. If your state was hand-edited with fields like `review_requested_at` or `note`, those will surface now; move them out of `state.yaml` (they are not written by any APED script).

### Fixed

- **`validate-state.sh` strict schema check now runs on v4, not v3 only.** The gate was `if [[ "$schema_version" == "3" ]]` with a hardcoded `state.yaml.schema.v3.json`; it now fires on `3 || 4` and selects `state.yaml.schema.v$schema_version.json`. The WARN message reports the matched version.
- **The v4 JSON Schema is now shipped to scaffolds.** `references.js` only ever bundled the v3 schema, so even a correct v4 gate would have skipped with "schema file not found". Both v3 and v4 now install under `.aped/data/`.

### Changed

- **v4 `$defs/story` allow-lists the engine's transient fields.** Added `completed_at`, `ticket_sync_status` (enum `synced | skipped | failed | null`), and `ticket_sync_error` so mark-story-done and aped-sprint deferred-sync output validates clean. `additionalProperties: false` is unchanged — invented fields still error.
- **Docs realign on v4** (`aped-quickstart`, `aped-phases`, `aped-workflow`, `TROUBLESHOOTING`): schema-version prose now reads 1–4, migration chains through v4, the strict-validation sections describe per-version schema selection, and the draft is corrected to 2019-09. A new "Schema v4 (6.7.5+)" section lands in `aped-phases`.

## [6.12.5] - 2026-05-27

### Fixed

- **`sync-state.sh set-story-field` no longer chokes on caller-quoted string values.** Pre-6.12.5 the handler wrapped `raw_value` in literal quotes unconditionally; `read_cmd`'s default-case word-split (`set -- $line`) preserves any quotes the caller typed verbatim in `$3` because bash does not interpret quotes inside an expanded variable. A line like `set-story-field <key> ticket "BON-550"` therefore reached yq as `… = ""BON-550""`, which the lexer refuses with `invalid input text`. `set_story_field`'s yq path strips only one layer of quotes, so the double wrap was never recoverable downstream. Fix: strip one caller-supplied layer (same idempotent shape as `set-sprint-field`) before the wrap, so both `ticket BON-550` and `ticket "BON-550"` land as the same YAML scalar. The `null` / `true` / `false` typed-literal shortcut is untouched. Sentinel tests in `tests/sprint-scripts.test.js` pin all three shapes; the regression test asserts both `exit 0` and the absence of `lexer / invalid input text` from stderr. The only call sites in the tree (`aped-lead` retry bookkeeping, `aped-sprint` ticket-sync failure marking) were either on the null/true/false path or shipping unquoted prose, so no behaviour change for canonical callers — the fix unbreaks the manual escape-hatch path the docstring already advertises.

## [6.12.4] - 2026-05-26

### Fixed

- **Parallel sprint dispatch no longer races the TUI for first-prompt delivery.** 6.12.2 had split workmux dispatch into `workmux add` → write marker → `workmux send`, on the reasoning that the marker file had to land on disk before `/aped-story` could read it. The split fixed a silent solo-mode fallthrough (no marker → solo mode) but introduced a worse failure mode: `workmux send` is `tmux send-keys` under the hood, and keypresses sent while Claude Code is initialising the TUI are swallowed by the input-not-ready window (~2–5 seconds). The result was a quiet hang — claude up, marker present, but no `aped-story <key>` ever queued. Revert to `workmux add -p "aped-story <key>" "$BRANCH"`: the `-p` flag writes a prompt file Claude Code reads at startup, before the TUI takes over the pane, so no keypress can be lost. The marker write still happens immediately after `workmux add` returns and finishes in milliseconds — `/aped-story` step-01 reads the marker only after Claude Code has booted, queried the LLM, and resolved the tool call (multi-second), so the ordering is safe in practice. The step-01-init HALT guard from 6.12.2 stays as defence in depth.

### Changed

- **PR creation flow opens drafts and follows a structured body shape.** Every skill that prints or runs `gh pr create` / `glab mr create` now passes `--draft` (4 sites: `aped-quick`, `aped-dev/step-08`, `aped-review/step-05`, `aped-ship`); the user marks ready (`gh pr ready <n>` / `glab mr update --ready`) once they have re-run the validation block locally. `aped-skills/writing-discipline.md` § PRs documents the substantive-PR body shape (`## Summary` → themed sections → `## Tests` → `## Validation`), keeps the compact 2–4-bullet shape for trivial PRs, and adds an explicit "no project-internal jargon" rule so a reviewer unfamiliar with the codebase can read the body without a glossary. Sentinel test `tests/pr-draft-discipline.test.js` pins both invocations and the discipline doc against regression.

## [6.12.3] - 2026-05-25

### Fixed

- **`append-correction` now accepts v2, v3, and v4 state.yaml schemas (was v2 only).** The 4.1.2 guard in `sync-state.sh` hardcoded `schema_v != "2"`, refusing any post-v2 schema even though the v2→v3 (6.7.5) and v3→v4 migrations didn't touch corrections semantics — `corrections_pointer` + sister-file layout has been stable since v2. Every caller on a current scaffold (v4 since 6.7.5) was hitting `ERROR: append-correction requires state.yaml schema v2 (current: v4)` and falling back to the skill's manual Edit path, bypassing the helper's JSON validation, atomic write, and `corrections_count` mirror. Fix: widen the guard to refuse v1 only (the legacy top-level-array case where writing the pointer would orphan entries); any v2+ in `KNOWN_SCHEMA_VERSIONS` now uses the same writer. Added `it.each([3, 4])` acceptance tests in `tests/sprint-scripts.test.js` next to the existing v2 coverage; v1 refusal test untouched.

## [6.12.2] - 2026-05-22

### Fixed

- **Path A worktrees finally get a `.aped/WORKTREE` marker.** Before 6.12.2 `aped-sprint` Path A called `workmux add -p "aped-story <key>"` and never wrote the marker — only `sprint-dispatch.sh` (Path B/C) did. `/aped-story` inside the workmux-created worktree then silently fell through to solo mode (step-01-init step 1), losing the sprint link and forcing the Story Leader to re-discover its story/ticket/branch from `state.yaml`. Fix: extracted marker writing into `.aped/scripts/write-worktree-marker.sh` (idempotent, validates inputs, refuses to clobber a different story's marker), refactored `sprint-dispatch.sh` to call it, and rewrote Path A as three explicit steps — `workmux add` → `write-worktree-marker.sh` → `workmux send "aped-story <key>"`. Dropping `-p` is what makes the marker-before-prompt ordering enforceable; with `-p` the prompt was queued before claude even started, so there was nowhere to slot the marker write. Defence in depth: `/aped-story` step-01-init now detects "inside a linked git worktree with no marker" (via `git rev-parse --git-dir` ≠ `--git-common-dir` + `/worktrees/` segment) and HALTs with the exact recovery command instead of falling through. Existing scaffolds pick this up on `aped-method --update`.

## [6.12.1] - 2026-05-16

### Changed

- ClickUp `ticket_system` now routes through the ClickUp MCP server (`mcp-remote https://mcp.clickup.com/mcp`) instead of the manual paste-URL fallback shipped in 6.4.0. Scaffolded ticket-git-workflow block + `aped-from-ticket` (Critical Rules, Refusal Gate, Provider Readiness Check, Argument Parsing, Ticket Fetch, Comment Back) route through `mcp__clickup__*` — same pattern as Linear and Jira.
- `aped-ticket-server.mjs` ClickUp branch redirects callers to the external MCP route instead of telling them to paste URLs by hand. In-tree adapter remains intentionally absent.
- No config shape change. Existing `ticket_system: clickup` projects pick this up on `aped-method --update`.

## [6.12.0] - 2026-05-15

### **Hygiene + polish — the safety net that would have caught yesterday's `35 skills` drift, plus three Tier B items the backlog has been carrying since 6.7.0.**

6.12.0 is a deliberate pause between cohort cycles. **Hygiene:** `check-pre-merge.sh` now scans four docs (aped-quickstart, aped-personas, skills-classification, dev/discovery-pattern) for skill-count parity against the source tree, not just README + skills-classification. The lived-experience drift that survived 7 days post-6.9.0 because no test enforced it surfaces at PR time instead. **Polish:** `aped-method state` (B9) renders `aped/state.yaml` as a human-readable Markdown digest (current phase, subphase, completed_subphases count, watch/gap/E0 counts, corrections total) — default stdout, `--write` persists to `STATE.md` at project root. `docs/GLOSSARY.md` (B12) lands as the canonical source for 30 terms across pipeline structure, artefacts, validation, process, modes, and discipline — README and aped-workflow.md now point at it instead of re-defining vocabulary inline. The `aped-context` skill (B17) is rebranded as the explicit brownfield entry-point: description leads with "Brownfield entry-point", README "Where to use what" gets a "Coming from an existing codebase?" first call-out, and the cheat sheet promotes the brownfield row above bootstrapping.

### The numbers that matter

Source: `git diff v6.11.0..HEAD` on `packages/create-aped/`.

| Metric | Before (6.11.0) | After (6.12.0) | Δ |
|---|---|---|---|
| Docs scanned for skill-count drift | 2 (README, skills-classification) | 5 (+ aped-quickstart, aped-personas, dev/discovery-pattern) | +3 |
| CLI subcommands | 17 | 18 (+ `state`) | +1 |
| Canonical term sources | 7 docs cross-defining inline | 1 (`docs/GLOSSARY.md`) + cross-links | de-duplicated |
| `aped-context` description routing | 4 phrases | 7 phrases (+ "existing codebase", "legacy project", "onboarding to a codebase") | +3 |
| Tests | 1989 | 1996 | +7 (5 state-subcommand + 1 hygiene + 1 misc) |

### What this means for builders

`aped-method state` is the human escape hatch when you want a quick read on where the pipeline is without opening `state.yaml`. The brownfield rebrand makes the description-router fire `aped-context` on phrases people actually type when joining a codebase (instead of the previous narrow trigger list). `docs/GLOSSARY.md` is the place to look up unfamiliar APED terms — every doc that used to define `cohort` / `oracle` / `chantier` / `W-item` / `slip-in` inline now points at the glossary, so a single edit propagates. The hygiene gate quietly does its job at PR time: the next time someone forgets to bump a skill count in one of the four newly-scanned docs, the script catches it the same day, not a week later.

### Itemized changes

#### Added
- `aped-method state` subcommand. Default: print Markdown digest of pipeline state to stdout (current phase, status, subphase, completed_subphases count, output path, last_updated, watch/gap/E0 counts under `architecture`, corrections total). `--write`: persist to `STATE.md` at project root. Thin wrapper around the new `${a}/scripts/digest-state.sh` (yq preferred, grep/awk fallback for canonical schema-v3/v4 shapes — no new runtime deps).
- `docs/GLOSSARY.md` — 30 terms across pipeline structure (phase, subphase, skill, BMAD micro-file, discovery pattern), artefacts (artefact, skeleton, council dispatch, ADR, FR/NFR, E0.x, W-/G-item), validation (cohort, oracle, structural validator, `lines_match`, `sub_sections`, `top_level_patterns`, `sub_sections_heading_pattern`), process (gate, NACK, chantier, slip-in, ticket sync), modes (sprint mode, worktree, brownfield/greenfield/hybrid, sequential mode), and discipline (ETHOS.md, Iron Law, completion-gate checklist, `allowed-paths`, hook).
- README "Where to use what" gains a "Coming from an existing codebase?" lead pointing at `aped-context` as the brownfield entry-point; the cheat sheet promotes the brownfield row to first position. README "where to use what" footer adds a one-line pointer to `docs/GLOSSARY.md`.
- `tests/aped-method-state-subcommand.test.js` (5 cases) — missing state.yaml exits 1 with HINT, fresh project renders `current_phase: none`, mid-pipeline renders all 5 sections, `--write` persists to STATE.md with empty stdout, yq absent triggers grep/awk fallback for `current_phase`.
- `tests/cut-release-script.test.js` (+1 case) — regression guard that pollutes `docs/aped-quickstart.md` with `35 skills`, runs `check-pre-merge.sh`, asserts exit 1 with stable failure message.

#### Changed
- `scripts/check-pre-merge.sh` section 5a generalised: instead of checking only `docs/skills-classification.md`, it now loops over five docs (`docs/aped-quickstart.md`, `docs/aped-personas.md`, `docs/skills-classification.md`, `docs/dev/discovery-pattern.md`, plus README via the existing section 3). Per-doc first-match heuristic mirrors the existing README check; historical mentions deeper down (e.g. `### 25 skills, slash commands removed in 4.0.0`) intentionally exempt.
- `src/templates/skills/aped-context/SKILL.md.tmpl` description rewritten — opens with "Brownfield entry-point", trigger phrase list grows from 4 to 7 keywords (+ "existing codebase", "legacy project", "onboarding to a codebase"). Body opener restructured to lead with the brownfield use case before the hybrid-project note.
- `docs/aped-workflow.md` design-principles section gains a one-line pointer to `docs/GLOSSARY.md` for the canonical term definitions.
- `docs/aped-quickstart.md` skill count corrected (35 → 36) and §6.2 cohort heading + prose rewritten to reflect what shipped in 6.10.0 + 6.11.0 (cohort-3a PRD + cohort-3b architecture, 5/5 closed, two narrow DSL fields).
- `docs/dev/discovery-pattern.md` last-updated stamp bumped to v6.11.0.

#### Fixed
- The `35 skills` drift in `docs/aped-quickstart.md` that survived 7 days post-6.9.0 — caught by the new section-5a scan and corrected in the same release.

## [6.11.0] - 2026-05-15

### **Cohort-3 architecture closes the 5/5 promise — and the markdown-schema DSL grows two regex slots without breaking a thing.**

6.11.0 ships the last artefact-contract that 6.3.0 promised. `architecture.md` joins story, epics, epic-context, and prd under the same WARN-only Node walker — but architecture is the one shape that has both fixed and variable structure on the same level, so the markdown-schema DSL grows to match. **Two new optional fields** land in the field reference: `top_level_patterns` (regex allowlist for L2 names alongside the fixed `top_level`, used here for `## ADR-N: <title>` entries that may appear in any position, in any count) and `sub_sections_heading_pattern` (per-section regex allowlist for direct children, used here for `### Component: <name>` entries under Phase 4 alongside the 4 fixed L3 sub-sections). Existing cohort-1/2/3a schemas validate unmodified — both fields are strictly additive. **A second drift gets fixed in the same pass**: the `aped-arch` skeleton from `step-01-init.md` has emitted six Phase L2 sections since 6.0.0, but `step-09-finalize.md` references `§6 Watch Items / §7 Residual Gaps / §8 Epic Zero` to count W-/G-/E0.x items into `state.yaml`. Those sections didn't exist — counters always returned 0. The skeleton now emits Phase 6/7/8 too, the new schema requires them, and step-09 finds what it has been looking for all along.

### The numbers that matter

Source: `git diff v6.10.0..HEAD` on `packages/create-aped/`.

| Metric | Before (6.10.0) | After (6.11.0) | Δ |
|---|---|---|---|
| Artefact contracts (schema-validated) | 4 (story, epics, epic-context, prd) | 5 (+ architecture) | +1 — **5/5 promise from 6.3.0 closed** |
| markdown-schema DSL fields (schema + section) | 5 + 6 | 6 + 7 | +1 schema (`top_level_patterns`), +1 section (`sub_sections_heading_pattern`) |
| Phase L2 sections in `aped-arch` skeleton | 6 (Phase 1, 2, 2b, 3, 4, 5) | 9 (+ Watch Items, Residual Gaps, Epic Zero) | +3 — closes the step-09 counter drift |
| `state.yaml` counters with a real source section | `watch_items`/`residual_gaps`/`epic_zero_stories` = always 0 | counters now find their sections | drift killed |
| Tests | 1968 | 1989 | +21 |

### What this means for builders

Run `bash .aped/scripts/validate-architecture.sh docs/aped/architecture.md` to catch invented Phase headings (a producer that emits `## Tech Stack` instead of `## Phase 2 — Technology Decisions`), missing required L3 under Phase 2/3/4, or invented L3 where the pattern doesn't allow it. `aped-arch/step-08-validation-and-final-gate.md` self-review checklist invokes it as a WARN-only structural gate before the oracle. ADR entries can be written anywhere in the document (`## ADR-7: Use Postgres over MongoDB`) and `### Component: <name>` entries under Phase 4 are now first-class — both are validated structurally without the schema having to list them. Legacy `architecture.md` files (scaffolded before 6.11.0) will WARN about missing Phase 6/7/8 at the next `aped-arch` run; add three empty sections or accept the drift signal until the architect re-touches the file. The new DSL fields unlock future cohort work that needs variable-named sections — they are not architecture-specific.

### Itemized changes

#### Added
- `src/templates/data/architecture.schema.json` — cohort-3b schema. 9 required Phase L2 headings (Phase 1, 2, 2b, 3, 4, 5, 6, 7, 8) with Phase 2b `required: false`. `top_level_patterns: ["^ADR-\\d+:\\s+.+$"]` accepts `## ADR-N: <title>` at L2 in any position, any count. Phase 2 / Phase 3 / Phase 4 declare their fixed L3 sub-sections (Data Layer / Auth & Security / API Design / Frontend / Infrastructure, Naming Conventions / Code Structure / Communication Patterns / Process Rules, Directory Tree / FR → File Mapping / Integration Boundaries / Shared Code Inventory). Phase 4 also carries `sub_sections_heading_pattern: "^Component:\\s+.+$"` so `### Component: <name>` entries coexist with the fixed L3. Phase 2b uses `forbid_invented_sub_headings: false` (Council Dispatch names are project-specific). ADR field-content (Status / Context / Decision / Consequences) and Component Owner / Tech-stack stay `oracle-arch.sh`'s domain.
- `scripts/validate-architecture.sh` (shared dir) — thin Node-walker launcher, same shape as the four cohort siblings.
- `aped-arch/step-08-validation-and-final-gate.md` self-review checklist now opens with a structural-drift bullet that calls the validator WARN-only before the oracle (which keeps owning HALT).
- `markdown-schema.dsl.md` field-reference table grows two rows: `top_level_patterns` (schema-level, regex source array — L2 allowlist alongside fixed `top_level`, pattern-matched headings skip the order cursor) and `sub_sections_heading_pattern` (section-level, regex source — direct-child allowlist coexisting with `sub_sections[]`).
- `tests/artefact-schema-architecture.test.js` (12 cases) — conformant skeleton, missing required L2, invented L2 not pattern-matched, ADR pattern at L2 between Phase 3 and Phase 4, multiple ADRs in any position, Phase 2b absent OK, Phase 2b open L3 OK, Component pattern at L3 under Phase 4 alongside 4 fixed, invented L3 under Phase 3, missing required L3 under Phase 2, legacy `architecture.md` without Phase 6/7/8 → three missing-required lines, Component-name does not trip the invented-heading check.
- `tests/artefact-schema-script-runtime.test.js` — `prd` and `architecture` added to the launcher-runtime matrix (now 5 validators × 3 base cases = 15) plus two schema-error cases pinning the new fields' failure shapes: `schema: invalid top_level_patterns regex at index N` and `schema: invalid sub_sections_heading_pattern regex for 'NAME'`.

#### Changed
- `aped-arch/step-01-init.md` skeleton gains `## Phase 6 — Watch Items`, `## Phase 7 — Residual Gaps`, `## Phase 8 — Epic Zero` (each with a placeholder HTML comment matching the W-/G-/E0.x semantics referenced by step-09). The `phases_planned` frontmatter list grows from 6 to 9 entries (`watch-items`, `residual-gaps`, `epic-zero`).
- Walker (`scripts/lib/markdown-schema-walk.mjs`) parses `top_level_patterns` once at load time (exit 2 on invalid regex), accepts pattern-matched L2 in the invented-top check, skips them from the fixed-order cursor. In `processSection`, parses `sub_sections_heading_pattern` per section (exit 2 on invalid regex), accepts pattern-matched children alongside declared sub_sections in the invented-direct-child check. Required-missing check still applies only to declared fixed entries.
- `markdown-schema.dsl.md` — header note bumps cohort coverage to "6.11.0 ships cohort-3b architecture + two new optional DSL fields". The "Out of scope" line on `heading_pattern` is retired (replaced by the two concrete fields). Failure-shape table gains the two new schema-error rows.

#### Fixed
- `state.yaml` counters `watch_items` / `residual_gaps` / `epic_zero_stories` were derived from `architecture.md §6 / §7 / §8` per `aped-arch/step-09-finalize.md` lines 79–81, but the skeleton from step-01 never emitted those sections — the counters always returned 0. With Phase 6/7/8 added to the skeleton and the cohort-3b schema requiring them, step-09 now finds what it has been counting against since 6.0.0.

## [6.10.0] - 2026-05-15

### **Cohort-3 PRD schemas land, and the README finally reads like a landing page.**

6.10.0 ships two complementary tracks that the artefact-side bundle in 6.9.0 left at the door. **Cohort-3 PRD** brings the markdown-schema discipline of cohorts 1 and 2 to `prd.md` — same Node walker, same WARN-only producer-side gate, same playbook, no DSL extensions needed. Seven required level-2 sections (Executive Summary, Success Criteria, Product Scope, Out of Scope, User Journeys, Functional Requirements, Non-Functional Requirements) are now structurally enforced; `lines_match` on FR and NFR bullets catches the malformed entries that drift past the legacy oracle. The new `scripts/validate-prd.sh` coexists with the legacy `aped-prd/scripts/validate-prd.sh` (same filename, different dir, different job — the legacy keeps owning FR count + anti-pattern words, the new one owns structural drift). **README + docs cleanup** is the other half: the README slims from 558 to 449 lines by extracting 5.x and 3.x migration prose to a new `MIGRATING.md`, replacing the 80-line Design principles block with a 3-line pointer to `docs/aped-workflow.md` (which already owned the canonical 23-item list), and adding three Mermaid diagrams that turn "what is this CLI?" into a 30-second scan: the pipeline graph, a "where to use what" decision tree, and an "optimize your APED setup" cheat sheet. `heading_pattern` regex stays deferred to 6.11.0 cohort-3-architecture where `### ADR-N: <title>` patterns actually need it.

### The numbers that matter

Source: `git diff v6.9.0..HEAD` on `packages/create-aped/`.

| Metric | Before (6.9.0) | After (6.10.0) | Δ |
|---|---|---|---|
| Artefact contracts (schema-validated) | 3 (story, epics, epic-context) | 4 (+ prd) | +1 |
| Cohort-3 coverage of canonical artefacts | 0/2 (PRD + arch pending) | 1/2 (PRD shipped; arch → 6.11.0) | 50% |
| README length (lines) | 558 | 449 | −20% |
| README Mermaid diagrams | 0 | 3 (pipeline, where-to-use, optimize) | new |
| Skills missing from "What gets scaffolded" tree | 12 | 0 | full coverage |
| Migration prose location | inline in README | dedicated `MIGRATING.md` | extracted |
| `Design principles` duplication (README ↔ docs) | 15 sub-sections duplicated in README | 0 (README defers to docs/aped-workflow.md §157) | de-duplicated |
| Tests | 1959 | 1968 | +9 |

### What this means for builders

Run `bash .aped/scripts/validate-prd.sh docs/aped/prd.md` to catch invented sections (`### Risks` under `## Functional Requirements`), malformed FR bullets (no `FR-?N:` prefix), or a missing `## Out of Scope` block. `aped-prd/step-05` invokes it automatically as a WARN-only gate alongside the oracle. The README now opens with the install command, a pipeline diagram, and a decision tree before any prose — new readers can pick the right skill without reading the operational details. Existing users can keep the manual `validate-prd.sh` workflow they had with the legacy script; that still works.

### Itemized changes

#### Added
- `src/templates/data/prd.schema.json` — cohort-3 schema. 7 required level-2 sections (Executive Summary, Success Criteria, Product Scope, Out of Scope, User Journeys, Functional Requirements, Non-Functional Requirements), all `forbid_invented_sub_headings: true`. `lines_match` regex on Functional / Non-Functional Requirements accepts legacy `FR1:`, canonical `FR-1:`, and bold-wrapped `**FR-1:**` forms (mirrors `oracle-prd.sh`).
- `scripts/validate-prd.sh` (shared dir) — thin Node-walker launcher, same shape as cohort-1 `validate-story.sh` / `validate-epics.sh` / `validate-epic-context.sh`. Coexists with the legacy `aped-prd/scripts/validate-prd.sh` (same filename, different parent dir).
- `aped-prd/step-05` invokes the new validator as a WARN-only producer-side gate alongside `oracle-prd.sh`. Oracle remains the HALT-bearing gate.
- `tests/artefact-schema-prd.test.js` (8 cases) — conformant PRD, missing required section, invented top-level, invented L3 under FR, malformed FR bullet, legacy `FR1:` + bold-wrapped form accepted, conformant NFR, missing `## Out of Scope`.
- `MIGRATING.md` — new file. `## From 5.x` and `## From 3.x` sections moved verbatim from the README. Pointer to `CHANGELOG.md` for everything pre-3.x.
- README — three Mermaid diagrams: pipeline graph (8 phases + sprint loop + optional skills), "where to use what" decision tree (greenfield / brownfield / quick fix / debug / external ticket), "optimize your APED setup" decision tree (MCP server, opt-in hook stack, sprint mode).
- `docs/implementation-artifacts/deferred-work.md` — appended entry: `heading_pattern` regex still deferred to cohort-3-architecture (6.11.0); legacy `aped-prd/scripts/validate-prd.sh` retirement scheduled for 7.0.0.

#### Changed
- README — slimmed from 558 to 449 lines (~20% reduction). Migration prose extracted; the 15-section Design principles block removed in favour of a 3-line pointer to the canonical list at `docs/aped-workflow.md` §157; the 4.1.0 lifecycle hygiene paragraph cut; the second `## Requirements` section deduped into the first (which now corrects Node ≥ 18 → ≥ 20 to match `package.json` engines); the Skill catalog detail block collapsed to a one-paragraph summary + doc pointers.
- README — Requirements is now a single table (Tool / Status / What breaks without it) instead of a bullet list with mixed status nouns.
- README — Operational commands list collapsed to 3 lines (doctor / symlink / disable-enable-status) — the 12 hook subcommands moved into the `Optional hooks` table where they belong.
- README — `Optional hooks` rewritten as a table (Command / What it does / Notes), dropping ~30 lines of repetitive descriptive prose.
- README — Personas & teams collapsed from 5 sub-sections (~50 lines) to a single bullet block (~15 lines) listing the 5 teams + their named personas + a pointer to `docs/aped-personas.md` for the full lineage including the 11-specialist roster folded into the slim review model.
- README — Disable APED section slimmed from 40 lines (3 explanatory sub-blocks + two code blocks) to one code block + one explanatory paragraph.
- README — "What gets scaffolded" tree completed with the 12 skills that were missing (`aped-debug`, `aped-discuss-epic`, `aped-arch-audit`, `aped-iterate`, `aped-pre-mortem`, `aped-design-twice`, `aped-grill`, `aped-write-skill`, `aped-triage`, `aped-receive-review`, `aped-zoom-out`, `aped-purge`). Tree now lists all 36.
- `docs/dev/discovery-pattern.md` — stamp `v6.0.0` → `v6.10.0`; the customization table now includes `aped-discuss-epic` (6.9.0 optional epic-level skill) and `aped-debug` (was missing); "nine pipeline-phase skills" wording corrected to "the ten pipeline-phase skills"; the `aped-from-ticket.md lines 87–89` reference replaced with `aped-from-ticket/SKILL.md` (v6.0.0+ directory layout).
- `docs/aped-workflow.md` — line 178 inline-skill count corrected from "the other 24 skills" to "the other 26 skills" (drift from 6.9.0).
- `markdown-schema.dsl.md` — version banner updated: cohort-3 PRD ships in 6.10.0 on the existing 6.9.0 DSL (no field additions).
- `SECURITY.md` — adds 6.10.x to the supported versions table.

#### Fixed
- README Requirements duplicated section (lines 34 + 532 in 6.9.0) collapsed to a single source of truth. The duplicate had drifted: Node version (≥ 18 vs ≥ 20 — `package.json` says ≥ 20), Claude Code link presence, and the Unix-like shell note. Consolidated and corrected.

## [6.9.0] - 2026-05-14

### **The middle layer between architecture and stories finally has a home — and Review Records stop drifting.**

6.9.0 ships the artefact-side bundle: a new optional skill for the unowned layer between `aped-arch` (system) and `aped-story` (per-story), plus cohort-2 of the markdown-schema contracts so the structured sub-sections of `story.md` finally validate. `aped-discuss-epic` walks SPIDR (Spike / Paths / Interfaces / Data / Rules) as a 5-line checklist, dispatches a spec-reviewer, and appends `## Implementation decisions` to `epic-{N}-context.md` — downstream skills consume it via the existing cache, zero new wiring. The markdown-schema DSL gains recursive `sub_sections`, so `## Review Record` and `## Dev Agent Record` now enforce parent-scoped level-3 allowlists: `### Verdict` placed where the schema expects `### Findings` is flagged as invented, and a Dev Agent Record without `### Summary` surfaces "missing required heading 'Summary' under 'Dev Agent Record'". `aped-dev/step-08` produces the four required sub-sections by default. `heading_pattern` regex is deferred to cohort-3 (6.10.0) when PRD / architecture schemas actually need it for `### FR-N: <title>` shapes.

### The numbers that matter

Source: `git diff v6.8.0..HEAD` on `packages/create-aped/`.

| Metric | Before (6.8.0) | After (6.9.0) | Δ |
|---|---|---|---|
| Skills | 35 | 36 | +1 (`aped-discuss-epic`) |
| Pipeline layers with structured decision-locking | 2 (system, story) | 3 (system, **epic**, story) | gap closed |
| markdown-schema DSL section fields | 6 | 7 (+`sub_sections`) | recursive |
| Walker scoping for invented sub-headings | flat global allowlist | parent-scoped recursive | tighter |
| story.md sub-sections under contract | 0 (L2 only) | 7 L3 + 3 L4 | first L3+ coverage |
| Failure-line shape | `path: missing required heading 'X'` only | `… 'X' under 'PARENT'` for L3+ | parent-aware |
| Tests | 1932 | 1959 | +27 |

### What this means for builders

Per-epic implementation decisions are now an artefact, not a verbal handoff that drifts across the stories of an epic. Invoke `aped-discuss-epic 3` after `aped-epics` for epic 3 — SPIDR forces all five axes (empty axes are `N/A — <reason>`, never omitted), the spec-reviewer enforces concreteness, and the block lands in the cache that `aped-story` / `aped-dev` / `aped-review` already discover. The story-validator side: agents that invent `### Verdict` or skip `### Summary` in the Dev Agent Record now generate a WARN at story save — same WARN-only contract as cohort-1, ERROR escalation still locked for 7.0.0. Legacy stories from 6.8.0 with flat-bullet Dev Agent Records will surface WARN until re-touched by `aped-dev` — acceptable noise per the WARN-only design.

### Itemized changes

#### Added
- `aped-discuss-epic` skill (single-file utility, slots between `aped-epics` and `aped-story`). Routes on "discuss epic", "lock decisions for epic", "epic implementation decisions", "SPIDR for epic". Walks the 5 SPIDR axes (Spike / Paths / Interfaces / Data / Rules) as a checklist, dispatches a spec-reviewer mirroring `aped-epics/step-06`, appends `## Implementation decisions` to `docs/aped/epics-context/epic-{N}-context.md`.
- Three Iron Laws for `aped-discuss-epic` in `src/templates/ethos.md`: decisions are concrete (not aspirational); SPIDR walks all five axes (empty axis = `N/A — <reason>`); runs BEFORE `aped-story` for the target epic.
- Markdown-schema DSL `sub_sections` field — recursive nested allowlist on any section object. Same shape as top-level `sections`. Walker descends depth-first; parent-scoped allowlist per section replaces the flat global declaredHeadings set.
- `story.schema.json` cohort-2 sub-sections — `## Review Record` declares L3 children (Findings / Verification / Ticket sync) with L4 nested under Findings (Resolved / Dismissed / Unresolved); `## Dev Agent Record` declares four required L3 children (Summary / Files changed / Deviations / Test output). Bumped `version: 2`.
- `epic-context.schema.json` optional `## Implementation decisions` level-2 section. Bumped `version: 2`. Legacy 6.8.0 caches without the section validate clean.
- `tests/artefact-schema-story-cohort-2.test.js` (6 cases) — conformant Review Record + Dev Agent Record, invented L3 (`### Verdict`), missing required L3 (`### Summary`), parent-scoping (`### Findings` placed under `## User Story` is invented), optional L2 absent, empty Findings block tolerated.
- `tests/aped-discuss-epic-skill.test.js` (6 cases) — description routing on the 4 trigger phrases, SKILL.md ↔ .tmpl sync, ETHOS.md anchor present, SPIDR axes in body, schema accepts legacy 6.8.0 cache, schema accepts 6.9.0 cache with the new section.

#### Changed
- `markdown-schema-walk.mjs` (story / epics / epic-context walker) — Section 4 of the algorithm becomes a recursive `processSection()` that descends `section.sub_sections` depth-first. Each section validates only its declared children. Cohort-1 schemas without `sub_sections` behave identically to 6.8.0 — no migration required.
- Walker failure shape gains an `'X' under 'PARENT'` suffix for missing required L3+ headings so producers see which section's contract was breached. Top-level L2 missing keeps the legacy un-suffixed shape — tests pin this.
- `aped-dev/step-08-completion.md` — Dev Agent Record is now emitted as four `###` sub-sections (Summary / Files changed / Deviations / Test output) instead of a flat bullet list. Matches the new schema exactly.
- `markdown-schema.dsl.md` — `sub_sections` field documented; `forbid_invented_sub_headings` semantics updated to reflect parent-scoping; Out-of-scope section now lists `heading_pattern` as deferred to cohort-3 / 6.10.0 (replaces the obsolete "No nested sections" line).
- README skill count (4 places) and the disable-mechanism breakdown (15 always-opt-out, 21 newly suppressed, 36 total). Inline-vs-phase count corrected from "24 inline" to "26 inline" (drift from earlier cycles, surfaced during pre-merge audit).
- `docs/skills-classification.md`, `docs/aped-phases.md`, `docs/aped-workflow.md`, `docs/aped-quickstart.md`, `docs/aped-personas.md`, `docs/TROUBLESHOOTING.md` — all skill-count references advanced to 36 with the 6.9.0 context.
- `SECURITY.md` adds `6.9.x` to the supported-versions table.

## [6.8.0] - 2026-05-13

### **A second hook for the Read tool, and sequential sprints stop losing markers.**

6.8.0 closes two unrelated rough edges that arrived in the same window, plus a validator over-strictness that surfaced during pre-ship review. The B4 prompt-injection L1 advisory hook gives the agent a canary when a hostile file lands in its context — pattern matches, invisible-unicode, tag-block markers. Opt-in, mirrors the B3 context-monitor architecture down to the disable knob. The sequential-sprint cleanup retires three residuals from 6.7.5: per-story `WORKTREE` markers so the shared worktree no longer overwrites itself on each dispatch, an explicit Path C in `aped-sprint` so the Lead doesn't have to infer how sequential dispatch routes, and an e2e that cristalises `aped-ship`'s implicit compatibility with stacked branches. The story validator's `lines_match` walker now only enforces the bullet pattern on **top-level** list items — multi-paragraph prose, fenced code blocks, and sub-bullets are now allowed body content, ending the "~220 lines of 'does not match expected pattern'" noise on richly-explained stories.

### The numbers that matter

| Metric | Before (6.7.6) | After (6.8.0) | Δ |
|---|---|---|---|
| Defense-in-depth hooks (opt-in) on `Read` tool output | 0 | 1 (prompt-injection) | +1 |
| Injection patterns scanned per `Read` | 0 | 18 regex + invisible-unicode + tag-block | new |
| Sequential dispatch markers per shared worktree | 1 (last story wins) | N (one per story) | collision-free |
| Sequential-mode skill prose (Path C) | implicit, in setup only | explicit, in Dispatch | named |
| `aped-ship` sequential-mode coverage | 0 e2e tests | 4 e2e cases | ratchet |
| Story validator false-positive lines per richly-explained AC | ~220 (prose + code blocks + sub-bullets all flagged) | 0 (only top-level bullets validated) | unblocked |
| Tests | 1895 | 1932 | +37 |

### What this means for builders

If you read a hostile file, the agent gets a `[LOW]` or `[HIGH]` advisory in the next turn — never a block. Install with `aped-method prompt-injection`; disable with `hooks.prompt_injection: false` in `{{APED_DIR}}/config.local.yaml`. If you run sequential sprints, every dispatched story now keeps its own marker file, `worktree-cleanup.sh --delete-branch` iterates all of them, and the Lead skill body actually documents the dispatch loop instead of leaving it implicit.

### Itemized changes

#### Added
- `aped-method prompt-injection` opt-in subcommand installs a PostToolUse advisory hook scanning `Read` output for known prompt-injection patterns (override phrases, role-switch verbs, tag-block markers, invisible-unicode). LOW (1–2 hits) / HIGH (3+ hits). Per-(session × file-path) debounce, 60s. Severity escalation LOW→HIGH bypasses debounce. Disable via `hooks.prompt_injection: false`.
- `src/templates/skills/aped-sprint/workflow.md.tmpl` — new "Path C — sequential mode" subsection inside Dispatch. Names the loop, the stack-order discipline, and the per-story marker file.
- `src/templates/skills/aped-ship/workflow.md.tmpl` — one paragraph documenting that sprint mode is transparent to ship (umbrella → base topology is identical between parallel and sequential).
- `tests/prompt-injection-install.test.js` (5 cases) + `tests/prompt-injection-runtime.test.js` (13 cases) — install-shape contracts + runtime spawn coverage (clean, LOW, HIGH, invisible-unicode, tag-block, non-Read skip, short content skip, excluded path skip, debounce, severity escalation, disable-via-config, path-traversal reject, malformed JSON).
- `tests/sprint-dispatch-marker.test.js` (4 cases) — parallel keeps `WORKTREE`, sequential writes `WORKTREE.<key>.yaml`, second dispatch preserves first marker, `worktree-cleanup.sh --delete-branch` iterates all per-story markers.
- `tests/aped-ship-sequential.test.js` (4 cases) — stacked-branch merge detection, umbrella ahead-range, `validate-state.sh` accepts schema v4 + sequential mode, PR command shape.

#### Changed
- `sprint-dispatch.sh` writes `${WORKTREE_PATH}/${APED_DIR}/WORKTREE.${STORY_KEY}.yaml` in sequential mode (per-story marker) instead of overwriting a single `WORKTREE` file. Parallel mode keeps the legacy `WORKTREE` path — zero migration for existing projects.
- `worktree-cleanup.sh` now reads BOTH per-story markers (`WORKTREE.*.yaml` glob) AND the legacy `WORKTREE` file when present. `--delete-branch` iterates every recovered `branch:` line. Mid-flight migrations (one legacy marker + new per-story markers) no longer leak the legacy branch.
- `markdown-schema-walk.mjs` (story validator backend) only enforces the `lines_match` regex on top-level list-item lines. Lines inside fenced code blocks, prose continuations, sub-bullets, blockquotes, and tables are now exempt body content. Pre-6.8.0 the walker validated every non-empty, non-heading line under a section, producing hundreds of false-positives on stories that elaborated their ACs.

#### Fixed
- `STORY_KEY` is validated against `[a-zA-Z0-9._-]+` before being interpolated into the sequential marker filename (`exit 7` on rejection). Closes a path-traversal vector where a malicious or fat-fingered story key (`1-1/../evil`) could escape the marker directory.

## [6.7.6] - 2026-05-11

### Fixed
- `check-auto-approve.sh` AC-format regex now accepts the canonical APED 6.x story conventions: `- **AC1 (label)** — **Given** ...` and `- **AC1.** **Given** ...` and `- **Given** ...`, alongside the legacy `- Given ...`. Pre-6.7.6 the regex required `Given` immediately after the list marker, so every well-formed APED 6.x story (Epic 0 stories 0-13+, draft 3-5a) false-failed with "no Given/When/Then-formatted Acceptance Criteria". Latent bug surfaced by 6.7.5's quoted-key fix that finally let the script reach the AC-check phase.

## [6.7.5] - 2026-05-11

### **Sprint mode actually works now — and it ships with a second gear.**

6.7.5 is a single release shipping three coordinated fixes for the sprint flow. **(1)** Five awk patterns across four scripts (`check-auto-approve`, `checkin`, `check-active-worktrees`, `sync-state` fallback) now accept double-quoted YAML keys — state.yaml v3+ writes `    "3-5":` for numeric-leading story keys, and every `aped-lead` check-in was escalating with "no worktree registered" because the awk matched `^    key:` literally. **(2)** `sprint-dispatch.sh` now bootstraps the new worktree out of the box: detect the package-runner from the lockfile and run install, copy `.env` from the project root when `.env.example` sits in the worktree and `.env` is absent. Override via `sprint.post_dispatch_hook` for non-standard bootstraps. **(3)** State.yaml schema bumps to v4 with `sprint.mode: parallel|sequential` — sequential mode uses [git-spice](https://github.com/abhinav/git-spice) to stack stories inside ONE shared worktree instead of N parallel ones. The umbrella branch and `aped-ship` topology stay identical; only the assembly inside differs.

Shipped as **PATCH per explicit user override** of the CLAUDE.md SemVer rule. Single PR, six commits including this release prep. The MINOR-worthy features (post-dispatch hook + sequential mode) ride along under the PATCH label this once; future similar deliveries land as MINOR.

### The numbers that matter

Source: `git diff v6.7.0..HEAD` on `packages/create-aped/`.

| Metric | Before (6.7.0) | After (6.7.5) | Δ |
|---|---|---|---|
| `aped-lead` check-in auto-approve success rate on quoted-key state.yaml | 0% (everything escalated) | gated by real reasons only | unblocked |
| Awk patterns that handle quoted YAML keys | 0/5 in state.yaml-aware scripts | 5/5 | full coverage |
| Worktree bootstrap after dispatch | manual `npm install` + `.env` copy | smart defaults or `post_dispatch_hook` | zero-step |
| Sprint topology options | parallel only | parallel + sequential (git-spice) | +1 |
| State.yaml schema versions | 1, 2, 3 | 1, 2, 3, 4 (v3→v4 idempotent migration) | +1 |
| Tests | 1882 | 1895 | +13 |

### What this means for builders

Sprint mode stops fighting you. If you cut a worktree manually (no `aped-sprint`), the check-in scripts no longer false-fail on the quoted keys you'd produce. If you let `aped-sprint dispatch` create the worktree, `npm install` + `.env` are already in place by the time you `cd` in. If your stories naturally depend on each other (frontend builds on backend, refactor builds on extraction), set `sprint.mode: sequential` and git-spice stacks them — one `node_modules`, one IDE workspace, `gs branch checkout` to switch active story. Both modes still PR to a single umbrella, and `aped-ship` is unchanged.

### Itemized changes

#### Fixed
- `check-auto-approve.sh`, `checkin.sh`, `check-active-worktrees.sh`, and `sync-state.sh` awk fallbacks now accept double-quoted YAML keys (`    "3-5":`). State.yaml v3+ writes numeric-leading story keys with quotes; the previous awk patterns matched `^    key:` literally and every `aped-lead` check-in escalated with "no worktree registered". 5 patterns patched, symmetric `"?` around the key.

#### Added
- `sprint.post_dispatch_hook: []` config knob. When empty, `sprint-dispatch.sh` runs smart defaults after the worktree is created: detect package-runner via `detect-package-runner.sh` (pnpm/yarn/bun/npm from lockfile), run `<runner> install` in the worktree, and copy `.env` from project root if `.env.example` is present in the worktree and `.env` is missing. Set to a non-empty array to override — each entry runs in the worktree via `bash -c`, smart defaults skipped. Best-effort: failures log via `log.sh` but never block dispatch.
- `sprint.mode: parallel|sequential` config knob (default `parallel`). `sequential` requires `git-spice` at dispatch time (verified by `gs --version | grep git-spice` so GhostScript at `/usr/bin/gs` on macOS doesn't false-match) and uses a single shared worktree where stories stack via `gs branch create`. HALTs with exit 5 + install link if `gs` is missing or not git-spice.
- State.yaml schema v4 (`src/templates/data/state.yaml.schema.v4.json`) adds `sprint.mode`, `sprint.stack_order`, `sprint.shared_worktree`. `migrate-state.sh` chains v3→v4 idempotently, seeds defaults (`mode: parallel`, `stack_order: []`) when absent, preserves any hand-set values. Backups land at `state.yaml.pre-v4-migration.bak` before mutation.
- WORKTREE marker now carries `sprint_mode:` (parallel or sequential) so future step-01 logic can disambiguate.
- `tests/sprint-dispatch-post-create.test.js` (5 cases) — smart-defaults run, pnpm picked from lockfile, `.env` copy, override bypasses smart defaults, failing install non-blocking.
- `tests/sprint-mode-sequential.test.js` (5 cases) — v3→v4 seeds defaults, v3→v4 preserves user values, HALT on missing/wrong `gs`, stack with `gs branch create`, parallel fallback when mode absent.
- `tests/sprint-scripts.test.js` quoted-key regression (3 cases): `check-auto-approve` worktree resolution, `check-auto-approve` deps extraction, `checkin` field_for_story.

#### Changed
- `aped-sprint/workflow.md` documents the two modes and the sprint-start branch — sequential mode creates the shared worktree + `gs init` once before any dispatch; per-story dispatch routes through `sprint-dispatch.sh` which reads `sprint.mode` itself.
- `docs/aped-workflow.md` "Latest stable" advances to v6.7.5 with the 6.7.0→6.7.5 summary line.
- `docs/aped-workflow.md` "Parallel sprint mode" section renamed to "Sprint mode (parallel + sequential, optional)" with both modes documented.
- `docs/TROUBLESHOOTING.md` adds entries 35 (quoted-key escalation), 36 (context-monitor disable knob precedence), 37 (git-spice install for sequential), 38 (marker-vs-current-branch in sequential).
- `README.md` sprint section mentions the two modes and the git-spice requirement for sequential.
- `validate-state.sh` recognizes schema v4 (KNOWN_SCHEMA_VERSIONS extends to "1 2 3 4"; top-level blocks, parallel_limit checks, umbrella checks all extended to v4).

## [6.7.0] - 2026-05-11

### **The agent finally sees the gauge it was burning.**

The statusline has shown context usage for releases — but only to the user. The agent itself had no signal, so it would happily start a deep-dive at 92% used. 6.7.0 ports `gsd-context-monitor` as an opt-in `PostToolUse` hook that reads the same transcript the statusline reads, computes used / limit / remaining from the last assistant turn's usage record, and injects `CONTEXT WARNING` (≤35% remaining) or `CONTEXT CRITICAL` (≤25%) directly into the conversation as `additionalContext`. Debounced 5 tool calls so it doesn't spam; severity escalation bypasses debounce so the upgrade from WARNING to CRITICAL fires instantly. The 6.6.0 generator pipeline pays off too — the standardization rolled the 6.4–6.7 doc drift back into alignment in one batch.

### The numbers that matter

Source: `git diff v6.6.0..HEAD` on `packages/create-aped/`.

| Metric | Before (6.6.0) | After (6.7.0) | Δ |
|---|---|---|---|
| Context-awareness channels for the agent | 0 (statusline = user-only) | 1 (advisory hook) | new channel |
| Optional hooks | 10 | 11 | +1 |
| Hook runtime tests | 0 dedicated | 11 (threshold + debounce + escalation + disable + reject + edges) | new gate |
| Docs out of sync with shipped version | 4 (workflow, classification, troubleshooting, README) | 0 | full catch-up |

### What this means for builders

Installing the hook is a one-liner: `aped-method context-monitor`. Disabling per-developer without touching the team config is another one-liner: drop `hooks.context_monitor: false` into `.aped/config.local.yaml` (gitignored, read with precedence over the team `config.yaml`). When the agent sees `CONTEXT CRITICAL`, it knows to surface the situation to the human and stop starting new complex work — the hook never blocks tool execution, it just delivers the missing signal.

### Itemized changes

#### Added
- `aped-method context-monitor` opt-in PostToolUse advisory hook (`src/templates/hooks/context-monitor.js`, ~175 LOC). Reads `transcript_path` from the hook payload, computes used = `input_tokens + cache_read_input_tokens + cache_creation_input_tokens` from the last assistant `usage` record, detects 1M context window when `model.id` contains `[1m]` (200k otherwise), emits WARNING ≤35% / CRITICAL ≤25%. Debounced 5 tool calls via `/tmp/aped-ctx-{sessionId}-warned.json` (treated stale after 60s). Severity escalation bypasses debounce. 10s stdin timeout. Rejects `session_id` containing path-traversal chars. Disable via `hooks.context_monitor: false` in `config.local.yaml` (per-developer, gitignored, read first) or `config.yaml` (team).
- `tests/context-monitor-install.test.js` — 5 install-shape contracts (template shape, path substitution, broad `.*` matcher, disable-via-config gate ordering, 1M context-window detection).
- `tests/context-monitor-runtime.test.js` — 11 runtime tests spawning the actual hook with synthetic transcripts: silent below threshold, WARNING at 65% used, CRITICAL at 75%, APED-aware message when `state.yaml` exists, 1M window detection, debounce, severity escalation, disable-via-config, path-traversal rejection, missing transcript, malformed JSON input.

#### Changed
- `docs/aped-workflow.md` "Latest stable" badge advanced from v6.3.3 (drift since 6.4.0) to v6.7.0 with a summary line covering the 6.4–6.7 cycle.
- `docs/skills-classification.md` count line corrected (`count (33)` → `count (35)`, matched the rest of the doc which already said 35 at line 85) + brief note about the v6.6.0 `.tmpl` generator.
- `docs/TROUBLESHOOTING.md` adds entries 33 (stale generated SKILL.md fix: edit the `.tmpl`, run `npm run gen:skill-docs`) and 34 (context-monitor disable knobs: per-developer via `config.local.yaml`, team via `config.yaml`, uninstall via `--uninstall`).
- `README.md` Optional hooks section lists `aped-method context-monitor` with its disable knobs and the 6.7.0+ marker.

## [6.6.0] - 2026-05-11

### **Boilerplate gets a generator, drift gets a gate.**

The four blocks that every disciplined APED skill repeats — activation guard, config preamble, language directive, halt-on-missing-config — used to live verbatim across 35 skill files. Edit one, hope the other 34 stayed in sync; the only enforcement was eyeballs. 6.6.0 hoists the canonical bodies into a `.tmpl → .md` generator (`scripts/gen-skill-docs.mjs`), gates regeneration with a freshness test on every `npm test`, and re-gates it again at `prepublishOnly`. Every skill in the tree now flows through the pipeline; the 8 workflow.md files that had drifted to a telegraphic shape get pulled back to the canonical 9-line block. Iron Law sections stay hand-written — the 6.5.0 ethos-citation lint already covers them.

### The numbers that matter

Source: `git diff v6.5.0..HEAD` on `packages/create-aped/`, plus the new test surface.

| Metric | Before (6.5.0) | After (6.6.0) | Δ |
|---|---|---|---|
| Sources of truth for boilerplate | 65+ inline copies across 35 files | 4 resolvers in one .mjs | -61 drift surfaces |
| Skills routed through generator | 0 | 35 | full coverage |
| Telegraphic preamble variants | 5+ in workflow.md | 0 | unified shape |
| Generator unit tests | 0 | 17 (`gen-skill-docs-unit.test.js`) | new gate |
| Freshness assertions (file-level) | 0 | 70+ (`gen-skill-docs-freshness.test.js`) | drift caught in CI |
| Total tests | 1789 | 1866 | +77 |

### What this means for builders

Editing an Iron-Law-adjacent block (the kind that ends every skill's `## On Activation`) is now a one-file change. Pick the resolver in `scripts/gen-skill-docs.mjs`, edit the body string, run `npm run gen:skill-docs`, commit the regenerated `.md`s. The freshness test catches anyone who edits a `.md` directly. `prepublishOnly` catches anyone who forgets to regenerate before publish. Three layers of "you can't drift this anymore", paid for once.

### Itemized changes

#### Added
- Skill template generator (`scripts/gen-skill-docs.mjs`) — pure-Node `.tmpl → .md` pipeline with four resolvers (`ACTIVATION_GUARD`, `CONFIG_PREAMBLE`, `CONFIG_PREAMBLE_INLINE:artefact`, `LANGUAGE_DIRECTIVE`). Scaffold-time placeholders (`{{APED_DIR}}`, `{{OUTPUT_DIR}}`, `{{CLI_VERSION}}`) pass through untouched. Unknown placeholders fail with `file:line`.
- Freshness gate — `tests/gen-skill-docs-freshness.test.js` re-runs the generator in-process and byte-compares every committed `.md` against its `.tmpl`. `prepublishOnly` runs the same check (`gen:skill-docs:check`) so stale output can't reach npm.
- Unit suite — `tests/gen-skill-docs-unit.test.js` pins the canonical resolver bodies, covers arity rejection (zero/empty/multi-arg), unknown-placeholder rejection with `file:line`, and frontmatter detection edges (CRLF, mid-file markdown HR).
- Smoke-pack `.tmpl` exclusion assertion (`scripts/smoke-pack.js`) — load-bearing safeguard since the `files` allowlist enumerates specific filenames per pattern; a careless `package.json` edit could otherwise ship `.tmpl` sources.

#### Changed
- Every boilerplate-bearing SKILL.md and workflow.md now ships with an `<!-- AUTO-GENERATED -->` marker immediately after frontmatter (or at file head when there is none). Body content is byte-identical to 6.5.0 for skills that already used the canonical shape.
- 8 workflow.md files (analyze, arch, brainstorm, debug, epics, prd, review, ux) had their telegraphic 1-line config preamble replaced by the canonical 9-line expanded form — same intent, `✅ YOU MUST` shape across the board.
- 2 SKILL.md files (aped-grill, aped-purge) standardized to the same inline-preamble shape as aped-glossary (drop the "upfront" insert; name the canonical artefact, `grill-summary.md` / `INDEX.md`).
- 5 guard-only SKILL.md (aped-checkpoint, aped-design-twice, aped-pre-mortem, aped-triage, aped-zoom-out) source from `.tmpl` with `{{ACTIVATION_GUARD}}` — every skill in the tree now flows through the generator.
- Generator placeholder regex requires ≥2 uppercase chars to avoid colliding with user-prose tokens like `{{N}}` / `{{M}}` that some skills emit verbatim in example output.
- Frontmatter detection is now CRLF-safe and anchored at file head so a mid-file `---` markdown HR can't shift the marker. Empty inline args and scaffold-time placeholders with args throw with `file:line`. The generator collects per-file errors and prints a diff for every stale `.md` (not just the first).
- `docs/dev/discovery-pattern.md` gains a "Boilerplate authoring (v6.6.0+)" section pointing future contributors at the `.tmpl` workflow and resolver list.

## [6.5.0] - 2026-05-11

### **APED's discipline gets a canonical home, and three install-time papercuts disappear.**

The Iron Laws — the non-negotiable directives at the top of every disciplined skill — used to live verbatim inside 14 separate files. Editing one risked drift; reading them required hopping. 6.5.0 hoists them into a single `ETHOS.md` shipped alongside every scaffold, with each skill keeping a one-line citation to its anchor. A lint test imports the schema from source so the verdict text can never silently diverge again. Three smaller install-time wins ride along: upgrade detection now auto-selects `update` in the interactive prompt, the smoke-pack tarball check derives required-paths from the source tree (no more 3.7.2-class missing-file regressions), and the routing rubric grows anti-triggers so phrases like "pr comment" stop bleeding from `aped-receive-review` into `aped-review`.

### The numbers that matter

Source: `git diff v6.4.1..HEAD` on `packages/create-aped/`, plus the canonical artefacts now scaffolded.

| Metric | Before (6.4.1) | After (6.5.0) | Δ |
|---|---|---|---|
| Iron Laws sources of truth | 14 (1 per skill) | 1 (`ETHOS.md`) + 14 citations | -13 drift surfaces |
| Iron-Law verdict drift coverage | 0 tests | 3 tests (`ethos-citation-lint`) | new lint |
| Tarball must-include checks | 7 (hand-curated) | ~60 (derived from `src/templates/skills/` + `hooks/`) | ~8× coverage, 0 hand-edits |
| Upgrade keystrokes (interactive) | 9 prompts | 1 Enter (auto-picks `update`) | -8 |
| Routing rubric assertions | 28 (positive only) | 33 (28 positive + 5 anti-triggers) | new failure class caught |

### What this means for builders

The `ETHOS.md` hoist is the foundation move for the next cycle's skill template generator (B2 in the audit backlog) — once duplication has a single home, a `.tmpl` pipeline can pull from it cleanly. Today's win is editorial: when you change an Iron Law, you change it once, and CI catches every skill that forgot to follow. The install-prompt and smoke-pack wins are pure ergonomics — they cost one session each, they make the product feel less like a tool you have to remember and more like one that meets you where you are.

### Itemized changes

#### Added

- `src/templates/ethos.md` ships into every scaffold at `<apedDir>/ETHOS.md`, sibling to skill dirs. Contains the canonical text + rationale of 13 skill Iron Laws plus a preamble on why APED has them.
- `tests/ethos-citation-lint.test.js` (3 cases) — asserts every skill `### Iron Law` section cites a valid ETHOS.md anchor, the verdict text in skills matches the verdict in ETHOS.md, and the file exposes all expected anchors.
- `tests/skill-routing-rubric.test.js` gains `ANTI_TRIGGERS` (5 cases) — assert phrases like `pr comment` / `review comment` / `audit` / `external ticket` / `review report` do NOT appear in `aped-review` / `aped-story` / `aped-prd` descriptions where they would over-match.

#### Changed

- 14 skill files (`aped-arch-audit`, `aped-debug`, `aped-design-twice`, `aped-dev`, `aped-glossary`, `aped-iterate`, `aped-prd`, `aped-pre-mortem`, `aped-receive-review`, `aped-review` × 2, `aped-skills/writing-discipline`, `aped-story`, `aped-triage`): Iron Law sections replaced with verdict + 1-line citation to `ETHOS.md`. `aped-review/steps/step-05-finalize.md` keeps its step-local Iron Laws sub-list inline (procedural, not skill-wide discipline) — this is documented in ETHOS.md and allowlisted in the lint.
- `src/index.js` interactive upgrade prompt now pre-selects `update` when a real upgrade is available (`semverCompare(CLI_VERSION, installed) > 0`); pre-selects `cancel` when versions match. Detected upgrade → one Enter to land in the right mode.
- `scripts/smoke-pack.js` derives the must-be-in-tarball list from a walk of `src/templates/skills/` + `src/templates/hooks/` + the ethos.md sentinel. New skills and hooks auto-extend coverage; only `visual-companion/` stays hand-curated.
- `package.json` `files` allowlist adds `src/templates/ethos.md` so the canonical doc actually ships.
- CHANGELOG format: this entry adopts a release-summary header (bold-verdict headline + lead + numbers table + audience close) for MINOR/MAJOR releases. PATCH entries continue in the previous compact `### Fixed — <prose>` form. The convention is documented in workspace `CLAUDE.md`.

## [6.4.1] - 2026-05-11

### Fixed — MCP-first flip cleanup

The v5.5.0 promise that "Prefer MCP" paths route through the APED MCP servers was doc-flipped: three coherent gaps made 60%+ of those paths fall through silently to file-edit fallback.

- `aped-ticket-server.mjs` `getProvider()` now normalizes `github-issues` → `github` and `gitlab-issues` → `gitlab` before its `KNOWN` check. Projects scaffolded with either long-form value no longer hit `UNKNOWN_PROVIDER` on every ticket call. Server-side only; the rest of the codebase keeps the long-form vocabulary (full unification is breaking 7.0 work).
- `aped_ticket.add_comment(ticket_id, body)` is now a registered MCP tool. It was called by `aped-dev` / `aped-story` / `aped-review` finalizers without existing in the server. GitHub impl runs `gh issue comment`; linear/jira/gitlab throw `PROVIDER_ERROR: not yet implemented` matching today's stub convention.
- `state-schema.mjs` `PHASES` now includes `ux` (passed by `aped-ux/step-07` against a schema that previously rejected it). `STATUSES` is EXPANDed with `done` (alias for `complete`), `review`, and `ready-for-dev` to admit the downstream-signal vocabulary skills already emit. `LEGAL_TRANSITIONS` extended accordingly. CANONICALIZE — picking one canonical name per state and rewriting the 5 skill call-sites — is scheduled for 6.5+.
- New `tests/mcp-vocab-roundtrip.test.js` scans skill files and asserts every `aped_state.advance` and `mcp__aped_ticket__*` call uses a vocab the live server schemas accept. Imports the constants from source (never hardcoded), so future schema changes auto-propagate to the lint.

Scope-out: A4 `ticket_sync` discriminated-union schema (breaking config change — deferred to 6.6/7.0 with `migrate-state.sh` v3→v4). ClickUp MCP adapter — separate cycle.

## [6.4.0] - 2026-05-11

### Added — ClickUp as a ticket_system option

- `--tickets=clickup` (and the matching install prompt option) wire a new BEFORE/DURING/AFTER block into `references/ticket-git-workflow.md`. Teams on ClickUp no longer have to scaffold with `ticket_system: none` and patch the guidance by hand.
- Scope is intentionally minimal: scaffold guidance + interactive prompt + CLI flag + README integrations row + cross-leakage ratchet in `tests/provider-variants.test.js`. No MCP adapter, no `ticket_sync` schema slot, no `aped-from-ticket` URL parser — runtime fetch/auto-link automations stay where they are.
- The block tells the user to reference the ClickUp task ID in commits (`feat(abc12345): …`) and paste the PR URL back as a task comment. An MCP-driven adapter will follow in a later release.

## [6.3.3] - 2026-05-08

### Changed — `disable --local` now also writes a gitignored `config.local.yaml` override

Lived experience surfaced the gap immediately after 6.3.2 shipped: `disable --local` only wrote `.aped/.DISABLED` and left `aped.enabled: true` in `config.yaml`. The activation guard halted skill bodies (correct), but the user couldn't see APED's disabled state by grepping config files — they had to flip `aped.enabled` and `skill_invocation_discipline.enabled` manually, only to find the manual edits propagated to the team on commit.

- `aped-method disable --local` now writes a second artefact: `.aped/config.local.yaml` (gitignored), with both `aped.enabled: false` and `skill_invocation_discipline.enabled: false`. The runtime guard is unchanged in *behavior* but reads this file with **precedence over `config.yaml`** — so the team-shared config can stay `enabled: true` while the per-developer override flips the runtime check.
- `check-enabled.sh` now reads (in order): `.aped/.DISABLED` marker → `.aped/config.local.yaml` → `.aped/config.yaml`. Local override takes precedence.
- `aped-method enable` removes both the marker AND `config.local.yaml`. The `.gitignore` lines are kept (future-proof guard).
- `aped-method status` reports `disabled-local` even when only `config.local.yaml` remains (e.g. user hand-deleted the marker).
- The `.gitignore` block written by `disable --local` now lists both `.aped/.DISABLED` and `.aped/config.local.yaml`, so neither propagates to the team.

CLAUDE.md is **not** auto-regenerated by `disable --local` (would risk a commit of the modified CLAUDE.md). The `skill_invocation_discipline.enabled: false` in the local override only affects the next `--update` regeneration; if you want the "Skill Invocation Discipline" block dropped from your CLAUDE.md too, hand-edit your local CLAUDE.md or use a `CLAUDE.local.md` (Claude Code reads it as supplemental and is gitignored by default).

### Fixed — config.yaml comment no longer claims `disable` flips `aped.enabled`

The `aped:` block comment in `config.yaml` previously said "Toggle via `aped-method disable` / `aped-method enable` — those subcommands also flip the frontmatter flag and write a snapshot." False since 6.2.0 — the implementation never touched `config.yaml`. Comment rewritten to reflect reality: `aped.enabled` is the alternative manual kill switch; the marker file (`.DISABLED`) is what `disable` writes; for per-developer suppression, `config.local.yaml` (gitignored, written by `disable --local`) takes precedence.

## [6.3.2] - 2026-05-07

### Added — Local-only disable mode (`aped-method disable --local`)

A per-developer disable that doesn't propagate to the team. Useful when one teammate wants Claude Code without APED routing in a project that the rest of the team uses with APED routing. Marker-only, gitignored, fully reversible.

- `aped-method disable --local` writes `.aped/.DISABLED` with a `mode: local` line, **does not** flip `disable-model-invocation: true` on any `SKILL.md`, **does not** write `.aped/.disable-snapshot.json`, and auto-appends `.aped/.DISABLED` to the project root `.gitignore` (creates the file if absent; in non-git dirs the gitignore step is skipped).
- Activation guard `check-enabled.sh` HALTs the skill body on the marker regardless of mode — runtime UX is identical to a full disable. Only the file footprint differs (1 file vs ~37, gitignored vs committed).
- `aped-method enable` reads the marker mode and either consumes the snapshot (full mode) or just removes the marker (local mode). The `.gitignore` line is left alone — future `disable --local` runs benefit from the guard.
- `aped-method status` adds a `disabled-local` state distinct from `disabled-stale` (marker present but no `mode:` line, legacy or corrupt).
- Mode-conflict refusal: `--local` against a full-disabled install (or vice-versa) exits non-zero with a clear "run aped-method enable first" message. Avoids hybrid states.
- Marker file format extended: `disabled_at: <ISO>` + `mode: <local|full>`. Pre-6.3.2 markers (single ISO line, no `mode:` key) read as legacy and continue to behave as before.

## [6.3.1] - 2026-05-07

### Fixed — `--update` orphan cleanup no longer flags installed opt-in features

`aped-method --update` (chantier U, 6.3.0) flagged legitimately-installed opt-in features as orphans because `getInstalledOptionalTemplates` only detected 3 of the 10 opt-in surfaces. Concrete impact on a real upgrade: hooks installed via `aped-method commit-gate` / `session-start` / `tdd-red-marker` / `worktree-scope`, the `aped-state` MCP server installed via `enable-mcp` (`mcp/aped-state-server.mjs` + `mcp/state-schema.mjs`), and `*.example` files under `.aped/` were all listed for deletion. Picking `[D]elete all` would have removed them from disk; the `.aped-backups/aped-{stamp}.tar.gz` tarball is the recovery path if anyone hit this.

- `getInstalledOptionalTemplates` now probes for every opt-in: statusline, safe-bash, post-edit-typescript (already covered) **plus** verify-claims, session-start, worktree-scope, tdd-red-marker, commit-gate, enable-mcp (`mcp/`), visual-companion (`visual-companion/`).
- Defense in depth: `computeOrphans` now treats `{{APED_DIR}}/hooks/`, `{{APED_DIR}}/mcp/`, `{{APED_DIR}}/visual-companion/`, and any `*.example` file as protected prefixes — never returned as orphans even if probe-detection misses an opt-in. The 12 stale `aped-review/steps/step-*.md` files from the 6.1→6.2 slim review redesign continue to be flagged correctly.

## [6.3.0] - 2026-05-07

### Added — Artefact contracts (story / epics / epic-context)

Markdown structural-schema DSL + first-cohort schemas + per-artefact validators. Producer-side gates **WARN-only** in 6.3.0 (rollout grace window, same playbook as the chantier S state.yaml schema in 6.2.0); ERROR escalation documented for 7.0.0.

- New DSL doc at `{{APED_DIR}}/data/markdown-schema.dsl.md` describes the manifest shape (`artefact_name`, `description`, `version`, `top_level`, `sections`) and the validator failure-shape contract.
- Three JSON schemas ship under `{{APED_DIR}}/data/`: `story.schema.json`, `epics.schema.json`, `epic-context.schema.json`. Schemas live alongside `state.yaml.schema.v3.json` (chantier S) — same shipping pattern.
- Three thin bash launchers ship under `{{APED_DIR}}/scripts/`: `validate-story.sh`, `validate-epics.sh`, `validate-epic-context.sh`. Each `exec node` the shared walker at `scripts/lib/markdown-schema-walk.mjs`.
- DSL field set is **locked** in 6.3.0 (per the spec's Boundaries). Pattern-based heading match (`heading_pattern`) and level-3 sub-section schemas are deferred to 6.4.0 — that's when validators tighten on epic-context's repeating `### Story X — done` blocks and on epics' story-key bullet format.

### Changed — Producer-side schema gates wired (WARN-only)

- `aped-story` step-06 (self-review) invokes `validate-story.sh` after the file write. On non-zero, surfaces the validator's stderr; advises re-run or hand-edit; does NOT advance state.yaml.
- `aped-story` step-02 (input discovery) invokes `validate-epic-context.sh` immediately after the cache is written or refreshed. On non-zero, surfaces drift; advises re-run aped-story (the cache is engine-owned).
- `aped-epics` step-07 (write output) invokes `validate-epics.sh` immediately after the `epics.md` write block, before the state.yaml advance. On non-zero, blocks the state advance (state stays at the prior phase).
- All three gates fail-soft on a missing validator (graceful skip-with-warn — same pattern as ajv-cli skip in `validate-state.sh`).
- `aped-purge` Status column gains a new value: `⚠ schema-violation`. When a canonical artefact has a validator and the validator exits non-zero, the INDEX row reflects the drift instead of `✓ present`. Read-only — `aped-purge` doesn't fix, the producing skill does.

### Fixed — `--update` now removes engine files orphaned by template renames

`aped-method --update` previously wrote new templates but left files that had been removed/renamed from the template set on disk. Concrete impact: upgrading from 6.1.x → 6.2.0 left the 12 old `aped-review/steps/step-*.md` files on disk alongside the 5 new ones (17 total), confusing the user and bloating the engine surface every release that changes a filename.

- `--update` now diffs templates vs disk under `{{APED_DIR}}/`, surfaces the orphan list, prompts `[D]elete all / [K]eep + allowlist / [C]ancel` (`--yes` auto-confirms `Delete all`), and writes an audit log to `{{APED_DIR}}/.update-orphans-{ISO}.log` before removing files.
- **Engine paths only.** `outputDir/` (artefacts), `{{APED_DIR}}/config.yaml`, `.disable-snapshot.json`, `.DISABLED`, `.archive/`, `checkins/`, `logs/`, `WORKTREE`, and `.update-allowlist` are never in scope.
- Per-project escape hatch: `{{APED_DIR}}/.update-allowlist` (one path per line, `#` comments allowed). `[K]eep + allowlist` appends orphan paths to it so future `--update` runs respect them.
- `--fresh` already wipes `apedDir/` upfront — orphan cleanup is `--update`-only.

## [6.2.0] - 2026-05-07

### Added — `aped-purge` doc hygiene + INDEX (35th skill)

`aped-` skills sometimes wrote project-specific reference docs (`migration-pattern-modules.md`, `migration-framework.md`, …) directly under `{{OUTPUT_DIR}}/`. Those files have no producer skill, no consumer, no entry point — they just sit there and the next `aped-status` doesn't even know they exist.

- New `aped-purge` skill walks `{{OUTPUT_DIR}}/`, classifies each entry as canonical / archived / allowlisted / unknown, regenerates `INDEX.md` (single entry point listing every artefact + status), and triages unknowns interactively per file: `[A]rchive` / `[I]nline into a canonical artefact` / `[K]eep+allowlist` (with rationale) / `[D]elete` (typed confirmation required) / `[S]kip`.
- Read-only by default — moves and deletes only happen on explicit user choice. `state.yaml` and the canon are protected from `[D]elete`.
- Stale-flag advisory surfaces gaps (e.g. `prd.md` edited but `epics-context/` not refreshed) without auto-running other skills.
- Compaction is **not** in v1 — moving done-epic caches to `.archive/` is a deferred follow-up.
- Skill catalog: 34 → 35 skills.

### Changed — Epic-context cache moves to `epics-context/` folder

Cleaner output-dir layout: `{{OUTPUT_DIR}}/epic-{N}-context.md` becomes `{{OUTPUT_DIR}}/epics-context/epic-{N}-context.md`. Producer (`aped-story`) and consumers (`aped-dev`, `aped-review`) updated; docs (workflow, phases, dev/discovery-pattern, INDEX) re-aligned. Existing v6.2.0-pre-rc projects moving from the flat path: `mkdir docs/aped/epics-context && mv docs/aped/epic-*-context.md docs/aped/epics-context/`.

### Fixed — Smoke (full tarball) tarball-e2e step-count threshold

CI workflow `tarball-e2e` asserted `STEP_COUNT >= 80` from the pre-slim count. After the `aped-review` slim redesign (12 → 5 steps) the count fell to 75; the threshold is loosened to 70 to match the new floor.

### Changed — `aped-review` slim redesign (6.2.0)

The previous review surface was 1456 lines, 12 sequential step files, 11 named specialists with overlapping scopes (Eva ↔ Aaron on AC matching; Marcus ↔ Diego on code quality; Hannah ↔ Eli on adversarial), and a 1 → 1.5 → 2 stage gate that serialised what could run in parallel. The Anthropic best-practices doc explicitly calls out that "the `aped-review` Lead role has high freedom"; the implementation was fighting that with low-freedom shepherding.

- **One method = one auditor.** Three replace eleven:
  - **Spec auditor** (folds Eva + Aaron) — every AC has a verbatim test, every `[x]` task has code evidence.
  - **Code auditor** (folds Marcus + Diego + Lucas + Kai + Sam) — file-surface aware (backend / frontend / infra / cross-layer). Security, performance, reliability, test quality, the 5 testing anti-patterns. The lens adapts to the surface detected in step 01; one prompt instead of five.
  - **Edge & hallucination auditor** (folds Hannah + Eli) — boundary conditions + production identifiers absent from the diff context.
  - **Aria** stays — visual review via React Grab MCP, frontend-only, conditional.
- **Single parallel dispatch.** No more Stage 1 sync gate. All auditors run in one Agent message. Spec NACK is triaged post-hoc — if Spec flags AC gaps, the Lead presents the [F]ix / [O]verride menu before merging the rest.
- **`bash git-audit.sh`** runs inline by the Lead — no longer a separate Rex subagent.
- **5 steps instead of 12** — setup / dispatch / merge+verify / decide+iterate / finalize.
- **Minimum-3-findings floor dropped** — padding produces false positives under pressure. If the auditors found fewer and the evidence is genuine, that's the answer; integrity beats inflation.
- **`review.parallel_reviewers` config knob is now inert** — kept in the seed for backwards-compat. Edge & hallucination is always-on, so the Stage 1.5 opt-in flag has no effect.

Surface: **1456 → 602 lines (−59%)** including the workflow, the SKILL stub, and the 5 step files. The reference docs (anthropic-best-practices.md) prescribed `under 500 lines`; we're now within range for the body and the steps each fit under 160.

### Changed — Epic-context cache becomes the canonical consumer-side artefact (6.2.0 C)

`aped-dev` and `aped-review` previously re-loaded the full PRD + UX + project-context at every story-scope invocation, even though `epic-{N}-context.md` was already on disk and meant to short-circuit exactly that. The "fresh-read discipline" hedge ("never trust a cached summary") fought the cache that was supposed to save tokens. Per Anthropic's progressive-disclosure guidance and BMAD's epic-context pattern, the cache *is* the source for cross-cutting epic knowledge — the consumers should trust it.

- `aped-story` is now the **canonical compiler** of `epic-{N}-context.md` (step-02 §4). The cache shape is template-strict so downstream consumers can parse it: Scope from PRD / Architecture references / UX references / Project context / Lessons / Previous stories — outcomes.
- `aped-dev` step-02 stops loading raw PRD / UX / project-context. Required inputs: story file ✱, epic-context cache ✱, `architecture.md` (full — patterns are LAW for dev), lessons, last done story of same epic. HALTs if cache absent — fix is to re-run `aped-story`, never to work around with raw loads.
- `aped-dev` step-04 strips its compile logic. The cache was already loaded in step-02; step-04 keeps story classification (single-layer / fullstack) and team dispatch.
- `aped-review` step-02 mirrors the same consumer shape. Architecture stays full-load (Pattern Compliance grades against it).
- `aped-review` step-11 appends a strict-template entry (`Decisions / Files / Contracts / Deviations`) to the cache's "Previous stories — outcomes" section when a story flips to `done`. The cache becomes an append-only journal of the epic; the next story's dev/review cycle inherits prior decisions without re-litigating them.
- Architecture stays primordial (always loaded fresh, full file) — only PRD / UX / project-context move into the cache. Pattern compliance during dev and review is grounded in `architecture.md`, not in a distillate.

Token win on a mid/late-epic story is roughly proportional to PRD + UX size; on an 8-story epic the saving compounds across all dev and review cycles.

### Added — Writing discipline reference for APED-generated artefacts

Skills that author commits, PR titles/bodies, code comments, review reports, or ticket comments previously had no shared rule. The agent defaulted to verbose technical inventories — file lists, test counts, "boundaries respected" checkboxes — that re-narrate what the diff already shows.

- New `aped-skills/writing-discipline.md` codifies the Iron Law: short, sharp, slightly human; diff proves the work, prose adds the *why*.
- Pointers added at the producing surfaces: `aped-dev` (commit + PR), `aped-debug` (post-mortem commit), `aped-ship` (sprint PR + ticket-close comments), `aped-review` (review report + finding comments + PR title/body), `aped-receive-review` (thread replies + fix commits), `aped-quick` (commit + PR + ticket comment), `aped-course` (scope-change ticket comment), `aped-from-ticket` (ticket-comment template), and the scaffolded `ticket-git-workflow.md` reference.
- PRDs, stories, architecture, retros, project-context are out of scope — those are structured specs by design.

### Changed — Skill bodies no longer cite external sources (6.2.0 R)

APED skill bodies preserved attribution prose from upstream sources (Pocock skills, Superpowers issues, "BMAD pattern", "Anthropic context-engineering", "Adapted from", "Translation of", "Lifted from"). Those sources don't ship with user projects — Claude routinely tried to "look up" the references and wasted context.

- Purged 17+ citations across 16 skill files (`aped-arch`, `aped-arch-audit`, `aped-brainstorm`, `aped-checkpoint`, `aped-context`, `aped-debug`, `aped-glossary`, `aped-grill`, `aped-review`, `aped-story`, `aped-write-skill`, `aped-zoom-out`). Technical content preserved; only the citation prose was dropped.
- New regression test `tests/no-external-attributions.test.js` walks `src/templates/skills/**/*.md` with a 9-token forbidden regex and an allowlist for `aped-skills/` reference docs which intentionally cite their origin.
- TROUBLESHOOTING §28 documents `npx aped-method --update` for users upgrading from pre-6.2.0 scaffolds.

### Added — Strict JSON Schema v3 for state.yaml (6.2.0 S, WARN-only)

`state.yaml v3` had no machine-checkable shape — observed drift in production projects included invented sub-blocks (`design_system`, `style_direction`, `councils_retired`, `ramp_tiering`), out-of-taxonomy phase statuses, free-form story fields (`verdict`, `review_notes`, `dev_completed_at`), heterogeneous-shape lists, and prose-laden YAML comments narrating descopes. None were caught by the soft `validate-state.sh`.

- New `src/templates/data/state.yaml.schema.v3.json` (JSON Schema draft 2020-12). Strict on `sprint.stories.<key>` and `pipeline.phases.<phase>` (additionalProperties: false). Permissive on `ticket_sync` / `backlog_future_scope` (provider-shape varies). Rejects `sprint.parallel_limit` / `sprint.review_limit` (moved to config.yaml in v3).
- Schema ships to `${APED_DIR}/data/state.yaml.schema.v3.json` via the references scaffold.
- `validate-state.sh` invokes `npx -y ajv-cli@^5` against the schema as the final check. **WARN-only in 6.2.0** — escalates to ERROR in 7.0.0 (one MINOR cycle of grace). Skips gracefully when `yq` / `npx` / network is unavailable (offline / sandboxed CI stays green).
- New `tests/state-schema-v3.test.js` (10 tests) — validates the seeded state.yaml against the schema, asserts drift fields are rejected, asserts provider-shape latitude on ticket_sync.
- New `tests/skill-body-state-fields.test.js` (270 tests) — every `sprint.stories.<key>.<field>` and `pipeline.phases.<phase>.<field>` mention in skill bodies must reference a field present in the schema. Catches drift propagation.
- `docs/aped-quickstart.md` §6.1 + `docs/TROUBLESHOOTING.md` §27 document the rollout + fix patterns.
- `ajv`, `ajv-formats`, `js-yaml` added as devDependencies (test-only — runtime uses `npx -y ajv-cli@^5`, no production deps added).

### Added — `aped-method disable / enable / status` subcommands (6.2.0 D)

Projects that no longer want APED auto-routing previously had no escape — the 20 ambient APED skills kept matching natural-language phrases via their `description:`. v6.2.0 ships an opt-in suppression mechanism with reversibility built in.

- `aped-method disable` flips `disable-model-invocation: true` on every `.aped/aped-*/SKILL.md`, snapshots the names of the 20 originally-unflagged skills to `.aped/.disable-snapshot.json`, and writes a `.aped/.DISABLED` marker. Idempotent.
- `aped-method enable` consumes the snapshot — only the originally-unflagged skills lose the line; the 14 originals stay flagged. Marker + snapshot are removed. If the snapshot is missing but the marker remains, a best-effort restore strips the flag from all skills.
- `aped-method status` reports `enabled` / `disabled` / `disabled (stale snapshot)` plus the last-toggle timestamp and skill counts (newly suppressed vs already opt-out).
- Defense-in-depth knob `aped.enabled` seeded in `config.yaml` (defaults `true`). Every skill body now starts with an activation guard line that runs `bash {{APED_DIR}}/scripts/check-enabled.sh`; non-zero exit prints `APED disabled — run aped-method enable` and HALTs even when the user explicitly types `/aped-X`.
- New helper `${APED_DIR}/scripts/check-enabled.sh` (no `yq` dependency — pure `awk`/`grep`) reads the `.DISABLED` marker first, then `aped.enabled` from `config.yaml`.
- 19 `workflow.md` and 15 standalone `SKILL.md` bodies received the activation guard line at the top of the body.
- New `tests/aped-disable.test.js` (10 tests) covers idempotency, snapshot fidelity, marker lifecycle, status output, and the best-effort restore path.

## [6.1.0] - 2026-05-07

### Added — Sprint-mode config knobs (schema v3)

`config.yaml` gains the blocks every sprint-mode skill assumed but the scaffolder never seeded:

- **`base_branch: main`** — single source of truth for the ref the umbrella is cut from and the ref `aped-ship` PRs against. Override per project for `develop` / `master` / `trunk` workflows. Pre-6.1.0 the value was *referenced* by `aped-sprint` and `aped-ship` but always silently fell back to the literal string `"main"`.
- **`sprint.parallel_limit` / `sprint.review_limit`** — moved from `state.yaml.sprint.*` (where they conflated preferences with runtime state) to `config.yaml.sprint.*`. Readers: config wins, state is the v2 fallback for unmigrated scaffolds.
- **`sprint.push_umbrella_on_create: true`** — gate for the auto-push of the freshly-created umbrella to origin. Set `false` on offline / branch-protected / solo workflows.
- **`sprint.merge_poll_timeout_seconds: 120`** — `aped-lead` polls `gh pr view --json state` until `MERGED` before tearing down the worktree (see Fixed §B2 below).
- **`review.parallel_reviewers: false`** — activates Hannah (Blind Hunter) / Eli (Edge Case Hunter) / Aaron (Acceptance Auditor) Stage 1.5 reviewers. Referenced by `aped-review/steps/step-03` since 4.x but never seeded; the trio silently never ran. 6.1.0 closes the gap.

### Changed — state.yaml schema v2 → v3 (auto-migrated)

- `validate-state.sh` accepts `1`, `2`, and `3`. **Migration is automatic** — `aped-method --update` runs `migrate-state.sh` which chains v1 → v2 → v3 in a single pass, idempotent on the head version.
- Per-step backups: `state.yaml.pre-v2-migration.bak`, `state.yaml.pre-v3-migration.bak`.
- v3 `validate-state.sh` refuses state files that still contain `sprint.parallel_limit` / `sprint.review_limit` (incomplete migration) or that have `sprint.active_epic` set without a `sprint.umbrella_branch` (broken sprint state).
- `migrate-state.sh` v2→v3 step also seeds `base_branch:`, `sprint.push_umbrella_on_create`, `sprint.merge_poll_timeout_seconds`, and `review.parallel_reviewers` in `config.yaml` if absent.

### Fixed — Sprint mode bugs

- **B1 — `aped-lead` `review-done` ordering**: the handler used to flip `mark-story-done` (status: done + delete worktree field) BEFORE merging the PR. On merge failure, state was left inconsistent (`status: done`, `merged_into_umbrella: false`, worktree on disk but field gone). New order: capture worktree+PR → merge → poll until `MERGED` → set `merged_into_umbrella: true` → `mark-story-done` → teardown. Order is load-bearing and documented inline.
- **B2 — `gh pr merge --auto` is fire-and-forget**: it returns success after enqueueing, not after merging. Teardown then ran while the PR was still pending checks. Lead now uses `gh pr merge --squash` (no `--auto`) and polls `gh pr view --json state` for `MERGED`. On timeout / `CLOSED` / failure: state stays at `status: review`, worktree stays on disk for recovery.
- **B3 — `aped-review` step-11 idempotent PR open**: `gh pr create` crashed on re-review when a PR already existed. The block now probes `gh pr view` first; on hit, it `gh pr edit`s the existing PR (and silently corrects the base if it points elsewhere).
- **B4 — Stage 1.5 reviewers**: see Added above. Real config block now seeded.
- **B5 — `base_branch`**: see Added above. Real config block now seeded.
- **B6 — `aped-ship` trap-protected git checkout**: the composite review (typecheck / lint / db-regen) now wraps `git checkout "$UMBRELLA"` in a trap that returns to the base branch on any exit/interrupt. No more "stranded on the umbrella" after an interrupted run.
- **B7 — `sprint-dispatch.sh` worktree path collision**: `WORKTREE_PATH` now keys on `<project>-<ticket>-<story-key>` instead of `<project>-<ticket>`. Stories sharing a parent ticket no longer collide on disk.
- **B8 — `validate-state.sh` structural sprint check**: catches broken state before downstream skills crash on it.

### Fixed — Audit script coverage

`scripts/check-pre-merge.sh`:
- `[Unreleased]` is now validated for non-emptiness when there are non-doc commits since the last tag (previously the script computed the count and never read it).
- `/aped-` self-reference scan walks the full skill body (`SKILL.md` + `workflow.md` + every `steps/*.md`) instead of just `SKILL.md`.
- New row 5: validates the 7 `docs/*.md` files are present, `skills-classification.md` skill count matches the actual file count, and `aped-quickstart.md` cites a version >= the current minor (catches the lived case where docs froze at v4.1.2 while code was on v5.5).
- README counter regex tolerates wording variants beyond `**N skills**`.
- SECURITY.md grep tolerates whitespace variations.

`scripts/lint-bash-discipline.sh` now also lints the **~25 scaffolded scripts embedded as strings in `src/templates/scripts.js`** by materializing them to a tmp dir via the exported `scripts()` function. Previously these were uncovered — exactly the surface where production regressions in 4.7.5 / 4.10.0 / 4.11.0 / 4.13.0 originated.

## [6.0.0] - 2026-05-01

### Added — `aped-glossary` skill (34th skill)

New soft-dep skill that maintains a project-wide domain glossary at `{{OUTPUT_DIR}}/glossary.md`. Pattern lifted from Matt Pocock's `CONTEXT.md` convention.

- Workflow: discover → extract candidate terms (NEW / DRIFT / STALE buckets) → per-term loop with one-question-at-a-time confirmation → write/revise glossary.md (append + revise, never rewrite) → notify downstream skills.
- Iron Law: **ONE WORD, ONE MEANING, ONE PLACE.** Synonyms get listed under `_Avoid:_` so future skill checks can flag drift.
- Trigger phrases: "build glossary", "update glossary", "domain dictionary", "shared language", "sharpen language", "canonicalize terms".
- Reads upstream artefacts (PRD, architecture, stories, project-context, brief) and any pre-existing `CONTEXT.md` at the project root. Writes only `{{OUTPUT_DIR}}/glossary.md`.

### Added — ADR sharding in `aped-arch`

Architectural decisions can now persist as separate ADR (Architecture Decision Record) files at `docs/aped/adr/000N-{slug}.md`, in addition to the rolling `architecture.md`. Pattern lifted from Matt Pocock's `docs/adr/` convention: keep the *that* and *why* of important decisions in stable, citable artefacts that survive `architecture.md` rewrites.

- New scaffolder template: `.aped/templates/adr.md` — minimal Pocock-style format (Context / Decision / Why, optional sections only when they add value).
- New scaffolder directory: `docs/aped/adr/.gitkeep` — empty placeholder; first ADR creates lazily.
- `aped-arch/steps/step-04-technology-decisions.md` and `step-05-council-dispatch.md` instruct the skill to write an ADR for every decision passing Pocock's three criteria (hard-to-reverse + surprising-without-context + real-trade-off). Council-dispatched decisions always qualify.
- `aped-arch/workflow.md` adds ADR sharding to the Critical Rules.
- `tests/adr-sharding.test.js` (5 cases) verifies the template + directory + skill body content.

### Added — Typed step I/O contracts

Every step file under `aped-X/steps/` now ships a YAML frontmatter declaring its inputs and outputs:

```yaml
---
step: <int>
reads: ["<path>"]
writes: ["<path>"]
mutates_state: <bool>
---
```

82 step files across the 10 BMAD-decomposed phase skills carry this contract. Path syntax uses a documented prefix set (`{{OUTPUT_DIR}}/...`, `state.yaml#...`, `git/...`, `tasks`, `subagent/...`, `mcp/...`, `ticket/{provider}`, etc.) — see `docs/dev/discovery-pattern.md` for the table.

`tests/step-io-contract-lint.test.js` enforces frontmatter presence + schema validity on every step file. Validates the same thesis as Anthropic's [code-execution-with-MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) (typed tools as first-class citizens) at the skill level — paving the way for a future `aped-step.execute(name, inputs)` MCP server.

### Fixed — npm tarball excluded the BMAD layout

Pre-6.0.0 the `package.json` `files` field matched only flat `src/templates/skills/*.md`. The BMAD migration silently dropped every step + workflow file from the published tarball — `npm install aped-method@6.0.0` would have produced a non-functional scaffold. Added explicit globs for `aped-*/SKILL.md` / `workflow.md` / `steps/` / `scripts/` / `references/`. Local `npm pack` now produces 177 files (was 42); the smoke workflow has a regression guard that fails if step count drops under 80.

### Fixed — release script counted only flat skills

`scripts/cut-release.sh` skill counter walked only the legacy flat-file glob. After this PR's BMAD migration the expression returned 0 against README's 34, blocking every future release. Fixed to count both layouts (mirrors `scripts/check-pre-merge.sh`). Regression test added.

### Fixed — `aped-review` Review Record location bug

`aped-review` could create a separate file at `{{OUTPUT_DIR}}/reviews/{story-key}-review.md` due to ambiguous prose at line 470 of the pre-6.0.0 skill. The Review Record is now explicitly and exclusively appended to the story file's `## Review Record` section. The completion-gate checklist (`checklist-review.md`) has a hard `[ ] **NO separate review file created** anywhere` item.

### BREAKING — skill structure migration to BMAD directory layout

**Every skill is now a directory.** Pre-6.0.0 flat `aped-X.md` files have been split into:

```
src/templates/skills/aped-X/
├── SKILL.md          # entrypoint (frontmatter + 1-line pointer)
├── workflow.md       # orchestrator (goal, role, critical rules, activation)
└── steps/
    ├── step-01-init.md
    ├── step-02-input-discovery.md
    └── ...
```

The Claude Code skill loader has supported both layouts since 4.4.0; existing scaffolds with flat `aped-X.md` continue to work, and `aped-method --update` will migrate them. The change is BREAKING because *projects/teams that imported APED skills directly into their own scaffolds via path-specific reads* now need to update their lookup to `aped-X/SKILL.md` (or use the `listSkillEntries` helper).

#### Why

The 5.x skills had grown to 656 lines (`aped-review`), 589 (`aped-epics`), 531 (`aped-dev`). Each skill loaded its full body into context every invocation, which meant later instructions (steps 11–13 of `aped-review`, the completion gate, the ticket-sync flow) were systematically de-prioritised by the model. The session at `d7ad50a3` showed `aped-review` skipping 5 of its 13 steps for exactly this reason.

The BMAD micro-file architecture (Pocock superpowers, Anthropic context-engineering) loads ONE step file at a time, ~80–150 lines each. The model never sees instructions for step N+1 while executing step N.

#### Decomposed skills (full BMAD step decomposition)

10 skills got the full treatment — `SKILL.md` + `workflow.md` + `steps/`:

- `aped-story` — 8 steps. **Branch creation gate moved here from `aped-dev`** (see "Branch gate moved" below).
- `aped-dev` — 8 steps. Branch verification (not creation), TDD cycle, verification gate, completion.
- `aped-review` — 12 steps. **Review-file bug fixed**: the Review Record goes ONLY in the story file. No `docs/reviews/...` separate file is ever created.
- `aped-epics` — 9 steps including ticket-system setup with sync-log auditability.
- `aped-arch` — 10 steps with the incremental tracking contract preserved (`current_subphase` advance after every gate).
- `aped-ux` — 7 steps. ANF (Assemble → Normalize → Fill) framework.
- `aped-prd` — 6 steps. Section-by-section authoring with A/P/C menu after each section.
- `aped-debug` — 9 steps. 6-phase Pocock diagnosis loop preserved.
- `aped-brainstorm` — 7 steps. Coaching dialogue (one technique element at a time).
- `aped-analyze` — 6 steps. 4 Discovery rounds + parallel research agents (Mary/Derek/Tom).

#### Directory-format only (content preserved as `workflow.md`)

24 skills converted to directory format with `SKILL.md` (frontmatter only) + `workflow.md` (full body). No step decomposition because content was already manageable, but the structure is now consistent across all 34 skills:

`aped-arch-audit`, `aped-from-ticket`, `aped-sprint`, `aped-retro`, `aped-ship`, `aped-prfaq`, `aped-receive-review`, `aped-lead`, `aped-iterate`, `aped-course`, `aped-elicit`, `aped-status`, `aped-qa`, `aped-context`, `aped-quick`, `aped-write-skill`, `aped-grill`, `aped-claude`, `aped-triage`, `aped-checkpoint`, `aped-pre-mortem`, `aped-design-twice`, `aped-zoom-out`, `aped-glossary`.

### Changed — Branch gate moved from aped-dev to aped-story

Pre-6.0.0, `aped-dev`'s blocker-halt gate refused to start implementation on `main` / `master`. From 6.0.0:

- `aped-story` (step 01 + step 03) is the ONLY skill that creates feature branches. It refuses to operate on `main` / `master` / `prod` / `production` / `develop` / `release/*` / detached HEAD, presents `[A]` (let me create the branch) / `[B]` (you do it yourself) menu.
- `aped-dev` (step 01) verifies the branch is a feature branch — does NOT create it. If the branch is protected, it HALTs and tells the user to run `aped-story` first.

This eliminates the race where `aped-dev` was both the branch-creation point AND the implementation point — meaning a story could ship without a branch if the user invoked dev directly.

### Added — Completion-gate checklists updated

`checklist-story.md`, `checklist-dev.md`, `checklist-review.md` rewritten to reflect:
- Branch refusal-on-main respected (story).
- Branch verified, NOT created (dev).
- Review Record in story file, NO separate review file (review).
- Stage 1.5 adversarial reviewers (Hannah/Eli/Aaron) handled (review).
- PR opened against `sprint.umbrella_branch`, NOT base (review).

### Test infrastructure

- `tests/_helpers/resolve-skills.js` — shared utility (`resolveSkillEntries`, `resolveSkillFullContent`, `readSkillContent`, `listSkillMdPaths`) so every test handles both layouts (legacy `aped-X.md` + 6.0.0 `aped-X/` directory) transparently.
- 12 tests updated to use the shared helper instead of hard-coded `aped-X.md` paths.
- `scripts/check-pre-merge.sh` skill counter walks both layouts (counts directory-based skills via `find -mindepth 2 -maxdepth 2 -name SKILL.md`).
- `src/templates/scripts.js` `buildSkillIndex` walks both layouts.
- 812 tests pass.

## [5.5.2] - 2026-05-01

### Changed

- **MCP-first flip in 6 skills** — `aped-dev`, `aped-prd`, `aped-arch`, `aped-epics`, `aped-story`, `aped-review` now default to MCP tools (`aped_state.advance`, `aped_validate.phase`, `aped_ticket.*`) with prose yq/bash fallback when MCP is unavailable. Previously MCP was mentioned as an option; now it's the primary path. Per Superpowers #1267: "deterministic steps written as prose are where compliance fails — script what can be scripted."

## [5.5.1] - 2026-05-01

### Fixed

- **`mergeSettings` lost `mcpServers` on sequential hook installs** — the settings.local.json merge function handled `hooks`, `permissions`, and `statusLine` but had no branch for `mcpServers`. When `enable-mcp` ran after other hooks (safe-bash, session-start, tdd-red-marker), the MCP server registration was silently dropped. All CI scaffold-e2e checks have been failing since v4.14.0 because of this. Fixed by adding `Object.assign(existing.mcpServers, incoming.mcpServers)` to the merge function.

## [5.5.0] - 2026-04-30

### Added

- **Completion Gate checklists for 16 skills** — each skill > 250 lines gets a companion `checklist-<name>.md` file under `aped-skills/`. The skill body's final section forces a fresh `Read` of the checklist before declaring DONE. Pattern from BMAD: separate checklist files re-inject completion criteria into context at the point where attention is lowest (Anthropic context-engineering). Skills: dev, story, review, prd, arch, epics, ux, ship, sprint, debug, brainstorm, analyze, from-ticket, receive-review, retro, prfaq.
- **`commit-gate` PostToolUse advisory hook** — after 5+ uncommitted file changes, emits advisory reminding the agent that aped-dev requires one commit per GREEN gate. Structural enforcement (Superpowers #463): compliance is detectable by artifact (uncommitted file count), not by honor system. Opt-in via `aped-method commit-gate`.
- **`session-start.sh` CLAUDE.md check** — warns loudly when `CLAUDE.md` is missing the `<!-- APED:START -->` block. Catches the worktree visibility issue where `CLAUDE.local.md` (gitignored) has the APED block but worktrees don't see it.
- **`checklists.js` template module** — generates 16 checklist files during scaffold, wired into `src/templates/index.js`.

## [5.4.0] - 2026-04-30

### Added

- **`aped-pre-mortem` skill** — structured pre-mortem before implementation. Assumes the project HAS ALREADY FAILED, works backwards through 5 failure categories (technical/scope/integration/process/user), ranks by likelihood × impact, produces mitigation table + pre-mortem report.
- **`aped-design-twice` skill** — dual design exploration. Forces two structurally different designs for the same requirement before committing. Trade-off matrix on 5 dimensions. Prevents premature lock-in.
- **Skill count**: 31 → 33. README updated.

## [5.3.0] - 2026-04-30

### Added

- **`aped-review.md` Stage 1.5 body edits** — skill body now references the merge-findings script and the 3 adversarial sub-agents (Hannah/Eli/Aaron). Opt-in via `review.parallel_reviewers: true` in config.yaml. Failure semantics documented (1/3 fail = continue, 0/3 = skip with warning).
- **Pocock XS: token visibility** — `aped-checkpoint.md` Step 1a surfaces session token usage and suggests `/clear` when >50% consumed.
- **Pocock XS: no PRD re-review** — `aped-prd.md` asks user intent when invoked on an existing PRD in the same session.
- **Pocock XS: PRD stop conditions** — 4 explicit stop conditions (user says done, 4 consecutive continues, oracle green, token budget >30k).

## [5.2.0] - 2026-04-30

### Added

- **oracle-dev.sh E030/E031/E032** — the 3 heavy anti-hallucination checks: E030 RED witness missing (checks dev-log.ndjson for `Confirmed RED` per new test file), E031 WARN paraphrased AC (no `verbatim from` comment above test blocks), E032 WARN hallucinated identifier (new symbols in src/ not found in story file).
- **`state-schema.mjs`** — single source of truth for state.yaml schema constants (TOP_LEVEL_KEYS, PHASES, STATUSES, LEGAL_TRANSITIONS, PHASE_ARTEFACTS). H2 fix: eliminates the drift between MCP allowlist and validate-state.sh. Both now import from one file.

### Changed

- **`aped-state-server.mjs`** — constants extracted to `state-schema.mjs` import. No runtime behavior change.
- **`mcpStateTemplates`** now produces 3 files (was 2): `state-schema.mjs`, `aped-state-server.mjs`, `settings.local.json`.

## [5.1.0] - 2026-04-30

### Added

- **`allowed-paths-scope.js` PreToolUse advisory hook** — reads the active skill's `allowed-paths` frontmatter and emits advisory when Write/Edit targets a file outside scope. Opt-in via `aped-method allowed-paths-scope`. The runtime that makes v5.0.0's frontmatter contract actionable.
- **Routing rubric extended** — 4 new trigger phrases: "triage" → aped-triage, "draft requirements" → aped-prd, "system design" → aped-arch, "small change" → aped-quick.

### Fixed

- **H8: 3 underspecified skill descriptions** — `aped-prd.md` (+draft requirements, product requirement, write the prd), `aped-arch.md` (+system design, design the architecture), `aped-quick.md` (+small change, just fix this).
- **README "Optional hooks" section** — added missing entries for `worktree-scope`, `tdd-red-marker`, `enable-mcp`, `allowed-paths-scope` (were documented in Operational commands but absent from the hooks section).

## [5.0.0] - 2026-04-30

### Added

- **`allowed-paths` frontmatter on all 31 skills** — every `aped-*.md` now declares `allowed-paths.write` and `allowed-paths.read-only` arrays. BREAKING: `tests/allowed-paths-frontmatter-lint.test.js` enforces presence — skills without the field fail CI.
- **`tests/allowed-paths-frontmatter-lint.test.js`** — lint that verifies every top-level skill has `allowed-paths` with `write` and `read-only` arrays (93 tests: 3 per skill × 31 skills).

### Fixed

- **oracle-dev.sh E036 test** — `git diff HEAD~1` was running in the repo cwd instead of the test sandbox. Fixed: tests now pass `{ cwd: sandbox }` to avoid environmental git state leaking into oracle checks.

## [4.20.0] - 2026-04-30

### Added

- **`aped_context.load(phase)` MCP tool** — returns the artefact bundle for a pipeline phase (file paths, sizes, existence). Replaces 5-7 round-trip Read calls in every skill's Setup block. Phase-to-artefact mapping covers all 9 pipeline phases.
- **Superpowers Red Flags in `aped-dev.md`** — #1096 capability substitution ("I'll create a helper" → write a migration), #989 frozen-codebase ("Let me check" → run `git log -1` freshness probe first).
- **Superpowers #1042 trigger-word lint extended** — `skill-no-cc-trigger-words.test.js` now flags "save plans to:", "save output to:", "write results to:" (harness auto-injects Write tool calls when skill body contains these directives).

### Changed

- MCP tool count: 7 → 8 (`aped_context.load` added). Phase-artefact mapping exported for test access.

## [4.19.0] - 2026-04-30

### Added

- **`aped-triage` skill** — issue triage state machine: intake → classify → route → close/defer. 6-step pipeline with scope check against current sprint/epic, evidence-based classification (REGRESSION/BUG/FEATURE/QUESTION/DUPLICATE), deterministic routing table, `.out-of-scope/` knowledge base for deferred items. Closes the "mismanaged out-of-scope queue" hallucination class.
- **README skill counter updated** — 30 → 31.

## [4.18.0] - 2026-04-30

### Added

- **`aped-review` Stage 1.5 merge-findings script** (`src/templates/scripts/aped-review/merge-findings.mjs`) — takes YAML findings from parallel sub-agent reviewers (Hannah/Eli/Aaron), deduplicates by `file:line:category`, assigns severity (BLOCKER > MAJOR > MINOR > NIT), produces a merged report. Pure Node, no runtime deps.
- **`tests/review-output-lint.test.js`** — locks the YAML schema for the merged review output.

## [4.17.0] - 2026-04-30

### Added

- **`aped-ticket` MCP server** (`src/templates/mcp/aped-ticket-server.mjs`) — provider-routed ticket adapter. 4 tools: `aped_ticket.create_issue`, `get_status`, `list_open`, `link_pr`. Provider routing via `config.yaml` `ticket_system` (github/linear/jira/gitlab/none). GitHub provider fully implemented via `gh` CLI; Linear/Jira/GitLab stubs with `PROVIDER_ERROR` for v4.18.0+. Failure codes: `TICKETS_DISABLED`, `UNKNOWN_PROVIDER`, `MISSING_AUTH`, `PROVIDER_ERROR`. Closes H4 "wrong-backend invention".

## [4.16.0] - 2026-04-30

### Added

- **`oracle-dev.sh`** (E030-E036) — TDD discipline oracle for dev phase. Checks: last-test-exit cache presence (E033), non-zero exit with dev-done status (E034), TDD inversion (E036 — src touched without tests).
- **`oracle-qa.sh`** (E042-E044) — test quality oracle. Checks: flaky markers `.skip/.only/.todo` in test tree (E042), stale last-test-exit >24h (E044 WARN).
- **`oracle-state.sh`** (E050-E055) — state.yaml shape oracle. Checks: unknown top-level keys vs canonical allowlist (E050), broken corrections_pointer (E053), lead.worktree set but marker missing (E055).
- **`aped_validate.phase` extended** — MCP tool now supports 6 phases: prd, arch, epics (4.12.0) + dev, qa, state (4.16.0).

## [4.15.0] - 2026-04-30

### Added

- **`aped_state.advance(phase, status)` MCP tool** — composed phase transition. Updates `pipeline.current_phase` + `pipeline.phases.<phase>.status` atomically under one lock. Validates against the canonical state machine (10 phases × 4 statuses × 7 legal transitions). Failure codes: `INVALID_PHASE`, `INVALID_STATUS`, `ILLEGAL_TRANSITION`, `CONFLICT`, `LOCK_CONTENTION`. Closes the "model invents YAML shape" hallucination class.
- **`aped_state.lock(scope, ttl_ms?)` / `aped_state.unlock(token)` MCP tools** — explicit cross-call mutex with token-based ownership. Lock writes `owner.json` sidecar inside `.mcp.lock/`; unlock requires the matching token. `TTL_TOO_LONG` rejected above 5 min. Closes the implicit-lock race in `aped-ship` Integration Check.
- **`aped_state.describe()` MCP tool** — returns canonical schema introspection: `top_level_keys[]`, `phases[]`, `statuses[]`, `legal_transitions[]`. Enables callers to validate transitions before calling `advance`.
- **`TOP_LEVEL_KEYS` extracted to module scope** — previously inlined in the `update` handler; now shared between `update`, `advance`, and `describe` for single-source-of-truth enforcement.

### Changed

- MCP tool count: 3 → 7 (`aped_state.get`, `update`, `advance`, `lock`, `unlock`, `describe`, `aped_validate.phase`).
- State machine constants (`PHASES`, `STATUSES`, `LEGAL_TRANSITIONS`) exported for test access.

## [4.14.0] - 2026-04-30

### Added

- **`scripts/cut-release.sh`** — single-shot release preparation script. Validates preconditions (clean tree, on main, in sync with origin), checks pre-merge checklist (CHANGELOG/README/SECURITY/skills), bumps version, rewrites CHANGELOG `[Unreleased]` → `[X.Y.Z] - DATE`, prints diff, then lists 5 manual steps for the user to execute. Per `feedback_review_before_push`: the script PREPARES, the user APPROVES.
- **`scripts/check-pre-merge.sh`** — automates the CLAUDE.md "Pre-Merge Checklist" 4-file validation (CHANGELOG categories, skill frontmatter `description:` + no `/aped-` self-refs, README skill counter, SECURITY.md supported version).
- **`scripts/lint-bash-discipline.sh`** — bash-fragility lint. Flags `grep -c` without `wc -l` (§5.1#2) and unwrapped grep under pipefail (§5.1#3) across all `.sh` files.
- **`tests/skill-routing-rubric.test.js`** — deterministic NL routing verification. Asserts each expected trigger phrase appears in the matching skill's `description:` frontmatter. No model invocation.
- **`tests/bash-discipline.test.js`** — runs the bash-discipline lint over every standalone `.sh` and every embedded script in `scripts.js`.
- **`tests/cut-release-script.test.js`** — validates release scripts exist, parse as valid bash, and pass on the current repo.
- **`.github/workflows/smoke.yml`** — full-tarball scaffold smoke on every PR + daily cron. Scaffolds from `npm pack` tarball, runs doctor, enables all opt-in subcommands, verifies MCP server registration.
- **`.github/workflows/nightly-npm.yml`** — daily cron that scaffolds from `aped-method@latest` on npm. Catches broken-tarball-on-npm within 24h.
- **scaffold-e2e.sh Phase 11 extended** — adds 6 previously-silent subcommands (`verify-claims`, `session-start`, `worktree-scope`, `tdd-red-marker`, `enable-mcp`, `visual-companion` banner check) to the CI scaffold harness.

### Fixed

- **5 residual `grep -c` fragility sites** in `scripts.js` (oracle-prd.sh, validate-ux.sh, sync-state.sh, ship-review.sh) — all converted to `{ grep … || true; } | wc -l | tr -d ' '` per §5.1 discipline. Eliminates the entire `grep -c` fragility class from shipped scripts.

## [4.13.1] - 2026-04-30

### Fixed

- **session-start.sh banner crash on 0-skill scaffolds** — `grep -cE … || echo 0` under `set -euo pipefail` produced `"0\n0"` when SKILL-INDEX.md had zero matching lines, crashing the integer comparison. Replaced with `{ grep -E … || true; } | wc -l | tr -d ' '` per §5.1 discipline.
- **validate-coverage.sh silent PASS on canonical hyphenated PRDs** — `grep -oE 'FR[0-9]+'` at 4 sites (validate-prd.sh lines 150/168, validate-coverage.sh lines 216/217) did not match the `FR-N` canonical form standardised in 4.7.6. PRDs using `FR-1` through `FR-N` got zero FR matches → silent PASS. Fixed to `FR-?[0-9]+` with normalization to `FR-N` for consistent comparison. Also hardened `grep -c .` arithmetic at lines 233/234.

## [4.13.0] - 2026-04-30

Phase 3 audit code-execution-with-mcp R1 absorption (agent #1). Eliminates the entire state.yaml hallucination class via a typed atomic-ops MCP server. Opt-in — pure-markdown APED stays unchanged.

### Added

- **`aped-method enable-mcp` opt-in MCP companion server** (`src/templates/mcp/aped-state-server.mjs`, `src/templates/optional-features.js#mcpStateTemplates`, `src/subcommands.js`, `src/index.js`). Exposes typed atomic ops on `state.yaml` to Claude Code over the MCP stdio protocol (vanilla Node implementation, no SDK dependency — protocol surface is `initialize` + `tools/list` + `tools/call` only). Three tools shipped:
  - **`aped_state.get(path?)`** — surgical read of a state.yaml subtree by dot-path. Returns `{ value, sha, schema_version }` where `sha` is a 16-char content hash the caller can pass back as `expect_sha`. Replaces 5-7 round-trip Read tool calls per skill Setup with a single typed call.
  - **`aped_state.update(path, value, expect_sha?)`** — atomic mutation. Acquires the MCP lock (mkdir-as-mutex at `<apedDir>/.mcp.lock`, 30s TTL with stale-lock reaping), validates the top-level key against the canonical schema allowlist (`schema_version`, `pipeline`, `sprint`, `corrections_pointer`, `corrections_count`, `lead`, `mcp` — `pipline.phases…` typo would fail-fast with `SCHEMA_REJECT` instead of silently creating a new top-level YAML key), writes via `yq` subprocess, returns `{ ok, sha_before, sha_after, path, value }`. Optional `expect_sha` provides optimistic concurrency: mismatch fails with `CONFLICT` instead of overwriting.
  - **`aped_validate.phase(name)`** — wraps the 4.12.0 oracle scripts (`oracle-prd.sh` / `oracle-arch.sh` / `oracle-epics.sh`) in a typed call. Returns `{ ok, phase, oracle, violations: [{code, message}, …], summary }` parsed from `ERROR <code>: <reason>` stdout lines.
  - **Storage**: state.yaml at `<projectRoot>/<output_path>/state.yaml` (per `config.yaml`). YAML manipulation via `yq` subprocess (already a hard-required APED dep — re-using keeps the dep surface unchanged).
  - **Failure modes** (all return MCP errors with structured codes — never crash the server): `NO_YQ`, `NO_STATE`, `BAD_INPUT`, `SCHEMA_REJECT`, `CONFLICT`, `LOCK_CONTENTION`, `NO_ORACLE`.
  - **NOT shipped** (deliberately deferred to v4.14.0+): `aped_state.advance` (composed phase transition), `aped_state.lock`/`unlock` (explicit multi-step ops), `aped_context.load(phase)` (typed bundle replacing 5-7 Reads), `aped_ticket` adapter. Each warrants its own focused minor.
  - Pinned by `tests/mcp-state-server.test.js` (14 tests covering protocol surface, get/update/validate semantics, schema-reject, expect_sha CONFLICT) + `tests/mcp-state-install.test.js` (5 tests for template shape, apedDir substitution, allowlist presence, protocol version lock).
- **`aped-arch.md` Self-review** — Oracle Pass step now mentions `aped_validate.phase(phase: "arch")` as the typed equivalent for MCP-enabled installs.

### Changed

- **`package.json` `files` array** — adds `src/templates/mcp/*.mjs` so the MCP server ships in the npm tarball.
- **`package.json` `check` script** — `node --check` extended to `src/templates/mcp/*.mjs`.
- **README** — `Maintenance & optional add-ons` and `Operational commands` sections document `aped-method enable-mcp`.
- **SECURITY.md supported version** — `4.12.x ✓ / < 4.12 ✗` → `4.13.x ✓ / < 4.13 ✗`.

## [4.12.1] - 2026-04-30

User-driven patch. session-start hook was silent — users couldn't tell whether it fired. Now emits a user-visible banner via `systemMessage` per CC hooks spec.

### Fixed

- **`aped-method session-start` hook was silent on the user side** (`src/templates/hooks/session-start.sh`). Pre-4.12.1 the hook only emitted `hookSpecificOutput.additionalContext` (the SKILL-INDEX content, agent-side); the user couldn't tell whether the hook actually fired. Per CC docs ([code.claude.com/docs/en/hooks](https://code.claude.com/docs/en/hooks)), the `systemMessage` JSON field is shown to the user. The hook now emits both: `additionalContext` (unchanged — full SKILL-INDEX.md to Claude's context) **and** `systemMessage` (a one-line user-visible banner: `✓ APED v<X.Y.Z> ready · N skills indexed · tickets: <provider> · git: <provider>`). Skill count is parsed from `^- aped-` lines in `SKILL-INDEX.md`. Version + ticket / git providers are read from `<apedDir>/config.yaml` via a tiny pure-bash YAML reader (no yq dependency, since yq is not always available at session-start time). Gracefully degrades when fields are missing: empty version slot, "tickets" / "git" segments dropped if absent. Pinned by `tests/session-start-banner.test.js` (9 tests covering banner format, version slot, skill count, provider segments, missing-config fallback, JSON well-formedness, escape safety).

## [4.12.0] - 2026-04-30

Phase 3 audit C-compiler R1 absorption (agent #3). Three deterministic phase verifiers ship with the C-compiler `ERROR <code>: <reason>` convention. Skills cite the oracle in their Self-review / Validation section as canonical pre-merge gate; legacy `validate-*.sh` kept for backwards compat.

### Added

- **Oracle scripts (3 of 6)** — C-compiler-convention deterministic phase verifiers (`src/templates/scripts.js`). Each script wraps or extends an existing `validate-*.sh` and produces output as `ERROR <code>: <reason>` per line so any grep pipeline can find violations without natural-language parsing. The article (anthropic.com/engineering/building-a-c-compiler) explains the convention: *"if there are errors, Claude should write ERROR and put the reason on the same line so grep will find it."* Skills cite the oracle in their Self-review / Validation section as the canonical pre-merge check; legacy `validate-*.sh` kept for backwards compatibility.
  - **`oracle-prd.sh`** at `<apedDir>/aped-prd/scripts/oracle-prd.sh`. Verifies E001 file-exists, E002 required sections present, E003 FR count 10-80, E004 hyphenated FR form (4.7.6 normalisation lock), E006 no anti-pattern words in FR text, E007 NFR has measurable threshold (number + unit).
  - **`oracle-arch.sh`** at `<apedDir>/aped-arch/scripts/oracle-arch.sh`. NEW (no legacy predecessor). Verifies E010 every PRD FR is referenced in arch, E011 component has Owner field, E012 component has Tech stack field, E013 ADR template fields filled.
  - **`oracle-epics.sh`** at `<apedDir>/aped-epics/scripts/oracle-epics.sh`. Wraps validate-coverage.sh. Verifies E020 every PRD FR covered by ≥1 epic, E021 every epic has ≥1 story.
- **`tests/oracle-scripts.test.js`** — 15 tests across the 3 oracles: manifest shape, exit-code-on-missing-file, error-code-per-failure-mode, OK-on-clean-input.

### Changed

- **`aped-prd.md` Validation section** — runs `oracle-prd.sh` alongside the legacy `validate-prd.sh`. Lists all 6 error codes (E001-E007) and their fixes. Do not ship the PRD until `oracle-prd.sh` exits 0.
- **`aped-arch.md` Self-review checklist** — new `[ ] Oracle pass` step running `oracle-arch.sh`. Surface any `ERROR Eddd:` line verbatim to the user and HALT.
- **`aped-epics.md` Validation section** — runs `oracle-epics.sh` alongside `validate-coverage.sh`. Both E020 (uncovered FR) and E021 (empty epic) block downstream aped-story / aped-dev.
- **SECURITY.md supported version** — `4.11.x ✓ / < 4.11 ✗` → `4.12.x ✓ / < 4.12 ✗`. Users on 4.11 or earlier should upgrade.

## [4.11.0] - 2026-04-30

Phase 3 superpowers Tier 7 absorption (issues #1098, #1233, #1234, #1266, #1294 — closed by Jesse 2026-04 in superpowers, now in APED). Pure skill-body discipline + lints. No engine, no hooks.

### Changed

- **`aped-brainstorm` Phase 4 Convergence — per-survivor grounding table mandatory before recommending** (`src/templates/skills/aped-brainstorm.md`). Pocock workshop convergence trap (superpowers issue #1266 — recommendations flip when followed up because the first pass was vibing). Each surviving idea now requires a 4-row table: Assumptions / Failure modes / Disqualifiers / Evidence basis. "Strong intuition" is explicitly NOT a valid evidence basis. Survivors whose evidence basis is "first principles" auto-flag for `aped-grill` before downstream PRD/arch handoff.
- **`aped-brainstorm` Phase 5 Output — Assumptions / Unknowns / Out-of-scope blocks mandatory** (`src/templates/skills/aped-brainstorm.md`). Superpowers issue #1098 (brainstorm sessions historically dropped the unstated decisions a downstream PRD/arch agent had to re-discover). The output template now requires three named blocks: `## Assumptions in play` (with sources), `## Unknowns surfaced` (with recommended owner), `## Out of scope (declared during brainstorm)`. Each Top Survivor entry echoes the 4-row grounding table from Phase 4. Downstream `aped-prd` / `aped-arch` MUST NOT treat an absent block as "no assumptions" — they verify by reading.
- **`aped-brainstorm` Placeholder scan — bare deferrals without successors flagged** (`src/templates/skills/aped-brainstorm.md`). Superpowers issue #1294 (drift through unowned deferrals). Phrases like "later" / "when X comes up" / "someone will pick this up" are placeholders unless paired with a concrete successor (follow-up ticket ID, `aped-grill` handoff, or explicit `## Out of scope` entry).
- **`aped-story` — new `## Step 0: Quote current symbols` section before `## File structure design`** (`src/templates/skills/aped-story.md`). Superpowers issue #1234 (lessons absorbed by Jesse 2026-04 but not by APED until 4.11.0): "the most common plan-vs-reality mismatch is the writer's mental model of the code differing from the actual code at write time." For any task that modifies existing code, the story Dev Notes must include a verbatim quoted block of the current symbol(s) being changed (function signature, type definition, exported constant, current return shape, current error path). Greenfield stories must explicitly state `### Existing code: none — this is a new file.` Silent skip is the bug pattern this section closes.
- **`aped-dev` — new "Verbatim spec-quote rule" in TDD section** (`src/templates/skills/aped-dev.md`). Superpowers issue #1233. Above each test AND each non-trivial code block for an AC, paste the literal AC text as a comment (3 lines) with the format `// AC-N (verbatim from story X-Y-key:lineN): <full text>`. Vague ACs that resist verbatim quoting are story bugs — surface via `aped-story --refine`, never invent your own clearer wording.
- **SECURITY.md supported version** — `4.10.x ✓ / < 4.10 ✗` → `4.11.x ✓ / < 4.11 ✗`. Users on 4.10 or earlier should upgrade.

### Added

- **`tests/superpowers-tier7-absorption.test.js`** — locks the four 4.11.0 skill-body disciplines: aped-brainstorm Phase 4 grounding table + first-principles → aped-grill escalation; aped-brainstorm Phase 5 Assumptions/Unknowns/Out-of-scope blocks; aped-brainstorm successor enforcement on placeholder scan; aped-story Step 0 ordering + greenfield no-silent-skip; aped-dev verbatim spec-quote rule. Each assertion uses semantic-anchor regex (not exact-string) so future copy-edits don't break gratuitously.

## [4.10.0] - 2026-04-30

Phase 3 Pocock workshop absorption — H5 deferred → shipped. Opt-in PostToolUse advisory hook that automates the `Confirmed RED:` witness check from 4.8.0. No engine changes, additive only — existing installs unaffected unless the user opts in via `aped-method tdd-red-marker`.

### Added

- **`aped-method tdd-red-marker` opt-in PostToolUse advisory hook** (`src/templates/hooks/tdd-red-marker.js`, `src/templates/optional-features.js#tddRedMarkerTemplates`, `src/subcommands.js`, `src/index.js`). Pocock workshop discipline (L1742-1769): TDD requires watching the test fail before writing the implementation. The 4.8.0 `aped-dev` RED phase requires the agent to emit a literal `Confirmed RED: <test> failed at <file:line> — <reason>` token before any GREEN-phase Edit. This hook automates the witness check: PostToolUse on Write/Edit/MultiEdit; if the target is a non-test file (production code) AND the recent transcript shows a recent test-file edit AND no `Confirmed RED:` token between them, emit advisory via `additionalContext`. Test-path detection via 13 regex patterns (`.test.{ts,tsx,js,jsx}`, `.spec.{ts,tsx,js,jsx}`, `_test.{go,py}`, `test_*.py`, `.e2e.{ts,tsx}`, `.cy.{ts,tsx}`, `/__tests__/`, `/tests/`, `/spec/`, `/specs/`). Neutral files (markdown, json, yaml, toml, lock, .env, CHANGELOG, README, anything under `.aped/`) bypass the check entirely. Same install template pattern as `worktree-scope` (4.7.0) and `verify-claims` (4.0.0). 6-second timeout (Node cold-start + 200-line transcript tail + regex scan). Advisory only — never blocks. Pinned by `tests/tdd-red-marker-hook.test.js` (10 behavioural tests) and `tests/tdd-red-marker-install.test.js` (4 template-shape tests). Refs: Phase 2 H5 deferred → Phase 3 audit Pocock transcript Top 5 #1 + #2.

### Changed

- **README.md** — `## Maintenance & optional add-ons` and `## Operational commands` sections list the new `aped-method tdd-red-marker` subcommand. Three lines of doc + one line in each block.
- **SECURITY.md supported version** — `4.9.x ✓ / < 4.9 ✗` → `4.10.x ✓ / < 4.10 ✗`. Users on 4.9 or earlier should upgrade.

## [4.9.0] - 2026-04-30

Phase 3 audit residue MINOR. Five hallucination classes closed via deterministic scripts + skill-body discipline + lints. No engine changes, no opt-in hooks, no new top-level skills — pure-additive.

### Added

- **`scripts/detect-package-runner.sh` — deterministic package runner detection** (`src/templates/scripts.js`). Replaces four "or equivalent" hallucination sites in `aped-ship.md` (typecheck command) and `aped-dev.md` (monorepo workspace name + dev server). Decision tree is pure: `bun.lockb` → bun, `pnpm-lock.yaml` → pnpm, `yarn.lock` → yarn, `package-lock.json` or no lockfile → npm. Caller pattern: `PKG=$(bash {{APED_DIR}}/scripts/detect-package-runner.sh) && "$PKG" run typecheck`. Exit code 2 with stderr `ERROR: no package.json …` when called outside a JS project. Pinned by `tests/detect-package-runner-script.test.js` (10 tests covering manifest shape, all 4 lockfile paths, precedence when multiple lockfiles co-exist, default-to-cwd behaviour, skill-body-no-longer-says-equivalent regression check). Refs: Phase 3 audit H18.
- **Anti-Claude-Code-trigger-word lint** (`tests/skill-no-cc-trigger-words.test.js`). Generalised from superpowers issue #1283 (the systematic-debugging skill body literally contained "Ultrathink this" — silently picked up by Claude Code's keyword scanner on every invocation). APED is clean today (0 hits across all 30 skills); this lint locks the absence so future skill additions cannot silently re-introduce the footgun. `TRIGGER_WORDS` covers `ultrathink`, `ultra-think`, `think hard/harder/deeply`, `megathink`, `mega-think`, `think a lot`. Add to the list when Anthropic ships new keywords.
- **`tests/last-test-exit-discipline.test.js`** — locks the 5-skill standardisation on `.aped/.last-test-exit` as the canonical test-pass evidence file. Closes the H21 hallucination class (each skill picks a different cache file at runtime, all of them imaginary).
- **`tests/skill-existence-assertion.test.js`** — locks the explicit "if state.yaml is absent" / "if .aped/.last-test-exit is absent" fallback branches in 4 skills. Closes the H11 implicit-state-assumption class.

### Changed

- **`aped-status.md` Step 1** — replace "the last test log is fresh (< 10 min old)" prose (pre-4.9.0 hallucinated cache path) with explicit `<worktree>/.aped/.last-test-exit` canonical read. State.yaml read now has explicit "if absent → no state.yaml — pipeline not started yet" halt; do NOT invent a phase or fabricate a dashboard.
- **`aped-qa.md` Test Coverage Report** — `run-tests.sh` invocation now followed by explicit `.aped/.last-test-exit` exit-code check. *"Do NOT report 'QA complete' based on a 'looks like it passed' reading of stdout."* The canonical evidence is the cache file.
- **`aped-quick.md` Self-Review checklist** — every gate now requires fresh evidence pasted in this message (Iron Law from `aped-review.md` applied to the quick path). `[ ] Tests pass` upgraded to `cat .aped/.last-test-exit` returned `0` AND test files touched.
- **`aped-retro.md` Phase 6 Readiness** — "All tests passing? Coverage sufficient?" now followed by "Verify, don't assume — `cat .aped/.last-test-exit` should return `0`". If absent or stale (>1 day for a retro), run tests before asserting.
- **`aped-debug.md` Discovery** — `.aped/.last-test-exit` is no longer "if captured" but "canonical exit-code cache". Added explicit fallback: if absent, run `bash {{APED_DIR}}/aped-dev/scripts/run-tests.sh` once before continuing — debugging from a missing test signal is debugging in the dark.
- **`aped-ship.md` § 3 typecheck** — uses `PKG=$(bash {{APED_DIR}}/scripts/detect-package-runner.sh)` instead of `pnpm typecheck`. Comment about the 4 pre-4.9.0 "or equivalent" hallucinations preserved as a discipline anchor.
- **`aped-dev.md`** — two "or equivalent" sites (line 303 monorepo `packages/contract`, line 343 dev server) replaced with deterministic detection. The `packages/contract` line points to reading `package.json` `workspaces` glob / `turbo.json` / `pnpm-workspace.yaml`; the dev-server line uses `detect-package-runner.sh`.
- **`aped-zoom-out.md`** — explicit "Missing artefacts are signal, not error" paragraph. State.yaml absent = pre-pipeline; `lessons.md` absent = no logged decisions. Each output bullet must cite the source it drew from; bullets backed by no source are forbidden.
- **SECURITY.md supported version** — `4.8.x ✓ / < 4.8 ✗` → `4.9.x ✓ / < 4.9 ✗`.

## [4.8.0] - 2026-04-30

Phase 3 Pocock workshop transcript absorption. Five surgical edits to existing skills + one new alignment skill. No engine work, no opt-in hooks — pure-additive MINOR. Bundled with the routing-improvements + audit-residue work that didn't fit the 4.7.6 patch surface.

### Added

- **`aped-grill` skill — Pocock-style relentless one-question alignment** (`src/templates/skills/aped-grill.md`). Pins down a half-formed product idea, plan, or refactor by asking ONE concrete question per turn, each targeting an unstated decision the user hasn't made. Loads any prior PRD / arch / CONTEXT.md / pasted ticket as grounding; if none exist, surfaces "cold-start grill" explicitly. Stop conditions: (a) no new meaningful question for two consecutive turns, (b) token budget exceeds 25k since grill start (Pocock workshop ceiling — past this the model enters the dumb zone, L93-108 + L777-787), (c) user halt, (d) five consecutive `out-of-scope` tags = reframing detected. Emits `grill-summary.md` with `decided` / `deferred` / `out-of-scope` sections + `assumptions in play` + `suggested next skill` (one of `aped-prd` / `aped-arch` / `aped-brainstorm` / re-grill). `disable-model-invocation: true` — explicit user invocation only. Cross-link in `aped-prd.md` On Activation: when no upstream artefact exists, recommend `aped-grill` first. Skill count: 29 → 30. Ref: Phase 3 audit Pocock transcript Top 5 #5.
- **TDD `Confirmed RED:` witness token requirement in aped-dev RED phase** (`src/templates/skills/aped-dev.md`). After running tests, the next assistant message MUST contain a single line `Confirmed RED: <test-name> failed at <file:line> — <reason>` where `<reason>` is the actual error from the test runner, not a paraphrase. Pocock's discipline (workshop L1742-1769): *"It tends to try to cheat at the tests because it's sort of doing it in layers"* — the witness token makes cheating mechanically harder. Skip only when continuing GREEN on an already-RED test in the same session. Pinned by `tests/schema-identifier-grounding.test.js`. Refs: Phase 2 H5 deferred → Phase 3 audit Pocock transcript Top 5 #1.
- **Schema-identifier grounding rule in aped-dev RED phase** (`src/templates/skills/aped-dev.md`). Before writing ANY migration / table name / column name / enum value / API path, grep the upstream story file and PRD for that exact identifier (case-sensitive). If the literal name does not appear verbatim in either source, HALT and ask the user — never invent. Closes the canonical hallucination class from Pocock workshop L1858-1866 (agent invented a `point_events` table never mentioned in any PRD/story). Pinned by `tests/schema-identifier-grounding.test.js`. Refs: Phase 3 audit Pocock transcript Top 5 #4.
- **Drift-trigger section in aped-checkpoint** (`src/templates/skills/aped-checkpoint.md`). New `## Step 1b: Drift triggers — read your own last 5 turns` runs before Step 2 summary. Five trigger rows: wrong artefact location, horizontal slice, wrong-backend invocation, test-pass without RED witness, schema/identifier invention. Any single trigger HALTs and re-anchors with file:line evidence — Pocock-style inline correction (workshop L1180-1198, L1338-1347), not "interesting observation". Pinned by `tests/schema-identifier-grounding.test.js`. Refs: Phase 3 audit Pocock transcript Top 5 #3.
- **`tests/schema-identifier-grounding.test.js`** — locks the four 4.8.0 skill-body discipline anchors (Confirmed RED token, schema grounding, fresh-context hard stop in aped-review, drift triggers in aped-checkpoint, aped-grill stop conditions). Each assertion checks a specific semantic anchor (regex on the discipline phrasing) so future copy-edits don't break tests gratuitously while still failing if the discipline is dropped.

### Changed

- **aped-review fresh-context hard stop in same-session reviews** (`src/templates/skills/aped-review.md` Step 1 fresh-read discipline block). If the reviewer is running in the same Claude session that just implemented the story, abort immediately and surface "Reviewer must run fresh — prior implementation context will bias the review. Run `/clear` then re-invoke `aped-review`." Pocock's discipline (workshop L1697-1722): *"the reviewer will be dumber than the thing that actually implemented it"*. Closes Phase 2 H9 (originally marked "already covered by aped-receive-review 6-step pattern" — but the explicit hard-stop on shared-session reviewers was never written into aped-review itself). Pinned by `tests/schema-identifier-grounding.test.js`.
- **aped-checkpoint state.yaml read has explicit fallback for absent state** (`src/templates/skills/aped-checkpoint.md` Step 1). On greenfield mid-flight (no state.yaml yet), report "no state.yaml — pre-pipeline checkpoint" and continue with git-only inputs; do not invent a phase. Refs: Phase 3 audit H11 (file-existence assertion).
- **`tests/skill-cross-ref-lint.test.js` KNOWN_SUFFIXES** extended with `grill` so future skill bodies that mention it via the bare form get flagged at lint time.
- **README skill counter** updated from `29 skills` to `30 skills` at the two anchored locations (intro paragraph + skill-list section).
- **SECURITY.md supported version table** bumped from `4.7.x ✓ / < 4.7 ✗` to `4.8.x ✓ / < 4.8 ✗`. Users on 4.7 or earlier should upgrade before reporting issues.

## [4.7.6] - 2026-04-30

Patch release. Fixes a critical packaging bug that broke `aped-method session-start` for every 4.7.5 install, plus low-risk hardening surfaced by the Phase 3 8-agent audit (residual hallucination audit, smoke test, Pocock transcript re-read, Superpowers issue scan).

### Fixed

- **`aped-method session-start` shipped broken in 4.7.5** (`package.json`, `scripts/smoke-pack.js`). The `files` allowlist glob `src/templates/hooks/*.js` was `.js`-only, so `src/templates/hooks/session-start.sh` never made it into the npm tarball. Result: every user who ran `aped-method session-start` after `npm i aped-method@4.7.5` got `Error: ENOENT … templates/hooks/session-start.sh`. Same root cause as 4.2.1 B2 (the recursive-glob lesson) — the patch never extended to `.sh`. Fix: glob expanded to include `*.sh`. Smoke-pack guard at `scripts/smoke-pack.js:44` now also asserts `session-start.sh` is present in the extracted tarball, so the regression cannot re-ship.
- **`worktree-scope` subcommand absent from `aped-method --help`** (`src/index.js:99-115`). Registered in `SUBCOMMANDS` since 4.7.0 but never surfaced in the help text — users could install it only by reading the README. Added under `visual-companion` in the `SUBCOMMANDS` block.
- **FR / NFR / AC ID format drift across skills standardised on the canonical hyphenated form** (`src/templates/skills/aped-epics.md`, `aped-prd.md`, `aped-story.md`, `aped-from-ticket.md`, `aped-course.md`). The 4.5.0 H6 running-FR-matrix already used `FR-1` in its canonical block, but six other skill examples still wrote `FR1` / `AC2` / `FR8`. Validate-coverage.sh, oracle scripts, and any future MCP atom contract parses one shape only — drift would silently false-pass coverage. Normalised every example to `FR-N` / `NFR-N` / `AC-N`. Pinned by `tests/fr-id-cross-skill-format.test.js` (it.each over all 30 skills).
- **`aped-context` Phase 5 doc-freshness silently treated shallow git checkouts as fresh** (`src/templates/skills/aped-context.md:65-90`). On CI clones with `--depth=1`, `git log -1 --format=%cI -- "$doc"` returns only the head commit; the mtime comparison would mark every doc `fresh`. Now gates the freshness scan on `git rev-parse --is-shallow-repository`; on a shallow checkout, every doc is classified `unknown` (which downstream skills treat as `stale` for routing). The `unknown` description was also tightened: "Treat as stale for routing purposes — never fresh."
- **`aped-lead` jq read silently defaulted to `agent_status=DONE` on a parse failure** (`src/templates/skills/aped-lead.md:67-92`). `2>/dev/null` swallowed every jq error; the post-parse guard then treated empty output as legacy data → `DONE` → auto-approve. Now captures stderr to a temp file and surfaces a non-zero jq exit as `agent_status=NEEDS_CONTEXT` (refuse to auto-approve). The `// "DONE"` jq fallback is preserved for the legitimate "missing field on legacy entries" case.
- **`aped-status` ticket cache treated `now` as the file mtime when both `stat` forms failed** (`src/templates/skills/aped-status.md:138-155`). The chained `stat -c %Y || stat -f %m || echo "$now"` swallowed the failure into "cache age = 0" → cache treated as fresh forever. Now emits `999999` (force refresh) and surfaces a stderr warning when both forms fail.

### Added

- **Description-routing trigger phrases** added to 8 skill descriptions (additive only — no removal). `aped-checkpoint`: "show me the diff", "walk the diff", "what just happened", "summarize the changes". `aped-dev`: "TDD", "TDD cycle", "red green refactor", "failing test first", "generate unit tests". `aped-ship`: "open the umbrella PR", "end of sprint", "composite review". `aped-receive-review`: "address PR comments". `aped-arch-audit`: "pass-through wrappers", "audit module depth". `aped-from-ticket`: "pickup from Linear", "pickup from Jira", "work on this ticket", "start the GitHub issue". `aped-zoom-out`: "are we still solving the right problem". `aped-write-skill`: "add a custom slash command", "scaffold a skill". Closes the routing weaknesses surfaced by the Phase 3 smoke test (B3, B4) and the residual-hallucination audit (H17). Pure-additive — every existing trigger still routes; new phrases just give the model more anchors.
- **`tests/fr-id-cross-skill-format.test.js`** — 31 lints (one per top-level skill + canonical-example assertions) that fail any future skill body which writes `FR1` / `NFR1` / `AC1` instead of the hyphenated form. Strips fenced JSON / YAML / regex / HTML code blocks from the scan so legitimate non-hyphen forms (external system identifiers) pass through; bash blocks ARE scanned because that's where IDs the model writes back land.
- **`tests/error-swallow-discipline.test.js`** — sentinel test that fails when a new `2>/dev/null` swallow is introduced without an entry on the explicit allowlist. Each allowlist entry pairs a documented reason (out-of-scope-KB scan, jq-with-stderr-capture, stat fallback with empty-check, workmux idempotent close) so the next maintainer can audit each swallow's failure mode. Companion assertions verify the three 4.7.6 fixes are in place (shallow-repo guard in `aped-context`, NEEDS_CONTEXT fallback in `aped-lead`, force-refresh in `aped-status`).
- **`tests/find-polluter-script.test.js`** — `find-polluter.sh` was the only state-mutation/diagnostic script in `scripts.js` without test coverage. Locks: ships in manifest with `executable: true`, refuses to run with no args, has either an `ERROR <code>:` C-compiler-grep convention or a `Usage:` banner, idempotent re-install. (The 7 other scripts the residual audit flagged — `sync-state.sh` / `validate-state.sh` / `migrate-state.sh` / `check-auto-approve.sh` / `check-active-worktrees.sh` / `log.sh` / `worktree-cleanup.sh` — are already covered by `tests/sprint-scripts.test.js`. This was an audit-agent hallucination caught by direct grep before acting.)

## [4.7.5] - 2026-04-30

### Changed

- **All top-level APED skills now open with an `## On Activation` block** (`src/templates/skills/aped-*.md`). Injected before the first `## ` section in 27 skills (skipped: `aped-checkpoint`, `aped-zoom-out`, which are stateless micro-utilities). The block reads `{{APED_DIR}}/config.yaml` upfront and resolves `{user_name}` / `{communication_language}` / `{document_output_language}` / `{ticket_system}` / `{git_provider}`, with `✅ YOU MUST` contracts on speak/write language and a HALT if config is missing. Mirrors the BMAD activation pattern. Closes the failure mode where the agent began Phase 1 of a skill (Discovery, Setup, etc.) before having loaded config — speaking English while `communication_language: fr`, ignoring `ticket_system`, etc. Duplicated `Read \`{{APED_DIR}}/config.yaml\` — extract …` steps inside `## Setup` were removed and following list items renumbered. Skill-specific keys (e.g. `from_ticket.story_placement.mode`, `base_branch`) remain documented in their original sections.

## [4.7.0] - 2026-04-30

Worktree-scope advisory hook (Phase 2 §P4 from the roadmap, deferred from 4.5.0 — no engine work, isolated subcommand). Targets the parallel-sprint failure mode where exploration agents return main-checkout paths and Write/Edit lands changes on `main` instead of inside the worktree.

### Added

- **`aped-method worktree-scope` opt-in PreToolUse advisory hook** (`src/templates/hooks/worktree-scope.js`, `src/templates/optional-features.js#worktreeScopeTemplates`, `src/subcommands.js`, `src/index.js#SUBCOMMANDS`). The hook fires on `Write` / `Edit` / `MultiEdit` only when the project has an active APED worktree marker (`<apedDir>/WORKTREE`). On match, it resolves both the target path and the worktree root via `realpathSync` (catches macOS `/var → /private/var` and any in-worktree symlink that escapes), and emits an advisory via `additionalContext` if the target lands outside. Advisory only — never blocks the tool call. Five-second timeout (Node cold-start + 2 realpaths is well under). Same install pattern as `safe-bash` / `verify-claims` / `post-edit-typescript`. README "Maintenance & optional add-ons" + Quickstart code block + the `SUBCOMMANDS` Set in `src/index.js` updated. Pinned by `tests/worktree-scope-hook.test.js` (7 behavioural tests covering tool-name filter, marker-absent skip, in-worktree allow, symlink-escape advisory, absolute-path-escape advisory, missing-input safety, new-file Write resolution) and `tests/worktree-scope-install.test.js` (4 template-shape tests). Refs: Phase 2 audit P4 (Superpowers issue #1040).

## [4.6.0] - 2026-04-30

First Tier 2 expansion drop — two horizontal/meta skills land. Subsequent minors will add `aped-grill-with-docs`, `aped-method reconfigure`, `aped-method extract-context`, `aped-pre-commit`. Skill count: 27 → 29.

### Added

- **`aped-zoom-out` skill — step back from current task to verify alignment with original goal** (`src/templates/skills/aped-zoom-out.md`). Tiny horizontal skill (Pocock `zoom-out` style, ~20 lines body) that produces no artefact — just a 4-bullet re-orientation message: where we started, where we are, drift if any, recommendation. Reads recent state.yaml + top of lessons.md + last 20 commits + the original goal source (PRD / brief / ticket / first user message). Use when implementation has been deep in details too long and the original framing is fading. `disable-model-invocation: true` — explicit user invocation only. Adapted from Matt Pocock's `zoom-out` skill (MIT). Skill count: 27 → 28.
- **`aped-write-skill` skill — meta-skill for writing APED-style Claude Code skills** (`src/templates/skills/aped-write-skill.md`). Walks the user through scope discovery (what / when / what-not / single-file-vs-multi-doc / rigid-vs-flexible), frontmatter drafting with all APED lint requirements baked in, body sections in order, multi-doc decomposition rules, a Self-review checklist, and output paths (project-local `.aped/skills/aped-X.md` or user-global `~/.claude/skills/aped-X.md`). Single-file medium-length skill (~190 lines body). The Self-review checklist enforces the same invariants APED's CI lint tests check on every commit — description quoting (`tests/skill-frontmatter-lint.test.js`), fully-qualified `aped-X` cross-references (`tests/skill-cross-ref-lint.test.js`), explicit slash after `{{APED_DIR}}` (`tests/scaffold-references.test.js`). Adapted from Matt Pocock's `write-a-skill` skill (MIT). Skill count: 28 → 29.

### Changed

- **README skill counter** updated from `27 skills` to `29 skills` at the two anchored locations (intro paragraph + skill-list section), per the pre-merge checklist invariant in `CLAUDE.md`.
- **`tests/skill-cross-ref-lint.test.js` KNOWN_SUFFIXES** extended with `zoom-out` and `write-skill` so future skill bodies that mention them via the bare form (e.g. `the zoom-out skill`) get flagged at lint time.

## [4.5.0] - 2026-04-30

Continuation of the Phase 2 hallucination-hardening pass. Two surgical content adds in existing skills (no engine work, no new opt-in features). Skill count unchanged (27).

### Changed

- **`aped-epics` surfaces a running FR-coverage matrix per epic, not only at the end** (`src/templates/skills/aped-epics.md`). New `### Running FR coverage matrix` subsection inside Story Listing. After completing each epic's story list, the agent renders an `FR ID × story-keys × status` table and surfaces it to the user. Three trigger points: (a) end of every epic's story list, (b) immediately when an FR is covered by ≥3 stories (over-fragmentation flag), (c) immediately when ≥30% of FRs remain uncovered after 50% of estimated stories are drafted (sequencing-risk flag). Surfacing coverage early prevents the "Story 14 is the only place FR-7 lands" surprise that's painful to fix late. The end-of-skill `## FR Coverage Map` is now the final report; the running matrix is what the user sees during the design loop. The `**FRs covered**` bullet now also requires explicit FR IDs (e.g. `FR-1, FR-3, FR-7`) — no vague "auth-related FRs" — and surfaces drift to the user instead of inventing one. Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit H6.
- **`aped-context` adds a Phase 5 Doc Freshness Audit** (`src/templates/skills/aped-context.md`). New section after Phase 4 Dependency Audit. Every documentation file under root or `docs/` (`README.md`, `requirements.md`, `architecture.md`, `prd.md`, ADRs, …) is classified `fresh` / `stale` / `unknown` based on its mtime versus the most-recent commit on the modules it references; docs predating the latest module commit by >30 days are tagged `stale`. Stale docs carry an explicit warning in `project-context.md` and downstream skills (`aped-analyze`, `aped-prd`, `aped-arch`) MUST NOT treat them as source-of-truth without explicit user override (refresh / historical-context / override menu). The Self-review checklist gains a `Doc freshness classified` gate. Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit H8 (Pocock workshop L2167 — "the actual code has changed so much from the original PRD that it's almost unrecognizable").

## [4.4.0] - 2026-04-30

Foundation for Phase 2 §S1: the scaffolder engine now accepts skill *directories* alongside the single-file legacy layout. No production skill is migrated in this release — subsequent minors will refactor the 5 heaviest skills (`aped-review` 620L, `aped-epics` 542L, `aped-arch` 493L, `aped-dev` 482L, `aped-ux` 460L) one PR at a time, each leveraging the directory layout to split overflow into companion docs without inflating the `SKILL.md` body that gets routed.

### Added

- **Scaffolder engine accepts skill *directories* alongside single-file skills** (`src/templates/skills.js`). Skills can now ship as either the legacy `src/templates/skills/aped-X.md` (single file) or the new `src/templates/skills/aped-X/SKILL.md` plus optional companions (`process.md`, `references/rules.md`, nested subdirectories). Both layouts emit identical scaffold output paths under `<apedDir>/aped-X/` — single-file skills produce one `SKILL.md`, directory skills produce `SKILL.md` plus every companion at the same relative path. `{{APED_DIR}}`, `{{OUTPUT_DIR}}`, `{{CLI_VERSION}}` substitution applies to every file in the directory, not just `SKILL.md`. The non-routable `aped-skills/` bucket continues to be excluded. A duplicate-name check throws if a skill is defined as both a file and a directory simultaneously. New helpers `listSkillEntries(dir)` and `skillsFromDir(c, dir)` are exported for fixture-based tests. This is the foundation for Phase 2 §S1: heavy skill refactors (`aped-review` 620L, `aped-epics` 542L, `aped-arch` 493L, `aped-dev` 482L, `aped-ux` 460L) will move to the directory layout in subsequent minor releases without changing the public scaffold output. Pinned by `tests/skill-directory-layout.test.js` (10 contract tests covering both layouts, nested companions, bucket exclusion, duplicate guard, and substitution propagation). Backwards-compatible — every existing single-file skill continues to scaffold byte-for-byte identical output.

## [4.3.0] - 2026-04-30

Hallucination-hardening pass (Phase 2 §H1-H10 / P1 / P6 from `docs/implementation-artifacts/phase-2-roadmap-2026-04-30.md`). All changes are surgical inserts in skill bodies plus three new lint / content tests; no engine refactor, no scaffold-output structural change. Skill count unchanged (27).

### Changed

- **Skill description anti-triggers tighten routing under known collisions** (`src/templates/skills/aped-{checkpoint,dev,qa,status}.md`). Four descriptions gained explicit anti-triggers that disambiguate adjacent skills: (a) `aped-checkpoint` description was typoed `aped-check` — fixed to `aped-checkpoint`, plus a new "not for sprint progress dashboards — see aped-status" anti-trigger; (b) `aped-dev` adds "Not for hotfixes or single-file isolated changes — see aped-quick"; (c) `aped-qa` adds "Not for unit tests written during TDD RED — those are owned by aped-dev"; (d) `aped-status` adds "Not for walking through a diff — see aped-checkpoint". Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit H1.
- **Skill bodies route exclusively via fully-qualified `aped-X` cross-references** (`src/templates/skills/aped-lead.md`). The single residual bare reference ("the sprint skill") was replaced with backtick-qualified `aped-sprint`. Pinned by the new lint in `tests/skill-cross-ref-lint.test.js` which scans every skill body for `the X skill / workflow / command` and `invoke|run X` patterns where X is a known APED suffix without the `aped-` prefix. Refs: Phase 2 audit H2 (Superpowers issues #1002, #1439).
- **`aped-dev`, `aped-quick`, and `aped-review` declare an explicit Fresh-read discipline** (`src/templates/skills/aped-dev.md`, `src/templates/skills/aped-quick.md`, `src/templates/skills/aped-review.md`). New section instructs the agent to Read every source-of-truth file fresh from disk in this skill (story, PRD, architecture, UX spec, lessons) and to never trust a cached or compacted summary. Compaction routinely drops FR/NFR text and scope-boundary language; tests / impl / review grounded in the post-compact summary drift. Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit H7 (Pocock workshop L262 compaction critique).
- **`aped-arch` Phase 2 requires every technology decision to cite PRD FR/NFR IDs** (`src/templates/skills/aped-arch.md`). The recommendation step now reads "cite the specific PRD FR/NFR IDs the choice satisfies (e.g. 'Postgres recommended — satisfies NFR-3 (ACID), NFR-7 (relational analytics), FR-12')". Decisions without citations are surfaced as drift to the user, not invented; the recorded decision in `architecture.md` MUST include the cited IDs. Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit H10.
- **`aped-dev` TDD section requires tests to trace to ACs and FR/NFR IDs** (`src/templates/skills/aped-dev.md`). Inserted a "FR/NFR grounding" guard before the TDD cycle: every test must trace to a specific AC, every AC must trace to a PRD FR or NFR ID; missing citations surface to the user instead of guessing the requirement. Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit H10.
- **`aped-epics` hard-stops on missing architecture when state declares it `done`** (`src/templates/skills/aped-epics.md`). Required-input validation now adds a conditional ✱ for architecture: if `pipeline.phases.architecture.status == done` in `state.yaml` and no architecture file is found in the discovery globs, HALT with a clear message + escape-hatch (set `architecture.status: skipped` if architecture was deliberately skipped). Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit P1.
- **`aped-claude` block template declares gates mandatory regardless of harness auto-mode** (`src/templates/skills/aped-claude.md`). New rule in the APED Block Template — wherever a skill says ⏸ HALT or ⏸ GATE, the agent waits for explicit user confirmation; auto-mode (Opus 4.7 auto-mode, headless harnesses) does not bypass APED gates. Pinned by `tests/skill-discipline-content.test.js`. Refs: Phase 2 audit P6 (Superpowers #1441).

### Added

- **Lint tests for skill frontmatter description and cross-references** (`tests/skill-frontmatter-lint.test.js`, `tests/skill-cross-ref-lint.test.js`). The first walks every skill's frontmatter and asserts `description:` is wrapped in single or double quotes (catches the unquoted-`: ` silent-skip footgun, Superpowers #955). The second walks every skill body and flags bare "the X skill" / "invoke X" / "run X" references where X is a known APED skill suffix without the `aped-` prefix. Refs: Phase 2 audit H2, H3.

## [4.2.1] - 2026-04-30

PATCH release covering four critical bugs verified by the Phase 2 audit (8-agent research, 2026-04-30) on shipped 4.1.3 / 4.2.0. All fixes are pure bug fixes with regression tests; no API change, no skill addition, no engine refactor. Skill count unchanged (27).

### Fixed

- **`{{APED_DIR}}aped-X/...` substitution resolved to non-existent paths** (`src/templates/skills/aped-{analyze,context,course,dev,epics,prd,qa,quick,review,sprint,status,story,ux}.md`). The substitute helper in `skills.js` concatenates the `{{APED_DIR}}` placeholder with the project's `apedDir` config value (default `.aped`, no trailing slash); skill bodies that wrote `{{APED_DIR}}aped-X/...` (no leading slash) expanded to `.apedaped-X/...` — every Read of those references silently failed in the agent. Fixed by switching all skill bodies to the explicit `{{APED_DIR}}/aped-X/...` form (~25 lines across 13 skills). The new `tests/scaffold-references.test.js` walks every `.aped/...` reference in scaffolded SKILL.md files and asserts each path exists in the scaffolder universe; `.apedaped-` is hard-banned. Surfaced by Phase 2 audit (8-agent research, 2026-04-30).
- **`aped-skills/*.md` and `visual-companion/*` were missing from the published tarball** (`package.json`). The `files` array glob `src/templates/skills/*.md` is non-recursive — the 3 sub-skill reference docs (`anthropic-best-practices`, `persuasion-principles`, `testing-skills-with-subagents`) under `aped-skills/` were excluded; `src/templates/visual-companion/{start-server.sh, frame-template.html}` was not listed at all. Both directories are now in `files`; `scripts/smoke-pack.js` walks the extracted tarball and refuses on any missing required file.
- **`post-edit-typescript` hook bypassed its `projectDir` prefix check via symlinks** (`src/templates/hooks/post-edit-typescript.js`). On macOS where `tmpdir()` resolves through `/var → /private/var`, and on any project containing a symlink that points outside its root, the `absolutePath.startsWith(projectDir)` string check passed even when the resolved file was outside the project — `prettier --write` and `eslint --fix` then rewrote a file the user did not intend. The hook now resolves both paths via `realpathSync` before the check and exits 0 if either resolution fails. Pinned by `tests/post-edit-typescript-symlink.test.js`.
- **`aped-qa` skipped Input Discovery — generated tests against invented ACs and unknown frameworks** (`src/templates/skills/aped-qa.md`). Every other producer skill (`aped-prd`, `aped-arch`, `aped-dev`, `aped-epics`) ships a glob-discover + ✱-required + HALT block before doing work; `aped-qa` jumped straight from Setup to Scope Selection with no story-existence guard and no framework-detection HALT. Added the standard Input Discovery block: glob locations, ✱ required completed story files, framework detection across `package.json` / `pyproject.toml` / `go.mod` / `Cargo.toml` / config files, discovery report with `[C]` continuation menu. Pinned by `tests/aped-qa-input-discovery.test.js`.

## [4.2.0] - 2026-04-30

Combines Phase 0 hardening (six PATCH-level audits — APED block token shrink, `keep-coding-instructions` flag on every skill, removal of count anchors, PRD `## Out of Scope` template requirement, hard/soft dep classification with explicit setup pointers, hook crash safety) with Phase 1 feature additions (`aped-arch-audit` skill for codebase deepening candidates, `aped-iterate` post-ship router, `.aped/.out-of-scope/` knowledge base consulted by intake skills, `aped-debug` restructured around Pocock's 6-phase feedback-loop diagnosis model, `ticket-git-workflow.md` reference doc reduced to render only the configured providers). All informed by the same external research: Matt Pocock's workshop + skills repo, Anthropic engineering posts on code-execution-with-mcp / building-c-compiler / managed-agents, and Superpowers issues. Skill count: 25 → 27.

### Added

- **`aped-arch-audit` skill — surface deepening candidates in an existing codebase** (`src/templates/skills/aped-arch-audit.md`). Translation of Matt Pocock's `improve-codebase-architecture` skill into APED voice; identifies *shallow modules* (interface nearly as complex as the implementation) that could be merged into deep ones for higher leverage and locality. Iron Law: *SURFACE CANDIDATES, NEVER AUTO-REFACTOR* — the skill produces a report at `{{OUTPUT_DIR}}/architecture-audit.md` and HALTs; the user picks which candidates to act on via `aped-story` / `aped-dev`. Body inlines the Pocock vocabulary (8 terms — module / interface / implementation / depth / seam / adapter / leverage / locality — plus forbidden synonyms and the deletion-test litmus), the four dependency categories from DEEPENING (in-process / local-substitutable / remote-but-owned / true-external) with seam discipline ("one adapter means a hypothetical seam, two means a real one"), and the optional "Design It Twice" parallel sub-agent flow (Phase 5, opt-in only via the grilling loop's `[P]` menu — never default-spawned). Distinct from `aped-arch`, which decides *new* architecture and writes `architecture.md`; `aped-arch-audit` audits *existing* code and writes `architecture-audit.md`. Soft-dep classification — works on any codebase, brownfield or greenfield. Multi-doc decomposition (companions LANGUAGE.md / DEEPENING.md / INTERFACE-DESIGN.md) deferred to Phase 2 alongside the planned `aped-dev` refactor when the scaffolder gains directory-skill support. Skill count: 26 → 27. Refs: Pocock workshop L1938–2015 (deep modules), Pocock skills repo `improve-codebase-architecture/{SKILL,LANGUAGE,DEEPENING,INTERFACE-DESIGN}.md` (MIT), upstream "Design It Twice" pattern from Ousterhout.
- **`aped-iterate` skill — post-ship router** (`src/templates/skills/aped-iterate.md`). New thin router that classifies a post-ship delta ("we shipped X, now we need Y") and recommends the right downstream skill (`aped-quick` / `aped-epics` / `aped-course` / `aped-prd` / `aped-arch`). Iron Law: *Classify FIRST, route SECOND* — the skill never auto-chains; the user invokes the recommended skill themselves. Closes the gap that `aped-quick` (too small), `aped-course` (mid-sprint with upstream-lock), and `aped-receive-review` (PR feedback) didn't cover. Discovery checks for active worktrees and HALTs with a redirect to `aped-course` if any story is in-progress / review-queued / review. Consults the `.aped/.out-of-scope/` KB introduced earlier in this section with the same K/O/U menu. Classification interview: Q1 layer (existing FR/NFR vs new capability vs architectural vs mix), Q2 blast radius (file-count tiers + scan-first branch), Q3 reversibility, then optional Q4 motivation / Q5 timeline pressure. Routing matrix biases one tier lighter when Q5 says timeline pressure is yes. Soft-dep classification — no config keys required, no upstream APED phase needed. Skill count: 25 → 26. Refs: Superpowers issues #921 / #1075 / #1192 / #1238 (post-merge "what now?" gap), Pocock workshop "iterate" pattern.
- **Out-of-scope knowledge base** (`.aped/.out-of-scope/<concept>.md`). New persistent rejection memory: each entry captures one scope decision the team should not re-litigate next sprint — frontmatter (`concept`, `rejected_at`, `decided_by`) + `## Why this is out of scope` rationale + append-only `## Prior requests` list. The directory ships empty (only a `README.md` explaining the format) on every fresh `npx aped-method` install. Three skills now consult the KB during discovery: `aped-from-ticket` scans after fetching the ticket and before drafting; `aped-quick` scans after Setup, using the title argument as input; `aped-prd` Section 2 (Out of Scope) gains a one-line cross-reference noting that durable per-PRD decisions can be promoted to the cross-PRD KB. Match heuristic is exact word equality on filename tokens (lowercase, strip punctuation, drop ≤2-character tokens and stop-words like `add`/`fix`/`update`/`the`); resolved entries' `-resolved-YYYY-MM-DD` suffix is stripped before tokenising so old decisions still match. On match, the user picks `[K]` Keep refusal (abort), `[O]` Override (prepend a dated prior-request line, continue), or `[U]` Update (rename to `<concept>-resolved-<today>.md` with a closing note, continue). Multi-match adjudicates per-entry; any single `[K]` aborts the whole intake. Pre-4.2 scaffolds without the directory are treated as empty KB and skipped silently — backwards-compatible. Tests in `tests/out-of-scope-kb.test.js` lock the scaffold contract (4 cases). Refs: Pocock skills `triage/OUT-OF-SCOPE.md` + `.out-of-scope/` working examples.

### Fixed

- **APED Block Template injected into project CLAUDE.md shrunk from ~1437 to ~266 tokens** (`src/templates/skills/aped-claude.md`). The block was 141 lines / ~1437 tokens — read into Claude Code context every session, far above the ≤300 token target for trigger-rule push content. Removed Sections 2 (Working Rules), 4 (Task Management), 5 (Core Principles) — generic Claude Code best practices, not APED-specific. Removed Section 7's Red Flags table (12 rationalizations) and verbose skill-priority / skill-types subsections — deferred to a future `aped-discipline.md` (Phase 1+) loadable on demand. Removed Section 8 cheat sheet — replaced with a single-line pointer to `{{APED_DIR}}/skills/SKILL-INDEX.md` (generated by scaffold). Preserved: pipeline diagram, 1% rule (compact form), instruction priority (one sentence), all APED-specific rules (no auto-chain, validate-before-persist, story-driven dev, frontend visual verification), all paths, project metadata, and the `skill_invocation_discipline.enabled` toggle. Refs: Pocock workshop "smart zone" (~100K), Anthropic Managed Agents (push/pull split), Superpowers #1067 (1350-token bootstrap injection).
- **Count anchors removed from 4 skill bodies** (`aped-analyze.md`, `aped-arch.md`, `aped-dev.md`, `aped-epics.md`). Hardcoded counts in instructions ("all 5 sections", "all 4 files", "all 3 agents", "all 5 gate conditions") prime the model on artefact size and silently break when the artefact's shape changes. Replaced with count-agnostic phrasings that keep the explicit list (which is the actual contract). `aped-analyze` now names the parallel research personas (Mary, Derek, Tom) instead of counting them. Kept `aped-retro.md:295` ("all 5 stories done") — inside an `## Example` block, illustrative not instructional. Refs: Superpowers #1058 (anchoring biases LLM behaviour).
- **Four opt-in hooks hardened against own crashes** (`src/templates/hooks/{safe-bash.js, verify-claims.js, post-edit-typescript.js, session-start.sh}`). Each Node hook now installs `process.on('uncaughtException')` + `process.on('unhandledRejection')` handlers that exit 0 silently — preserves the advisory contract (never block the user's tool call) even on bad input or internal error. `session-start.sh` switched from `set -uo pipefail` to `set -euo pipefail` (errexit added; every potentially-failing command in the script was already wrapped with `||` fallback, so the change is safe). Public output API (stdout / exit codes seen by Claude Code) unchanged. Refs: Anthropic engineering "Building C compiler" (single-line errors / log-to-file — vacuously satisfied; hooks are silent-by-design), Superpowers #1142 / #871 / #1225 (Windows quoting + hook crashes — `${CLAUDE_PROJECT_DIR}` and `${APED_DIR}` already quoted defensively in `session-start.sh`; Node hooks now crash-safe).

### Changed

- **All 25 top-level skills declare `keep-coding-instructions: true`** in their frontmatter (`src/templates/skills/aped-*.md`). Without the flag, a skill's body can replace the user's project CLAUDE.md when the skill is invoked instead of augmenting it — the skill body wins where it shouldn't. Adding the flag ensures user CLAUDE.md (and `aped/config.yaml`) always wins when the two conflict, matching the instruction-priority rule already declared in the APED Block Template (Skill invocation section). Refs: Superpowers #1090, #846, #1108, #1187 — variants of the same root cause: skills overriding user-configured project state.
- **PRD output template now requires an `## Out of Scope` section** (`src/templates/config.js` for the generated `.aped/templates/prd.md`; `src/templates/skills/aped-prd.md` Section 2 bullets and Self-review lint). Without the section, downstream skills (epics, arch) inherit ambiguous boundaries and quietly widen scope. The new section sits between Product Scope and User Journeys with the prompt "what you considered and decided NOT to do, one-line why". The Self-review lint accepts "Non-goals (or Out of Scope)" — they're synonyms; the template uses "Out of Scope" to align with the Pocock convention. Refs: Pocock workshop L1509–1513 + L2226–2253 (PRD = destination doc, out-of-scope is the definition of done), Pocock skills `to-prd/SKILL.md` ("Implementation Decisions: no file paths"), Superpowers #895 (plans that over-specify implementation kill executor judgment).
- **Story Acceptance Criteria gain explicit behavioural-discipline check** (`src/templates/skills/aped-story.md` Self-review). New Self-review item enforces: ACs describe user-visible behaviour or interface contracts, not implementation paths or helper names. File paths and code blocks belong in Tasks, not ACs. ("The system rejects expired tokens" — yes. "The validateToken function in `src/auth/jwt.ts:42` throws TokenExpiredError" — no.) Refs: Pocock skills `triage/AGENT-BRIEF.md` (behavioural format, no paths or line numbers).
- **Skills classified hard-dep vs soft-dep with explicit setup pointers** (`docs/skills-classification.md` new; `> **Setup pointer.**` callouts added to 8 hard-dep skill bodies). 8 skills are hard-dep — 6 ticket-aware (`aped-from-ticket`, `aped-epics`, `aped-story`, `aped-ship`, `aped-receive-review`, `aped-quick`) and 2 sprint-state-bound (`aped-sprint`, `aped-lead`). The remaining 17 are soft-dep and stay token-light by design. Each hard-dep body now carries a one-paragraph pointer right after Critical Rules / Iron Law that names the config keys (`ticket_system`, `git_provider`) and the fall-back behaviour. The new reference doc documents the criteria and the per-skill rationale. Refs: Pocock skills repo `docs/adr/0001-explicit-setup-pointer-only-for-hard-dependencies.md`.
- **`ticket-git-workflow.md` reference doc renders only the configured providers** (`src/templates/providers/{issue-tracker,git-provider}.js` new; `src/templates/references.js` MODIFY; `package.json` files array updated). Previously, every scaffold shipped a 190-line monolithic doc covering all 5 ticket_system variants AND all 3 git_provider variants — even though each project uses one of each. The token waste accumulated on every read by `aped-epics`, `aped-sprint`, `aped-story`, `aped-quick`, and `aped-dev`. Refactor extracts each provider's section into a per-provider module with a dispatch function (`issueTrackerSection(ts)` / `gitProviderSection(gp)`); `references.js` imports them and assembles only the configured ones plus the common footer (Commit Message Format / State Sync / Epic Tracking / Critical Rules). A Linear + GitHub project now sees ~119 lines instead of 190 (-37%); `none` + Bitbucket renders even smaller. **Output path `{{APED_DIR}}/aped-dev/references/ticket-git-workflow.md` is unchanged** — consumer skills need no edit. Adding a new provider in the future = a new const + a dispatch entry in `providers/*.js`, no edits to `references.js`. Inspired by Pocock skills' `setup-matt-pocock-skills/issue-tracker-{github,gitlab,local}.md` per-provider docs convention.
- **`aped-debug` restructured around Pocock's 6-phase diagnosis loop** (`src/templates/skills/aped-debug.md`). Iron Law shifts from "NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST" to **"THE FEEDBACK LOOP IS THE SKILL."** — the central insight is that without a fast deterministic pass/fail signal, debugging is staring at code; with one, hypothesise / instrument / fix become mechanical. New phase order: Build feedback loop (10 construction methods listed: failing test → curl → CLI → headless browser → trace replay → throwaway harness → property/fuzz → bisection → differential → HITL bash) → Reproduce → Hypothesise (3–5 ranked **falsifiable** hypotheses, shown to the user for re-rank before testing) → Instrument (one variable at a time; new `[DEBUG-XXXX]` 4-char-hex tag convention so cleanup is a single grep) → Fix + regression test (with explicit "no correct seam is itself the finding" exit ramp routing to `aped-arch-audit`) → Cleanup + post-mortem (commit-message body now captures the correct hypothesis + the falsified ones — *"Cause: …. Fix: …. Falsified hypotheses: …"*). APED-specific value preserved verbatim: the 3-failed-fixes rule (load-bearing for `aped-dev` HALT and `aped-review` Step 6 routing), the Invocation contexts contract (standalone / from `aped-dev` / from `aped-review`), and the sub-disciplines — Condition-based waiting folded into Phase 1, Root-cause tracing folded into Phase 4, Defense-in-depth folded into Phase 5. New Phase 6 handoff: recommend `aped-arch-audit` when the bug reveals architectural friction (no correct seam, shallow modules, tangled callers); recommend `aped-retro` when it reveals a process gap. Frontmatter `name: aped-debug` and the existing description triggers are preserved — no API break for callers. Refs: Pocock skills repo `skills/engineering/diagnose/SKILL.md` (MIT), Pocock workshop "feedback loop is a product".

## [4.1.3] - 2026-04-29

Documentation patch over **4.1.2**, plus one self-heal regression fix and a literal-path sweep flagged by post-merge ultrareview on PR #7. Engine surface for users already on 4.1.2 is unchanged for 99% of the code path — only one edge case in `migrate-state.sh` self-heal changes behaviour.

The 4.1.2 release notes were complete in `CHANGELOG.md` and the `aped-course` skill body, but the user-facing reference docs still carried 4.1.0 / 4.1.1 wording in three places: (a) `mark-story-done`'s "awk fallback lands status + completed_at" claim (false post-4.1.2 — it now hard-fails without yq), (b) the literal `docs/state-corrections.yaml` path in places where the actual default tracks `output_path`, and (c) TROUBLESHOOTING.md §11 didn't cover the silent-partial-success scenario that bit BonjourStalwart on 4.1.0 / 4.1.1. Plus a 4.1.2 self-heal regression: `expected_pointer` was hardcoded to the scaffold default instead of reading config.yaml, so users following the documented lock-step customization (`state.corrections_path` in config.yaml + matching `corrections_pointer` in state.yaml) had their pointer silently overwritten back to default whenever the target was empty.

### Fixed

- **`migrate-state.sh self_heal_corrections_pointer` honors `state.corrections_path` from config.yaml** — was previously hardcoded to `${output_path}/state-corrections.yaml` (the scaffold default). A user who customized `state.corrections_path` in config.yaml AND set `corrections_pointer` in state.yaml in lock-step (the documented customization path) had their pointer silently overwritten back to default whenever the target was empty/missing. Now self-heal calls `read_corrections_path()` (the same helper `migrate_v1_to_v2` uses) so config-driven customizations survive `aped-method --update`. Strict regression vs. pre-4.1.2 — state.yaml is in `preserveOnUpdate`, so customizations used to survive untouched. Regression test in `tests/sprint-scripts.test.js` covers the non-default config + empty-target case.

### Changed

- **`README.md`** — Requirements section now correctly classifies `yq` as hard-required for `migrate-state.sh`, `mark-story-done`, and `append-correction` (with awk fallbacks remaining only for `set-story-status` and friends). The "4.1.0 lifecycle hygiene" callout under Maintenance now mentions the 4.1.2 patches and clarifies that the corrections file path tracks `output_path` (e.g. `docs/aped/state-corrections.yaml` for the standard scaffold).
- **`docs/aped-quickstart.md`** — `mark-story-done` paragraph now states explicitly that yq is hard-required since 4.1.2 and explains why the previous awk fallback was broken (it could only rewrite existing fields, not insert `completed_at`).
- **`docs/aped-phases.md`** — schema-v2 corrections section clarifies that `corrections_pointer` tracks `output_path`. The 4.1.0 / 4.1.1 hardcoded literal is mentioned as historical context, with a pointer to `migrate-state.sh`'s 4.1.2 self-heal.
- **`docs/TROUBLESHOOTING.md` §11** — extended with **Symptom B** describing the silent-partial-success scenario (sister file written, state.yaml stayed v1, retries duplicated entries, sister file accumulated multi-document YAML). The recovery path now points users at `aped-method --update` on 4.1.2 — the self-heal handles dedup, multi-doc heal-on-read, and idempotent re-runs without manual intervention.
- **Stale `docs/state-corrections.yaml` literal sweep** — five spots that quoted the legacy scaffold default ("default `docs/state-corrections.yaml`") now correctly say the path tracks `output_path` and the default for the standard scaffold is `docs/aped/state-corrections.yaml`. Affected: `src/templates/skills/aped-course.md` v2 paragraph, `docs/aped-phases.md` (line ~252), `docs/aped-quickstart.md` (line ~182), `src/templates/config.js` state.yaml template comments (two spots), `src/templates/scripts.js` migrate-state.sh + validate-state.sh header comments. The CHANGELOG and the self-heal comment block intentionally name the legacy literal as historical context — left unchanged.

### Added

- **`docs/TROUBLESHOOTING.md` §15** — new section covering the 4.1.0 / 4.1.1 wrong-pointer bug and the 4.1.2 self-heal contract. Explains the symptom (pointer one level too high on default scaffolds, orphaned sister file), the automatic fix on `--update`, and the conservative behaviour: user data is never moved without explicit action — the self-heal only retargets when the wrong location is empty.

## [4.1.2] - 2026-04-29

Hotfix release covering one real-world bug surfaced by an upgrade on a v1 scaffold with existing corrections (BonjourStalwart) **plus** six findings from a multi-agent review of the 4.1.0 schema-v2 code (`/ultrareview` on PR #5). All seven fix the same delivery — the corrections-split + sync-state helpers shipped in 4.1.0. Engine surface is otherwise identical.

Anyone who already ran `npx aped-method --update` on a 4.1.0 / 4.1.1 build should upgrade to 4.1.2 and re-run `npx aped-method --update`. The migration is now self-healing in two senses: (a) it deduplicates correctly and refuses multi-document output during the v1 → v2 step, and (b) it retargets `corrections_pointer` to the right path on legacy v2 scaffolds where 4.1.0 / 4.1.1 wrote the wrong literal. No data is ever moved without the user's hand on the keyboard.

### Fixed

- **`migrate-state.sh` merge path produced multi-document YAML, which broke the count read and the state.yaml mutation downstream.** The `yq eval-all` recipe emitted one output document per input file by default, so the sister file ended up with 2 / 3 / N docs after every retry. `count=$(yq eval '.corrections | length')` then returned multi-line garbage, the state.yaml mutation interpolated that into an invalid yq expression, and schema stayed at v1 with the top-level `corrections:` block intact. Replaced with a single-doc `yq eval -n` + `load(...)` pattern; a regression guard refuses any multi-document output at the sanity-check step.
- **Dedup on `(date, type, reason)` failed across mixed scalar styles.** `unique_by([.a, .b, .c])` compares array nodes structurally and respects YAML scalar style — `type: minor` (plain) and `type: "minor"` (quoted) were treated as different. Replaced with a string-concat key `unique_by(.date + "|" + .type + "|" + .reason)` so re-running the migration after a partial failure now self-heals to the correct count.
- **Pre-4.1.2 sister-file corruption is forgiven on re-run.** When the merge path encounters a multi-document sister file (the pre-4.1.2 corruption shape), only the first document is read — the rest is dropped — and output is clean single-doc YAML. Combined with the dedup fix, a 4.1.0 / 4.1.1 user who re-runs `--update` on 4.1.2 lands on the correct schema-v2 state automatically.
- **`corrections_pointer` and `state.corrections_path` were hardcoded to the literal `docs/state-corrections.yaml`** in `src/templates/config.js`, instead of tracking the project's `outputDir`. For default scaffolds (`outputDir=docs/aped/`), the pointer was wrong by one level — the sister file shipped at `docs/aped/state-corrections.yaml` was orphaned, and `append-correction` wrote to `docs/state-corrections.yaml`. Both literals now use `${o}` interpolation. The migration's new self-heal step retargets the pointer on existing 4.1.0 / 4.1.1 scaffolds whose pointed-to location is empty (never relocates user data).
- **`append-correction` corrupted JSON whitespace and glob-expanded `*`/`?`/`[` against the cwd.** `read_cmd` did `set -- $line` unquoted, performing word-splitting and pathname expansion on the JSON blob. Multi-space runs in string values collapsed silently; a `*` inside a string would have been replaced with the cwd's file list. `read_cmd` now extracts the first word as the command and passes the remainder verbatim for `append-correction`; legacy commands still split, but with `set -f` to prevent globbing on story keys with shell metacharacters.
- **`append-correction` wrote v2 fields onto v1 state.yaml without a schema check.** On a legacy v1 scaffold with a top-level `corrections:` array, the helper would write `corrections_pointer/corrections_count` alongside, orphaning the legacy entries and producing a wrong count. Now refuses on v1 with a clear hint to run `migrate-state.sh` first.
- **`mark-story-done`'s awk fallback silently dropped `completed_at`.** The 4.1.0 release described it as a soft-degrade ("status + completed_at land; runtime fields stay"). In practice, `set_story_field`'s awk path can only rewrite existing fields — `completed_at` was being added, so it was silently dropped, leaving the audit trail incomplete. Refuses loudly now when yq is absent (matches `append-correction`'s pattern; matches the doctor's yq-warn diagnostic).
- **`append-correction`'s validator passed unvalidated blobs through when `node -e` exited non-zero.** The `node-failed` branch had no handler — `if [[ "$check" == "invalid-json" ]]` and `if [[ "$check" == missing:* ]]` both fell through. Now a `case` statement treats any non-`ok` value as a refusal.
- **Wrong backup-path string in two places.** `src/index.js`'s migration-failure error and `migrate-state.sh`'s header comment both hardcoded `docs/state.yaml.pre-v2-migration.bak`. Both now interpolate the project's `outputDir`.

### Added

- **Eight new regression tests.** `tests/no-slash-stubs.test.js`: scaffolded `corrections_path` + `corrections_pointer` track `outputDir` (default + custom). `tests/sprint-scripts.test.js`: (a) `append-correction` preserves multi-space JSON values, (b) `append-correction` does not glob-expand `*` in string values, (c) `append-correction` refuses on v1 schema with a migration hint, (d) `mark-story-done` refuses loudly when yq is missing from `PATH`, (e) the 4.1.2 self-heal retargets a wrong pointer when the empty-target condition holds, (f) the self-heal leaves a wrong pointer alone when user data lives at that location. Plus the two from earlier in this same release: the dedup recovery from a botched previous migration and the multi-doc corrupted sister file recovery.

### Changed

- **`aped-course` skill body** — the v1 fallback paragraph now states explicitly that `append-correction` refuses on v1 (since 4.1.2). Users on v1 are directed to `migrate-state.sh` first or to append directly to the legacy top-level `corrections:` array via the Edit tool.

## [4.1.1] - 2026-04-29

Documentation patch — brings `docs/` (the deep-dive references shipped with the package) in line with the 4.1.0 reality. No code, no test, no behaviour change. Engine is byte-identical to 4.1.0; users on 4.1.0 don't need to upgrade urgently — they only gain accurate prose.

### Changed

- **`docs/aped-phases.md`** — sync-logs section adds the retention block + `aped-method sync-logs prune` subcommand + `meta` extension. Corrections-log section describes the schema v2 split (pointer + count + sister file + helper) with v1 fallback note. Schema-normalization section split into v1 (since 3.12.0) / v2 (since 4.1.0) sub-sections; the anachronistic *"bump reserved for 4.0.0"* line is gone.
- **`docs/aped-workflow.md`** — `What gets scaffolded` lists `state.yaml` with v2 top-level slots (`corrections_pointer` + `corrections_count` replacing v1's top-level `corrections`), `state-corrections.yaml` as a sibling output, and the `sync_logs.retention` config block + prune subcommand.
- **`docs/aped-quickstart.md`** — sync-logs section gains the retention paragraph; state.yaml schema section split into v1 / v2 with explicit migration call-out (auto on `--update`, idempotent, backed-up). Mentions `mark-story-done` and the yq dep stance.
- **`docs/TROUBLESHOOTING.md`** — four new sections: (11) recovery path when `migrate-state.sh` fails during `--update`, including the backup-restore commands; (12) how to verify the schema version of a given scaffold and what a clean v2 state.yaml looks like; (13) enabling retention to stop sync-logs piling up + the `aped-method sync-logs prune` one-shot sweep; (14) what to do when corrections land in the wrong file because `corrections_pointer` and `state.corrections_path` are out of sync.

## [4.1.0] - 2026-04-29

Lifecycle hygiene release. Three coupled goals: bound the long-term growth of `docs/sync-logs/` (retention), uniformize how skills extend sync-log JSON (cmd_meta), and bound the growth of `state.yaml` itself (mark-story-done runtime trim + corrections split into a sister file). The state.yaml schema bumps `1 → 2`; `aped-method --update` runs `migrate-state.sh` automatically and the migration is idempotent + non-destructive (backup written).

This is also where the post-4.0 doc residue gets cleaned up (commit `7d8990a`): `SECURITY.md` no longer claims the scaffolder may delete from `config.commandsDir` (retired in 4.0.0), and the `aped-method doctor` 3.x-residue diagnostic level (warn, non-blocking) now matches what the docs say.

### Added

- **Sync-logs retention** (opt-in) — config block `sync_logs.retention.{mode, keep_last_n}` with default `mode: none` preserving the previous behaviour. On every successful `sync-log.sh end`, prunes the oldest provider-scoped logs beyond the retention window. New CLI subcommand `aped-method sync-logs prune [--apply] [--provider=NAME]` (default dry-run) for one-shot manual sweeps. Provider isolation is enforced via filename pattern matching so a Linear sync never touches GitHub logs.
- **`sync-log.sh meta` subcommand** — writes top-level keys (peer to `phases`/`totals`) for course-correction extensions like `trigger`, `scope`, `source_pr`, `merged_at`. Reserved keys (`sync_id`, `provider`, `started_at`, `ended_at`, `operator`, `directive_version`, `phases`, `totals`) are rejected so the audit-trail spine stays intact. Keys must be snake_case (jq-path safety). Documented with usage example in `aped-course`.
- **`sync-state.sh mark-story-done <key>`** — atomic helper that flips story status to `done`, sets `completed_at` (ISO UTC), and clears runtime fields (`worktree`, `started_at`, `dispatched_at`, `ticket_sync_status`). Permanent fields (`merged_into_umbrella`, `ticket`, `depends_on`, custom user fields) are preserved (blocklist trim). Replaces the pseudo-code flip in `aped-lead`'s review-done approval handler — the skill now reads umbrella + worktree path BEFORE the flip (since `worktree` is one of the trimmed fields).
- **`docs/state-corrections.yaml`** — append-only log split out of `state.yaml`. Configurable via `state.corrections_path` in `config.yaml` (default shown). state.yaml carries `corrections_pointer` (the runtime source of truth) and `corrections_count` (length cache).
- **`sync-state.sh append-correction <json>`** — atomic helper that appends to the corrections file, validates required keys (`date`, `type`, `reason`, `artifacts_updated`, `affected_stories`), and updates `corrections_count` in state.yaml in lock-step. Replaces direct `Edit`-tool appends in `aped-course`.

### Changed

- **state.yaml schema bump 1 → 2** — top-level `corrections` is removed; `corrections_pointer` + `corrections_count` take its place. `validate-state.sh` accepts both versions; in v2 a residual top-level `corrections:` is a hard error (telling the user to run `migrate-state.sh`).
- **`migrate-state.sh` 1 → 2 implementation** — extracts corrections, writes them to the pointer file (merging if it already has content), removes the top-level block, adds pointer + count, bumps `schema_version`. Backup at `docs/state.yaml.pre-v2-migration.bak`. Idempotent on v2. Triggered automatically by `aped-method --update` as a Phase-3 task (after scaffold, so the freshly-installed migrate script runs).
- **`docs/aped-phases.md` + `README.md`** — doctor's 3.x-residue diagnostic is now described as `warn` level (non-blocking, exitCode stays 0), matching `src/doctor.js` behaviour.
- **`README.md`** — adds a one-line callout under the tagline pointing 3.x users at the [Migrating from 3.x](#migrating-from-3x) section before they run `--update`.

### Removed

- **`SECURITY.md:57`** — `config.commandsDir` from the list of paths the scaffolder is allowed to delete from. The surface was retired in 4.0.0; the doc lagged behind.

### Migration

`npx aped-method --update` runs `migrate-state.sh` automatically. The migration is non-destructive (backup written) and idempotent. Existing v1 scaffolds that haven't migrated continue to work — `aped-course` and any future reader fall back to top-level `corrections:` when no pointer exists. Sync-log retention is opt-in (default behaviour preserved). `cmd_meta` and `mark-story-done` are additive (no skill currently in the wild depends on either).

`yq` is recommended for full done-flip cleanup (`mark-story-done`) and is required for `migrate-state.sh` (v1 → v2 needs structural YAML manipulation). The awk fallback for `mark-story-done` lands status + `completed_at` and warns on stderr; runtime fields stay until yq is installed.

## [4.0.0] - 2026-04-29

The 3.12.0 deprecation cycle ends. The 25 `/aped-X` slash-command shells scaffolded under `.claude/commands/` are gone — skills are the only invocation surface. Claude Code now reaches APED skills through the standard `.claude/skills/<name>/SKILL.md` discovery path (a new symlink target wired into the auto-detect layer). This is a clean break: anything that worked through skills in 3.12 keeps working; anything that depended on the slash shells does not.

### Removed

- **`.claude/commands/aped-*.md` stub generator** — `src/templates/commands.js` (332 lines, exporting `COMMAND_DEFS` + `commands(c)`) deleted. `getTemplates()` no longer emits anything under `.claude/commands/`.
- **`commandsDir` engine surface** — `DEFAULTS.commandsDir`, the `--commands=DIR` CLI flag, the interactive "Commands dir" prompt, the `commands_path:` key in `aped/config.yaml`, and the per-skill slash listing in the install summary. The YAML whitelist no longer accepts `commands_path:`, so legacy values pass through silently (see Migration).
- **`commands: { suppress_deprecation_banner: false }` config block** — banner is gone, suppression is meaningless.
- **`docs/COMMANDS.md` + `scripts/generate-command-catalog.js`** — the catalog had no purpose without the underlying shells; the `npm run generate:catalog` script entry is removed.
- **`tests/from-ticket-wiring.test.js`** — asserted the shape of `commands()` output; replaced by `tests/no-slash-stubs.test.js` which guards the inverse contract (zero stubs, zero `commands_path` in the scaffolded yaml).

### Changed

- **`.claude/skills/` joins the cross-tool symlink auto-detect layer** — marker `.claude` (now created up-front during scaffold so a fresh greenfield project still picks Claude Code up). The pre-3.7.5 "double-registration" risk that excluded `.claude/skills/` is gone with the slash shells, so the historical exclusion is lifted. `TARGET_CATALOG` (used by `--fresh` and `aped-method symlink`) keeps `.claude/skills` for cleanup parity.
- **Skill bodies + cross-skill references** — mechanical `/aped-X` → `aped-X` across the 25 top-level skills, the 3 reference docs under `aped-skills/`, the scaffolded `CLAUDE.md` template (Section 7 "Slash command deprecation (3.12.0)" → "Skill invocation (post-4.0.0)"), `src/templates/references.js` status template, and the user-facing strings in `src/templates/guardrail.js`. The guardrail's slash regex + the input-detection comments stay intact — users may still type `/aped-X` from muscle memory and the hook keeps catching them.
- **`SKILL-INDEX.md` generator** drops the leading `/` from every entry — the file consumed by the opt-in SessionStart hook now lists `- aped-prd — …` instead of `- /aped-prd — …`.
- **`aped-method doctor`** loses the `commands` check, gains a new `legacy-4x-residue` warn-level diagnostic that surfaces only when `.claude/commands/aped-*.md` stubs or a `commands_path:` key in `aped/config.yaml` exist on disk. Non-blocking: exitCode stays 0 so a 3.12 → 4.0 upgrade doesn't trip CI.
- **README + 6 docs files** (workflow, phases, personas, quickstart, troubleshooting, dev/discovery-pattern) rewritten skill-first. Tagline no longer mentions slash aliases. New `Migrating from 3.x` subsection in README with the cleanup commands.

### Migration

3.12 → 4.0 is a breaking version, but the data path is intentionally lenient. After `npx aped-method --update`:

1. Run `aped-method doctor` once. If it reports `legacy-4x-residue (warn)`, follow the printed `fix:` line — typically `rm -rf .claude/commands/aped-*.md` and removing the `commands_path:` line from `aped/config.yaml`. Both are safe to leave in place; the warning is informational.
2. If you maintain a `lessons.md` file produced by `aped-retro` in 3.x, the entries scoped `Scope: /aped-X` will not match 4.0 skill loaders — rewrite them to `Scope: aped-X` (mechanical `sed`). Lessons that don't match are silently skipped, not an error.
3. CI parsers that consumed `docs/COMMANDS.md` need to switch to reading skill descriptions out of `src/templates/skills/aped-*.md` directly (the file is gone in this release).

The `npm publish` workflow (`release.yml`) is unchanged — provenance attestation, smoke + check + test gates, GitHub release notes auto-extracted from this section.

## [3.12.0] - 2026-04-29

Tier 5 — Spec-reviewer dispatch on the four artefact-producing skills that lacked it (PRD, UX, Epics, Analyze) plus deprecation of all 25 slash commands ahead of 4.0.0 removal. Skills become the primary invocation surface; slash commands keep working on 3.x but are marked legacy.

Tier 6 — Native sync-logs + state.yaml schema normalization. Two coupled gaps surfaced post-Tier 5 by inspection of BonjourStalwart's organic state.yaml + sync-log JSON: ticket-system operations had no structured audit trail, and APED's `state.yaml` template was missing 8 patterns real projects re-invented incompatibly (top-level `schema_version`, provider-agnostic `ticket_sync`, `backlog_future_scope`, append-only `corrections`, and richer per-phase fields). Both ship together in the same 3.12.0 cycle; neither is breaking — existing scaffolds without the new blocks keep working.

### Added — Tier 6 — Sync-logs + state.yaml schema normalization

The two coupled goals close an audit-trail gap (every ticket-system push to Linear/GitHub/GitLab/Jira now leaves a forensic JSON record) and a schema gap (`state.yaml` becomes a richer, normalized source of truth so tooling can rely on field presence instead of re-inventing conventions per project). Patterns lifted from BonjourStalwart's organic post-Tier-5 evolution.

- **`aped/scripts/sync-log.sh` helper** — `start | phase | record | end` interface for emitting structured JSON audit logs at `docs/sync-logs/<provider>-sync-<ISO>.json`. Atomic writes via temp+mv; concurrent calls protected by mkdir lock with stale-recovery (reuses sync-state.sh pattern). Prefers `jq`, falls back to `node -e`. Configurable: `sync_logs.enabled: true` (default), `sync_logs.dir: "docs/sync-logs/"`. Disabled = silent no-op. Locked by 6 cases in `tests/sync-log.test.js`.
- **`/aped-epics`, `/aped-from-ticket`, `/aped-ship`, `/aped-course` wired to sync-log** — every ticket-system operation now emits an audit log with named phases (auth_check, ticket_fetch, projects, labels, milestones, modified_tickets, etc.) and `api_calls_total` totals. Self-review checklists gain a sync-log item.
- **`schema_version: 1` at top of `state.yaml`** — APED template now emits this. Backwards compat: existing scaffolds without it are treated as implicit 1 by `validate-state.sh`.
- **`ticket_sync` top-level block (provider-agnostic)** — `/aped-epics` writes after Ticket System Setup. Replaces project-specific `linear_sync` patterns with a normalized shape: `{provider, sync_id, sync_log, projects, milestones, modified_tickets, totals}`. Re-syncs append to `modified_tickets`.
- **`backlog_future_scope` top-level block** — explicitly-punted tickets, written by `/aped-epics` (initial sync if M2 buckets exist) and `/aped-course` (mid-sprint descopes). Shape: `{project_id, tickets: [{id, category}]}`.
- **`corrections` append-only log** — distinct from `lessons.md` (post-epic retros) and CHANGELOG (product-level). Written primarily by `/aped-course` when scope changes happen mid-sprint. Each entry: `{date, type, reason, artifacts_updated, affected_stories}`.
- **Phase-specific structured records** — `/aped-context` writes `{type: brownfield|greenfield|hybrid, generated_at, refreshed_at}`; `/aped-prd` writes `{fr_count, mode: interactive|headless}`; `/aped-arch` writes `{mode, councils_dispatched, adrs, watch_items, residual_gaps, epic_zero_stories}`; `/aped-epics` writes `{epic_count, story_count, fr_coverage, ticket_sync, synced_at}`. State.yaml becomes a richer source of truth for tooling.
- **`validate-state.sh` extended** — recognises `schema_version`, `ticket_sync`, `backlog_future_scope`, `corrections` as known top-level blocks. Errors on `schema_version > 1` with a clear "upgrade aped-method" message. Warns (not fatal) on unknown top-level blocks (forward-compat). Locked by 4 cases in `tests/sprint-scripts.test.js`.
- **`aped/scripts/migrate-state.sh` stub** — reserved call site for 4.0.0 schema migrations. Today: no-op for `schema_version: 1`, error on unknown.

### Added — Tier 5 — Spec-reviewer dispatch on 4 artefact-producing skills

The brainstorm Phase 5 dispatch pattern from Tier 4 (inline `### Spec self-review` checklist + `### Spec-reviewer dispatch` Agent-tool subagent that validates completeness / consistency / clarity / scope / YAGNI before the user gate) is lifted into the four other artefact-producing skills. NACK behaviour mirrors brainstorm: HALT → present issues → `[F]ix` (revise inline + re-dispatch once) / `[O]verride` (proceed with reason recorded as the first line of a `## Spec-reviewer Override` callout in the artefact). Each skill's `## Self-review` block gains a "Spec-reviewer dispatched and Approved (or [O]verride recorded)" item.

- **`aped-prd`** — dispatch inserted inside `## PRD Generation`, before the final user gate. Reviewer prompt calibrated to PRD-specific concerns: FR/NFR contradictions, missing acceptance criteria, ambiguous metrics, scope creep beyond MVP. Catches PRD bugs before they break `/aped-arch`.
- **`aped-ux`** — dispatch inserted inside `## F — FILL`, before the final user gate. Reviewer prompt calibrated to UX-specific concerns: screen/flow inconsistency, missing component inventory, accessibility gaps. UX coherence gate before downstream consumption.
- **`aped-epics`** — dispatch inserted inside `## Validation` (after FR Coverage Map, before Self-review). Reviewer prompt calibrated to epic/story concerns: granularity, orphan FRs, acyclic `depends_on`, FR-coverage gap vs PRD. Catches epic-level coherence drift before stories cascade.
- **`aped-analyze`** — dispatch inserted inside `## Phase 4: Synthesis` after `product-brief.md` is written, before `## Phase 5: Validation`. Reviewer prompt calibrated to product-brief concerns: market/domain/tech research consistency, weak evidence, non-falsifiable claims, scope clarity. Brief-level rigor gate.
- **`aped-analyze` also gains a `## Self-review (run before user gate)` block** — Tier 1 missed this skill when adding Self-review to the 11 artefact-producing skills; Tier 5 closes the gap alongside the dispatch.

### Deprecated — Slash commands (3.12.0 → removal target 4.0.0)

APED ships 25 skills + 25 slash commands that duplicate the skill descriptions verbatim. Industry trend (Anthropic Agent Skills, Superpowers ships skills-first, the Tier 4 CSO description principle) makes slash commands legacy — they're convenience aliases that double the maintenance surface (Tier 4 already created a desync bug: `aped-receive-review.md` shipped without its `COMMAND_DEFS` entry). Removal is breaking → 4.0.0; deprecation now in 3.12.0 gives users a migration window. **Slash commands continue to work in all 3.x versions** — only marked, never broken.

- **All 25 entries in `COMMAND_DEFS` (`src/templates/commands.js`) gain `deprecated: true`, `deprecatedSince: '3.12.0'`, `removalTarget: '4.0.0'`** — locked by 3 cases in `tests/sprint-scripts.test.js` (deprecation metadata + banner default-on + banner suppression-on).
- **Scaffolded `commands/aped-*.md` shells get a deprecation banner at the top** — banner template (path threaded through `apedDir` so it matches the body's `${CLAUDE_PROJECT_DIR}/${apedDir}/${skill}/SKILL.md` resolution — earlier draft hard-coded `aped/skills/...` which contradicted the body line): `> **Deprecated since 3.12.0** — slash commands will be removed in 4.0.0. Invoke the skill directly: read \`<apedDir>/<skill>/SKILL.md\` and follow it. This shell still works on all 3.x versions.` Suppressible via `commands.suppress_deprecation_banner: true` in `config.yaml` (default `false`) for projects whose CI scrapes command files. The shell still ends with the existing `Read and follow the SKILL.md at ...` line so slash commands resolve identically.
- **Spec-reviewer dispatch presence** locked by `tests/skill-content.test.js` (NEW, 16 cases — 4 skills × 4 assertions: dispatch heading, `Agent` tool reference, `Status: Approved | Issues Found` reviewer-output format, Self-review item).
- **`generate-command-catalog.js` `renderStatus()` throws on partial deprecation metadata** — if a future `COMMAND_DEFS` entry sets `deprecated: true` but omits `deprecatedSince` or `removalTarget`, the generator now throws with a descriptive error instead of silently rendering `-` (which would mask the deprecation in `docs/COMMANDS.md`).
- **`docs/COMMANDS.md` gains a top deprecation banner + a "Status" column** — every row renders `Deprecated (3.12.0 → 4.0.0)`. The Status column is forward-compat: future entries that omit deprecation fields render `-`. Generated by `scripts/generate-command-catalog.js`.
- **`README.md` Command catalog section pivots to skills-first messaging** — adds a deprecation banner at the top of `## Command catalog`, reframes the count line as "25 skills, each exposed via a now-deprecated slash command alias", and adds a `### Skill-first invocation (3.12.0+)` subsection explaining how to trigger skills via natural language phrases that match `description:` triggers, or via the Skill tool directly.
- **`aped-claude.md` Section 8 cheat sheet renamed `Skill cheat sheet`** — entries listed without leading `/` (just skill names). Section 7 (Skill Invocation Discipline) gains a deprecation note flagging slash commands as legacy.

## [3.11.0] - 2026-04-28

Tier 1 + Tier 2 + Tier 3 + Tier 4 of the Superpowers absorption (rhetorical + execution + process discipline + debug sub-disciplines + meta-skills) plus two lived-defect fixes.

### Added — Tier 4 — Superpowers second-pass absorption (debug sub-disciplines + meta-skills + dev-side discipline + brainstorm hardening + session-start)

A second cross-analysis of `obra/superpowers` against the Tier 1-3 absorption (four parallel research agents) found 11 disciplines the previous cycle missed. Biggest gaps: `/aped-debug` lifted only the 4-phase shell of `systematic-debugging` and ignored its three sibling sub-disciplines that carry the real diagnostic muscle; the entire `writing-skills` cluster (CSO description principle, persuasion principles, RED-GREEN-REFACTOR for skills) was absent; APED reviewed code but didn't teach receiving review; no agent-facing rule forced skill-invocation discipline at the CLAUDE.md level; `aped-brainstorm` had no spec-self-review gate before handoff to `/aped-prd`.

- **`/aped-debug` gains 3 sub-disciplines** — `### Sub-discipline: Root-cause tracing` in Phase 1 (instrument boundaries with `console.error`, trace backward, name the original trigger before exit), `### Sub-discipline: Condition-based waiting` in Phase 2 (replace `setTimeout` with `waitFor()` polling — 10ms, timeout-bounded, fresh getter inside loop; `condition-based-waiting-example.ts` reference impl shipped alongside), `### Sub-discipline: Defense-in-depth` in Phase 4 (4-layer validation pattern: entry / business logic / environment / debug — applied before declaring resolved). Iron Laws and forbidden patterns lifted verbatim from the corresponding Superpowers source files.
- **`/aped-receive-review` skill (NEW)** — closes the asymmetry: APED long had `/aped-review` (giving review) but no discipline for *receiving* it. Iron Law `NO PERFORMATIVE AGREEMENT — TECHNICAL VERIFICATION FIRST`. Forbidden-responses table (no "you're absolutely right!" capitulation), 6-step Response Pattern, YAGNI grep gate (don't implement on unused endpoints — grep first), multi-item clarification gate (HALT and ask before implementing if any item is unclear), acknowledgment templates that make pushback technical-not-stubborn.
- **`aped-skills/` reference directory (NEW)** — three reference docs callable on demand from any skill. `anthropic-best-practices.md` (CSO description principle, gerund naming, third-person, no-placeholders — foundation for future skill authoring). `persuasion-principles.md` (7-principle table verbatim, Meincke 2025 attribution, Authority/Commitment/Scarcity/Unity usage, ethical-use test — explains *why* Iron Laws work). `testing-skills-with-subagents.md` (RED-GREEN-REFACTOR mapping table, 7-pressure-type table, rationalization-table template, bulletproof checklist — the runner methodology for the Tier 3 harness).
- **`## Skill Invocation Discipline` block in CLAUDE.md template** — appends the 1%-rule (verbatim from `using-superpowers`: *"if there's even a 1% chance a skill is relevant, invoke it"*), 12-row rationalization table, instruction priority (user > skills > defaults), skill priority order (process first, implementation second). Ambient enforcement at session level — no longer purely opt-in via slash command.
- **`aped-brainstorm` Phase 4 hardening** — `### Spec self-review` checklist (placeholder scan + contradictions + scope + ambiguity + YAGNI) and `### Spec-reviewer dispatch` (Agent tool subagent dispatch with the verbatim reviewer prompt). Catches spec bugs before they burn `/aped-prd` cycles.
- **`aped-review` Marcus persona — Testing anti-patterns checklist** — 5 anti-patterns + their gate functions verbatim from `testing-anti-patterns.md`. Self-review item added: "Marcus checked for the 5 testing anti-patterns". Catches mock-as-test fraud during review.
- **`aped-dev` — Blocker-halt gate** — explicit STOP conditions (missing dependency, test fail, unclear instruction, repeated verification fail) + "never start on main without consent" rule. References `/aped-receive-review` from the post-review-feedback flow. Prevents wasted execution on broken plans.
- **`aped-story` and `aped-epics` — File structure design (upfront)** — new section before task / story breakdown. Maps files with single-responsibility rule (split by responsibility, not layer); 3-bullet decision template per file. Better task decomposition; coherent file boundaries across stories.
- **Skill-triggering harness — runner methodology** — `tests/skill-triggering/README.md` no longer placeholder. Lifts the RED-GREEN-REFACTOR-for-skills runner methodology, the TDD-mapping table, the 7-pressure-type table, and the Bulletproof Skill checklist verbatim from `testing-skills-with-subagents.md`. Three new pressure scenarios drop in: `aped-debug-time-pressure-emergency-fix.md` (production API down, $15k/min, manager pressure — adapted from Superpowers test-pressure-1), `aped-debug-sunk-cost-exhaustion.md` (4h debugging at 8pm, dinner waits — tests the 3-failed-fixes rule under exhaustion), `aped-receive-review-authority-pushback.md` (senior + tech-lead approve a quick fix without root cause — tests the new skill's pushback discipline). 4 scenario files total now.
- **Session-start hook (opt-in via `aped-method session-start`)** — reads `aped/skills/SKILL-INDEX.md` and emits its content as `additionalContext` on `SessionStart` (matchers `startup|clear|compact`). Silent on missing file. Default scaffold has no SessionStart entry — explicitly opt-in. Skill-index generator added to `scripts.js`: walks `templates/skills/` for `aped-*.md` files and emits one line per skill with its `description:` frontmatter, sorted deterministically. Locked by 3 cases in `tests/sprint-scripts.test.js`.
- **Visual companion (opt-in via `aped-method visual-companion`)** — bash HTTP server (port from `config.yaml`, default 3737) + `frame-template.html` with the CSS classes lifted from `visual-companion.md` (`.options`, `.cards`, `.mockup`, `.mock-nav`, etc.). No auto-launch in default scaffold.
- **`tests/lint-placeholders.test.js` — 3 cases for `aped-skills/` reference files** — verifies the lint passes despite legitimate reference content (illustrative `<placeholder>` mentions, "TBD" cited as banned, etc.). Pending-contract pattern: files materialise from the parallel skills agent in this same cycle.
- **`<!-- aped-lint-disable -->` / `<!-- aped-lint-enable -->` markers in `lint-placeholders.sh`** — reference docs that need to quote the banned tokens verbatim (e.g. `aped-skills/anthropic-best-practices.md` listing what the lint forbids) bracket those passages with these HTML-comment markers. The lint pre-pass blanks lines inside the bracket while preserving line count, so reported line numbers still match the source file. Locked by 1 regression case in `tests/lint-placeholders.test.js`. Keep the disabled span tight — never wrap a whole file.

### Added — process discipline (Tier 3, Superpowers absorption)
- **Two-stage review in `/aped-review`** — Eva (AC validator) now runs alone first as a synchronous blocking gate. On Eva PASS, the remaining specialists (Marcus, Rex, conditional domain specialists) dispatch in parallel as before. On Eva NACK, `/aped-review` HALTs and asks the user `[F]ix → return story to dev` / `[O]verride → proceed with remaining specialists despite the AC gap, with a recorded reason that prefixes the merged report`. Self-review checklist gains a Two-stage ordering item. Spec-compliance precedes quality — no more wasted dispatches on a story that's about to return to dev for an AC gap.
- **Subagent status protocol on `checkin.sh`** — `post` accepts an optional `--status <DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED>` flag. The status is the agent-confidence dimension, distinct from the existing kind (`story-ready | dev-done | review-done | dev-blocked`) and workflow status (`pending | approved | blocked`). Persisted in JSONL as `agent_status`. Default-status-for-kind: `story-ready/dev-done/review-done` → `DONE`, `dev-blocked` → `BLOCKED`. `DONE_WITH_CONCERNS` and `NEEDS_CONTEXT` require a non-empty reason; `--status BLOCKED` with kind `dev-done` is rejected (use kind `dev-blocked`); unknown statuses exit 1. `/aped-lead` reads `agent_status` first and routes accordingly: only `DONE` runs `check-auto-approve.sh`; `DONE_WITH_CONCERNS` surfaces the concern with `[A]pprove despite / [R]eturn-to-dev` choices; `NEEDS_CONTEXT` escalates priority HIGH and surfaces the question; `BLOCKED` flows through the existing dev-blocked path. Backward compatible — empty `agent_status` is treated as `DONE`. Locked by 7 cases in `tests/sprint-scripts.test.js`.
- **Skill-triggering harness placeholder** — `tests/skill-triggering/README.md` documents the pattern (control vs treatment subagents, pressure-axis prompts, behaviour assertions) lifted from Superpowers' "Writing skills" approach (TDD applied to process documentation). `tests/skill-triggering/scenarios/example-aped-debug-skip-investigation.md` is the canonical reference scenario shape, exercising `/aped-debug`'s Iron Law against a stacked sunk-cost + time-pressure + social-proof prompt. No runner shipped yet — the format is fixed so future cycles can drop in a vitest helper without re-litigating it.

### Added — execution discipline (Tier 2, Superpowers absorption)
- **`/aped-debug` skill** — new systematic debugging command. Iron Law: NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST. Four phases (Reproduce → Root-cause-trace → Fix-with-test → Verify) with explicit gates between each. Includes the **3-failed-fixes rule** lifted verbatim from Superpowers' `systematic-debugging`: after three attempts that didn't move the failure forward, the skill HALTs and questions the architecture/spec/test rather than letting the agent try fix #4. Self-review checklist + Invocation contexts (standalone / from `/aped-dev` on persistent test red / from `/aped-review` on root-cause findings). Registered in `COMMAND_DEFS`; `docs/COMMANDS.md` regenerated.
- **`## Verification gate` in `/aped-dev` and `/aped-review`** — operationalises the Iron Law "NO PASS WITHOUT FRESH EVIDENCE IN THIS MESSAGE". Lists the nine forbidden completion phrases (`should work`, `looks good`, `probably fine`, `tests should pass`, `should be ok`, `Done!`, `Great!`, `Perfect!`, `All set`) and the three accepted evidence forms (captured command output, diff with test output, screenshot reference). Same gate either side of the dev/review handoff.
- **`## Task granularity contract` in `/aped-story`** — five must-haves per task (exact file path, full code block, exact test command, expected output, literal commit step), 2–5 minute target runtime per task, forbidden-pattern table, and a concrete good/bad task example pair. Self-review checklist gains the granularity item.
- **`verify-claims.js` opt-in advisory hook** + `aped-method verify-claims` install command. PostToolUse on Bash. Scans tool output for the same nine forbidden phrases and emits an advisory when none of the evidence patterns (`PASS`, `Tests: N passed`, exit code 0, `✓`, etc.) appears within `verify_claims.evidence_window` lines (default 30) before the offending phrase, OR on the same line as the phrase. Phrase matching is word-boundary aware (rejects `doneness` matching `Done`). Falls back to `stderr` when `stdout` is empty. Hook timeout raised to 8s for cold-start tolerance. Never blocks. Off unless explicitly installed. Configurable via `verify_claims.enabled` (and `verify_claims.evidence_window: 0` to disable the window check entirely while keeping phrase scanning) in `config.yaml`. Locked by `tests/verify-claims.test.js` (regression cases include kill switch, evidence window, same-line evidence, word-boundary, stderr fallback, never-blocks, non-Bash skip, advisory cap). **Known limitations:** the hook scans Bash *tool output*, not agent prose — phrases that appear only in the agent's chat-side response are invisible to PostToolUse hooks. Use the in-skill Verification gate to catch those.
- **`/aped-debug` cross-references** — `/aped-dev` HALT Conditions add a "3-failed-fixes rule" pointer to `/aped-debug`; `/aped-review` Step 6 (Merge Findings) routes root-cause findings to `/aped-debug` rather than letting specialists guess. The 3-failed-fixes definition is unified across the three files: *three successive attempts that did not turn the original repro green* (a different test breaking does not count as "moved forward").

### Added — rhetorical discipline (Tier 1, Superpowers absorption)
- **`lint-placeholders.sh`** — reusable artefact lint script under `${APED_DIR}/scripts/`. Catches `TBD`, `TODO`, `FIXME`, `XXX`, `<placeholder>`, `<!-- placeholder -->`, `add appropriate error handling`, `similar to story N`, `similar to task N`, `implement later`, `to be defined`, `to be determined`, and lone-ellipsis lines. Mustache template tokens of the form `{{name}}` and `{name}` (where `name` is alphanumeric + underscore) are scrubbed before scanning so they never trip the lint; ellipsis mid-prose (`etc...`) is whitelisted. Exit 0 = clean, 1 = hits, 2 = file/config error. Disabled silently when `placeholder_lint.enabled: false` in `config.yaml`. Locked by `tests/lint-placeholders.test.js` (10 cases).
- **`placeholder_lint.enabled` flag** in `config.yaml` (default `true`). Lets projects with legitimate `TODO`/`TBD` use opt out without forking.
- **Iron Law / Red Flags / Rationalizations** sub-sections under `## Critical Rules` in `aped-{prd,dev,review,story}.md` — phase-specific named failure modes (e.g. `aped-dev`: "NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST" + Red Flags table for TDD shortcuts; `aped-review`: "NO PASS WITHOUT FRESH EVIDENCE IN THIS MESSAGE"). Modelled on Superpowers' Iron Law rhetorical pattern.
- **`## Self-review (run before user gate)` checklist** added to 11 artefact-producing skills (`aped-prd/arch/ux/epics/story/context/from-ticket/prfaq/brainstorm/retro/review`). Each ≤ 6 items: lint call, phase-specific consistency checks, ambiguity scan, required sections present. Skill HALTs if a check fails, presents `[F]ix` / `[O]verride (record reason)`.
- **`## Reader persona` section in `aped-story.md`** — verbatim "enthusiastic junior with poor taste, no judgement, no project context, and an aversion to testing". Canonical reader-target making granularity testable.

### Changed — frontmatter audit (Tier 1)
- **23 skill `description:` frontmatter values audited and tightened** to contain *only* triggering conditions (`Use when user says X` / `or invokes /aped-X` / discriminator caveats). Workflow-summary opening sentences (e.g. "Generates PRD section-by-section…", "Pulls a ticket from the configured ticket system, drafts a story…") were removed: agents that read description shortcuts and skip the body now get clean trigger signal instead of partial workflow narration. Real triggering phrases preserved verbatim; functional invocation cues unchanged.

### Fixed — lived defects (commit ccf0e28)
- **`/aped-arch` now writes `architecture.md` incrementally**, not as a single end-of-phase regeneration. Earlier behaviour deferred all writes until Phase 5, which made the final document fragile (one large generation, easy to drop sections), invisible to mid-phase status checks, and useless on session interruption — a partially-architected project left no trace. The skill now scaffolds a tracked `architecture.md` skeleton at Phase 0 (frontmatter `current_subphase`, `completed_subphases`, `last_updated`, `phases_planned`), appends each validated decision into its section in place after every gate, and mirrors progress into `pipeline.phases.architecture.{current_subphase,completed_subphases}` in `state.yaml`. The final Output step is a finalisation (status → done, last_updated bump), no longer a regeneration. Resuming an Arch session announces its `current_subphase` and skips ahead to the right gate. The `state.yaml` schema gains optional `current_subphase` / `completed_subphases` fields under any `pipeline.phases.<phase>` (additive, backward-compat — no required field, other phases may adopt the same pattern).
- **`guardrail.sh` no longer trips on conversational mentions of pipeline keywords.** The previous keyword-regex layer treated bare tokens (`review`, `prd`, `dev`, `epic`, `story`, `code`) as command intent, so prompts like _"bon petite review par rapport à ta proposition pour le prd"_ produced a `PREMATURE_REVIEW` warning even though the user was explicitly speaking *about* a proposal, not asking for a review. The intent layer is now semantic: a `WANTS_*` flag fires only when (a) the literal `/aped-<phase>` slash command appears, (b) the prompt is a single-word match (e.g. just `review`), or (c) the prompt is short (< 80 chars) and starts with an imperative tied to that phase. Conversational connectors anywhere in the prompt — FR (`par rapport à`, `concernant`, `à propos de`, `petite/petit`, `ta proposition`, `votre avis`) and EN (`about`, `regarding`, `your proposal`, `speaking of`, `with respect to`) — suppress bare-keyword matches; explicit slashes still fire. The hook stays advisory, keeps the 5-second timeout, and preserves rules 0–6 unchanged. Locked by `tests/guardrail-intent.test.js` (7 cases including the user-reported false positive).

## [3.10.2] - 2026-04-25

Cross-phase context flow. Pipeline-phase skills used to load upstream artefacts via `state.yaml` paths, which left brownfield context unread (`/aped-context`'s `project-context.md` was produced but never consumed by `/aped-analyze`, `/aped-prd`, `/aped-arch`, `/aped-epics`, `/aped-story`, `/aped-dev`, `/aped-review`); two skills referenced upstream documents in their prose without ever loading them at runtime; `/aped-retro` wrote `lessons.md` with a `Scope:` field that no skill consumed, so the post-epic feedback loop never closed. This release replaces state-path loading with a glob-based **Input Discovery** step at the entry of every pipeline-phase skill — modelled after BMAD's `step-01-init.md` and the existing `aped-from-ticket` precedent — and wires `lessons.md` into the three skills its `Scope:` field always targeted. Greenfield/brownfield is now detected, not declared: `/aped-context` and `/aped-analyze` are no longer mutually exclusive entry points.

### Added
- **Input Discovery section in every pipeline-phase skill** (`/aped-analyze`, `/aped-prd`, `/aped-ux`, `/aped-arch`, `/aped-epics`, `/aped-story`, `/aped-dev`, `/aped-review`). Each skill globs `{{OUTPUT_DIR}}/**`, `{{APED_DIR}}/**`, `docs/**` for the artefacts it consumes, hard-stops on missing required prereqs (e.g. architecture without a PRD), reports brownfield/greenfield inferred from `project-context.md` presence, and HALTs for a light `[C]` confirmation before proceeding (auto-skipped in worktree mode for `/aped-dev` and `/aped-review` where no human is at the keyboard).
- **Lessons feedback loop closed.** `/aped-story`, `/aped-dev`, and `/aped-review` now discover `{{OUTPUT_DIR}}/lessons.md`, filter entries by `Scope:` matching the skill (`/aped-story | /aped-dev | /aped-review | all`), and apply the rules at runtime: `/aped-story` cites lessons in Discussion Points and adjusts the draft; `/aped-dev` adds them to the Pre-Implementation Checklist and interpolates them into the `epic-{N}-context.md` cache; `/aped-review` augments each specialist's prompt with their scoped lessons so checks are explicit, not advisory.
- **Previous-stories continuity in `/aped-story`.** Discovery loads completed stories of the current epic so the new draft reuses earlier decisions (validation library, schema choices, naming) instead of re-litigating them, and surfaces implicit dependencies between stories of the same epic.
- **`docs/dev/discovery-pattern.md`** — canonical, dev-facing reference for the pattern. Future skill authors copy-paste from it and customise per skill (globs, required prereqs ✱, brownfield bias). Documents why duplicated-inline (no runtime include) was chosen and which Tier-1 skills the pattern applies to.

### Fixed
- **`/aped-arch` now loads `project-context.md`.** Previously it loaded brief + PRD + UX only, so brownfield architecture decisions ran with no awareness of the existing stack documented by `/aped-context`. The Council and pattern decisions now treat the existing tech stack as a hard constraint when present.
- **`/aped-ux` now loads the PRD, brief, and project context.** Prior versions referenced "PRD user journeys", "real content from PRD", "Read relevant FRs for this screen" in their prose without ever loading the PRD at runtime — the skill silently relied on the PRD being in conversation context from a prior turn, which broke as soon as the user resumed UX work in a new session. Result: hallucinated FRs, invented screens, lorem-ipsum-by-another-name. Discovery now loads the PRD as a required prereq (HALT if missing) and grounds every screen, mock data point, and FR reference in the actual document.

### Changed
- **`/aped-context` and `/aped-analyze` are no longer exclusive.** Both descriptions previously said "Not for X — use Y" and the surrounding tooling didn't cross-load. Now `/aped-analyze` discovers `project-context.md` if present and runs in brownfield mode (Discovery rounds reframe as "what's new relative to the existing system"); `/aped-context` is a producer like `/aped-research`, callable independently. Hybrid projects (new feature in a legacy system) benefit from running both.
- **`/aped-review` architecture handling** softened from required to "strongly recommended". Without `architecture.md`, the Pattern Compliance specialist runs in degraded mode (must infer conventions from the codebase) and the user is warned, but review still proceeds — projects that legitimately skip `/aped-arch` are no longer blocked from running review.
- **`epic-{N}-context.md` cache schema.** The compiled cache (re-used across every story in an epic) now includes `project-context.md` (brownfield only) and `Scope: /aped-dev | all` lessons as compilation inputs alongside the existing PRD / architecture / UX / completed-stories / code-patterns sources. Stale-cache detection still uses story-completion mtime — invalidate manually if you edit lessons mid-epic.
- **Setup blocks across pipeline-phase skills** no longer load upstream documents via `state.yaml` paths. `state.yaml` is still read for pipeline status (e.g. "this phase is already done — redo or skip?") but artefact loading is owned by Input Discovery.

### Why
The state-path-only approach worked when users ran every phase in sequence and the model kept everything in conversation context. The moment the user resumed work in a new session — or produced an artefact outside the state-tracked flow (e.g. ran `/aped-context` standalone, hand-edited `docs/aped/lessons.md` after a retro, or dropped a research file into `docs/aped/`) — those artefacts were invisible to downstream skills. The two latent bugs in `/aped-arch` and `/aped-ux` are symptoms of the same root cause: the loading contract was implicit, the prose assumed it had loaded what it referenced, and there was no glob-discovery to catch the gap. The new pattern mirrors how BMAD handles input loading in its `step-01-init.md` files and the precedent `aped-from-ticket` already implemented in the same codebase: discover everything, confirm with the user, load completely, bias the workflow. The `lessons.md` integration was the most extreme symptom — `/aped-retro`'s entire raison d'être (cross-epic learning) had no runtime consumer; this release closes that loop without changing the retro skill itself.

### Migration notes for existing installs
Run `aped-method --update` to pull in the refactored skills, the regenerated `docs/COMMANDS.md`, and the new `docs/dev/discovery-pattern.md`. **No state.yaml schema change. No config schema change. No breaking changes.** Existing projects continue to work — discovery globs find the same artefacts the previous skills loaded via state paths, plus the ones they previously missed (`project-context.md`, `lessons.md`, completed stories of the current epic). Brownfield projects that ran `/aped-context` previously will see their context.md picked up automatically by every subsequent skill from this release onward — no flag, no command change. Projects with an existing `lessons.md` from prior `/aped-retro` runs will start applying those lessons immediately on the next `/aped-story`, `/aped-dev`, or `/aped-review` invocation. If a `lessons.md` entry was written without a `Scope:` line (older retros), it is treated as `Scope: all` and applies to all three skills — review and re-tag if a tighter scope is desired.

## [3.10.1] - 2026-04-25

External-ticket intake. The pipeline assumes every story originates in `/aped-epics`, but real teams pick up tickets that were never planned through APED — production bugs, partner asks, mid-sprint requests. Until now the only on-ramp was `/aped-quick` (no ticket binding) or manual `/aped-story` after hand-editing `epics.md`. This release adds `/aped-from-ticket`, a single-shot bridge that fetches a ticket from the configured `ticket_system`, drafts a project-conformant story, registers it in `state.yaml` (out-of-sprint by default), and optionally comments back on the source ticket. No favourites: provider parity is mandatory — Linear and Jira go via their MCP, GitHub Issues and GitLab Issues via `gh`/`glab` CLIs. `ticket_system: none` is refused early with a clear remediation message.

### Added
- **`/aped-from-ticket <ticket-id-or-url>` — external ticket intake skill.** Reads `ticket_system` from config, verifies the matching toolchain is available (gh/glab CLI for github/gitlab; Linear or Jira/Atlassian MCP for linear/jira), parses bare IDs or full URLs, fetches the ticket, compiles project context (PRD overlap, architecture constraints, UX touchpoints, related existing stories, codebase patterns), drafts the story collaboratively with a ⏸ GATE before writing, persists it under either an `external-tickets` bucket or an auto-matched epic, registers it in `state.yaml` with `source: from_ticket`, and ends with a 3-option handoff prompt (run `/aped-dev` / promote to active sprint / stop). Refuses early on `ticket_system: none` and on host/provider mismatch (URL host doesn't match configured provider). New skill at `src/templates/skills/aped-from-ticket.md`.
- **`from_ticket:` config block** in the installed `.aped/config.yaml`, exposing four namespaces of knobs with documented defaults: `story_placement.{mode, bucket_epic}` (default `ask` + `external-tickets`), `ticket_comment.{enabled, template}` (default `false` — opt-in to avoid noisy notifications), `sprint_integration.auto_add` (default `false` — story registered but kept out of active sprint until explicit promotion), `handoff.after_story` (default `ask`). All keys are optional; the skill falls back to defaults when absent.
- **`/aped-from-ticket` command entry** in the catalog (`src/templates/commands.js`, category `utility`, phase `Intake`). `docs/COMMANDS.md` regenerated via `npm run generate:catalog`.
- **`tests/from-ticket-wiring.test.js` — 3 vitest cases** covering the wiring surface that breaks silently if a typo slips in: (1) `skills()` includes `aped-from-ticket` with placeholders substituted, (2) `commands()` emits a command file pointing at the matching SKILL.md with the right argument-hint, (3) `configFiles()` renders the `from_ticket:` block with all documented defaults at the right indentation.

### Why
The existing on-ramps to the dev flow assume planning happened first: `/aped-epics` produces the story list, `/aped-story` materialises one of them. A ticket dropped on the team mid-sprint had no first-class path — `/aped-quick` ignores ticket binding entirely (no provider sync, no story file in the sprint), and hand-editing `epics.md` to backfill the planning step is friction. `/aped-from-ticket` fills the gap without compromising the planned-flow's guarantees: the new story is registered but explicitly kept out of the active sprint by default, so prioritisation stays an explicit decision; comment-back to the ticket system is opt-in so first-time users aren't surprised by external side effects; provider parity is enforced so users who chose Jira at install don't silently get a "Linear-only" feature.

### Migration notes for existing installs
Run `aped-method --update` to pull in the new skill, command, and `from_ticket:` config block. Existing `.aped/config.yaml` files without the block continue to work — defaults kick in. No state.yaml schema change. No breaking changes. To enable the comment-back to tickets, set `from_ticket.ticket_comment.enabled: true`. Linear and Jira users must have the corresponding MCP configured in their Claude Code session before invoking the skill — it refuses with a remediation message otherwise.

## [3.10.0] - 2026-04-25

Production-readiness pass for parallel sprint mode. A 20-finding audit (P0/P1/P2) against the sprint-mode skills + scripts surfaced state.yaml corruption paths, workflow drift between state and disk, unsafe `--force` defaults, the absence of programmatic verdicts in `/aped-lead`, and — biggest of all — no branch convention for production: story feature branches lived under main, and `/aped-ship` batch-merged them straight into main at the end. Teams running branch protection on main couldn't ship without bypass. This release closes all 20 findings, introduces the **sprint umbrella branch convention** so parallel sprints integrate via one reviewable PR per sprint, and adds the first vitest coverage of the sprint shell scripts.

### Added
- **Sprint umbrella branch convention.** `/aped-sprint` creates `sprint/epic-{N}` from `origin/<base>`, pushes it, and records the name in `state.yaml` at `sprint.umbrella_branch`. Story feature branches are cut from the umbrella (not from base). `/aped-review` opens story PRs with `--base $UMBRELLA`. `/aped-lead`'s `review-done` approval merges the story PR into the umbrella au-fil-de-l'eau (one merge per approval). `/aped-ship` opens the final `gh pr create --base <base> --head sprint/epic-{N}`. Base only ever sees commits via that one PR — compatible with branch protection out of the box.
- **`.aped/scripts/check-auto-approve.sh` — deterministic verdicts for `/aped-lead`.** Subcommands `story-ready | dev-done | review-done`, exit `0` (AUTO) or `1` (ESCALATE + reasons on stderr). Replaces the previous LLM-judged checks. story-ready verifies the story file is committed, ACs follow Given/When/Then, all `depends_on` are done. dev-done checks `.aped/.last-test-exit == 0`, all tasks `[x]`, no HALT logs, clean tree, file list matches git changes via `git-audit.sh`. review-done verifies status `done`, no `aped-blocked-*` label, PR `MERGEABLE`, AND PR `baseRefName == umbrella` (catches PRs accidentally opened against base).
- **`.aped/scripts/check-active-worktrees.sh` — state.yaml ↔ disk reconciliation.** For every story marked `in-progress | review-queued | review` with a non-null `worktree`, verify the path exists. yq-preferred, awk fallback. Exit `1` if drift detected. `/aped-sprint` calls it before computing capacity (so a `rm -rf`'d worktree no longer blocks dispatch slots). `/aped-lead` and `/aped-status` surface the drift with a `✗ MISSING` row.
- **`.aped/scripts/log.sh` — structured audit log.** Appends JSONL events to `.aped/logs/sprint-{YYYY-MM-DD}.jsonl`. Events emitted automatically by `checkin.sh` (post / approve / block / push) and `sprint-dispatch.sh` (worktree_created); skill-driven events for `dispatch_started`, `merge_done`, `pr_recommended`. jq-preferred with defensive shell fallback. Best-effort: never fails the caller.
- **`set-sprint-field` and generic `set-story-field` commands** in `sync-state.sh`. Used for `umbrella_branch`, `ticket_sync_status`, `merged_into_umbrella` bookkeeping without specific commands per field.
- **`archive` action in `checkin.sh`.** Moves `*.jsonl` inboxes to `.aped/checkins/archive/{date}/` so the next sprint starts with empty inboxes (poll latency stays O(active)). Called by `/aped-ship` after a successful PR open.
- **`dev-blocked` checkin kind.** `/aped-dev` posts it before HALT in worktree mode (new dep, 3-failure repeat, ambiguity, missing config), so `/aped-lead` and `/aped-status` see the blocker instead of the worktree silently freezing. `/aped-lead` always ESCALATEs `dev-blocked` (no auto-approve path).
- **`schema_version: 1` in state.yaml** (top-level, mandatory going forward; legacy files missing the field are accepted as version 1 for back-compat). `validate-state.sh` exits 4 on unknown versions to force an explicit migration. `WORKTREE` markers also include `schema_version: 1`.
- **`--plan-only` on `/aped-sprint` and `/aped-ship`.** Runs through Setup → Discovery / Capacity → Proposal / Findings, then STOPS before any mutation. Prints the commands that would have run. Useful for pre-flight inspection on a sensitive sprint.
- **`tests/sprint-scripts.test.js` — 13 vitest cases** covering sync-state, validate-state, check-active-worktrees, check-auto-approve, log, worktree-cleanup. Caught one real bug at PR time (`${arr[@]}` under `set -u` with empty array fails on bash 4) — fixed in 3 spots via `${arr[@]+"${arr[@]}"}`.

### Changed
- **`/aped-ship` rewritten end-to-end.** No longer batch-merges story branches. New flow: load `sprint.umbrella_branch` → Integration Check (every done story merged into the umbrella, both `git branch --merged` and `merged_into_umbrella` flag agree) → Composite Review on `origin/<base>..$UMBRELLA` (secrets / debug / typecheck / lint / db:generate / state.yaml consistency / leftover worktrees) → push umbrella + print `gh pr create --base <base> --head $UMBRELLA` with the composite summary as the PR body. The skill never pushes to base, never mutates the umbrella content.
- **`/aped-lead` review-done handler merges au-fil-de-l'eau.** Per approved `review-done`: flip story status to `done`, `gh pr merge` (squash) into the umbrella, teardown worktree (`workmux merge` if available, else `worktree-cleanup.sh --delete-branch`), set `merged_into_umbrella: true`. On merge failure (conflicts, branch protection, missing approvals), ESCALATE — user resolves on the PR side then re-runs `/aped-lead`. No auto-retry.
- **`sync-state.sh` hardened.** `set -euo pipefail`, `write_atomic` gates the candidate file (non-empty + valid YAML via yq when present) before snapshotting the backup and `mv`-ing. `set_story_field` uses yq for the mutation when available — robust against regex metachars in story keys (`1-2-foo.bar`, `story[v2]`); awk fallback escapes the key via sed before interpolation. New exit code `5` = "candidate failed validation, refused to clobber". Catches the previous failure mode where a buggy awk produced corrupt YAML written "atomically".
- **`checkin.sh push` rewritten.** Accepts `--target <name>` for explicit override; otherwise builds a candidate list (workmux handle from worktree path basename, ticket id, story key) and tries workmux first, tmux as fallback. Refuses ambiguity with exit `3` and the candidate list — never silently picks the first match. Eliminates the class of "approval went to the wrong worktree" bugs.
- **`sprint-dispatch.sh` lock keyed on worktree path** (sanitized via `tr '/ ' '__'`) instead of story key — catches the case where two stories share a `TICKET_ID` and would race on `git worktree add`. Accepts optional `<base-ref>` as the 3rd argument so `/aped-sprint` can branch stories from the umbrella; defaults to `HEAD` for solo / non-sprint mode (back-compat).
- **`worktree-cleanup.sh` refuses `--force` without `--yes-destroy`.** When the clean `git worktree remove` fails, the script dumps `git status --porcelain` + `git stash list` to stderr, then exits `2` with two recovery options (commit/stash, or re-run with `--yes-destroy`). The previous version silently re-ran `--force` on the first failure, which is exactly how `.env` tweaks and unstaged migrations disappear.
- **State.yaml authority is in main, divergence in worktrees is normal.** Each worktree writes its local state.yaml on its feature branch; main's copy is the authoritative one written by `/aped-lead`. `/aped-ship` resolves state.yaml conflicts at merge with `--ours` **by design**, not as a workaround. `/aped-dev` no longer reads "canonical" state.yaml across the project boundary — each worktree owns its local copy. Documented as a Critical Rule across `aped-sprint`, `aped-story`, `aped-dev`, `aped-lead`, `aped-ship`.
- **`/aped-sprint` ticket-system mutations moved AFTER worktree creation.** Previously: assign + transition ticket → `git worktree add` → if worktree fails, ticket left stuck "in progress" with no work. Now: read-only ticket validation pre-dispatch, mutations post-dispatch. On ticket-sync failure the worktree stays healthy; story is marked `ticket_sync_status: failed` and `/aped-lead` offers a retry on its dashboard.
- **`/aped-status` ticket-sync cached 60s** in `.aped/.cache/tickets.json`. A 20-story sprint no longer fires 20 provider API calls on every dashboard render.
- **`/aped-ship` diff sizing uses `--numstat`** (machine-readable, locale-independent) instead of `--shortstat` (English-only, omits "deletions" when zero, broke the previous `awk '{print $4 + $6}'` parse).
- **`/aped-review` Aria visual fallback marks the story file when React Grab MCP is unavailable.** Appends `Visual Review: deferred — React Grab MCP unavailable at <ts>` to the Review Record so `/aped-status` and `/aped-ship` can surface that the visual gate is incomplete. In prod, persistent MCP unavailability is a BLOCKER until explicitly waived.
- **`run-tests.sh` writes `.aped/.last-test-exit`** with the test runner's exit code so `check-auto-approve.sh dev-done` can verify the most recent run passed without re-executing the suite. `set -e` removed from the script (kept `-u`/`pipefail`) so the cache write happens after a failed run too.
- **README requirements explicit:** unix-like shell required (macOS/Linux/WSL; native Windows unsupported). `yq` (mike farah, v4) promoted from "not mentioned" to "strongly recommended" — `sync-state.sh` and `check-active-worktrees.sh` use it as the primary path.

### Why
Sprint mode shipped in 3.8 worked end-to-end but didn't survive an adversarial audit against production usage. Two classes of issue dominated: (1) `state.yaml` writes had a soft "atomic" path that could still emit corrupt YAML if any of `cp`/`awk`/`sed` failed silently, and there was no validation gate before `mv`; the buggy awk would produce malformed YAML and `mv` it over the live file "atomically". (2) The merge story didn't model what production teams actually do — every team using branch protection on main needed a parent branch the story PRs could land in. The umbrella convention (`sprint/epic-{N}`) replaces the previous "merge stories straight into main at /aped-ship time" with the standard prod pattern: stories PR into the umbrella as they're approved by /aped-lead, /aped-ship opens one final PR umbrella → main. Everything else in this release is the audit's tail — programmatic verdicts replace LLM judgement so /aped-lead can't hallucinate a check, the audit log makes postmortems possible, schema versioning makes future bumps fail loud instead of silently breaking projects, and the test suite covers the riskiest scripts so the next refactor isn't roulette.

### Migration notes for existing installs
Run `aped-method --update` to pull in the new skills + scripts. Three behaviour changes show up end-to-end:

1. **In-flight parallel sprints have no `umbrella_branch` field.** Resume by re-running `/aped-sprint` once: the skill creates the umbrella from `origin/<base>` and records it before the next dispatch. No data loss, no manual edit. Stories already dispatched continue to work — they're branched from main, and the umbrella picks them up via the next `/aped-ship` Integration Check (which surfaces the inconsistency and asks you to merge them manually or via /aped-lead).
2. **Story PR target moves from `<base>` to umbrella** in `/aped-review`. Open PRs from earlier sprints can be merged into base directly with `gh pr merge` — leave them. New PRs from `/aped-review` will target the umbrella.
3. **`/aped-ship` no longer merges stories.** It expects `/aped-lead` to have merged them au-fil-de-l'eau into the umbrella. If you skipped `/aped-lead` approval for some done stories, `/aped-ship` will HALT with the list — re-run `/aped-lead` or merge manually before re-running `/aped-ship`.

`yq` (mike farah, v4) is now strongly recommended; the awk fallbacks work but are more fragile. `brew install yq` (macOS) or `snap install yq` (Linux). `jq` stays optional, now used by `log.sh` for safer JSON encoding. Native Windows (cmd / PowerShell without WSL) is explicitly unsupported — see README.

## [3.9.0] - 2026-04-25

Conversational mechanism alignment with BMAD. A user-driven audit of `/aped-brainstorm` exposed that several APED skills had inherited BMAD's structure (techniques, stages, specialist personas) but lost BMAD's actual *conversational mechanism* — the back-and-forth coaching loop that separates a partner from a generator. This release closes that gap across the eight content-generating skills, brings the A/P/C menu pattern (Advanced elicitation / Party / Continue) wherever BMAD uses it, and preserves every existing autonomous workflow via opt-in flags.

### Changed
- **`/aped-brainstorm` Phase 3 fully rewritten — one element at a time, not batches of 10.** The previous behaviour generated 10 ideas per technique batch and asked a rhetorical "any of these spark something?", which the model treated as a no-op and continued cranking through to the 50-100 idea quota. Phase 3 is now an interactive coaching loop: present ONE technique element, ⏸ HALT for the user's response, then react with one of three explicit coaching patterns (basic answer → dig; detailed answer → build with one AI extension on top; stuck → seed with a concrete starting angle). Energy checkpoint every 4-5 exchanges with a [K]eep / [S]witch / [P]ivot / [D]one menu. End of every technique: [K]eep / [T]ry new / [A]dvanced elicit / [B]reak / [C]onverge menu, with explicit HALT. Anti-bias domain pivot still fires automatically every 10 ideas, just inside the new flow. The "NEVER generate ideas in silent batches" rule is now in Critical Rules.
- **`/aped-prd` is interactive by default; `--headless` preserves the previous autonomous behaviour.** The previous skill generated all 4 sections in one shot with no user input, which gave a PRD but never asked the user whether each section reflected intent. New flow: generate Section N (Foundation / Scope / Domain / Requirements), present it, ⏸ HALT with the A/P/C menu — [A]dvanced elicitation invokes `/aped-elicit`; [P]arty/Council dispatches a section-specific sub-team via `Agent` (Mary+Derek for Foundation, a PM for Scope, Raj for Domain, Eva+Marcus for Requirements); [C]ontinue accepts and moves on; direct feedback applies inline. `--headless` skips every menu and produces the PRD straight-through, equivalent to the 3.8 behaviour, for CI/scripted workflows.
- **`/aped-analyze` discovery rounds gain catch-all prompts + final A/C menu.** Each of the 4 rounds (Vision / Users / Constraints / Validation) ends with "Anything else about {topic} you want to mention before we move on?" and a HALT — BMAD's "capture-don't-interrupt" pattern that catches stakeholder constraints and personal anecdotes the structured questions miss. Round 4 closes with an A/C menu: [A] invoke `/aped-elicit` on the discovery summary (Pre-mortem / Devil's Advocate to surface blind spots before research dispatches); [C] accept and dispatch parallel research (Mary / Derek / Tom).
- **`/aped-epics` binary GATE replaced with A/P/C menu.** Previously the user could only validate the epic structure or "request changes" with no structured way to stress-test. New menu: [A] `/aped-elicit` on the decomposition (Tree of Thoughts on alternative groupings; Pre-mortem on sequencing risks); [P] convene a 3-specialist sub-team in parallel — Sam (Fullstack Tech Lead) on story sizing and hidden coupling, Eva (QA Lead) on testability and AC coverage, a PM persona on user-value coherence; [C] accept and write `epics.md` + run coverage validation; direct feedback applies inline.
- **`/aped-arch` Phase 5 final approval gains an A/C menu.** The Architecture Council in Phase 2b already covers the "P" role for major decisions. The new Phase 5 menu provides [A] adversarial pressure on the doc as a whole — `/aped-elicit` with Pre-mortem ("1 year from now this architecture is regretted, why?"), Red Team vs Blue Team on security, Tree of Thoughts on the riskiest decision — before downstream skills (epics / dev / review) treat it as LAW. [C] commits.
- **`/aped-prfaq` Stage 2 Press Release and Stage 4 Internal FAQ gain A/C menus.** Stage 2: [A] `/aped-elicit` (Devil's Advocate on the leader quote; Feynman test for clarity; Mom-test on the customer quote); [C] accept and move to Stage 3. Stage 4 (last gate before Verdict synthesis): [A] `/aped-elicit` (Pre-mortem on 6-month death; Shark Tank Pitch with hostile investor questions; Red Team on the moat answer); [C] synthesise the Verdict.
- **`/aped-retro` Phase 4 action items gain an A/C menu.** Action items are the load-bearing output of the retro — the next epic's success depends on them being real, owned, and time-bound. [A] invokes `/aped-elicit` (Pre-mortem: "next retro hits and these weren't done — why?"; SMART audit; Devil's Advocate: "which 2 of these actually move the needle?"); [C] commits the list and proceeds to Significant Discovery Detection.
- **`/aped-ux` F5 user review cycle gains an A/C menu.** Previously the loop ran "until user says 'approved'", which gave no structured stress-test option. New menu: [A] `/aped-elicit` (Feynman test for clarity; Devil's Advocate on flows; Hindsight: "if a real user breaks this in 30 days, what did we miss?"); [C] commits the prototype, writes the UX spec, updates state.

### Added
- The full A/P/C menu vocabulary is now consistent across the seven gated skills. `[A]` always invokes `/aped-elicit` (the horizontal critique toolkit). `[P]` (where it appears) always dispatches a multi-specialist subagent team via `Agent`. `[C]` always continues. Direct user feedback is always accepted as a fallback. The pattern is paste-able from BMAD step files and matches the user's mental model across the pipeline.

### Why
A user running `/aped-brainstorm` reported that after the framing phase, the model generated technique batches with no real discussion. Reading BMAD's `step-03-technique-execution.md` revealed that BMAD's brainstorming is built around one-element-at-a-time coaching with explicit HALT keywords — the structural mechanism APED's port had silently dropped. Auditing the other content-generating skills against their BMAD originals showed the same pattern: APED kept the goal but lost the path. Where APED specialists existed (Architecture Council, retro Mia/Leo/Ava, review Eva/Marcus/...), they were ahead of BMAD; where APED was generative-only (`/aped-prd`) or used a binary "validate y/n" gate (`/aped-epics`, `/aped-arch`, `/aped-prfaq`, `/aped-retro`, `/aped-ux`), the conversation collapsed into output. This release restores the back-and-forth across the whole pipeline so users get a partner, not a generator.

### Migration notes for existing installs
Run `aped-method --update` to pull in the new skills. No artifacts are touched. All existing autonomous workflows continue to work: `/aped-prd --headless` reproduces the 3.8 behaviour exactly. Interactive runs now HALT at the new A/P/C menus — if a user wants to skip every menu and accept defaults, they can type `[C]` at each prompt; the same workflow as before, just with the option to stop and stress-test at every step. `/aped-brainstorm` behaviour changes most visibly: silent batches of 10 no longer happen — every technique element is now interactive. Tell users running CI/scripted PRD generation to add `--headless` to their `/aped-prd` invocation.

## [3.8.0] - 2026-04-22

Sprint-workflow robustness pass. An adversarial failure-mode audit surfaced seven paths that could leave `state.yaml` corrupted, locks wedged, or sessions out of sync with the pipeline. This release closes the five most impactful ones, adds a state-validation script the sprint skills call at Setup, and teaches `aped-method doctor` to detect and offer one-liner fixes for each of the new failure surfaces.

### Added
- **`.aped/scripts/validate-state.sh` — state.yaml integrity check.** A dependency-free script that verifies the file exists, parses as YAML (when `yq` is available), and that every `status:` value is in the canonical whitelist (`pending`, `ready-for-dev`, `in-progress`, `dev-done`, `review`, `review-queued`, `review-done`, `done`). Called from the Setup section of `/aped-sprint`, `/aped-lead`, `/aped-ship`, and `/aped-course` so a hand-edited or half-corrupted state file produces a clear actionable error instead of silent grep/awk failures downstream. Exits 0 on success, non-zero with a one-line message and a restore hint pointing at the new backup file.
- **`.aped/state.yaml.backup` — one-deep safety net.** Every mutation done through `sync-state.sh` snapshots the current `state.yaml` to this backup location before writing. `doctor` surfaces the backup's presence and offers the one-line `cp` command to restore when the current file becomes unreadable.
- **`doctor` now scans four new failure surfaces.** Orphan `.state.lock` directories older than 300s (previous `sync-state` likely crashed), stale `.sprint-locks/*` entries older than 900s (previous dispatch likely crashed), stuck `scope_change_active: true` with `state.yaml` mtime older than 2h (previous `/aped-course` likely crashed), and backup-vs-state availability when the primary is unreadable. Each check reports a concrete `rm -rf` or `cp` command the user can paste to recover.

### Changed
- **`sync-state.sh` rewritten for atomicity + self-healing locks.** (1) Replaced the Linux-only `flock` with the portable `mkdir` lock used elsewhere in APED; (2) lock timeout dropped from 10s to 5s and stale locks older than `APED_STALE_LOCK_SECONDS` (default 300s) are auto-reclaimed with a clear WARN before the new holder takes over; (3) every mutation goes through write_atomic: temp file → backup current → atomic rename, so a mid-write crash leaves either the old state intact or the new state complete, never a truncated file; (4) expanded the command surface from `set-scope-change` + two NOPs to four real atomic ops: `set-scope-change`, `set-story-status`, `set-story-worktree`, `clear-story-worktree` — skills can now stop hand-rolling sed patches in-skill. Tunable via `APED_STALE_LOCK_SECONDS` and `APED_LOCK_TIMEOUT_SECONDS` env vars.
- **`sprint-dispatch.sh` now acquires a per-story fleet-lock.** Previously, two `/aped-sprint` sessions (two terminals, two checkouts) could race on `git worktree add` for the same story key — the second failed with a cryptic git error and no recovery path. The new lock at `.aped/.sprint-locks/<story-key>` via atomic `mkdir` serialises dispatches per story, auto-reclaims entries older than 900s (worktree creation on large repos can legitimately take minutes), and exits with code 3 and a clear message if a live dispatch is already in progress. Tunable via `APED_SPRINT_LOCK_STALE_SECONDS` and `APED_SPRINT_LOCK_TIMEOUT_SECONDS`.
- **`/aped-course` now detects and auto-clears stuck `scope_change_active` flags.** Previously, if the skill crashed between setting the flag and clearing it at exit, all future scope-change attempts refused to proceed. New Setup step reads `state.yaml`'s mtime: if the flag is set and the file hasn't been touched in more than 2 hours, the skill auto-clears the flag with a clear warning ("Stale scope_change_active cleared from a previous crashed /aped-course run — verify no partial PRD/architecture/UX edits were left behind") and proceeds; if the flag is set and the file was touched within 2h, the skill HALTs and tells the user another session may be active.
- **`/aped-sprint`, `/aped-lead`, `/aped-ship`, `/aped-course` Setup sections now call `validate-state.sh` before reading state.yaml.** All four skills HALT on non-zero exit with the reported error — never auto-repair, always point the user at the backup file. `/aped-ship` in particular treats this as a non-negotiable gate: the last checkpoint before pushing to main must never operate on state of unknown structure.

### Why
APED's parallel-sprint workflow handles the happy path well but the failure audit found that a single crashed skill (OOM, `SIGKILL`, power loss, `Ctrl+C` at the wrong moment) could leave `state.yaml` corrupted with no backup, a lock held forever, or a scope-change flag stuck permanently. Recovery required users to hand-edit YAML in `.aped/`, which they shouldn't have to do. The atomic-write + backup pattern eliminates the corruption path entirely; the stale-lock timers turn "forever stuck" into "blip recoverable"; and `doctor` closes the loop by surfacing any residue after a crash and handing the user the exact shell command to resolve it. Net effect: a crashed skill is now a 2-second inconvenience instead of a sprint-ending data-loss event.

### Migration notes for existing installs
Run `aped-method --update` (or `npx aped-method@3.8.0 --update`) to pull in the new `.aped/scripts/sync-state.sh`, the new `.aped/scripts/validate-state.sh`, the updated `.aped/scripts/sprint-dispatch.sh`, and the refreshed `/aped-sprint`, `/aped-lead`, `/aped-ship`, `/aped-course` skills. No existing artifacts (`state.yaml`, `prd.md`, stories, epics) are touched by this upgrade. First mutation after the upgrade creates the `state.yaml.backup` file automatically. If your project has an existing stale `.aped/.state.lock` or `scope_change_active: true` from a pre-3.8.0 crash, run `aped-method doctor` — it will show the exact shell command to clear each condition. The `sync-state.sh` command surface is backwards-compatible: the previous `set-scope-change` command still works; the new commands (`set-story-status`, `set-story-worktree`, `clear-story-worktree`) are additive.

## [3.7.7] - 2026-04-22

### Added
- **Context-window progress bar in the APED statusline.** The optional statusline now renders `ctx:[█░░░░░░░░░] 126k/1M (13%)` right after the model segment. Reads the last assistant turn's usage from `$transcript_path` (`input_tokens + cache_read_input_tokens + cache_creation_input_tokens` = total context consumed at that turn) and renders a 10-block bar plus absolute + percentage readout. Auto-detects 1M-context models via `[1m]` in `model.id` or "1M context" in `display_name`, otherwise assumes a 200k window. Silent on any missing/malformed transcript — it's advisory, never blocks the line.

### Changed
- **Statusline color palette retuned.** No color is reused on the same line, and each segment's hue hints at its role: model → red (identity anchor), ctx → white (neutral data), project → bright blue, phase → yellow, epic → magenta, story → cyan, review → bright yellow (attention, not error), worktrees → bright magenta, git → green clean / bright red dirty. Brackets around the model name dropped; the red color carries the identity role on its own.

### Migration notes for existing installs
Re-run `aped-method statusline` (or `npx aped-method@3.7.7 statusline`) to refresh `.aped/scripts/statusline.js`. No other APED artifacts change.

## [3.7.6] - 2026-04-22

### Fixed
- **False `SCOPE_CHANGE` warning on fresh scaffolds.** Running `/aped-analyze` (or `/aped-prd`) in a brand-new project — no brief, no PRD, no epics, `current_phase: "none"` — surfaced a phantom "Sprint is active" warning and asked the user to confirm a scope change. The scaffolded `state.yaml` template included a comment documenting the story lifecycle (`# Per-story status: pending → ready-for-dev → in-progress → …`), and the guardrail's `grep 'status:.*\(in-progress\|review\|ready-for-dev\)'` matched that comment instead of real `status: "in-progress"` YAML. Every fresh scaffold tripped the sprint detector.

### Changed
- **Guardrail strips comment lines before scanning `state.yaml`.** `grep -v '^[[:space:]]*#'` is applied first, then the sprint-status match runs against YAML body only. Pattern also tightened from `status:.*<keyword>` to `status:[[:space:]]*"*<keyword>"*` so it only matches actual YAML values (`status: "in-progress"`), not prose that happens to mention the word "status".
- **`state.yaml` template comment reformulated** to `# Per-story status values (ordered): …` — defense in depth so existing installs without the new guardrail also stop tripping the old pattern.

### Migration notes for existing installs
No action required. The new guardrail ignores the old comment, so projects scaffolded with ≤ 3.7.5 stop emitting the phantom warning as soon as `.aped/hooks/guardrail.sh` is updated (via `aped-method --update` or a fresh install). If you prefer to also refresh the `state.yaml` comment, replace the `# Per-story status:` line in your project's `docs/aped/state.yaml` with the 3.7.6 version — cosmetic only.

## [3.7.5] - 2026-04-22

### Fixed
- **Duplicate slash commands in Claude Code** (3×–4× listings of every `/aped-*`). Previous versions unconditionally symlinked every skill into four discovery paths — `.claude/skills/`, `.opencode/skills/`, `.agents/skills/`, and `.codex/skills/` — on the assumption that Claude Code only scans `.claude/skills/`. That assumption was wrong: Claude Code discovers skills from `.claude/skills/` **and** from the cross-tool directories when they exist, and it also auto-registers the skill `name:` frontmatter as a slash on top of the explicit `.claude/commands/aped-*.md` entry. The combination produced 4× the registrations.

### Changed
- **`.claude/skills/` is no longer a default symlink target.** Claude Code reaches APED slash commands via `.claude/commands/aped-*.md` — symlinking into `.claude/skills/` was redundant and caused duplicates.
- **Cross-tool symlinks are now auto-detected.** The scaffolder now only creates symlinks under `.opencode/skills/`, `.agents/skills/`, and `.codex/skills/` when the corresponding `.opencode` / `.agents` / `.codex` marker directory exists in the project. A fresh single-tool Claude Code project gets zero skill symlinks, and zero duplication. Users with multi-tool setups get symlinks only where they make sense.
- **`--fresh` cleanup now uses `TARGET_CATALOG`** — the historical superset of every skill-symlink location APED has ever written to — so legacy `.claude/skills/aped-*` links from pre-3.7.5 installs get removed on a fresh reinstall.
- **`aped-method doctor`** aligns with the new behavior: symlink health is checked against whatever targets auto-detect resolves to, and reports `no cross-tool symlinks expected (single-tool install)` instead of "0/0/0/0" when nothing is expected.

### Migration notes for existing installs
If you are upgrading from 3.7.x with visible duplicates in Claude Code's slash menu, clean up the legacy `.claude/skills/aped-*` symlinks once and restart Claude Code:

```bash
rm -rf .claude/skills/aped-*
```

Nothing else is needed — the scaffolded `.claude/commands/aped-*.md` files continue to register the slash commands correctly. If you use OpenCode / Codex / agents.md-aware tools, keep the marker directories (`.opencode/` etc.) in your project root; auto-detect will recreate the relevant symlinks the next time you run `aped-method --update` or `aped-method symlink`.

## [3.7.4] - 2026-04-22

### Changed
- **`engines.node` bumped from `>=18` to `>=20`.** `@clack/core@1.2` — the transitive dep behind `@clack/prompts` — imports `styleText` from `node:util`, which only exists in Node 20+. Node 18 CLI startup fails with `SyntaxError: The requested module 'node:util' does not provide an export named 'styleText'`. Node 18 has been EOL since 2025-04 so the practical impact is small; users still on 18 should upgrade to 20 LTS or 22.
- **CI matrix narrowed to `[20, 22]`.** The Node 18 slot only ever "passed" because nothing in our own code broke on it — the CLI fails at the first `import` of `@clack/prompts`, which the existing smoke covers now that `smoke:pack` was added in 3.7.3.

### Why
3.7.3 added `smoke:pack` and re-ran CI for the first time on the refreshed workflow file. CI surfaced that Node 18 has been silently broken for a while because its job only ran `--version` / `--help` against the local checkout, which behaved differently from a real installed package. The fix is to acknowledge the reality instead of papering over it.

## [3.7.3] - 2026-04-22

### Fixed
- **Hotfix for `npx aped-method@3.7.2` ERR_MODULE_NOT_FOUND.** The `files` allowlist in 3.7.2 listed every new module from the subcommand split except `src/subcommands.js`, so the published tarball was missing that file and exploded on first `import` from `src/index.js`. 3.7.3 re-adds `src/subcommands.js` to the allowlist. All 3.7.2 users should upgrade.

### Added
- **`smoke:pack` safety net.** `npm run smoke` now also builds the tarball via `npm pack`, extracts it, symlinks the current `node_modules`, and runs `--version` / `--help` / `doctor` from the extracted tree — exactly the flow `npx` triggers. This would have caught the 3.7.2 regression before publish. Included in `prepublishOnly`.

## [3.7.2] - 2026-04-22

### Added
- **`aped-method doctor`** — verifies an installation (required files, hook executability, slash command count, installed skill dirs, symlink health, `settings.local.json` validity, optional binaries `jq`/`gh`/`workmux`). Exits non-zero only on required failures.
- **`aped-method statusline`** — installs an APED-aware Claude Code status line that renders `current_phase`, active epic, active story, review queue count, worktree count, and git branch from `docs/aped/state.yaml`. Prompts before overwriting a pre-existing non-APED `statusLine` (bypass with `--yes`).
- **`aped-method safe-bash`** — optional `PreToolUse` hook that intercepts obviously destructive shell commands (`rm -rf /`, `rm -rf $HOME`, `rm -rf ~`, `rm -rf /*`, `curl|bash` / `wget|sh` / `curl|zsh`, `dd`/`mkfs`/`fdisk` with trailing arg, `chmod -R 777`) and asks before `sudo`. **Explicitly labelled as a best-effort UX safety net, not a security boundary** (`SECURITY.md` documents the bypass surface).
- **`aped-method symlink`** — inspects and repairs cross-tool skill symlinks (`.claude/skills`, `.opencode/skills`, `.agents/skills`, `.codex/skills`). Recreates missing/broken APED links without touching real directories.
- **`aped-method post-edit-typescript`** — optional `PostToolUse` hook for `Write|Edit|MultiEdit` that runs local `prettier --write` and `eslint --fix` on `.ts`/`.tsx`/`.mts`/`.cts` files when the binaries are already installed. Silent no-op otherwise.
- **`docs/COMMANDS.md`** — generated command catalog. `npm run generate:catalog` rebuilds it from `COMMAND_DEFS`; CI enforces no drift via `git diff --exit-code`.
- **`commands_path` persisted in `config.yaml`** — survives `--update`, read back by `detectExisting`.
- **Scaffold e2e coverage extended** — 12 phases (was 8). New phases: `doctor` pass, symlink repair of a broken link, optional subcommand install (`statusline`/`safe-bash`/`post-edit-typescript`), doctor re-pass after optional installs.
- **Unit tests up to 63** — bash-safety bypass documentation (`eval`, base64, hex), symlink manager inspect/repair, doctor healthiness snapshot, parse-args / detect-existing / merge-settings additions.

### Changed
- **Opt-in hook scripts extracted to disk** — `src/templates/hooks/safe-bash.js`, `src/templates/hooks/post-edit-typescript.js`, and `src/templates/scripts/statusline.js` now live as standalone files with `{{APED_DIR}}` / `{{OUTPUT_DIR}}` placeholders (same pattern as skills in 3.7.1). `src/templates/optional-features.js` becomes a small loader — reviewable diffs, syntax highlighting, and `node --check` on every template.
- **`mergeSettings` now unions `permissions.allow`** — existing entries are preserved and deduplicated against incoming ones instead of being replaced.
- **Subcommand handlers extracted to `src/subcommands.js`** — 243 lines moved out of `src/index.js` (1048 → 846). Circular helper import (`DEFAULTS`, `CLI_VERSION`, `validateSafePath`, `UserError`, `mergeSettings`, `detectExisting`) is safe: all consumed only inside function bodies.
- **`package.json` `files` allowlist is now explicit** — replaced the `src/*.js` glob with the five named source files. Prevents accidental publication of future internal helpers.
- **`npm run check` covers the new template subdirectories** — `src/templates/hooks/*.js` and `src/templates/scripts/*.js` are now syntax-checked on every CI run.

### Notes
- This is the first release that actually uses `npm publish --provenance` — `NPM_TOKEN` is now configured in the release workflow.
- No change to the primary scaffolder contract. Existing installations upgrade via `--update` without migration. All new subcommands are opt-in; nothing runs unless installed.

## [3.7.1] - 2026-04-22

### Added
- **Security policy.** Added `SECURITY.md` with the disclosure policy, supported versions, hardening notes, and the current dev-only `esbuild` advisory context.
- **Troubleshooting guide.** Added `docs/TROUBLESHOOTING.md` covering the most common install, upgrade, hook, symlink, and color-output problems.
- **Automated test coverage.** Added 41 unit tests for argument parsing, path validation, semver comparison, settings merge behavior, and existing-install detection.
- **Scaffold end-to-end CI.** Added `.github/scripts/scaffold-e2e.sh` and wired it into CI, including a dedicated macOS scaffold job.

### Changed
- **Skill templates now live as Markdown files.** Extracted the scaffolded APED skills into `src/templates/skills/*.md` and replaced the giant inline JS blob with a small loader module.
- **Release workflow supports npm provenance.** The manual release workflow now publishes with `npm publish --provenance --access public` when `NPM_TOKEN` is configured, and otherwise skips publish cleanly.
- **Prepublish now runs tests.** `prepublishOnly` now runs syntax checks, smoke tests, and the Vitest suite before publish.
- **Package contents updated.** The npm package now explicitly includes the extracted skill templates and `SECURITY.md`.

## [3.7.0] - 2026-04-22

### Added
- **`/aped-brainstorm` — divergent ideation.** New upstream skill for generating 100+ ideas before convergence. Anti-bias protocol (shift domain every 10 ideas), quota enforcement (50 minimum, 100 target), 10-technique library (SCAMPER, What If, Pre-mortem, Reverse Engineering, First Principles, etc.). Output at `${outputDir}/brainstorm/session-{date}.md`. Does not update `state.yaml` — it's a creative tool usable at any time.
- **`/aped-prfaq` — Working Backwards challenge.** Amazon-style press-release-first discipline in 5 stages: Ignition → Press Release → Customer FAQ → Internal FAQ → Verdict. Parallel research subagents (artifact scanner + web researcher). Concept-type detection (commercial / internal / open-source / community) adapts FAQ framing. Verdict includes a PRD Distillate ready to seed `/aped-analyze`. `--headless` flag for autonomous first-draft mode.
- **`/aped-retro` — post-epic retrospective.** Systemic post-mortem with 3 parallel specialists (Mia Struggle Analyzer, Leo Velocity Analyzer, Ava Previous-Retro Auditor). Detects significant discoveries that trigger `/aped-course`, enforces SMART action items with owners, produces a readiness assessment for the next epic. Persists lessons to `${outputDir}/lessons.md` for cross-epic continuity.
- **`/aped-elicit` — horizontal critique toolkit.** 19 methods across 9 categories (core, risk, competitive, advanced, creative, research, retrospective, philosophical, learning). Invokable standalone or from inside any APED skill mid-workflow. Iterative loop with y/n-per-method consent. Smart menu selection based on target type (architectural, product, technical, etc.).

### Changed
- **`/aped-arch` — Architecture Council (Phase 2b).** For high-stakes decisions (DB, auth, API, frontend, infra), dispatches 3-4 specialist subagents in parallel: Winston (systems), Lena (pragmatic), Raj (security/compliance), Nina (cost/ops), Maya (edge cases). Each runs independently for genuine divergent perspectives. User picks final option, minority view is documented as signal for future pivots. Escape hatch for MVP-scale decisions.
- **Cross-tool skill distribution via symlinks.** On macOS/Linux the scaffolder now creates relative symlinks in `.claude/skills/`, `.opencode/skills/`, `.agents/skills/`, and `.codex/skills/` that point back to the canonical `${apedDir}/aped-*` directories. One edit in `.aped/` propagates to every tool — no manual sync, no drift. Claude Code still uses the real files under `${commandsDir}/aped-*.md` for slash command registration. Windows hosts are auto-skipped (symlinks require developer mode + `core.symlinks=true`). Fresh mode cleans stale `aped-*` entries in all four target directories before rebuilding.

### Why
Ideation and critique tooling was missing upstream of `/aped-analyze` and orthogonally across all phases. `/aped-brainstorm` and `/aped-prfaq` fill the "idea is still fuzzy" gap before committing to a PRD. `/aped-elicit` gives every phase access to structured critique methods without forcing them into the pipeline linearly. Post-epic review was ad-hoc — `/aped-retro` turns it into a repeatable discipline with specialist parallelism and continuity enforcement. Single-brain architecture decisions converge to groupthink — the Architecture Council surfaces genuine disagreement on decisions that cost weeks to reverse. Cross-tool distribution via symlinks replaces the "copy & hope" pattern with a single source of truth that every tool (Claude Code, OpenCode, Codex, agents.md readers) sees instantly.

## [3.6.0] - 2026-04-18

### Added
- **`/aped-ship` — end-of-sprint merge + pre-push composite review.** New skill that closes the loop on parallel sprints. Detects all `status: done` stories with unmerged feature branches, proposes a conflict-minimizing merge order (smaller diff first), executes the batch with `--ours` on `state.yaml` conflicts (main is authoritative — `/aped-lead` already flipped statuses there) and HALT on any other conflict, then runs a composite pre-push review on `origin/main..main`:
  - secret / credential scan (with noise filtering for type declarations, redact list keys, `.env.example` placeholders)
  - debug / TODO / FIXME scan
  - typecheck (detects `scripts.typecheck` or falls back to `tsc --noEmit`)
  - lint (if `scripts.lint` exists)
  - `db:generate` for Prisma projects (surfaces env-var coalesce bugs as BLOCKERS)
  - state.yaml consistency (merged stories have `status: done` + `worktree: null`)
  - leftover worktrees / unmerged branches
  - Findings triaged into BLOCKER / WARNING / INFO. GATE before push — skill PRINTS `git push origin main` but never executes it.

### Changed
- **`/aped-lead` no longer pushes `/merge` on `review-done` approvals.** Per-story merges from parallel worktrees race on main's state.yaml and produce avoidable conflicts. Instead, on `review-done` approval the Lead flips `sprint.stories.{key}.status` to `done` in main's state.yaml and stops. The feature branch and worktree stay live until `/aped-ship` batches the teardown. This is a contract change — existing `/aped-lead` flows will now surface an "X stories ready to ship — run `/aped-ship`" prompt instead of merging per-story.
- **`/aped-lead` dispatch follow-up** now surfaces both dimensions: free parallel-sprint slots AND done-but-unmerged ship candidates.
- **`/aped-lead` Next Step** recommends `/aped-ship` when there are done stories ready to merge.

### Why
Live testing of the parallel-sprint flow in CloudVault revealed two structural gaps:
1. No orchestrator for end-of-sprint batch merge. Users had to manually determine merge order, resolve state.yaml conflicts, and clean up worktree paths — exactly the kind of repetitive work a skill should automate.
2. No pre-push review on the composite main. Individual stories passed `/aped-review`, but the composite (after merges) could have typecheck errors, missing `db:generate`, or accidental secret exposure that no per-story review catches. The push step had no gate.

Together these two gaps meant the user had to ad-hoc-review before push every sprint. `/aped-ship` gives that workflow a home.

### Migration notes
- Existing `/aped-lead` flows using per-story `/merge` no longer receive that push. Run `/aped-ship` after `/aped-lead` to complete the merge + review phase.
- No file format changes — state.yaml schema is unchanged.
- Minor bump because this is additive (new skill + behavior shift on `/aped-lead` review-done) with no removed commands or renamed fields.

## [3.5.9] - 2026-04-18

### Added
- **`/aped-lead` sends `/clear` before each follow-up command.** Phase transitions (story → dev → review → merge) now reset the Story Leader's conversation context via Claude Code's built-in `/clear`, preventing cross-phase hallucinations (e.g., `/aped-dev` re-litigating scope from `/aped-story`, or `/aped-review` being anchored by `/aped-dev`'s rationale). Applied to all three push paths (`workmux send`, `checkin.sh push`, and the manual fallback instruction).
- **`/aped-sprint` detects tmux session state.** When `$TMUX` is empty, workmux auto-picks WezTerm native tabs as backend, which means `workmux sidebar` and the tmux-based `workmux dashboard` pane can't see the dispatched agents. SKILL now warns the user once and suggests `tmux new-session -As aped` → `claude --permission-mode bypassPermissions` → `/aped-sprint` if they want live status. Dispatch still works in the WezTerm-only path.
- **`/aped-sprint` checks for `workmux setup`.** If `~/.claude/skills/workmux` is missing, SKILL tells the user once: "Run `workmux setup` (one-time, user-level) to enable agent-status icons and install the `/merge` skill the Lead delegates to." Non-blocking — APED falls back to `worktree-cleanup.sh` if `/merge` is absent.
- **Template documents the `agents:` global alternative.** Users who want to centralize the claude flags across all workmux projects can define `agents: { claude-yolo: "claude --permission-mode bypassPermissions" }` in `~/.config/workmux/config.yaml` and reference it via `command: <claude-yolo>`. The project template keeps the hardcoded pane command for self-containment.

### Why these came in
Live testing surfaced (1) no way to see live worktree status because workmux was running WezTerm-backend (no tmux wrapping), and (2) the Story Leader's context would carry over between /aped-story → /aped-dev → /aped-review, risking phase bleed and scope creep. Fixes are additive — existing dispatches keep working.

## [3.5.8] - 2026-04-17

### Added
- **`/aped-sprint` auto-injects `/aped-story` into each Story Leader via `workmux add -p`.** Previously the skill told the user to manually type `/aped-story <key>` in each window. With the `-p` flag (inline prompt, supported since workmux 0.1.x), claude launches with the prompt already queued — zero manual step per worktree. This is not an auto-chain of approvals: `/aped-story` is the Leader's own first act on its own branch, nothing is approved or merged yet.
- **`/aped-lead` now delegates merge to the workmux `/merge` skill** when `review-done` is approved. `workmux setup` installs `/merge`, `/rebase`, `/coordinator`, `/worktree`, `/open-pr` as companion skills; `/merge` handles commit+rebase+merge+cleanup in one step. Lead pushes `/merge` via `workmux send` instead of recommending the raw `workmux merge` CLI. Fallback preserved for setups without `workmux setup`.
- **Handle convention documented.** Workmux slugifies branches into handles and places worktrees at `<project>__worktrees/<handle>`. SKILL explains how to recover handle/path via `workmux list` and `workmux path`.

### Changed
- **`.workmux.yaml.example` uses `claude --permission-mode bypassPermissions` as the pane command.** Parallel sprints launching N Story Leaders cannot stop at every tool-call prompt — the copied `.claude/settings.local.json` already captures allow/deny rules, so bypassPermissions trusts that inventory. Users who prefer interactive permissions can swap to `claude` or restore the `<agent>` placeholder.
- **`/aped-sprint` Path A drops `-a claude`.** The pane command now defines how claude launches (with flags), so the `-a` override is redundant. Workmux still auto-detects the built-in `claude` agent for prompt injection.
- **`/aped-lead` push step prefers `workmux send` over raw `tmux send-keys`** when workmux is available (handle resolves naturally, output lands in the right pane, plus agent-status hooks fire).
- User instructions after dispatch rewritten to reflect the new "no manual per-window step" reality.

## [3.5.7] - 2026-04-17

### Fixed
- **`workmux.yaml.example` now copies `.claude/` and `.aped/` in full.** 3.5.6 only copied `.claude/settings.local.json` under the assumption that `.aped/` and most of `.claude/` would be in the worktree via git. Live test surfaced that many APED users gitignore both directories entirely as user-local tooling (CloudVault's `.gitignore` excludes both). On those setups, a fresh worktree has NEITHER the APED machinery NOR the Claude settings — Claude Code fails on the very first prompt because its registered `UserPromptSubmit` hook points to `.aped/hooks/guardrail.sh` which isn't there.
  - New `copy` list: `.env*`, `.mcp.json`, `.claude/`, `.aped/`.
  - Template comments explain that copying is unconditional on purpose — harmless duplicate if the project tracks these paths, vital if it gitignores them.
  - `/aped-sprint` SKILL description aligned: "copy" is what makes the worktree functional, not just secret/env handling.

## [3.5.6] - 2026-04-17

### Changed
- **`workmux.yaml.example` copy list now covers the gitignored files APED actually needs.** Previous minimal default (`.env`, `.env.local`) left dispatched worktrees missing the project-scoped MCP config (`/.mcp.json`) and the local Claude settings (`.claude/settings.local.json`), which caused `/aped-story` to fail on Linear ticket fetches and broke any tool/permission customization inherited from main. New defaults:
  - `copy: [.env*, .mcp.json, .claude/settings.local.json]` (glob catches `.env`, `.env.local`, `.env.development`, `.env.production`)
  - `symlink: [node_modules]` (unchanged)
  - `post_create: pnpm install --frozen-lockfile || npm install` (unchanged)
- **Template comments explain the tracked-vs-gitignored distinction.** Users were tempted to list `.aped/` and `.claude/` in `files.copy` to "make it work" — those come in automatically via the git worktree because they're committed on the branch. Listing tracked paths is redundant and can conflict with branch divergence.
- `/aped-sprint` SKILL now describes the template accurately (MCP + settings.local.json callout) so the skill and template stay in sync.

## [3.5.5] - 2026-04-17

### Fixed
- **Recovery Path A in `/aped-sprint` no longer uses `workmux send` to launch claude.** Live test confirmed `workmux send` only talks to an already-running agent — it cannot launch one. `workmux run` also isn't right (it captures output as artifacts, blocks by default, not interactive). The canonical way to (re)start the configured agent pane in an existing worktree is a close+open cycle, because `workmux open` only executes pane `command:` entries when **creating** a window; on an existing window it just switches to it.
  - New recovery sequence: \`workmux close "$NAME" 2>/dev/null || true; workmux open "$NAME" --run-hooks --force-files\`.
  - SKILL explicitly documents why `send` and `run` don't work so the rationale survives future edits.

### Added
- **`workmux setup` recommendation.** The AGENT column in `workmux list` stays `-` unless the plugin hooks are installed into Claude Code's settings (via `workmux setup`). SKILL now tells the user once to run `workmux setup` in the main project to enable agent status tracking — optional but makes `workmux list` / `workmux dashboard` actually informative.
- Verification step after recovery open: `workmux capture "$NAME" | tail -5` should show the claude banner; if it shows a bare shell, the `.workmux.yaml` lacks an `<agent>` pane or the command didn't take — fallback to the user typing `claude` manually.

## [3.5.4] - 2026-04-17

### Fixed
- **`/aped-sprint` WezTerm PATH fix is now applied, not just mentioned.** When \`wezterm\` is missing from \`$PATH\` but \`$WEZTERM_EXECUTABLE_DIR\` is set, the skill now runs \`export PATH="$WEZTERM_EXECUTABLE_DIR:$PATH"\` in its own shell before any workmux call — otherwise \`workmux open\` / \`add\` fail with \`wezterm cli list: No such file or directory\`. The user is still told once to persist it in \`~/.zshrc\`.
- **Recovery Path A documents the agent-binding gap.** \`workmux open\` (used when a worktree already exists or \`workmux add\` drifts) does NOT bind an agent — the \`-a\` flag only exists on \`workmux add\`. The skill now instructs \`workmux send <name> "claude"\` after \`workmux open\`, and falls back to asking the user to type \`claude\` manually if \`workmux list\` still shows \`AGENT=-\`. The "User Instructions" section surfaces this to the user when the recovery path was used.

## [3.5.3] - 2026-04-17

### Changed
- **Branch-per-story contract enforced across `/aped-sprint`, `/aped-story`, `/aped-lead`.** The live test of 3.5.x surfaced a workflow bug: `/aped-sprint` was posting `story-ready` check-ins and flipping `sprint.stories.{key}.status` to `in-progress` **before** any story file existed, then `/aped-lead` escalated all three because the files were missing. Users were pushed toward running `/aped-story` in `main` (violating branch-per-story) as the recovery path.
  - `/aped-sprint` now creates worktrees only. It records the `worktree` path in state.yaml but no longer touches `status`/`started_at` and no longer posts `story-ready`. Explicit "NEVER" rules added up top.
  - `/aped-story` gains a mode detector (`${a}/WORKTREE` marker) and a **worktree mode**: commits the story file on the feature branch, then posts `story-ready` itself. Solo mode behavior unchanged. Refuses to run on `main` when the marker is present.
  - `/aped-lead`'s `story-ready` AUTO criterion reads the story file from `sprint.stories.{key}.worktree` (the feature branch), not from `main`. Also checks that the story file has at least one commit on the feature branch before auto-approving.
  - `/aped-sprint` "Next Step" rewritten: the user runs `/aped-story <key>` in each worktree first, **then** `/aped-lead` in main.
- **workmux syntax corrected.** The prior SKILL used `workmux add --branch …` — that flag was removed in workmux 0.1.x. Now uses positional `workmux add <BRANCH_NAME> -a claude`, with a documented fallback to `sprint-dispatch.sh` + `workmux open <worktree-name>` when `workmux add` rejects the invocation.
- **workmux + WezTerm CLI detection hardened.** `/aped-sprint` Setup now also probes for a multiplexer (tmux **or** wezterm) and, if the wezterm CLI is missing from `$PATH` but `$WEZTERM_EXECUTABLE_DIR` is set, exports it for the current shell before dispatching (workmux shells out to `wezterm cli`). Mentioned to the user so they can persist it in `~/.zshrc`.
- **`.workmux.yaml` bootstrap rule.** `/aped-sprint` now explicitly copies from `${a}/templates/workmux.yaml.example` when the config is missing, instead of writing a stripped-down inline version. The template already includes `.env` copy, `node_modules` symlink, and `pnpm install --frozen-lockfile` post_create.

### Fixed
- Recovery option A in the sprint flow was "run `/aped-story` in main then rebase into worktrees" — this is now explicitly called out as wrong in the skill instructions. The canonical recovery is: in each worktree, run `/aped-story <key>` on the feature branch, commit, let the skill post `story-ready`.

## [3.5.2] - 2026-04-17

### Changed
- **`/aped-review` reverts to plain subagents** — no more `TeamCreate` / `team_name` / `SendMessage` for the review specialists. Review is a set of independent validations; the Lead merges findings and cross-references domains manually (human-in-the-loop relay, not real-time negotiation). The agent-team machinery was too heavy for this use case and triggered Claude Code's experimental tmux-pane rendering, which becomes unreadable beyond ~3 agents.
- Removes the batching rules introduced in `3.5.1` — no parallelism cap is needed for subagents. All selected specialists (Eva + Marcus + Rex + conditionals by file surface) are dispatched in a single message.
- Step 8 (Apply Fixes): Lead either applies simple fixes directly or re-dispatches the relevant specialist as a one-shot subagent for cross-domain sanity checks — no `SendMessage` ACK loops.
- Step 13: no `TeamDelete` needed (no team exists).

### Kept
- `/aped-dev` fullstack team mode (Kenji / Amelia / Leo) — unchanged. Still uses `TeamCreate` + `SendMessage` because the three agents genuinely co-edit a shared API contract (Kenji is the owner, Amelia and Leo negotiate changes). That's where a team earns its complexity.

## [3.5.1] - 2026-04-17

### Fixed
- **`/aped-review` parallelism cap** — specialists are now dispatched in batches of at most 3 in parallel. Claude Code's experimental agent-teams renders each teammate in a separate tmux pane; a 2×2+ grid on a standard terminal produced unreadable 40-column panes where the `claude --agent-id …` bootstrap command wrapped 7–8 lines deep. The team (`TeamCreate` + `SendMessage`) stays fully functional — we just avoid over-saturating tmux.
  - Batch 1: Eva (ac-validator) + Marcus (code-quality) + one conditional specialist picked by the story's primary surface (Diego / Lucas / Kai / Sam).
  - Batch 2: Rex (git-auditor) + additional conditionals (Aria, cross-layer specialists) if the story spans extra layers. Batch 2 receives batch-1 findings in its initial prompt — richer context, better cross-referencing.
  - Team persists across batches; `SendMessage` works between batch-1 and batch-2 teammates.

## [3.5.0] - 2026-04-17

### Added
- **Lead Dev coordination layer** — new `/aped-lead` skill turns `/aped-sprint` from "N isolated worktrees" into a coordinated team. Story Leaders post `story-ready` / `dev-done` / `review-done` check-ins at every transition; the Lead batch-processes them from the main project, auto-approving what's safe on hard programmatic criteria (deps resolved, tests passing 100%, no HALT logs, git clean, no blocking labels) and escalating anything borderline to the user. Approvals `tmux send-keys` the next command into the right worktree window (fallback: print the command for manual invocation).
- **`checkin.sh` helper** at `.aped/scripts/` with six sub-commands (`post`, `poll`, `approve`, `block`, `status`, `push`). Backend routes to ticket-system labels + comments when `ticket_system != none`, falls back to JSONL inboxes under `.aped/checkins/` otherwise (both concurrent-safe via a portable `mkdir`-based lock — works on macOS where `flock` is absent).
- **`/aped-dev` in worktree mode** now posts `dev-done` and HALTs awaiting Lead approval — zero auto-chain preserved across session boundaries.
- **`/aped-review` in worktree mode** posts `review-done` only when the story flips to `done` — otherwise stays silent for the user to re-run.
- **`/aped-status`** new section "Check-ins awaiting Lead Dev approval" surfaces pending transitions and suggests `/aped-lead`.
- **`/aped-sprint`** now posts `story-ready` at dispatch and does NOT pre-inject `/aped-dev` via workmux `-p` — the Story Leader sits idle until the Lead pushes it.
- **Optional workmux integration** for `/aped-sprint` — when [workmux](https://github.com/raine/workmux) is detected in `$PATH`, APED delegates worktree + tmux window creation + Claude Code launch to `workmux add -a claude` (no `-p` — the Lead pushes `/aped-dev` via `tmux send-keys` once the story-ready check-in is approved). Users gain auto-launched tmux windows, live agent dashboard (`workmux dashboard`), and one-command cleanup (`workmux merge`). Without workmux, the existing fallback flow is preserved — zero breaking change.
- Sample `.workmux.yaml` shipped at `.aped/templates/workmux.yaml.example` with APED-friendly defaults (Claude agent in focus, `.env` copy, `node_modules` symlink, `pnpm install` post-create).
- `/aped-status` now probes `workmux` at startup; if present, the header surfaces "Live agents: `workmux dashboard`" as the authoritative live view.
- README: "Recommended companion tools" section listing workmux (and `jq` for guardrail performance).
- **Parallel sprint** — new `/aped-sprint` skill dispatches multiple stories at once via `git worktree`, one Claude Code session per story. Respects `parallel_limit` (default 3) and `review_limit` (default 2) from `state.yaml`, resolves a DAG from `depends_on:` on each story, and never auto-launches sessions (zero auto-chain preserved — prints the exact commands the user runs).
- **Upstream lock PreToolUse hook** (`.aped/hooks/upstream-lock.sh`) — denies `Write`/`Edit`/`NotebookEdit` on `prd.md`, `architecture.md`, `ux/`, `product-brief.md` while any story is `in-progress`. Only `/aped-course` can unlock by setting `sprint.scope_change_active: true`.
- **Sprint helper scripts** under `.aped/scripts/`:
  - `sprint-dispatch.sh` — creates worktree at `../{project}-{ticket}` with branch `feature/{ticket}-{story-key}` and a `.aped/WORKTREE` marker file
  - `worktree-cleanup.sh` — removes a worktree (force-capable) and optionally deletes the branch
  - `sync-state.sh` — atomic `state.yaml` mutations behind a `flock`
- **Worktree mode** in `/aped-dev` and `/aped-review` — detects the `.aped/WORKTREE` marker and pins the session to the story it records; reads the canonical `state.yaml` from the main project root.
- **Review queue** — `/aped-review` now checks `review_limit` first; if full, the story is parked as `review-queued` and the user is told to re-run when capacity frees.
- **Multi-worktree dashboard** — `/aped-status` refonte: sprint header (capacity used/limit), live list of active worktrees (branch, last commit, test status, ticket status), review queue, ready-to-dispatch list (DAG resolved), ticket sync check. Classic-mode fallback preserved.
- **Scope-change coordination** — `/aped-course` now lists active worktrees, posts notification ticket comments, sets `scope_change_active: true` before touching upstream docs, invalidates epic-context caches on completion, and clears the flag.
- `depends_on` field on each story in `state.yaml` and `**Depends on:**` notation in `epics.md` template — required for DAG resolution in `/aped-sprint`.
- `state.yaml` schema extended: `sprint.active_epic`, `sprint.parallel_limit`, `sprint.review_limit`, per-story `worktree`, `depends_on`, `started_at`. New status `review-queued`.

## [3.4.4] - 2026-04-17

### Added
- `/aped-dev` fullstack mode now calls `TeamDelete(name: "dev-{story-key}")` when the Lead finalises, freeing teammate threads early instead of leaking them until session end.
- `/aped-review` Step 13 renamed to "Tear Down + Next Step" and now calls `TeamDelete(name: "review-{story-key}")` unconditionally before returning to the user.
- Team coordination rule in `/aped-review` now documents `TaskList` + `TaskUpdate` (claim pattern with `owner`) so teammates can self-serve pending work instead of waiting for Lead dispatch.

## [3.4.3] - 2026-04-17

### Added
- `permissions.allow` block in scaffolded `.claude/settings.local.json` — pre-approves the Bash invocations APED skills need (`git`, `gh`, `glab`, `npm`, `pnpm`, `pnpx`, `npx`, `node`, `bash`, `python3`) so users are not prompted on every run.
- `timeout: 5` on the `UserPromptSubmit` hook entry so the guardrail is killed quickly on stall instead of hitting Claude Code's 600s default.
- `argument-hint` frontmatter on slash commands and skills that take an argument (`/aped-story`, `/aped-dev`, `/aped-review`, `/aped-qa`, `/aped-quick`, `/aped-course`) — surfaces autocomplete hints in the Claude Code UI.
- `allowed-tools` on `/aped-checkpoint` (read-only analysis) aligning with the existing `/aped-status` convention.

### Changed
- `${CLAUDE_PROJECT_DIR}` is now used consistently (with braces) in scaffolded `settings.local.json` and in every slash command body, replacing the non-standard `$PROJECT_ROOT` variable. Brings APED in line with Claude Code's official variable-substitution docs.
- `src/templates/commands.js` refactored to a declarative `COMMAND_DEFS` table + single `renderFrontmatter()` generator — removes 14 copies of the same boilerplate.

## [3.4.2] - 2026-04-17

### Fixed
- `publishConfig.provenance` removed — npm requires a recognised CI provider (GitHub Actions, GitLab CI) for automatic provenance, which blocked local publishes. Provenance can still be enabled per-publish from CI with `npm publish --provenance`.
- `bin/aped-method` path normalised (no leading `./`) to silence `npm publish` warning.

### Note
- Version `3.4.1` was tagged on GitHub but never published to npm because of the provenance issue above. `3.4.2` contains the same code plus this fix.

## [3.4.1] - 2026-04-17

### Added
- `--help` / `-h` flag with full usage documentation.
- `--debug` flag and `DEBUG=1` env var for stack traces.
- Automatic tar.gz backup before `--fresh` (written to `.aped-backups/`).
- Second explicit confirmation in interactive `--fresh` mode, listing what will be deleted.
- `NO_COLOR` / `FORCE_COLOR` support (via picocolors).
- `exports` map, `sideEffects: false`, `homepage`, `bugs`, `publishConfig` in `package.json`.
- `smoke` / `check` / `prepublishOnly` npm scripts.
- GitHub Actions workflows: `ci.yml` (check + smoke + real scaffold on Node 18/20/22) and `release.yml` (manual release builder).
- `LICENSE` and `CHANGELOG.md` files.

### Changed
- `config.yaml` parser now uses a whitelist of accepted keys and rejects absolute paths or `..` segments.
- CLI flag parser now warns on unknown flags instead of silently accepting them.
- `guardrail.sh` now uses `set -u` / `set -o pipefail`, validates `current_phase` against a whitelist, and prefers `jq` → `node` for JSON encoding (no more regex fallback).
- Exit codes are now meaningful: `0` success, `1` user error, `2` internal error, `130` user cancellation.
- `/aped-review` Aria (visual specialist): clarified ownership — dev owns React Grab at each GREEN, Aria validates rather than re-running from scratch.
- `/aped-review` Step 8: Lead direct-fix must now `SendMessage` an ACK to the specialist who raised the finding, preventing silent patches that bypass the team.
- `/aped-dev`: explicit fallback documented for when React Grab MCP is unavailable (warn + defer to review, never block dev).
- `files` field in `package.json` restricted to publishable assets, excluding auto-generated `CLAUDE.md` artefacts and the legacy `bin/create-aped.js` alias.

### Security
- Removed regex-based JSON escaping in `guardrail.sh` that could have allowed context injection via a crafted `state.yaml`.
- Path traversal protection on `aped_path`, `output_path`, and `--commands`/`--output`/`--aped` CLI flags (reject `..` segments and absolute paths).
- Whitelisted CLI flags, ticket systems, and git providers to reject unknown or malicious values early.

## [3.4.0] - 2026-04-17

### Added
- Agent-team orchestration for `/aped-review` with a Lead and specialist teammates that coordinate via `SendMessage`.
- Specialist personas: Eva (AC validator), Marcus (code quality), Rex (git auditor), Diego (backend), Lucas (frontend), Aria (visual), Kai (infra), Sam (fullstack).
- Optional fullstack team mode for `/aped-dev` (Kenji / Amelia / Leo) for stories spanning multiple layers.
- Research personas in `/aped-analyze`: Mary (market), Derek (domain), Tom (technical).

### Changed
- `/aped-review` status transitions are strictly binary: `review → done` or `review → review` (no intermediate states, no `[AI-Review]` items).
- Review skill now requires explicit user validation before any status change or write.

## [3.3.1] - 2026-04-16

### Fixed
- `guardrail.sh` now introduces an explicit `sprint` phase and simplifies phase-skip checks.
- Story-status fallback: if `current_phase` isn't updated, the guardrail still detects active sprint work from story statuses.

## [3.3.0] - 2026-04-16

### Added
- End-to-end ticket-system integration across `/aped-epics`, `/aped-story`, `/aped-dev`, `/aped-review`. Supports Linear, Jira, GitHub Issues, GitLab Issues.
- Ticket fetched as source of truth at the start of each phase; divergence with local story halts the flow.

## [3.2.1] - 2026-04-16

### Changed
- Version realigned to 3.2.1 after a premature 3.4.0 tag was rolled back. No functional changes.

## [3.2.0] - 2026-04-12

### Changed
- `CLAUDE.md` generation is now handled by the dedicated `/aped-claude` skill instead of static scaffolding.

## [3.1.0] - 2026-04-12

### Added
- `/aped-dev` integrates `react-grab-mcp` for live visual verification at each GREEN step of the TDD loop on frontend files.

## [3.0.2] - 2026-04-12

### Added
- `react-grab-mcp` integration for visual review (first use in `/aped-review`).

## [3.0.1] - 2026-04-12

### Fixed
- Removed `readStdinLines` that was consuming stdin and blocking `@clack/prompts` interactive prompts.

## [3.0.0] - 2026-04-12

### Added
- Complete pipeline overhaul with user-driven flow (`Analyze → PRD → UX → Arch → Epics → Story → Dev → Review`).
- Migration to `@clack/prompts` with animated logo, pipeline diagram, and responsive terminal output.
- Guardrail hook now emits the official Claude Code UserPromptSubmit JSON shape and honours `$CLAUDE_PROJECT_DIR`.

### Changed
- Zero auto-chaining between phases: every skill ends on "Run `/aped-X` when ready" — the user controls the pace.

[Unreleased]: https://github.com/yabafre/cadenz/compare/v3.7.1...HEAD
[3.7.1]: https://github.com/yabafre/cadenz/compare/v3.7.0...v3.7.1
[3.7.0]: https://github.com/yabafre/cadenz/compare/v3.6.0...v3.7.0
[3.6.0]: https://github.com/yabafre/cadenz/compare/v3.5.9...v3.6.0
[3.5.9]: https://github.com/yabafre/cadenz/compare/v3.5.8...v3.5.9
[3.5.2]: https://github.com/yabafre/cadenz/compare/v3.5.1...v3.5.2
[3.5.1]: https://github.com/yabafre/cadenz/compare/v3.5.0...v3.5.1
[3.5.0]: https://github.com/yabafre/cadenz/compare/v3.4.4...v3.5.0
[3.4.4]: https://github.com/yabafre/cadenz/compare/v3.4.3...v3.4.4
[3.4.3]: https://github.com/yabafre/cadenz/compare/v3.4.2...v3.4.3
[3.4.2]: https://github.com/yabafre/cadenz/compare/v3.4.1...v3.4.2
[3.4.1]: https://github.com/yabafre/cadenz/compare/v3.4.0...v3.4.1
[3.4.0]: https://github.com/yabafre/cadenz/compare/v3.3.1...v3.4.0
[3.3.1]: https://github.com/yabafre/cadenz/compare/v3.3.0...v3.3.1
[3.3.0]: https://github.com/yabafre/cadenz/compare/v3.2.1...v3.3.0
[3.2.1]: https://github.com/yabafre/cadenz/compare/v3.2.0...v3.2.1
[3.2.0]: https://github.com/yabafre/cadenz/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/yabafre/cadenz/compare/v3.0.2...v3.1.0
[3.0.2]: https://github.com/yabafre/cadenz/compare/v3.0.1...v3.0.2
[3.0.1]: https://github.com/yabafre/cadenz/compare/v3.0.0...v3.0.1
[3.0.0]: https://github.com/yabafre/cadenz/releases/tag/v3.0.0
