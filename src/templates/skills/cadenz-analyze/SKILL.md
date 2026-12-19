---
name: cadenz-analyze
keep-coding-instructions: true
description: 'Use when user says "research idea", "cadenz analyze", or invokes cadenz-analyze. Runs alongside cadenz-context — both can apply on hybrid projects (new feature in existing system).'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-analyze/workflow.md`.
