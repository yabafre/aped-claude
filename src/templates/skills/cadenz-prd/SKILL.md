---
name: cadenz-prd
keep-coding-instructions: true
description: 'Use when user says "create PRD", "generate PRD", "draft requirements", "product requirement", "write the prd", "cadenz prd", or invokes cadenz-prd. Headless mode available via --headless.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
argument-hint: "[--headless]"
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-prd/workflow.md`.
