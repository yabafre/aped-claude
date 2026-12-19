---
name: cadenz-dev
keep-coding-instructions: true
description: 'Use when user says "start dev", "implement story", "cadenz dev", "TDD", "TDD cycle", "red green refactor", "failing test first", "generate unit tests", or invokes cadenz-dev. Not for hotfixes or single-file isolated changes — see cadenz-quick for those. Not for E2E tests — see cadenz-qa for that.'
allowed-paths:
  write: ["src/**", "tests/**", "package.json", "{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["{{OUTPUT_DIR}}/prd.md", "{{OUTPUT_DIR}}/architecture.md"]
argument-hint: "[story-key]"
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
superseded-by: cadenz-build
---

> **Compatibility alias (v7.5):** Superseded by `cadenz-build`. Automatic model routing is disabled (`disable-model-invocation: true`); explicit `/cadenz-dev` invocation remains supported through v7.x and is scheduled for retirement in v8.0 (see `{{CADENZ_DIR}}/retired.toml`).

Follow the instructions in `{{CADENZ_DIR}}/cadenz-dev/workflow.md`.
