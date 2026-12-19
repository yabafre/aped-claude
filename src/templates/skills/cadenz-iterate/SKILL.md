---
name: cadenz-iterate
keep-coding-instructions: true
description: 'Use when user says "iterate", "rework", "after merge", "post-ship", "what now after merge", "we shipped X, now we need Y", "address the gap", or invokes cadenz-iterate. Routes a post-ship delta to the right downstream skill — does not implement the change itself.'
argument-hint: "[short delta description]"
allowed-tools: "Read Grep Glob Bash"
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
disable-model-invocation: true
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
superseded-by: cadenz-build
---

> **Compatibility alias (v7.5):** Superseded by `cadenz-build`. Automatic model routing is disabled (`disable-model-invocation: true`); explicit `/cadenz-iterate` invocation remains supported through v7.x and is scheduled for retirement in v8.0 (see `{{CADENZ_DIR}}/retired.toml`).

Follow the instructions in `{{CADENZ_DIR}}/cadenz-iterate/workflow.md`.
