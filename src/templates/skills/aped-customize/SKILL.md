---
name: aped-customize
keep-coding-instructions: true
description: 'Use when user says "customize cadenz", "customize aped", "override a skill", "add custom rule", "custom toml", "new custom skill", or invokes aped-customize. Manages 5-layer .aped/custom/*.toml overrides and scaffolds custom project skills without mutating engine files.'
allowed-tools: "Read Write Edit Glob Grep Bash"
allowed-paths:
  write: ["{{APED_DIR}}/custom/**", ".claude/rules/**", "{{OUTPUT_DIR}}/REVIEW.md"]
  read-only: ["{{APED_DIR}}/**", "CLAUDE.md", "AGENTS.md"]
argument-hint: "[--skill <name>] [--new-skill <name>] [--reset]"
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---
<!-- AUTO-GENERATED from SKILL.md.tmpl. Edits will be overwritten. Run: npm run gen:skill-docs -->

**Activation guard (6.2.0):** Before any other action, run `bash {{APED_DIR}}/scripts/check-enabled.sh`. If it exits non-zero, print "APED disabled — run aped-method enable" and HALT.

# APED Customize — 5-Layer Overrides & Custom Skill Scaffolder

Keep shipped engine files under `{{APED_DIR}}/aped-*` immutable so `cadenz --update` never overwrites team or personal preferences.

## 5-Layer Override Precedence
1. Built-in skill defaults
2. `{{APED_DIR}}/custom/rules.toml` (team-wide global rules & glob-scoped overlays)
3. `{{APED_DIR}}/custom/<skill>.toml` (team per-skill overrides)
4. `{{APED_DIR}}/custom/rules.user.toml` (personal global overrides, gitignored)
5. `{{APED_DIR}}/custom/<skill>.user.toml` (personal per-skill overrides, gitignored)

## Workflow
1. **Inspect active resolution**: run `node {{APED_DIR}}/scripts/aped-rt.mjs custom-config --skill <name>` (or omit `--skill` for global) to show the merged layers and detect unknown keys.
2. **Edit safely**: write changes ONLY to `{{APED_DIR}}/custom/*.toml` (or `.claude/rules/*.md` for path-scoped rules, or `{{OUTPUT_DIR}}/REVIEW.md` for review policies). Remind the user that `*.user.toml` stays gitignored and automatically resolves from the main git worktree inside secondary worktrees.
3. **Scaffold a new custom skill (`--new-skill <name>`)**: create `{{APED_DIR}}/custom/skills/<name>/SKILL.md` with valid frontmatter (`name`, `description`, `allowed-tools`, `allowed-paths`), matching `{{APED_DIR}}/custom/<name>.toml`, and a smoke test prompt.
4. **Validate**: re-run `node {{APED_DIR}}/scripts/aped-rt.mjs custom-config` and `cadenz audit-harness` to confirm zero schema errors.
