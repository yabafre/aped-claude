---
name: cadenz-brainstorm
keep-coding-instructions: true
description: 'Use when user says "brainstorm", "ideate", "generate ideas", "divergent thinking", or invokes cadenz-brainstorm. Horizontal — invokable at any phase.'
when_to_use: 'Use when user says "brainstorm", "help me ideate", "explore ideas". Runs before cadenz-analyze when the idea is still fuzzy.'
argument-hint: "[topic]"
allowed-tools: Read Write Edit Glob Grep Bash TaskCreate TaskUpdate
allowed-paths:
  write: ["{{OUTPUT_DIR}}/**", "{{CADENZ_DIR}}/**"]
  read-only: ["src/**", "tests/**", "package.json"]
license: MIT
metadata:
  author: yabafre
  version: {{CLI_VERSION}}
---

Follow the instructions in `{{CADENZ_DIR}}/cadenz-brainstorm/workflow.md`.
