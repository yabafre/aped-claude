# Discovery Pattern — cadenz / Cadenz skill input loading

**Audience:** `cadenz` (Cadenz) skill authors editing files under `src/templates/skills/`.
**Status:** Canonical pattern across all **45 skills**. Copy-paste when creating or refactoring any pipeline-phase skill.
**Related decisions:** `project_cadenz_doc_consumption` memory (2026-04-25 — drop inter-phase gates, adopt BMAD-style consume-everything-found).
**Last updated:** v7.0.1.

> **Layout (v6.0.0+ / v7.0.0+).** Every skill is a directory (`cadenz-X/SKILL.md` + optional `workflow.md` + `steps/step-NN-*.md`). For phase skills with full BMAD decomposition, the discovery pattern lives in `cadenz-X/steps/step-NN-input-discovery.md` (typically step 02). For skills that ship `SKILL.md` only, it remains the first runtime section of `SKILL.md` as documented below. In v7.0.0+, `.cadenz/scripts/cadenz-rt.mjs render-skill` also supports JIT dead-branch elimination and 5-layer `.cadenz/custom/*.toml` overlay injection on top of any skill body.

## Step I/O contract frontmatter (v6.0.0+)

Every step file under `cadenz-X/steps/` carries a typed frontmatter that declares what it reads and writes. Inspired by [Anthropic's "code execution with MCP"](https://www.anthropic.com/engineering/code-execution-with-mcp) (typed tools as first-class citizens). Schema:

```yaml
---
step: <int>           # 1-based step number, must match step-NN-* in filename
reads:                # paths/handles consumed
  - "<path>"
writes:               # paths/handles produced
  - "<path>"
mutates_state: <bool> # whether state.yaml is rewritten
---
```

**Path syntax** — entries must start with one of:

| Prefix | Meaning |
|---|---|
| `{{OUTPUT_DIR}}/...` | File path under `docs/cadenz/` (the user's output dir). |
| `{{CADENZ_DIR}}/...` | File path under `.cadenz/` (the engine dir). |
| `state.yaml#path.to.key` | YAML dot-path inside `state.yaml`. |
| `config.yaml#key` | Top-level key inside `config.yaml`. |
| `git/HEAD`, `git/branches/<pat>`, `git/commits`, `git/diff`, `git/log` | Git operations. |
| `tasks` | TaskCreate dispatch. |
| `subagent/<name>` | Agent dispatch (e.g. `subagent/eva`, `subagent/spec-reviewer`). |
| `mcp/<server>.<tool>` | MCP tool call (e.g. `mcp/cadenz-state.advance`). |
| `ticket/{provider}` | Provider-routed ticket fetch/write. |
| `pr/{provider}` | PR creation/comment. |
| `src/**`, `tests/**`, `docs/**` | Project-tree globs. |

The `tests/step-io-contract-lint.test.js` file enforces this on every step file (frontmatter present, schema valid, paths use a known prefix). Adding a new step file without the frontmatter, or with an invalid prefix, fails the lint.

**Why typed contracts?** Three payoffs:

1. **Documentation** — readers can quickly see what each step touches without skimming 200 lines of prose.
2. **Cross-step audit** — future tooling can verify step N's outputs match step N+1's inputs (e.g. step-05 declares `writes: state.yaml#pipeline.phases.X` → step-06 must declare `reads: state.yaml#pipeline.phases.X`).
3. **MCP-server target** — once contracts are typed and stable, an MCP server can expose `step.execute(name, inputs)` directly, replacing the prose-loaded execution today (see Anthropic's [managed agents](https://www.anthropic.com/engineering/managed-agents) thesis: "be opinionated about interfaces, unopinionated about implementations").

> **Typed alternative (v4.20.0+):** Skills can call the `cadenz_context.load(phase)` MCP tool instead of the manual Read chain described below. The MCP tool performs the same glob-discover-load sequence and returns typed results. The manual pattern remains the reference for understanding the logic and for skills that cannot use MCP tools.

## Why this pattern exists

Older Cadenz skills loaded upstream artefacts via `state.yaml` paths (e.g. `pipeline.phases.analyze.output`). That coupling had three problems:

1. **Brittle** — if the user produced an artefact outside the state-tracked flow (e.g. ran `cadenz-context` standalone, or hand-edited `docs/cadenz/context.md`), downstream skills never saw it.
2. **Fork-prone** — `cadenz-analyze` and `cadenz-context` advertised themselves as mutually exclusive entry points ("not for greenfield — use X"), forcing users to pick a lane up front instead of letting tooling adapt.
3. **Latent bugs** — at least two skills (`cadenz-arch`, `cadenz-ux`) referenced upstream documents in their prose without ever loading them at runtime, relying on the model having the right artefacts in conversation context by accident.

The pattern below mirrors how BMAD handles input discovery in its `step-01-init.md` files: glob → confirm → load all → bias the rest of the workflow. Each downstream skill consumes whatever exists, hard-stops on missing required prereqs, and reports brownfield/greenfield mode based on what it found rather than what the user declared.

## Where this pattern goes inside a skill

Insert as the **first runtime section** of the skill, before the existing `## Setup` block (or fold the legacy Setup into it). Example skill order:

```
---
frontmatter
  allowed-paths:            <-- REQUIRED since v5.0.0 (see below)
    - docs/cadenz/**
    - ...
---
# Skill title

## Critical Rules
## Guiding Principles      <-- if any
## Input Discovery         <-- THIS PATTERN
## Setup                   <-- config.yaml, state.yaml status check
## Phase 1: ...
...
```

> **`allowed-paths` (v5.0.0+):** Every skill must declare an `allowed-paths` list in its frontmatter. List the directories the skill needs to read during discovery (e.g. `docs/cadenz/**`, `src/**`). The runtime rejects file access outside these paths. When adding a new skill, set `allowed-paths` to cover your glob list from Input Discovery plus any output directories the skill writes to.

The discovery step replaces the part of the legacy Setup that loaded upstream documents via `state.yaml` paths. State.yaml is still read in Setup for *pipeline status* (e.g. "this phase is already done — redo or skip?"), but **never for artefact paths** anymore — those come from the glob discovery below.

## The pattern (copy-paste, then customize)

When pasting into a skill file, fill in three things:

1. **Glob list** — only the artefacts that make architectural sense for this phase. Don't list everything.
2. **Required prereqs (✱)** — the artefacts whose absence is a hard-stop for this skill. Most pipeline skills have one upstream prereq; some have none (entry-point skills) or two.
3. **The discovery report** — the user-facing block. Phrase it for this specific skill.

```markdown
## Input Discovery

Before any work, discover and load all upstream Cadenz artefacts that exist.
This skill is consume-everything-found: don't ask the user to declare
greenfield/brownfield, sniff for it.

### 1. Glob discovery

Search these locations in order:
- `{{OUTPUT_DIR}}/**`
- `{{CADENZ_DIR}}/**`
- `docs/**` (project root)

Look for these artefacts (✱ = required for this skill, others = optional):

<!-- CUSTOMIZE: list only what makes sense for THIS phase -->
- Product Brief — `*brief*.md` or `product-brief.md`
- Project Context — `*context*.md` or `project-context.md`
- Research — `*research*.md`
- PRD — `*prd*.md` or `prd.md`
- UX Spec — `ux/*.md` or `*ux-design*.md`
- Architecture — `*architecture*.md` or `architecture.md`
- Epic Context Cache — `epic-{N}-context.md`

For sharded folders (folder with `index.md` + multiple files), load the
index first, then all files referenced.

### 2. Required-input validation (hard-stop)

<!-- CUSTOMIZE: only the ✱ items above -->
For each ✱ artefact:
- If found: continue
- If missing: HALT with a clear message naming the missing prereq and
  the upstream skill that produces it. Example:
  > "Architecture requires a PRD to work from. Run `cadenz-prd` first,
  > or provide the PRD file path."

Do NOT auto-generate a missing prereq. Hard-stop is intentional.

### 3. Load + report

- Load every discovered file completely (no offset/limit).
- For sharded folders, load all files using the index as a guide.
- Track each loaded file in this skill's working memory.

Brownfield/greenfield is detected, not declared:
- `project-context.md` found → brownfield
- otherwise → greenfield

Present a discovery report to the user (adapt to `communication_language`):

> Welcome {user_name}! Setting up `{this-skill}` for {project_name}.
>
> **Documents discovered:**
> - Product Brief: {N} files {✓ loaded | (none — greenfield)}
> - Project Context: {N} files {✓ loaded (brownfield mode) | (none)}
> - PRD: {N} files {✓ loaded | ✱ MISSING — see above}
> - Research: {N} files {✓ loaded | (none)}
> - UX Spec: {N} files {✓ loaded | (none)}
> - Architecture: {N} files {✓ loaded | (none)}
>
> **Files loaded:** {comma-separated filenames or "none beyond required"}
>
> {if brownfield} 📋 Brownfield mode: existing project context loaded.
> Subsequent questions will assume an existing system to extend. {/if}
>
> Anything else to include before we proceed?
>
> [C] Continue with these documents
> [Other] Add a file path / paste content — I'll load it and redisplay

⏸ **HALT — wait for `[C]` or additional inputs. This is a light
confirmation, not a heavy gate. Don't auto-proceed.**

### 4. Bias the rest of the workflow

Loaded artefacts inform every subsequent phase of this skill:
- When generating content, ground in the artefacts (no hallucinated
  FRs, no invented user types, no lorem ipsum).
- When asking the user questions, skip what's already answered in the
  artefacts. If the brief says the target user is "kitchen managers",
  don't re-ask.
- When making recommendations, cite the artefact line: "Per PRD §3.2…",
  "Brief states the MVP scope is X, so…".
```

## Customization checklist per pipeline-phase skill

For the ten pipeline-phase skills + the optional `cadenz-discuss-epic`, the customization is:

| Skill                | Globs to keep                              | Required (✱)         | Notes                                              |
|----------------------|--------------------------------------------|----------------------|----------------------------------------------------|
| `cadenz-analyze`       | brief, context, research                   | none                 | Greenfield is fine with nothing; sniff context.md  |
| `cadenz-context`       | none — it's the producer                   | none                 | Skip the discovery section. Only fix description.  |
| `cadenz-prd`           | brief, context, research                   | brief ✱              | Or none if a more permissive policy is preferred   |
| `cadenz-ux`            | brief, context, prd, research              | **prd ✱**            | Fixes the long-standing PRD-not-loaded bug         |
| `cadenz-arch`          | brief, context, prd, ux, research          | **prd ✱**            | Adds the missing context.md load                   |
| `cadenz-epics`         | brief, context, prd, ux, arch              | prd ✱                | Already partial — harmonise it                     |
| `cadenz-discuss-epic`  | prd, arch, epics, epic-context cache, sibling epics' decisions | epic-context cache ✱ | Optional skill (6.9.0+) — runs between epics + story when an epic has cross-cutting decisions to lock. SPIDR axes |
| `cadenz-story`         | brief, context, prd, ux, arch, epics, decisions block (6.9.0+) | epics ✱     | Story-level, lighter discovery                     |
| `cadenz-dev`           | all of the above + epic-context cache      | story file ✱         | The cache stays; discovery enriches it             |
| `cadenz-review`        | all of the above + epic-context cache      | story + arch ✱       | Same shape as `cadenz-dev`                           |
| `cadenz-debug`         | story, lessons, code paths around the bug  | bug repro ✱          | The repro is the load-bearing input                |

## What stays the same

- **Intra-skill A/P/C menus and ⏸ HALTs** — these are BMAD-style and remain. The pattern adds a single light `[C]` confirmation at the end of discovery; it does not remove the existing per-section gates inside each skill.
- **Personas in parallel** (Mary / Derek / Tom in `cadenz-analyze`; Council in `cadenz-arch`) — unchanged. The pattern only changes input loading at skill entry, not how phases dispatch agents.
- **`state.yaml` for pipeline status** — still read in `## Setup` to detect "this phase is already done" and offer redo/skip. Just no longer used for artefact path lookup. Since v5.2.0, `state-schema.mjs` is the single source of truth for the `state.yaml` shape — skill authors must not invent new state keys without adding them to the schema first.

## What this pattern does NOT do

- It does not introduce a shared runtime include. Each skill duplicates the customised pattern. This matches how BMAD ships `step-01-init.md` per skill and avoids cross-skill coupling.
- It does not auto-generate missing prereqs. Hard-stop is intentional — generating a placeholder PRD inside `cadenz-arch` would hide a real gap and produce architecture grounded in fiction.
- It does not remove `cadenz-context` as a command. `cadenz-context` stays a first-class artefact producer (like `cadenz-research`); other skills consume its output via discovery.

## Completion-gate checklists (v5.5.0+)

Every skill longer than 250 lines must include a `## Completion Gate` section with a markdown checklist before its final output. The checklist enumerates the concrete deliverables the skill commits to (files written, validations passed, state.yaml updates). The runtime surfaces incomplete items to the user before marking the phase done.

When creating a new skill, add a completion gate if the skill body exceeds 250 lines. For shorter skills the gate is optional but encouraged.

## Boilerplate authoring (v6.6.0+)

Activation guard + config preamble + language directives are hoisted out of skill bodies and emitted by `scripts/gen-skill-docs.mjs` from `.tmpl` sources. If you're touching a skill that has a `SKILL.md.tmpl` or `workflow.md.tmpl` sibling, edit the `.tmpl` and run `npm run gen:skill-docs` — never edit the generated `.md` directly. The `<!-- AUTO-GENERATED -->` marker after frontmatter is the signal. Four resolvers are available: `{{ACTIVATION_GUARD}}`, `{{CONFIG_PREAMBLE}}` (the 9-line expanded shape), `{{CONFIG_PREAMBLE_INLINE:<artefact>}}` (the compact one-line shape naming the canonical output file), `{{LANGUAGE_DIRECTIVE}}` (the two `✅ YOU MUST speak / write` lines, standalone). Scaffold-time placeholders (`{{CADENZ_DIR}}`, `{{OUTPUT_DIR}}`, `{{CLI_VERSION}}`) pass through untouched. Unknown placeholders fail the build. The freshness test in `tests/gen-skill-docs-freshness.test.js` and `npm run prepublishOnly` both gate against stale committed output.

**Single-letter tokens are safe.** The generator matches `{{[A-Z_]{2,}}}` so user-prose example tokens like `{{N}}`, `{{M}}`, `{{K}}` (counts in a "report this many candidates" sentence) pass through untouched. If you ever need a one-character resolver, rename it longer first.

## Reference implementation already in tree

`cadenz-from-ticket/SKILL.md` (v6.0.0+ directory layout) already implements a lightweight version of this pattern:

```
1. PRD — read if it exists. Identify FRs/NFRs that semantically overlap…
2. Architecture — read if it exists. Note any constraint that affects…
3. UX spec — read if it exists. Surface any screen/component the ticket touches.
```

When in doubt about wording or scope, look there first — it's the closest pre-existing analogue in the codebase.
