---
name: cadenz-ux
keep-coding-instructions: true
description: 'Use when user says "design UX", "UX spec", "cadenz ux", or invokes cadenz-ux. Runs between PRD and Epics.'
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
license: MIT
compatibility: 'Requires Node.js 18+ and npm for Vite+React preview scaffold'
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-ux/workflow.md`.
