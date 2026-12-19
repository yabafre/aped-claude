---
name: cadenz-epics
keep-coding-instructions: true
description: 'Use when user says "create epics", "break into stories", "cadenz epics", or invokes cadenz-epics. Does NOT create story files — that''s cadenz-story.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-epics/workflow.md`.
