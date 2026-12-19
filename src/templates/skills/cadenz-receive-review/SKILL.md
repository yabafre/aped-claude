---
name: cadenz-receive-review
keep-coding-instructions: true
description: 'Use when receiving code review feedback or when cadenz-dev hands back review comments to address. Invoked from cadenz-dev after cadenz-review reports issues, or standalone when user pastes external review feedback (PR comments, GitHub thread, senior engineer Slack message). Triggers on phrases like "address review", "address PR comments", "fix the review feedback", "the reviewer said", "received PR comments".'
allowed-tools: Read Edit Bash Grep Glob Agent
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-receive-review/workflow.md`.
