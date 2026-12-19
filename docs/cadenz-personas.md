
---
tags: [cadenz, personas, agents, teams]
---

# cadenz / Cadenz — Personas & Native Agents

`cadenz` runs work through **named personas** and **6 native Claude Code subagents** (`.claude/agents/cadenz-*.md`) so each agent stays in character, runs on the right model tier, and enforces strict scope boundaries across **45 skills**.

> 🔗 See: [Workflow](./cadenz-workflow.md) · [Phases](./cadenz-phases.md) · [Quickstart](./cadenz-quickstart.md)

---

## Quick recap — who does what

| Persona | Role | Invoked by | Mode |
|---|---|---|---|
| **Mary** | Senior Market Analyst | `cadenz-analyze` | Independent parallel |
| **Derek** | Domain Expert | `cadenz-analyze` | Independent parallel |
| **Tom** | Staff Engineer | `cadenz-analyze` | Independent parallel |
| **Winston** | Systems Architect | `cadenz-arch` (Council) | Independent verdict |
| **Lena** | Pragmatic Engineer | `cadenz-arch` (Council) | Independent verdict |
| **Raj** | Security & Compliance | `cadenz-arch` (Council) | Independent verdict |
| **Nina** | Cost & Ops Analyst | `cadenz-arch` (Council) | Independent verdict |
| **Maya** | Edge Case Hunter | `cadenz-arch` (Council) | Independent verdict |
| **Kenji** | API Designer | `cadenz-dev` fullstack | Team (SendMessage) |
| **Amelia** | Senior Backend | `cadenz-dev` fullstack | Team (SendMessage) |
| **Leo** (dev) | Senior Frontend | `cadenz-dev` fullstack | Team (SendMessage) |
| **Spec auditor** | AC verbatim + task evidence | `cadenz-review` (always) | Parallel, Lead merges |
| **Code auditor** | File-surface aware code review | `cadenz-review` (always) | Parallel, Lead merges |
| **Edge & hallucination auditor** | Boundary + identifier presence | `cadenz-review` (always) | Parallel, Lead merges |
| **Aria** | Visual / Design Engineer | `cadenz-review` (if FE + preview) | Parallel, Lead merges |
| **Mia** | Struggle Analyzer | `cadenz-retro` | Independent parallel |
| **Leo** (retro) | Velocity & Quality | `cadenz-retro` | Independent parallel |
| **Ava** | Previous-Retro Auditor | `cadenz-retro` | Independent parallel |

---

## Native `.claude/agents/cadenz-*.md` subagents (v7.0+)

Alongside the named skill personas above, `cadenz` v7.0+ scaffolds **6 native Claude Code agent definitions** under `.claude/agents/` with pinned model tiers and minimal tool allowlists:

| Agent file | Model | Role & boundary |
|---|---|---|
| `cadenz-locator.md` | `haiku` | Fast read-only codebase locator & file/symbol finder (`Read`/`Glob`/`Grep` only). |
| `cadenz-code-simplifier.md` | `sonnet` | Post-GREEN refactoring pass that removes unnecessary complexity without changing behavior. |
| `cadenz-verify-app.md` | `sonnet` | Independent verification runner that checks build, test suites, and fresh command evidence. |
| `cadenz-blind-hunter.md` | `sonnet` | Zero-context adversarial reviewer that inspects diffs without author bias. |
| `cadenz-edge-case-hunter.md` | `sonnet` | Boundary-condition, null/empty, concurrency, and failure-path auditor. |
| `cadenz-ui-auditor.md` | `sonnet` | Anti-slop visual & A11y reviewer paired with `cadenz-rt.mjs ui-lint` and `REVIEW.md`. |

---

## Research subagents — `cadenz-analyze`

**Independent parallel work**, no coordination. Each delivers a deliverable.

- **Mary** — Senior Market Analyst. *"Show me the data, not the hype."* Competitors, market signals, sizing, positioning.
- **Derek** — Domain Expert. *"I know where the bodies are buried."* Business constraints, regulatory, industry unwritten rules.
- **Tom** — Staff Engineer. *"Every choice has a tax."* Technical feasibility, hidden debt, build trade-offs.

---

## Architecture Council — `cadenz-arch` (high-stakes mode)

Dispatched in parallel via `Agent` when a Phase-2 decision would take **weeks to reverse** (primary DB, auth model, API paradigm, frontend framework, infra platform).

Each specialist thinks **independently** — no shared context, no convergence pressure — and returns a structured verdict: preferred option, rationale, top 2 risks, disqualifying conditions.

- **Winston** — Systems Architect (always included). *"Boring tech for MVP. Cleverness costs operationally."*
- **Lena** — Pragmatic Engineer. *"What ships fastest without regret?"*
- **Raj** — Security & Compliance Reviewer. *"Assume breach. Assume audit."*
- **Nina** — Cost & Ops Analyst. *"What does this cost at 10× scale? And when does it page us at 3am?"*
- **Maya** — Edge Case Hunter. *"Where does this break?"*

