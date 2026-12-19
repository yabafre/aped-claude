<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/brand/cadenz-logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/brand/cadenz-logo-light.svg" />
    <img alt="cadenz" src="./assets/brand/cadenz-logo-dark.svg" width="320" />
  </picture>
</p>

# cadenz

[![npm version](https://img.shields.io/npm/v/cadenz.svg?style=flat-square)](https://www.npmjs.com/package/cadenz)
[![Node](https://img.shields.io/node/v/cadenz.svg?style=flat-square)](https://nodejs.org)
[![License](https://img.shields.io/github/license/yabafre/cadenz?style=flat-square)](./LICENSE)

**Harness-First AI-Native SDLC for Claude Code & Codex.**
`cadenz` turns your coding agent into a deterministic, evidence-driven engineering pipeline: **Plan → Design → Build → Verify → Ship**.

It ships **45 skills** (**20 canonical skills** auto-routed by the model + **25 compatibility aliases** with `disable-model-invocation: true` tracked in `retired.toml`), a **100% strict TypeScript/Zod runtime (`cadenz-rt.mjs`)**, conflict-free **JSONL event state (`events/*.jsonl`)**, **7 native subagents**, path-scoped `.claude/rules/`, risk-based PR approvals (`.claude/approvals.yml`), and opt-in security/verification hooks.

---

## Quickstart (30 seconds)

Requires **Node 20+**, **git**, and **Claude Code** (or **OpenAI Codex**). Zero `yq` required.

```bash
# Interactive install in your project
npx cadenz

# Non-interactive install (full compat mode: 20 canonical + 25 compat aliases)
npx cadenz --yes --project=my-app --lang=english --tickets=linear --git=github

# Lean install (ONLY the 20 canonical skills)
npx cadenz --yes --canonical-only
```

On Windows or non-symlink filesystems, add `--copy`.
Skills are linked automatically to `.claude/skills/`, `.opencode/skills/`, and `.agents/skills/` (Codex).

---

## How the pipeline works

```mermaid
flowchart LR
  D["Discover<br/>forge · recon · ingest"] --> S["Specify<br/>facilitate · prd · ux · arch"]
  S --> P["Plan<br/>epics · story · from-ticket"]
  P --> B["Build<br/>build · build-auto · orchestrate · debug"]
  B --> V["Verify & Learn<br/>review · qa · walkthrough · retro"]
```

- **Human-in-the-loop by default**: every planning phase pauses at an explicit approval gate (`<frozen-after-approval>`).
- **Conflict-free JSONL state**: every story writes append-only events to `docs/cadenz/events/<story>.jsonl` and pipeline state to `events/_pipeline.jsonl` — zero `state.yaml` merge conflicts across parallel worktrees.
- **2-wave adversarial review**: parallel isolated hunters (`blind-hunter`, `edge-case-hunter`, `verification-gap`, conditional `ui-auditor`) feed an independent `verifier-voter` (`Important | Nit | Pre-existing`), reading `REVIEW.md` and `.claude/approvals.yml` strictly from the **immutable base branch**.
- **5-layer customization**: put team and personal overrides in `.cadenz/custom/*.toml` — `npx cadenz --update` never overwrites them.

---

## The 20 Canonical Skills

All 25 legacy v4–v6 skill names remain callable explicitly (`/cadenz-dev`, `/cadenz-ship`, `/cadenz-quick`, etc.) throughout `v7.x`, but carry `disable-model-invocation: true` so the model only routes across these **20 canonical skills**:

| Stage | Canonical Skills | Purpose |
|---|---|---|
| **Discover** | `cadenz-forge`, `cadenz-recon`, `cadenz-ingest` | Pressure-test ideas, deep codebase/domain recon, distill transcripts & notes |
| **Specify** | `cadenz-facilitate`, `cadenz-prd`, `cadenz-ux`, `cadenz-arch` | Adaptive specs & Midputs, PRD, anti-slop UX/UI, system architecture & ADRs |
| **Plan** | `cadenz-epics`, `cadenz-story`, `cadenz-from-ticket` | Epic/story slicing, contract drafting, external ticket intake (Linear/GitHub/Jira/ClickUp/Local) |
| **Build** | `cadenz-build`, `cadenz-build-auto`, `cadenz-orchestrate`, `cadenz-debug` | Adaptive `oneshot`/`full` TDD build, unattended loop, parallel worktrees, root-cause debugging |
| **Verify** | `cadenz-review`, `cadenz-qa`, `cadenz-walkthrough`, `cadenz-retro` | 2-wave adversarial review, E2E/property/differential QA, guided PR walkthrough, retro + dreaming |
| **Govern** | `cadenz-status`, `cadenz-customize` | Live JSONL pipeline digest, 5-layer TOML customization & Instruction Ledger |

Inspect the full catalog or prune retired aliases anytime:

```bash
npx cadenz skills                       # list 20 canonical + 25 compat aliases
npx cadenz --update --prune-retired     # migrate custom overrides & switch to 20 canonical skills
```

---

## Essential CLI Commands

### Install, Upgrade & Migrate
| Command | What it does |
|---|---|
| `npx cadenz` | Interactive install (or upgrade if already installed) |
| `npx cadenz --update` | Upgrade engine files while preserving `config.yaml`, custom TOML overrides & artifacts |
| `npx cadenz --update --prune-retired` | Migrate `.cadenz/custom/<old>/` overrides and prune the 25 retired compat aliases |
| `npx cadenz migrate --apply --clean-state --migrate-jsonl` | Deterministic word-boundary-safe `aped → cadenz` rename, `state.yaml` cleanup & JSONL migration |
| `npx cadenz state [--write \| --migrate --clean-state]` | Render `STATE.md` digest directly from JSONL, or migrate legacy `state.yaml` (supports inline YAML) |
| `npx cadenz shard <file.md> [--apply]` | Lossless Markdown sharder with byte-exact round-trip verification |

### Harness Audit, Quality & Memory
| Command | What it does |
|---|---|
| `npx cadenz doctor` | Verify scaffold health, hooks, symlinks, retired-skill lifecycle & optional binaries |
| `npx cadenz audit-harness [--unhobble] [--ledger]` | Audit prompt/harness anti-patterns, `CLAUDE.md`/`AGENTS.md` Instruction Ledger & hard-rule layers |
| `npx cadenz verify-diff` | Anti-gaming git diff audit (skipped tests, sleeps, weakened assertions, `REVIEW.md` tampering) |
| `npx cadenz approvals` | Evaluate `.claude/approvals.yml` risk tiers (`0 / 1 / 2` humans, `observe \| enforce`) from base branch |
| `npx cadenz dream` | 4-tier offline memory consolidation, `>= 2`-story `REVIEW.md` rule candidates & stale-path pruning |
| `npx cadenz eval [--triggers \| --ab base.json cand.json]` | Deterministic harness evals, canonical trigger precision (≥ 90%) & A/B skill comparison |
| `npx cadenz run <story>` | Fresh-context autonomous execution loop (`claude -p` or `codex exec`) with telemetry & circuit breaker |

### Security & Verification Hooks (Opt-in, all support `--uninstall`)
| Command | What it installs |
|---|---|
| `npx cadenz sandbox-setup` | OS Sandbox (`sandbox.enabled`, `autoAllowBashIfSandboxed`) + hard `permissions.deny` rules |
| `npx cadenz semantic-review-hook` | Native Claude Code `type: "prompt"` + `type: "agent"` semantic guard hooks |
| `npx cadenz safe-bash` | PreToolUse destructive-command safety guard |
| `npx cadenz commit-gate` | 3-mode (`off \| observe \| enforce`) commit gate with `Verified-By:` stamp & 2-strike escape |
| `npx cadenz stop-verify` / `task-completed` | Exit-code-2 verification loop on real code edits (skips clean Q&A turns) |
| `npx cadenz context-monitor` / `compact-hooks` | 1M-context-aware usage advisor + PreCompact/PostCompact JSONL recovery |
| `npx cadenz statusline` / `prompt-injection` / `tdd-red-marker` | Live statusline, Read prompt-injection scanner, TDD RED witness |
| `npx cadenz enable-mcp` | Local `cadenz-state` & `cadenz-ticket` MCP servers (`local` JSONL, GitHub, GitLab, Linear, Jira) |

---

## Project Layout

```text
.cadenz/
├── config.yaml                 # Team config (preserved on --update)
├── retired.toml                # 20 canonical / 25 compat skill lifecycle manifest
├── custom/                     # Your 5-layer overrides (rules.toml, <skill>.toml, *.user.toml)
├── hooks/                      # Guardrail + opt-in verification/security hooks
├── scripts/cadenz-rt.mjs       # Self-contained zero-dependency TypeScript/Zod runtime (22 commands)
└── cadenz-*/SKILL.md           # Skill directories (symlinked into .claude/skills & .agents/skills)

.claude/
├── agents/cadenz-*.md          # 7 native subagents (locator, simplifier, hunters, verifier-voter, ui-auditor)
├── rules/*.md                  # Path-scoped engineering rules
└── approvals.yml               # Risk-based PR approval policy (base-branch immutable)

docs/cadenz/
├── events/_pipeline.jsonl      # Append-only pipeline phase & metadata events
├── events/<story>.jsonl        # Per-story conflict-free event logs
├── events/_tickets.jsonl       # Fractal ticket tree (Program → Initiative → Epic → Story/Spike/Bug)
├── events/metrics.jsonl        # Autonomous run & harness issue telemetry
└── stories/ · epics/ · adr/    # Specs, frozen plan contracts & retrospectives
```

---

## Documentation

- [Team Quickstart](./docs/cadenz-quickstart.md) — 5-minute onboarding guide
- [Workflow](./docs/cadenz-workflow.md) — sequential, parallel worktree & autonomous loop flows
- [Phases & Artifacts](./docs/cadenz-phases.md) — outputs and gates per stage
- [Personas & Native Agents](./docs/cadenz-personas.md) — the 7 built-in subagents
- [Skills Classification](./docs/skills-classification.md) — canonical vs compat & hard-dep vs soft-dep
- [Migrating](./MIGRATING.md) — upgrading from `aped` / v6 / earlier v7.x to `v7.6.x`
- [Troubleshooting](./docs/TROUBLESHOOTING.md) · [Security Policy](./SECURITY.md) · [Changelog](./CHANGELOG.md)

## License

MIT © [yabafre](https://github.com/yabafre)
