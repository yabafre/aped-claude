---
name: cadenz-story
keep-coding-instructions: true
description: 'Use when user says "create story", "prepare next story", "cadenz story", or invokes cadenz-story.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
argument-hint: "[story-key]"
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-story/workflow.md`.
