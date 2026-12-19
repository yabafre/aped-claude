---
name: cadenz-review
keep-coding-instructions: true
context: fork
description: 'Use when user says "review code", "run review", "cadenz review", or invokes cadenz-review.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
argument-hint: "[story-key]"
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-review/workflow.md`.
