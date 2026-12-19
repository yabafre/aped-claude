---
name: cadenz-sprint
keep-coding-instructions: true
description: 'Use when user says "parallel sprint", "dispatch stories", "cadenz sprint", or invokes cadenz-sprint. Only runs inside the main project, not inside a worktree. Creates worktrees only — story-ready and state flips are owned by cadenz-story.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-sprint/workflow.md`.
