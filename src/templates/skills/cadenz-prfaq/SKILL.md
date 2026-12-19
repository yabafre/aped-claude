---
name: cadenz-prfaq
keep-coding-instructions: true
description: 'Use when user says "prfaq", "working backwards", "press release first", "stress-test the concept", or invokes cadenz-prfaq. Optional upstream tooling — can run before cadenz-analyze.'
when_to_use: 'Use when user says "PRFAQ", "work backwards", "press release first". Optional upstream of cadenz-analyze.'
argument-hint: "[--headless]"
allowed-tools: Read Write Edit Glob Grep Bash Agent TaskCreate TaskUpdate WebSearch WebFetch
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
superseded-by: cadenz-facilitate
---

> **Compatibility alias (v7.5):** Superseded by `cadenz-facilitate`. Automatic model routing is disabled (`disable-model-invocation: true`); explicit `/cadenz-prfaq` invocation remains supported through v7.x and is scheduled for retirement in v8.0 (see `{{CADENZ_DIR}}/retired.toml`).

Follow the instructions in `{{CADENZ_DIR}}/cadenz-prfaq/workflow.md`.
