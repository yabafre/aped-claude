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
disable-model-invocation: true
superseded-by: cadenz-recon
---

> **Compatibility alias (v7.5):** Superseded by `cadenz-recon`. Automatic model routing is disabled (`disable-model-invocation: true`); explicit `/cadenz-analyze` invocation remains supported through v7.x and is scheduled for retirement in v8.0 (see `{{CADENZ_DIR}}/retired.toml`).

Follow the instructions in `{{CADENZ_DIR}}/cadenz-analyze/workflow.md`.
