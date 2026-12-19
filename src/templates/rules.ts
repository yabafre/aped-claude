// Path-scoped modular Claude Code rules (.claude/rules/cadenz-*.md) and project
// REVIEW.md rubric. Keeps CLAUDE.md / AGENTS.md under ~100 lines by loading
// domain-specific discipline only when matching files are read or edited.

import type { FileTemplateEntry, TemplateConfig } from './resolve-root.js';

export function rules(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  const o = c.outputDir;

  return [
    {
      path: '.claude/rules/cadenz-tdd-and-tests.md',
      content: `---
paths:
  - "**/*.test.*"
  - "**/*.spec.*"
  - "tests/**"
  - "__tests__/**"
---

# Cadenz TDD & Verification Rules

- Write the failing test first and record a \`Confirmed RED:\` witness before implementing production code.
- Assert real observable behavior — never ship mock-call-only tests, tautologies (\`expect(x ?? DEF).toBe(DEF)\`), or snapshot-only substitutes for logic assertions.
- Every bug fix gets a regression test that fails without the fix and passes with it.
- After 3 consecutive failed fix attempts on the same failure, STOP and invoke \`cadenz-debug\`.
`,
    },
    {
      path: '.claude/rules/cadenz-ui-craft.md',
      content: `---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.css"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.html"
---

# Cadenz UI Anti-Slop & Craft Rules

- Respect \`DESIGN.md\` and \`${o}/ux/design-spec.md\` when present; derive new designs from the product direction (never generic templates).
- **Spacing**: stay on the 4px rhythm scale (2px nudges only inside compact controls); no arbitrary off-grid values like \`mt-[13px]\`.
- **Color**: one neutral ramp tinted toward the product world, 3 text roles, 1 accent (>= 4.5:1 contrast). No multi-hue surface gradients, gradient text (\`bg-clip-text text-transparent\`), colored glows, or decorative blobs.
- **Icons & Copy**: one consistent line-icon set (no raw UI emojis); plain product copy (no hype words, no exclamation marks in chrome, sentence case — no \`uppercase tracking-widest\` labels).
- **Type & Numbers**: weights 400–600 (no \`font-extrabold\`/\`font-black\`), \`tabular-nums\` for aligned figures.
- **Motion & A11y**: never use \`transition-all\` or decorative \`animate-pulse\`; animate explicit properties (\`transition-colors\`, \`opacity\`, \`transform\`). Always provide \`alt\` on \`<img>\` and visible \`focus-visible\` rings.
- Run \`node ${a}/scripts/cadenz-rt.mjs ui-lint <paths>\` before finishing UI changes.
`,
    },
    {
      path: '.claude/rules/cadenz-security.md',
      content: `---
paths:
  - "src/**"
  - "app/**"
  - "server/**"
  - "api/**"
---

# Cadenz Security-First Engineering Rules

- Validate and sanitize untrusted inputs at system boundaries (HTTP, CLI args, file paths, webhooks).
- Never concatenate untrusted strings into SQL, shell commands, or HTML sinks; use parameterized APIs or array-arg \`spawn\`.
- Never commit secrets, API keys, tokens, or private keys; read credentials from environment or secret stores.
- Fail closed on auth/authz checks and verify tenant/resource ownership on every mutation.
`,
    },
    {
      path: '.claude/rules/cadenz-writing-discipline.md',
      content: `---
paths:
  - "${o}/**"
  - "docs/**"
  - "*.md"
---

# Cadenz Specification & Writing Rules

- Requirement clauses (\`FR-*\`, \`NFR-*\`, \`REQ-*\`, \`AC-*\`) use active EARS syntax (\`When/While/If ..., <system> shall ...\`), one \`shall\` per clause, <= 25 words, and verifiable metrics (no \`fast\`, \`seamlessly\`, \`robust\`, \`TODO\`, \`TBD\`).
- Keep \`CLAUDE.md\` and \`AGENTS.md\` under 100 lines: put invariants and commands there, never directory dumps or linter-enforced style rules.
- Validate spec files with \`node ${a}/scripts/cadenz-rt.mjs spec-lint <file>\`.
`,
    },
    {
      path: `${o}/REVIEW.md`,
      content: `# Cadenz Project Review Rubric (\`REVIEW.md\`)

Read automatically from the **immutable base branch** (\`git show <base>:${o}/REVIEW.md\`) by \`cadenz-review\`, \`cadenz-build\`, and PR review loops so incoming PRs cannot weaken their own grading rubric. Preserved across \`cadenz --update\`.

## Priority Order
1. **Correctness & Spec Compliance** — every acceptance criterion has real test evidence; edge cases and error paths are handled.
2. **Security & Data Integrity** — auth/authz boundaries, injection safety, secret hygiene, race conditions, migrations.
3. **Architecture & Depth** — follows project conventions (\`CLAUDE.md\`, \`AGENTS.md\`, \`epic-N-context.md\`, \`lessons.md\`); avoids shallow pass-through wrappers and duplicate logic.
4. **Verification Quality** — real assertions (passes \`cadenz-rt.mjs verify-diff\`, no mock-only/tautology/skipped tests), E2E/property/differential tests where appropriate, runtime verification executed.
5. **UI Craft & Accessibility** *(frontend changes)* — passes \`cadenz-rt.mjs ui-lint\`, honors \`DESIGN.md\`, desktop + mobile states checked.

## Finding Labels & Nit Policy
- Tag every verified finding as **\`Important\`**, **\`Nit\`**, or **\`Pre-existing\`**.
- Never block a PR on \`Pre-existing\` issues (log them in \`${o}/deferred-work.md\`).
- Cap pure style/naming \`Nit\` findings at **3 per review** and never block on formatting already enforced by the project formatter/linter.

## Rule Promotion & Pruning Hygiene
- Only add a new rule to \`REVIEW.md\` when the same defect class occurred in **>= 2 PRs/stories**, is identifiable from a diff, survives **3-pass disproval**, and is approved by a human.
- Prune stale or zero-trigger rules periodically via \`cadenz dream\`.
`,
    },
    {
      path: '.claude/approvals.yml',
      content: `# Cadenz Risk-Based PR Approval Policy (v7.4)
# Always evaluated from the immutable base branch (\`git show <base>:.claude/approvals.yml\`).
# Preserved across \`cadenz --update\`.
#
# Start in \`mode: observe\` to audit decisions without blocking merges, then switch
# to \`mode: enforce\` once precision is validated.
version: 1
mode: observe
default_tier: 1

rules:
  - name: security-and-policy
    tier: 2
    required_humans: 2
    reason: "Security boundaries, CI pipelines, migrations, and review/approval policies always require two human approvals."
    paths:
      - ".claude/approvals.yml"
      - ".claude/approvals.yaml"
      - ".github/workflows/**"
      - "**/REVIEW.md"
      - "**/auth/**"
      - "**/security/**"
      - "**/migrations/**"
      - "**/payments/**"
      - "**/billing/**"

  - name: docs-and-safe-chores
    tier: 0
    required_humans: 0
    reason: "Documentation-only changes are eligible for automated approval once CI and review checks pass."
    paths:
      - "docs/**"
      - "*.md"
      - "README.md"
      - "CHANGELOG.md"
      - "LICENSE"
`,
    },
  ];
}
