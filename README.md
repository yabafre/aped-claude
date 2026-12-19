<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/brand/cadenz-logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/brand/cadenz-logo-light.svg" />
    <img alt="cadenz" src="./assets/brand/cadenz-logo-dark.svg" width="320" />
  </picture>
</p>

# cadenz _(formerly APED Method)_

[![npm version](https://img.shields.io/npm/v/cadenz.svg?style=flat-square)](https://www.npmjs.com/package/cadenz)
[![Node](https://img.shields.io/node/v/cadenz.svg?style=flat-square)](https://nodejs.org)
[![License](https://img.shields.io/github/license/yabafre/cadenz?style=flat-square)](./LICENSE)

**Harness-First AI-Native SDLC for Claude Code & Codex.** `cadenz` scaffolds 45 skills, a zero-dependency TypeScript/Zod runtime (`aped-rt.mjs`), native `.claude/agents/`, path-scoped `.claude/rules/`, core security/coherence hooks, anti-slop UX playbooks, and conflict-free multi-worktree orchestration into any [Claude Code](https://claude.ai/download) or Codex project.

Cross-tool ready: skills are symlinked (or copied via `--copy` on Windows) to `.claude/skills/`, `.opencode/skills/`, and `.agents/skills/` — one source of truth, every agent sees the same scaffold. With a `.codex/` (or `.agents/`) marker present, `cadenz` also projects a conventional OpenAI Codex surface: `.agents/skills/`, `.codex/config.toml`, `.codex/hooks.json`, and a root `AGENTS.md`.

> Upgrading from `aped-method` 6.x? See [MIGRATING.md](./MIGRATING.md) — `aped-method` remains wired as a backward-compatible CLI alias.

```bash
npx cadenz
```

```
    ██████   ██████╗ █████╗ ██████╗ ███████╗███╗   ██╗███████╗
   ██       ██╔════╝██╔══██╗██╔══██╗██╔════╝████╗  ██║╚══███╔╝
   ██  ████ ██║     ███████║██║  ██║█████╗  ██╔██╗ ██║  ███╔╝
   ██       ██║     ██╔══██║██║  ██║██╔══╝  ██║╚██╗██║ ███╔╝
    ██████  ╚██████╗██║  ██║██████╔╝███████╗██║ ╚████║███████╗
            ╚═════╝ ╚═╝  ╚═╝╚═════╝ ╚══════╝╚═╝  ╚═══╝╚══════╝
   ────────────────────────────────────────────────────────────
      PLAN → DESIGN → BUILD → VERIFY → SHIP  ·  AI-NATIVE HARNESS
```

## The pipeline at a glance

```mermaid
graph LR
  brain[aped-brainstorm]:::optional -.optional.-> analyze
  prfaq[aped-prfaq]:::optional -.optional.-> analyze
  analyze[aped-analyze] --> prd[aped-prd]
  prd --> ux[aped-ux] --> arch[aped-arch] --> epics[aped-epics]
  epics --> discuss[aped-discuss-epic]:::optional --> story[aped-story]
  epics --> story
  story --> dev[aped-dev] --> review[aped-review] --> ship[aped-ship]
  sprint[aped-sprint]:::sprint -.parallel.-> story
  classDef optional stroke-dasharray: 5 5,fill:#fafafa
  classDef sprint fill:#eef,stroke:#669
```

Eight phases, all opt-in upstream. Sprint mode (parallel via `git worktree` + Lead Dev coordinator) wraps Story → Dev → Review when an epic has multiple ready-to-go stories. `aped-discuss-epic` is the 6.9.0 epic-level decision-lock between Epics and Story.

## Requirements

| Tool | Status | What breaks without it |
|---|---|---|
| [Claude Code](https://claude.ai/download) | required | Everything. `cadenz` scaffolds *into* a Claude Code or Codex project. |
| Node.js ≥ 20 | required | The CLI, the bundled TypeScript/Zod runtime (`aped-rt.mjs`), and the markdown-schema walker. |
| bash + Unix-like shell (macOS / Linux / WSL) | recommended | Shell hooks (`*.sh`) use POSIX locking; on native Windows, use `npx cadenz --copy` + the cross-platform Node runtime (`aped-rt.mjs`). |
| `yq` (v4) | hard for some paths | `migrate-state.sh`, `sync-state.sh mark-story-done`, `append-correction` refuse without it. Other state ops fall back to awk. |
| `jq` | soft | Faster guardrail JSON encoding + audit log writer. Falls back to `node -e`. |
| `gh` | soft | GitHub PR creation, `aped-ship` workflow when `git_provider: github`. |
| [`workmux`](https://github.com/raine/workmux) | opt-in | Parallel-sprint dispatch via tmux. `cadenz` falls back to manual instructions. |

Run `cadenz doctor` and `cadenz audit-harness` after install — non-blocking diagnostics tell you exactly which feature is degraded and verify your harness posture.

## Quick start

```bash
cd your-project
npx cadenz
```

Interactive prompts (powered by [@clack/prompts](https://github.com/bombshell-dev/clack)) ask for project name, author, languages, ticket system, and git provider. Or go non-interactive:

```bash
npx cadenz --yes \
  --project=my-app --author=Jane \
  --lang=french --tickets=linear --git=github
```

On Windows or non-symlink filesystems, add `--copy` to deploy skills by directory copy instead of symlinks:

```bash
npx cadenz --yes --copy
```

Then open Claude Code:

```
aped-brainstorm   # (Optional) Diverge first — 100+ ideas before converging
aped-prfaq        # (Optional) Working Backwards — press-release-first discipline
aped-analyze      # Start with guided discovery
```

### Optional: parallel sprints

Once you reach the sprint phase (after `aped-epics`), you can run several stories in parallel via `git worktree`:

```
aped-sprint     # DAG resolver + capacity check + dispatch
```

For the best experience, install [workmux](https://github.com/raine/workmux) (`brew install raine/workmux/workmux`) — APED detects it and will auto-create a tmux window with Claude Code pre-launched per story. Without workmux, `aped-sprint` prints the exact `cd` + `claude` + `aped-dev` commands to run in new terminals.

**Two sprint modes since 6.7.5.** `sprint.mode: parallel` (default) is the workmux flow above. `sprint.mode: sequential` (opt-in, requires [git-spice](https://github.com/abhinav/git-spice)) creates ONE shared worktree and stacks stories on top of each other — `gs branch checkout` switches the active story in place. Lighter on disk + `node_modules` install, ideal when stories naturally depend on each other. `sprint-dispatch.sh` HALTs at sprint start if `gs --version` doesn't surface a git-spice signature.

### v7 Harness & runtime subcommands

```bash
cadenz rt <cmd>            # run bundled TypeScript/Zod runtime (state, custom-config,
                           # render-skill, progress, spec-lint, ui-lint, merge-findings,
                           # git-evidence, recon-citations, find-polluter, eval, run)
cadenz eval                # run deterministic harness/skill/spec/UI evals (pass@k & pass^k)
cadenz audit-harness       # audit CLAUDE.md/AGENTS.md budget, permissions, safe-bash & TOML
cadenz add-design-skills   # compose external skills.sh design packs (unslop, ui-taste,
                           # frontend-design, web-design-guidelines, impeccable)
cadenz compact-hooks       # install PreCompact + PostCompact context recovery hooks
cadenz task-completed      # install TaskCompleted exit-code-2 verification gate
cadenz auto-format         # install PostToolUse Biome/Prettier/Ruff/gofmt hook
cadenz ui-lint-hook        # install PostToolUse anti-slop UI/A11y linter hook
cadenz stop-verify         # install Stop exit-code-2 verification loop hook (7.1+)
cadenz subagent-stop       # install SubagentStop evidence-contract hook (7.1+)
cadenz run <story>         # run fresh-context autonomous loop via claude -p / codex exec (7.1+)
```

### Maintenance & optional add-ons

```bash
cadenz doctor                # verify an installed scaffold
cadenz statusline            # install the cadenz/APED status line
cadenz safe-bash             # refresh the core Bash safety hook (installed by default in v7)
cadenz symlink               # repair cross-tool skill symlinks
cadenz codex                 # project the OpenAI Codex surface (.agents/skills + .codex/ + AGENTS.md)
cadenz post-edit-typescript  # install the optional TS quality hook
cadenz verify-claims         # install the verification-gate advisory hook
cadenz worktree-scope        # install the worktree-scope advisory hook
cadenz tdd-red-marker        # install the TDD RED-witness advisory hook
cadenz commit-gate           # install the commit-gate advisory hook
cadenz context-monitor       # install the context-monitor advisory hook
cadenz prompt-injection      # install the prompt-injection L1 advisory hook
cadenz enable-mcp            # install aped-state MCP server (typed state.yaml ops)
cadenz session-start         # install the SessionStart skill-index hook
cadenz visual-companion      # install the brainstorm browser companion
cadenz sync-logs prune       # one-shot retention sweep (default dry-run, --apply to delete)
cadenz disable [--local]     # suppress APED skills from natural-language routing (reversible)
cadenz enable                # restore APED skill routing
cadenz status                # report enabled/disabled + last toggle
```

Each opt-in subcommand also accepts `--uninstall` to remove its installed bits.

## Skill catalog

`cadenz` ships **45 skills** as directories under `src/templates/skills/aped-*/`. Invoke them by name via Claude Code's Skill tool, or — recommended — let the runtime route automatically by using a phrase that matches the skill's `description:` (e.g. "create the prd", "run an architecture review", "kick off dev", "run deep recon", "forge this idea").

Each skill is a directory: `SKILL.md` (entry), optional `workflow.md` (phases), optional `steps/step-NN-*.md` (micro-steps). The 10 phase skills (`aped-analyze`, `aped-prd`, `aped-ux`, `aped-arch`, `aped-epics`, `aped-story`, `aped-dev`, `aped-review`, `aped-debug`, `aped-brainstorm`) are fully decomposed into 5–10 steps each; 9 medium skills carry `SKILL.md` + `workflow.md`; the other 26 (including the 9 new v7 skills: `aped-facilitate`, `aped-customize`, `aped-build`, `aped-build-auto`, `aped-orchestrate`, `aped-recon`, `aped-forge`, `aped-ingest`, `aped-walkthrough`) ship as lean `SKILL.md` entries.

Why decompose: Claude only loads the slice relevant to the current step instead of paging through a 600-line monolith. Same thesis as Anthropic's [code-execution-with-MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) (progressive disclosure of typed tools).

For the full taxonomy (small / medium / phase-decomposed, opt-in defaults, hard vs soft dependencies), see [docs/skills-classification.md](./docs/skills-classification.md). For ADR sharding, domain glossary, doc hygiene, and the schema-based artefact contracts (5/5 coverage closed), see [docs/aped-workflow.md](./docs/aped-workflow.md).

## Operational commands

Beyond `npx cadenz` (install / update / fresh), the CLI ships maintenance and harness subcommands:

- `cadenz doctor` — verify scaffold, hooks, state, skills, symlinks, optional binaries.
- `cadenz audit-harness` — audit `CLAUDE.md`/`AGENTS.md` line budget, scoped permissions hygiene, `safe-bash`, and `.aped/custom/*.toml` validity (7.0.0+).
- `cadenz rt <cmd>` — invoke any of the 12 deterministic TypeScript/Zod engines bundled in `.aped/scripts/aped-rt.mjs` (7.0.0+; `run` loop-runner added in 7.1.0).
- `cadenz run <story>` — drive fresh-context autonomous iterations via `claude -p` or `codex exec` with `--verify`, `--dry-run`, 3-strike circuit breaker, and JSONL event logs (7.1.0+).
- `cadenz eval` — run deterministic routing, frontmatter, spec, and anti-slop evals with `pass@k` & `pass^k` metrics (7.0.0+).
- `cadenz state [--write]` — render `state.yaml` as a human-readable Markdown digest (stdout or `STATE.md` at project root).
- `cadenz symlink` — repair cross-tool skill symlinks (`.claude/skills/`, `.opencode/skills/`, `.agents/skills/`; sweeps legacy `.codex/skills/` links).
- `cadenz codex` — project the conventional OpenAI Codex surface (skills → `.agents/skills/`, MCP + hooks → `.codex/config.toml` / `.codex/hooks.json`, plus a root `AGENTS.md`). Runs automatically on install / `--update` when a `.codex/` or `.agents/` marker exists; this is the on-demand re-run. 6.14.0+.
- `cadenz disable` / `enable` / `status` — kill-switch APED routing in a project (6.2.0+). See [Disable APED in a project](#disable-aped-in-a-project-620) below for the full mechanics.

Optional hooks and the MCP companion server each ship as their own subcommand — see the [Optional hooks](#optional-hooks) table below.

### Disable APED in a project (6.2.0+)

Reversible kill-switch — flip APED's natural-language routing off without uninstalling:

```bash
npx cadenz disable                # team-wide (commits SKILL.md frontmatter flips + snapshot)
npx cadenz disable --local        # per-developer (gitignored marker + config.local.yaml; nothing to commit)
npx cadenz status                 # report enabled / disabled / disabled-local + last toggle
npx cadenz enable                 # restore — consumes snapshot or removes the local marker
```

**How it works.** Disable flips `disable-model-invocation: true` on every `.aped/aped-*/SKILL.md` and writes `.aped/.DISABLED`. A `check-enabled.sh` activation guard runs at every skill body's start — even an explicit `/aped-X` invocation HALTs silently when APED is off. Local mode skips the frontmatter flips entirely and uses a gitignored `config.local.yaml` with precedence over the team config.

## Personas & teams

APED runs work through **named agent personas** so each agent stays in character. Five distinct teams across the pipeline:

- **Research** (`aped-analyze`) — **Mary** (Market), **Derek** (Domain), **Tom** (Staff Eng). Parallel, independent.
- **Review** (`aped-review`, slim since 6.2.0) — **Spec auditor** + **Code auditor** + **Edge & hallucination auditor** (always-on) + **Aria** (visual, frontend conditional). One parallel `Agent` dispatch; no LLM judgement on the auto-path.
- **Fullstack dev** (`aped-dev` optional mode, ≥2 layers) — **Kenji** (API contract), **Amelia** (backend), **Leo** (frontend). Contract-first via `SendMessage`.
- **Architecture Council** (`aped-arch` for hard-to-reverse decisions) — **Winston** (always) + **Lena** (pragmatic) + **Raj** (security/compliance) + **Nina** (cost/ops) + **Maya** (edge cases). Independent verdicts, user picks final.
- **Retrospective** (`aped-retro`) — **Mia** (struggle), **Leo** (velocity/quality), **Ava** (previous-retro auditor).

Tool surface: `Agent` for all specialist dispatches, `TaskCreate`/`TaskUpdate`/`TaskList` for sprint tracking, `TeamCreate`/`SendMessage` only in `aped-dev` fullstack mode (Kenji/Amelia/Leo co-edit a shared contract).

For the full persona catalogue including the 11-specialist Stage-1.5 reviewers (Hannah/Eli/Aaron) folded into the slim model, see [docs/aped-personas.md](./docs/aped-personas.md).

## Where to use what

**Coming from an existing codebase?** Start with **`aped-context`** — the brownfield entry-point. It walks the repo, generates `project-context.md`, and sets the `brownfield`/`greenfield`/`hybrid` verdict that every downstream APED skill discovers and adapts to. Then `aped-analyze` (or skip straight to `aped-prd` if the discovery already answered the strategy questions). For a true greenfield (empty directory), start with `aped-brainstorm` or `aped-analyze`.

```mermaid
flowchart TD
  start([What kind of work?])
  start -->|New project| green[greenfield path]
  start -->|Existing codebase| brown[brownfield path]
  start -->|Single fix or small change| quick[/aped-quick — spec-isolated quick fix/]
  start -->|External ticket from outside the roadmap| ticket[/aped-from-ticket — bridge ticket → story/]
  start -->|Production bug| debug[/aped-debug — 4-phase systematic debugging/]
  green --> brainstorm[/aped-brainstorm optional/] --> analyze[/aped-analyze/]
  brown --> context[/aped-context — brownfield indexer/] --> analyze
  analyze --> prd[/aped-prd → aped-ux → aped-arch → aped-epics/]
  prd --> sprint{Multiple stories ready?}
  sprint -->|Yes, parallel work fits| parallel[/aped-sprint parallel + aped-lead/]
  sprint -->|Sequential preferred| seq[/aped-story → aped-dev → aped-review one at a time/]
  parallel --> ship[/aped-ship/]
  seq --> ship
```

A short cheat sheet for the most common decisions:

| Situation | Run | Why |
|---|---|---|
| Joining an existing codebase | `aped-context` first, then `aped-analyze` (hybrid mode) | Brownfield entry-point — sniff `type` (brownfield/greenfield/hybrid), load conventions, then plan. |
| Bootstrapping a new product | `aped-brainstorm` → `aped-analyze` | Diverge then converge before locking the PRD. |
| Epic has cross-cutting decisions | `aped-discuss-epic <N>` between Epics and Story | SPIDR checklist locks per-epic decisions so stories don't re-derive them. |
| Production bug | `aped-debug` first, `aped-dev` for the fix-with-test | The TDD red marker is enforced at commit; the debug skill structures the bisect. |
| Ticket arrived mid-sprint | `aped-from-ticket <ticket-id-or-url>` | Compiles project context, drafts a story, registers it out-of-sprint by default. |
| Story leaves room for ambiguity | `aped-elicit` (any phase) | Socratic / pre-mortem / red-team / tree-of-thoughts on the current artefact. |
| Multiple competing designs | `aped-design-twice` | Two structurally different designs + comparison matrix; user picks. |
| Need a second opinion on a finished artefact | `aped-grill` | Adversarial stress-test: tries to break assumptions, find contradictions. |
| Reviewer feedback to address | `aped-receive-review` | Verifies the claim before agreeing — no performative "you're absolutely right". |

For the full design rationale, the 23-item principles list, and the parallel-sprint architecture (umbrella branch, two-tier Lead Dev ↔ Story Leader, dispatch paths), see [docs/aped-workflow.md](./docs/aped-workflow.md). For terminology (phase / artefact / cohort / oracle / W-item / E0.x / etc.), see [docs/GLOSSARY.md](./docs/GLOSSARY.md).

## Optimize your cadenz setup

```mermaid
flowchart TD
  start([What pain point are you feeling?])
  start -->|"state.yaml typos / hallucinated paths"| mcp[/cadenz enable-mcp/]
  start -->|"Reviews keep passing without evidence"| verify[/cadenz verify-claims/]
  start -->|"AI UI looks generic / sloppy"| uilint[/cadenz ui-lint-hook + add-design-skills/]
  start -->|"Context compaction loses pipeline state"| compact[/cadenz compact-hooks/]
  start -->|"Tasks marked done without passing checks"| taskgate[/cadenz task-completed/]
  start -->|"GREEN passes without a witnessed RED"| tdd[/cadenz tdd-red-marker/]
  start -->|"Context window keeps blowing up"| ctx[/cadenz context-monitor/]
  start -->|"Read tool exposes hostile content"| pi[/cadenz prompt-injection/]
  start -->|"Many uncommitted changes accumulating"| commit[/cadenz commit-gate/]
  start -->|"Multiple stories ready, sequential is slow"| par[/aped-orchestrate or sprint.mode parallel/]
  start -->|"Stories naturally stack on each other"| seq[/sprint.mode sequential via git-spice/]
  mcp --> done([Pain reduced])
  verify --> done
  uilint --> done
  compact --> done
  taskgate --> done
  tdd --> done
  ctx --> done
  pi --> done
  commit --> done
  par --> done
  seq --> done
```

Every optimization above is **opt-in** — pick the ones that match a real pain you're feeling, not a theoretical risk. The default install ships only the **3 core hooks** (`guardrail.sh`, `upstream-lock.sh`, `safe-bash.js`), native `.claude/agents/` + `.claude/rules/`, `aped-rt.mjs`, and **45 skills** routed by description-matching. Layer on the rest as the project grows.

## What gets scaffolded

```
.aped/                              # Engine (update-safe)
├── config.yaml                     # Project settings, integrations (preserved on --update)
├── custom/                         # 5-layer TOML customization (never overwritten on --update)
│   ├── README.md                   # Override precedence guide (global/skill × team/user)
│   └── rules.toml                  # Team-wide rules & overrides
├── hooks/
│   ├── guardrail.sh                # UserPromptSubmit coherence hook (core)
│   ├── upstream-lock.sh            # PreToolUse hook (deny upstream writes during sprint, core)
│   └── safe-bash.js                # PreToolUse Bash safety hook (core in v7)
├── scripts/
│   ├── aped-rt.mjs                 # Zero-dep bundled TypeScript/Zod runtime (12 engines, v7)
│   ├── aped-review/merge-findings.mjs # Root-cause finding deduplicator
│   ├── sprint-dispatch.sh          # Creates worktree + branch + marker (branches from umbrella)
│   ├── worktree-cleanup.sh         # Removes worktree, optionally deletes branch
│   ├── sync-state.sh               # Atomic state.yaml mutations (yq-preferred, awk fallback)
│   ├── checkin.sh                  # Lead/Leader coordination (post/poll/approve/push/archive)
│   ├── check-auto-approve.sh       # Deterministic verdicts for aped-lead (story-ready/dev-done/review-done)
│   ├── check-active-worktrees.sh   # Reconciles state.yaml ↔ disk; surfaces drift
│   └── log.sh                      # JSONL audit log (.aped/logs/sprint-{date}.jsonl)
├── templates/                      # Document templates (brief, PRD, epics, story, quick-spec)
│   └── facilitate/                 # 6 declarative document-as-state templates (intent/prd/arch/adr/security/spec, v7.1)
├── aped-analyze/                   # Research personas (Mary/Derek/Tom)
│   ├── SKILL.md
│   ├── scripts/validate-brief.sh
│   └── references/research-prompts.md
├── aped-prd/                       # PRD generation
│   ├── SKILL.md
│   ├── scripts/validate-prd.sh
│   └── references/fr-rules.md, *.csv
├── aped-ux/                        # ANF framework + anti-slop craft + React prototype
│   ├── SKILL.md
│   ├── scripts/validate-ux.sh
│   └── references/ux-patterns.md, anti-slop-craft.md
├── aped-arch/                      # Collaborative architecture (5 phases)
│   └── SKILL.md
├── aped-epics/                     # Epic structure + ticket seed
│   ├── SKILL.md
│   ├── scripts/validate-coverage.sh
│   └── references/epic-rules.md
├── aped-story/                     # Story preparation (one at a time)
│   └── SKILL.md
├── aped-dev/                       # TDD + fullstack team (Kenji/Amelia/Leo)
│   ├── SKILL.md
│   ├── scripts/run-tests.sh
│   └── references/tdd-engine.md, ticket-git-workflow.md
├── aped-review/                    # Slim review (Spec / Code / Edge auditors + Aria anti-slop UI lens)
│   ├── SKILL.md
│   ├── scripts/git-audit.sh
│   └── references/review-criteria.md
├── aped-debug/                     # 4-phase systematic debugging (Reproduce → Trace → Fix-with-test → Verify)
├── aped-discuss-epic/              # SPIDR-led per-epic decisions (6.9.0+, between epics + story)
├── aped-facilitate/                # Adaptive coaching engine with document-as-state gates (v7)
├── aped-customize/                 # 5-layer .aped/custom/*.toml manager & custom skill scaffolder (v7.1)
├── aped-build/                     # Unified single-story plan → code → review → verify loop (v7)
├── aped-build-auto/                # Headless/unattended build runner for orchestrators & CI (v7)
├── aped-orchestrate/               # Multi-story DAG coordinator over JSONL event logs (v7)
├── aped-recon/                     # Evidence-backed deep recon with verified @sha citations (v7)
├── aped-forge/                     # Multi-persona adversarial idea pressure-tester (v7)
├── aped-ingest/                    # Cited note synthesizer from transcripts/threads/memos (v7)
├── aped-walkthrough/               # Guided human review of commits, PRs, files or dirs (v7)
├── aped-sprint/                    # Parallel dispatch via worktrees
├── aped-lead/                      # Lead Dev hub — batch-approves check-ins
├── aped-ship/                      # End-of-sprint merge + pre-push composite review
├── aped-status/                    # Multi-worktree dashboard
├── aped-course/                    # Scope change (with worktree notification)
├── aped-context/                   # Brownfield analysis
├── aped-qa/                        # E2E + integration tests
├── aped-quick/                     # Quick fix (spec isolation)
├── aped-from-ticket/               # External ticket intake (Linear/Jira/GH/GL → story bridge)
├── aped-checkpoint/                # Human-in-the-loop review
├── aped-claude/                    # CLAUDE.md smart merge
├── aped-brainstorm/                # Divergent ideation (upstream of aped-analyze)
├── aped-prfaq/                     # Working Backwards challenge (upstream)
├── aped-retro/                     # Post-epic retrospective (git-evidence + [MECHANIZED] loop)
├── aped-elicit/                    # Horizontal critique toolkit (19 methods)
├── aped-glossary/                  # Project-wide domain dictionary (Pocock CONTEXT.md analog)
├── aped-arch-audit/                # Identifies + grills deepening candidates in existing code
├── aped-iterate/                   # Post-ship classifier — routes deltas to the right downstream skill
├── aped-pre-mortem/                # Structured pre-mortem on PRD / arch / epic / story
├── aped-design-twice/              # Two competing designs + comparison matrix
├── aped-grill/                     # Adversarial stress-test of a completed artefact
├── aped-write-skill/               # Meta: scaffold a new APED skill
├── aped-triage/                    # Ticket triage state machine
├── aped-receive-review/            # Dev-side discipline for incoming review findings
├── aped-zoom-out/                  # Whole-project synthesis from APED artefacts
└── aped-purge/                     # Doc hygiene + INDEX.md regeneration (6.2.0+)

docs/aped/                          # Output (evolves during project)
├── REVIEW.md                       # Declarative review policy (Always check / Style / Skip, v7)
├── state.yaml                      # Pipeline state machine
├── product-brief.md                # aped-analyze
├── prd.md                          # aped-prd
├── ux/                             # aped-ux (spec + preview app)
├── architecture.md                 # aped-arch (rolling structure)
├── adr/                            # aped-arch — sharded ADRs (000N-{slug}.md)
├── epics.md                        # aped-epics
├── stories/                        # aped-story (one file per story)
├── epic-{N}-context.md             # Compiled epic context (cached)
├── quick-specs/                    # aped-quick
├── brainstorm/                     # aped-brainstorm sessions
├── prfaq.md                        # aped-prfaq (5-stage artefact)
├── retros/                         # aped-retro (one file per epic)
├── glossary.md                     # aped-glossary (canonical domain terms)
└── lessons.md                      # aped-retro distilled lessons (cross-epic continuity)

.claude/
├── agents/aped-*.md                # 6 native Claude Code subagents (locator, simplifier, verifier, hunters, ui-auditor)
├── rules/aped-*.md                 # 4 path-scoped modular rules (tdd-and-tests, ui-craft, security, writing-discipline)
├── skills/aped-*                   # → ../../.aped/aped-*  (symlinks, or copies with --copy)
└── settings.local.json             # Core hooks (guardrail, upstream-lock, safe-bash) + scoped Bash allowlist

# Cross-tool symlinks (only created if the parent marker dir already exists):
.opencode/skills/aped-*             # → ../../.aped/aped-*  (symlinks, OpenCode)
.agents/skills/aped-*               # → ../../.aped/aped-*  (symlinks, Codex CLI / agents.md)

# Codex config surface (generated when a .codex/ or .agents/ marker exists, 6.14.0+):
.codex/config.toml                  # personality + [mcp_servers.aped-*] + [features].codex_hooks
.codex/hooks.json                   # APED hooks projected for Codex (commands cwd-relative)
AGENTS.md                           # provider-neutral APED block (or a symlink → CLAUDE.md)
```

### Cross-tool skill distribution

On macOS/Linux the scaffolder creates **relative symlinks** that point back to the canonical `.aped/aped-*` directories, one edit in `.aped/` propagates to every tool instantly — no manual sync, no drift. Targets are **auto-detected**: a symlink tree is created under `.claude/skills/`, `.opencode/skills/`, and/or `.agents/skills/` **only when the corresponding marker directory already exists** in the project. A `.codex/` marker maps to `.agents/skills/` too — Codex reads its project skills from `.agents/skills/<name>/SKILL.md`, never from `.codex/skills/` (`.codex/` holds Codex *config*, see below). A single-tool Claude Code project still gets `.claude/skills/aped-*` symlinks (the scaffold pre-creates `.claude/` on a greenfield install so the auto-detect picks Claude Code up); multi-tool setups get the rest only where their marker exists.

**Windows & non-symlink filesystems (v7.0+):** pass `--copy` (`npx cadenz --copy` or `npx cadenz --update --copy`) to copy skill directories cleanly instead of creating symlinks. Without `--copy`, Windows hosts auto-skip symlink creation. Fresh mode wipes stale `aped-*` entries in every location the scaffolder has ever written to (including legacy `.codex/skills/aped-*` links and any `.claude/commands/aped-*.md` stubs from 3.x); update mode fixes wrong-target symlinks and preserves regular files at the target path.

Re-run `cadenz symlink` at any time to repair the symlink trees, or `cadenz codex` to (re)project the Codex config surface, after creating a new `.opencode` / `.agents` / `.codex` marker.

### Codex config surface (6.14.0+)

When a `.codex/` or `.agents/` marker is present, install / `--update` (and each opt-in feature install) also project a conventional OpenAI Codex surface, mirroring OpenAI's own `migrate-to-codex` converter:

- **`.codex/config.toml`** — `personality = "friendly"` (on first generation only), one `[mcp_servers.aped-*]` table per APED-owned MCP server (commands rewritten cwd-relative, since Codex exposes no project-dir variable), and `[features].codex_hooks = true` when hooks are wired. The merge is **non-destructive**: your existing `personality`, `projects`, `notify`, and unrelated MCP servers survive verbatim, and the output is byte-stable on re-run.
- **`.codex/hooks.json`** — APED's wired hooks projected to Codex shape. Note the Codex hook runtime fires `PreToolUse`/`PostToolUse` for shell commands only, so APED hooks matched on `Write`/`Edit` are advisory-inert under Codex.
- **`AGENTS.md`** — a standalone provider-neutral APED block when there is no `CLAUDE.md`; a relative symlink to `CLAUDE.md` when one exists. A hand-written `AGENTS.md` is never overwritten.

Validate any time with OpenAI's checker: `python3 ~/.codex/skills/migrate-to-codex/scripts/migrate-to-codex.py --validate-target ./.codex/`.

## Integrations

### Ticket systems

| Provider | Fetch | Commit format | Auto-link |
|----------|-------|--------------|-----------|
| `linear` | linear-cli / API | `feat(TEAM-XX): …` | `Part of TEAM-XX` / `Fixes TEAM-XX` |
| `jira` | curl to Jira API | `feat(PROJ-XX): …` | Smart commits |
| `github-issues` | `gh issue view` | `feat(#XX): …` | `Closes #XX` / `Fixes #XX` |
| `gitlab-issues` | `glab issue view` | `feat(#XX): …` | `Closes #XX` |
| `clickup` | `mcp__clickup__*` | `feat(abc12345): …` | MCP comment |
| `none` | — | `feat: …` | — |

Flow: `aped-epics` seeds milestones + issues with labels (🆕 / 🔄 / 🔁) and sizes (S/M/L). `aped-story` fetches the ticket (the team may have edited it — the ticket wins). `aped-dev` fetches again before implementation; any divergence HALTs until resolved. `aped-review` posts the review report as a comment and updates status.

### Git providers

| Provider | PR/MR creation | Branch strategy |
|----------|---------------|-----------------|
| `github` | `gh pr create` | `feature/{ticket}-{slug}` |
| `gitlab` | `glab mr create` | `feature/{ticket}-{slug}` |
| `bitbucket` | Web UI | `feature/{ticket}-{slug}` |

### MCP tools

- **`react-grab-mcp`** — live component inspection for UX design, visual verification in `aped-dev` (at every GREEN pass on frontend tasks) and validation in `aped-review` (Aria specialist).

## Hooks

Core `cadenz` installs **three hooks** into `.claude/settings.local.json` alongside a scoped Bash allowlist (no blanket `Bash(bash:*)` / `Bash(node:*)` wildcards):

### `guardrail.sh` — UserPromptSubmit (advisory)

Every prompt is intercepted. The hook checks pipeline coherence against `state.yaml` and actual story statuses, injects advisory context, and never blocks. It honours `$CLAUDE_PROJECT_DIR` and validates `current_phase` against a whitelist (`none` / `analyze` / `prd` / `ux` / `architecture` / `sprint`) to reject any garbage.

| Situation | Reaction |
|-----------|----------|
| Coding without epics | Warns: run Analyze → PRD → Epics first |
| PRD without brief | Warns: run `aped-analyze` first |
| Epics without PRD | Warns: run `aped-prd` first |
| Review without a story in review status | Warns: run `aped-dev` first |
| Modifying PRD during sprint | Warns: use `aped-course` for scope changes |
| Quick fix request | Bypasses (that's what `aped-quick` is for) |

Timeout 5s; JSON encoding prefers `jq` → `node` (no regex fallback, no context injection risk).

### `upstream-lock.sh` — PreToolUse (enforcement)

Matches `Write | Edit | NotebookEdit`. Denies any write into `prd.md` / `architecture.md` / `product-brief.md` / `ux/*` while any story in `state.yaml` has status `in-progress`. Only `aped-course` can set `sprint.scope_change_active: true` to temporarily unlock; the skill is responsible for clearing the flag and invalidating epic-context caches before exit.

This is what makes parallel sprint safe: several worktrees can implement on the upstream contract without risk of mid-sprint rug-pulls.

### `safe-bash.js` — PreToolUse Bash (core in v7.0+)

Matches `Bash`. Catches destructive shell commands (`rm -rf /`, `curl | bash`, broad `chmod -R 777`, force-pushes to protected branches) and asks before `sudo`. UX safety net, **not a security boundary** — see [SECURITY.md](./SECURITY.md).

### Optional hooks

Install explicitly when the pain matches. None are required; all accept `--uninstall`.

| Command | What it does | Notes |
|---|---|---|
| `cadenz compact-hooks` | `PreCompact` + `PostCompact` hooks — saves active pipeline/worktree/story state before compaction and rehydrates it after (v7.0+) | Prevents post-compaction drift. |
| `cadenz task-completed` | `TaskCompleted` exit-code-2 verification gate — blocks premature task completion without fresh test/build evidence (v7.0+) | Enforcing gate. |
| `cadenz auto-format` | `PostToolUse` auto-formatter — runs Biome / Prettier / Ruff / gofmt on touched files when installed (v7.0+) | Silent no-op otherwise. |
| `cadenz ui-lint-hook` | `PostToolUse` anti-slop UI/A11y linter — runs `aped-rt.mjs ui-lint` on `.css`/`.tsx`/`.jsx` edits (v7.0+) | Advisory. |
| `cadenz stop-verify` | `Stop` exit-code-2 verification loop — blocks stopping before fresh test/build proof (with `stop_hook_active` guard, v7.1+) | Enforcing gate. |
| `cadenz subagent-stop` | `SubagentStop` evidence-contract advisory — reminds review/audit subagents to return cited evidence (v7.1+) | Advisory. |
| `cadenz verify-claims` | `PostToolUse` Bash advisory — flags "should work" / "looks good" / "Done!" without evidence (test output, exit 0, ✓ / PASS) | Advisory. Config: `verify_claims.enabled`. |
| `cadenz tdd-red-marker` | `PostToolUse` advisory — warns when production-code edits follow a test edit without a `Confirmed RED:` token (5.2.0+) | TDD discipline. |
| `cadenz commit-gate` | `PostToolUse` advisory — warns after 5+ uncommitted file changes (5.5.0+) | One commit per GREEN. |
| `cadenz worktree-scope` | `PreToolUse` advisory — warns when edits resolve outside the active worktree root in parallel-sprint mode | Advisory. |
| `cadenz context-monitor` | `PostToolUse` advisory — emits `CONTEXT WARNING` (≤35%) / `CONTEXT CRITICAL` (≤25%); supports Dumb Zone FIC mode (`APED_DUMB_ZONE_MODE=1` → 55% / 40%, v7.1+) | Disable via `hooks.context_monitor: false`. |
| `cadenz prompt-injection` | `PostToolUse` advisory — scans `Read` output for override phrases, invisible-unicode, Unicode tag-blocks (6.8.0+) | `[LOW]` / `[HIGH]` advisory, debounced 60s. |
| `cadenz post-edit-typescript` | `PostToolUse` — runs `prettier --write` / `eslint --fix` on TS files when binaries are present | Silent no-op otherwise. |
| `cadenz statusline` | Claude Code statusline — model · context bar · phase · epic · story · review queue · worktrees · git | Prompts before overwriting an existing statusline. |
| `cadenz session-start` | `SessionStart` hook — injects `SKILL-INDEX.md` as `additionalContext` at session boot | Disable via `skill_invocation_discipline.enabled: false`. |
| `cadenz visual-companion` | Bash + python3 HTTP server (default port 3737) that powers `aped-brainstorm`'s browser-based mockup rendering | Localhost-only. No auto-launch. |
| `cadenz enable-mcp` | Installs the `aped-state` MCP server — typed atomic ops on `state.yaml` (4.13.0+) + `aped-ticket` provider router | Requires `yq`. |

## Install / Update / Fresh

```bash
# First install
npx cadenz

# Re-run on an existing project — auto-detects and offers:
#   1. Update engine    (upgrade skills/scripts/hooks, preserve state + artifacts + config.yaml)
#   2. Fresh install    (wipe everything, start over — creates a tar.gz backup first)
#   3. Cancel

# Non-interactive
npx cadenz --yes                      # Auto-update if exists, else install
npx cadenz --yes --update             # Explicit update
npx cadenz --yes --fresh              # Nuke and redo (with backup)
npx cadenz --yes --copy               # Deploy skills via copy instead of symlinks (Windows)

# Version / help
npx cadenz --version
npx cadenz --help
```

Flags honour `NO_COLOR` / `FORCE_COLOR`. Exit codes are meaningful: `0` success, `1` user error, `2` internal error, `130` user cancellation.

## Architecture & Development

The `cadenz` CLI (`src/core/*.ts`), bundled Zod runtime (`src/runtime/*.ts`), and full 93-file Vitest suite (`tests/**/*.ts`) are written in **strict TypeScript** (`strict: true`, `noUncheckedIndexedAccess: true`), compiled with `tsup` (`dist/core/*.js` + `dist/runtime/aped-rt.mjs`). Scaffolded payload files under `src/templates/` stay plain JS/Shell/Markdown so target user repositories need only Node ≥ 20 with zero build step.

```bash
npm run build        # Compile dist/core/*.js + dist/runtime/aped-rt.mjs via tsup
npm run typecheck    # Strict tsc --noEmit across src/, tsup.config.ts, and all tests/**/*.ts
npm test             # Run all 93 Vitest test suites (2,260+ tests)
npm run smoke        # CLI smoke + npm pack tarball verification
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for the full version history.

## Troubleshooting

Common issues (symlinks not appearing, `--update` overwrote a file, guardrail blocking prompts, etc.) are covered in [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md).

## Security

Threat model, hardening already in place, and how to report a vulnerability: see [SECURITY.md](./SECURITY.md). Use GitHub Security Advisories for private reports; do not file public issues for security problems.

## License

MIT — see [LICENSE](./LICENSE).