The user **picks the final option**; the minority view is documented for future pivots. **Escape hatch**: at MVP scale, the Council may be overkill — normal mode is enough.

---

## Fullstack dev team — `cadenz-dev` (optional mode)

Triggered when a story touches **≥ 2 layers**. Contract-first coordination via `SendMessage`.

- **Kenji** — API Designer. Owns the oRPC / OpenAPI contract. Contract validated **before** any implementation.
- **Amelia** — Senior Backend. Implements against Kenji's contract.
- **Leo** — Senior Frontend. UI against the contract + visual verification via React Grab MCP.

Uses `TeamCreate` / `TeamDelete` / `SendMessage` — because the three genuinely co-edit a shared artifact (the contract).

---

## Review specialists — `cadenz-review`

**Plain subagents** (no `TeamCreate`, no `SendMessage`), dispatched in parallel. Each specialist returns its findings to the Lead, who **merges and cross-references manually**.

Why? Keeps the workflow focused on **validation**, avoids tmux-pane rendering issues of the experimental agent-teams mode, scales to N specialists without a parallelism cap.

### Slim model (since 6.2.0)

`cadenz-review` was 11 specialists across three sequential stages until 6.1.x; the 6.2.0 redesign collapses overlapping scopes into **one method = one auditor**, all dispatched in parallel.

- **Spec auditor** — *"Show me the AC in the test, verbatim."* Every AC has at least one test asserting it; every `[x]` task has code evidence at file:line. (Folds the previous Eva + Aaron.)
- **Code auditor** — *"Security and performance are non-negotiable."* File-surface aware: backend / frontend / infra / cross-layer lenses adapt to what the story touched. Security, performance, reliability, test quality, and the 5 testing anti-patterns. (Folds Marcus + Diego + Lucas + Kai + Sam.)
- **Edge & hallucination auditor** — *"What happens at the boundary? And does this identifier even exist?"* Boundary conditions + production identifiers absent from the diff context. (Folds Hannah + Eli.)
- **Aria** — Visual / Design Engineer. Conditional (frontend + preview app only). Validates dev's React Grab pass via MCP — does not redo it.

