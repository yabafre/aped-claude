---
name: aped-build
keep-coding-instructions: true
description: 'Use when user says "build this", "implement feature", "aped build", "ship story end to end", "oneshot fix", or invokes aped-build. Adaptive end-to-end build harness with oneshot/full routing, token-budgeted Plan Contract, context-free implementation, code-simplifier pass, and cascading multi-lens review.'
allowed-tools: "Read Write Edit Bash Grep Glob Agent"
allowed-paths:
  write: ["src/**", "tests/**", "package.json", "{{OUTPUT_DIR}}/**", "{{APED_DIR}}/**"]
  read-only: ["{{OUTPUT_DIR}}/prd.md", "{{OUTPUT_DIR}}/architecture.md"]
argument-hint: "[story-key or task description]"
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---
<!-- AUTO-GENERATED from SKILL.md.tmpl. Edits will be overwritten. Run: npm run gen:skill-docs -->
**Activation guard (6.2.0):** Before any other action, run `bash {{APED_DIR}}/scripts/check-enabled.sh`. If it exits non-zero, print "APED disabled — run aped-method enable" and HALT.

# APED Build — Adaptive End-to-End Build Harness

Implements a bounded story, feature, or bug fix end to end: clarify → plan contract → TDD implement → simplify → multi-lens review → verify.

## Step 1 — Ground Context & Route (`oneshot` vs `full`)
1. Resolve 5-layer overrides:
   ```bash
   node {{APED_DIR}}/scripts/aped-rt.mjs custom-config --skill aped-build
   ```
2. Load relevant project context when present:
   - `{{OUTPUT_DIR}}/epics-context/epic-{N}-context.md` (locked per-epic decisions)
   - `{{OUTPUT_DIR}}/lessons.md` (scoped pitfalls)
   - `DESIGN.md` / `{{OUTPUT_DIR}}/ux/design-spec.md` (if UI surface is touched)
3. Dispatch `aped-locator` (read-only, `haiku`) to map exact touchpoints into `## Code Map`.
4. Choose route:
   - **`oneshot`**: estimated <= 100 LOC and <= 5 files, zero schema/API breaks → implement inline with TDD `Confirmed RED:`, run `aped-code-simplifier`, run quick review. Escalate to `full` immediately if an unseen gap appears.
   - **`full`**: write a **900–1600 token Plan Contract** containing:
     - `<frozen-after-approval>`: verbatim intent, `REQ`/`AC` traces, Always/Never boundaries, I/O & edge-case matrix (immutable once approved).
     - `## Code Map`: exact `file:line (symbol)` table from `aped-locator`.
     - `## Plan Change Log`: append-only amendments with explicit `KEEP` preservation notes.
   - ⏸ **GATE**: pause for human approval on `<frozen-after-approval>` before implementing.

## Step 2 — Context-Free Implementation + Simplifier
1. Execute TDD strictly (`Confirmed RED:` failing test first → minimal GREEN → REFACTOR).
2. On 3 consecutive failed fix attempts on the same failure: STOP and invoke `aped-debug`.
3. If frontend files were edited, run:
   ```bash
   node {{APED_DIR}}/scripts/aped-rt.mjs ui-lint <changed-ui-files>
   ```
4. Invoke `aped-code-simplifier` on `git diff --name-only` to eliminate duplication and shallow wrappers while keeping all tests green.

## Step 3 — Cascading Review Loopback (max 5 iterations)
1. Save diff to a temp file and dispatch `aped-blind-hunter`, `aped-edge-case-hunter`, `aped-verify-app` (plus `aped-ui-auditor` for frontend) in one parallel turn, passing file paths (never inline diff blobs).
2. Merge findings deterministically:
   ```bash
   node {{APED_DIR}}/scripts/aped-rt.mjs merge-findings <raw-findings.json>
   ```
3. Classify survivors:
   - `intent_gap`: revert and ⏸ HALT to human.
   - `bad_plan`: extract `KEEP` instructions, revert, amend non-frozen plan sections, log in `## Plan Change Log`, re-implement.
   - `patch`: apply surgical fix, re-run verification.
   - `defer`: record in plan frontmatter (never mutate a shared backlog file from a worktree).
4. Record story completion event via `node {{APED_DIR}}/scripts/aped-rt.mjs state append --story <key> --kind done --status done`, present summary, and stop.
