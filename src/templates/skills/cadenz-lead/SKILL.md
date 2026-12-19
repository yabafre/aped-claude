---
name: cadenz-lead
keep-coding-instructions: true
description: 'Use when user says "lead", "check approvals", "check sprint check-ins", "cadenz lead", or invokes cadenz-lead. Runs from the main project, not a worktree.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-lead/workflow.md`.