The Lead also runs `git-audit.sh` inline (no longer a separate Rex subagent — it's a pure script).

**No minimum-findings floor.** The previous "minimum 3 findings — re-dispatch if fewer" rule produced false positives under pressure. If the auditors found fewer and the evidence is genuine, that's the answer.

**Spec NACK gate.** If Spec auditor flags AC gaps, the Lead presents `[F]ix → return story to dev` / `[O]verride → proceed with reason recorded` before merging the rest.

---

## Retrospective specialists — `cadenz-retro`

Three parallel subagents reading post-mortem data once an epic completes.

- **Mia** — Struggle Analyzer. Patterns across dev notes, review feedback, accumulated technical debt.
- **Leo** — Velocity & Quality Analyzer. Review rounds, complexity vs effort, quality signals.
- **Ava** — Previous-Retro Auditor. Continuity check — did the prior retro's action items **actually** ship?

Output: `docs/cadenz/retros/epic-{N}.md` + `docs/cadenz/lessons.md` (distilled, cross-epic). Since 3.10.2, `lessons.md` is consumed at runtime by `cadenz-story`, `cadenz-dev`, and `cadenz-review` (filtered by `Scope:`), closing the post-epic feedback loop the retro phase always promised.

---

## Tool surface used

| Tool | Usage |
|---|---|
| `Agent` | All specialist dispatches |
| `TaskCreate` / `TaskUpdate` / `TaskList` | Sprint task tracking |
| `TeamCreate` / `TeamDelete` / `SendMessage` | **Only** `cadenz-dev` fullstack mode (Kenji / Amelia / Leo co-edit a contract) |
| `cadenz_state.get` / `cadenz_state.update` / `cadenz_state.advance` | MCP state tools — read/write `state.yaml` fields, advance pipeline phase. Used by all pipeline skills. |
| `cadenz-ticket` adapter | Ticket system abstraction (Linear, GitHub Issues, Jira). Skills call the adapter; the adapter routes to the configured provider. |

Review is **pure validation** → skips the team machinery entirely, each reviewer is a plain subagent.

---

## Two coordination types — why?

1. **Independent parallel** (`analyze`, `arch-council`, `review`, `retro`) → each persona returns its output, the human/Lead synthesizes. Scales naturally, no deadlocks.
2. **Contract-first team** (`dev` fullstack) → shared artifact (the API contract) → Kenji must freeze it before Amelia and Leo go. `SendMessage` is the only place where it's justified.

Principle: **don't introduce coordination where none is needed** — coordination is latency and potential deadlocks.

---

## What changed in 3.11.0 → 6.0.0

### 3.11.0 → 3.12.0

The persona roster is unchanged — no new named personas were added in Tiers 4-6. But several personas gained sharper criteria, and a new **adversarial subagent role** (the spec-reviewer) joins the lineup as a non-persona dispatched on demand.

### 6.2.0 — review slim, persona consolidation

The 11-specialist model documented above (Eva / Marcus / Rex / Diego / Lucas / Aria / Kai / Sam / Hannah / Eli / Aaron, 1 → 1.5 → 2 sequential stages) is **superseded** by the slim model (Spec / Code / Edge & hallucination + Aria conditional, single parallel dispatch). The historical sections below describe the pre-6.2.0 lineage and the rationale that informed each persona's scope; the slim model preserves that scope but folds method-overlapping personas into one prompt each. The 5 testing anti-patterns Marcus carried since 3.11.0 are now part of the Code auditor's prompt; Hannah's blind-hunter discipline + Eli's boundary walk are part of the Edge & hallucination auditor's prompt; Eva's AC verbatim discipline + Aaron's task evidence rule are part of the Spec auditor's prompt. Rex's git audit moved from a subagent to an inline `git-audit.sh` invocation by the Lead.

### Marcus — gains a Testing Anti-Patterns checklist (since 3.11.0)

**Marcus** (Code Quality / Staff Engineer) now checks for **5 named testing anti-patterns** verbatim from Superpowers' `testing-anti-patterns.md`, with explicit gate functions:

| Anti-pattern | Gate function |
|---|---|
| **Testing mock behavior** | "Am I testing real component behavior or just mock existence? If testing mock existence: STOP — delete the assertion or unmock the component." |
| **Test-only methods on production classes** | "Is this method only used by tests? If yes: STOP — don't add it; put it in test utilities." |
| **Mocking without understanding** | "What side effects does the real method have? Does this test depend on any of those side effects? Do I fully understand what this test needs? If unclear: STOP." |
| **Incomplete mocks** | "Mock the COMPLETE data structure as it exists in reality, not just fields your immediate test uses." |
| **Integration test as afterthought** | "Tests are part of implementation, not optional follow-up. Reject PRs that defer integration tests to 'next sprint'." |

The Self-review checklist gains a "Marcus checked for the 5 testing anti-patterns" item.

### Eva — runs **first** as a synchronous gate (since 3.11.0, two-stage review)

`cadenz-review` no longer fan-outs all specialists in parallel. **Eva** (AC Validator) runs alone first as a **blocking gate**. On Eva PASS, Marcus + Rex + conditionals dispatch in parallel. On Eva NACK, the skill HALTs and asks `[F]ix → return story to dev` / `[O]verride → proceed with reason recorded`. Spec-compliance precedes quality — no wasted dispatches on a story that's about to return for an AC gap.

### Spec-reviewer — adversarial subagent (NEW since 3.11.0, expanded in 3.12.0)

A **non-persona** subagent dispatched via the `Agent` tool by every artefact-producing skill before the user gate. Validates the produced artefact for completeness / consistency / clarity / scope / YAGNI. Calibrated per artefact type:

| Skill | Calibration target |
|---|---|
| `cadenz-brainstorm` (since 3.11.0) | Spec contradictions, vague requirements, scope decomposition needed, YAGNI |
| `cadenz-prd` (since 3.12.0) | FR/NFR contradictions, missing ACs, ambiguous metrics, scope creep |
| `cadenz-ux` (since 3.12.0) | Screen/flow inconsistency, missing component inventory, accessibility gaps |
| `cadenz-epics` (since 3.12.0) | Story granularity, orphan FRs, depends_on cycles, FR-coverage gap vs PRD |
| `cadenz-analyze` (since 3.12.0) | Research consistency, evidence quality, scope clarity, non-falsifiable claims |

Output format: `## Spec Review` with **Status: Approved | Issues Found** + bulleted issues + advisory recommendations. NACK behaviour: HALT → `[F]ix → revise + redispatch once` / `[O]verride → proceed with reason recorded`. After re-dispatch, persistent NACK escalates to the user.

This is **not** a named persona — it's a fresh subagent per call, with a verbatim adversarial prompt. The pattern is lifted from Superpowers' `brainstorming/spec-document-reviewer-prompt.md`.

### `cadenz-receive-review` skill (NEW since 3.11.0) — no new persona, but a new discipline

Closes the asymmetry: Cadenz reviewed code but had no discipline for **receiving** review. The skill enforces:
- Forbidden performative responses (no "you're absolutely right!", no gratitude expressions)
- 6-step Response Pattern (READ → UNDERSTAND → VERIFY → EVALUATE → RESPOND → IMPLEMENT)
- YAGNI grep gate on "implement properly" suggestions
- Multi-item clarification gate (HALT before implementing partial feedback)

Invoked by the **Story Leader** (the implementer persona, no specific name — usually you or a Claude Code session) after `cadenz-review` returns issues, or standalone when external review feedback (PR comments, Slack, senior eng email) is pasted.

### Architecture Council — councils now persist to state.yaml (since 3.12.0)

When the Architecture Council (Winston / Lena / Raj / Nina / Maya) is dispatched, the verdict now persists to `state.yaml` under `pipeline.phases.architecture.councils_dispatched: [{id, subject, specialists, verdict}]`. ADRs persist as `pipeline.phases.architecture.adrs: [{id, subject, path, author}]`. Watch items, residual gaps, and Epic 0 stories are recorded as string ID arrays (`["W-1", …]`, `["G-1", …]`, `["E0.1", …]`; counts via `.length`). Tooling can rely on these without re-parsing `architecture.md`.

### Tool surface update

| Tool | Usage |
|---|---|
| `Agent` | All specialist dispatches **+** spec-reviewer subagent (since 3.11.0–3.12.0) |
| `TaskCreate` / `TaskUpdate` / `TaskList` | Sprint task tracking |
| `TeamCreate` / `TeamDelete` / `SendMessage` | **Only** `cadenz-dev` fullstack mode (Kenji / Amelia / Leo co-edit a contract) |
| `Skill` | Primary invocation surface (slash commands removed in 4.0.0). Use the bare skill name (`cadenz-prd`, `cadenz-review`…) — no leading slash. |

### 4.7.0 → 5.5.0

#### Stage 1.5 adversarial reviewers — Hannah, Eli, Aaron (since 4.18.0)

Three new **named personas** join the review pipeline as a dedicated adversarial layer between Eva's AC gate (Stage 1) and the conditional domain specialists (Stage 2). See the [Stage 1.5 section](#stage-15--adversarial-reviewers-since-4180) above for full descriptions.

The review flow is now three stages:

1. **Stage 1** — Eva (AC gate, blocking)
2. **Stage 1.5** — Hannah + Eli + Aaron (adversarial, parallel)
3. **Stage 2** — Marcus + Rex + conditional specialists (domain, parallel)

This brings the total named persona count to **24** (21 prior + Hannah + Eli + Aaron).

#### MCP state tools (since 4.7.0)

Pipeline skills no longer write `state.yaml` via raw file I/O. The `cadenz_state` MCP server exposes:

- `cadenz_state.get` — read any `state.yaml` path (dot-notation)
- `cadenz_state.update` — write any `state.yaml` path with validation
- `cadenz_state.advance` — advance the pipeline phase with guard rails (no skipping, no backward moves without `--force`)

#### cadenz-ticket adapter (since 5.0.0)

A provider-agnostic ticket abstraction. Skills call `cadenz-ticket` methods (`create`, `transition`, `comment`, `link`); the adapter routes to whichever provider was selected at install time (Linear, GitHub Issues, Jira). Persona skills that interact with tickets (Eva for AC traceability, Rex for commit-ticket cross-ref) use the adapter transparently.

#### Skill count

`cadenz` ships **45 skills** as of v7.1.0.

### 6.0.0 — BMAD-style skill decomposition

Personas and tool surface are unchanged. The structural change in v6.0.0: every skill that hosts a persona is now a directory (`cadenz-X/SKILL.md` + optional `workflow.md` + `steps/step-NN-*.md`). The 10 phase skills are fully decomposed (6–12 steps each) — `cadenz-review` step-04 is where Eva runs, step-05 is where Hannah/Eli/Aaron run, step-06 is where the Stage 2 specialists dispatch. The persona definitions themselves haven't moved — they live in the skill directory's reference files (`references/review-criteria.md`, etc.). Branch creation discipline moved into the persona-less `cadenz-story/steps/step-01-init.md` (refuses `main`/`master`/`prod`/`develop`/`release/*`/detached HEAD) and `cadenz-story/steps/step-03-*.md` (creates `feature/{ticket}-{slug}`).

#### Tool surface update (cumulative)

| Tool | Usage |
|---|---|
| `Agent` | All specialist dispatches + spec-reviewer subagent |
| `TaskCreate` / `TaskUpdate` / `TaskList` | Sprint task tracking |
| `TeamCreate` / `TeamDelete` / `SendMessage` | **Only** `cadenz-dev` fullstack mode |
| `Skill` | Primary invocation surface (bare skill name, no slash) |
| `cadenz_state.get` / `.update` / `.advance` | MCP state tools (since 4.7.0) |
| `cadenz-ticket` adapter | Provider-agnostic ticket ops (since 5.0.0) |

---

