// Declarative `<!-- open -->` facilitation templates for `cadenz-facilitate` (v7.1.0+).
// Each template carries `not_for` & `forbid_id_prefixes` guardrails and `<!-- open -->`
// section markers tracked deterministically by `.cadenz/scripts/cadenz-rt.mjs progress`.

import type { FileTemplateEntry, TemplateConfig } from './resolve-root.js';

export function facilitateTemplates(config: TemplateConfig): FileTemplateEntry[] {
  const a = config.cadenzDir;
  const o = config.outputDir;

  return [
    {
      path: `${a}/templates/facilitate/intent.md`,
      content: `---
template: intent
output: "${o}/intent.md"
not_for: ["Detailed API schemas", "Database table DDL", "Sprint task breakdown"]
forbid_id_prefixes: ["STORY-", "TASK-"]
---

# Product Intent

## Problem & Who Feels It
<!-- open -->

## Desired Outcome & Success Signals
<!-- open -->

## Non-Goals & Hard Boundaries
<!-- open -->

## Key Risks & Unknowns
<!-- open -->
`,
    },
    {
      path: `${a}/templates/facilitate/prd.md`,
      content: `---
template: prd
output: "${o}/prd.md"
not_for: ["Implementation code", "Low-level SQL/ORM schemas", "UI pixel specs"]
forbid_id_prefixes: ["TASK-", "PR-"]
---

# Product Requirements Document

## Executive Summary
<!-- open -->

## Functional Requirements (EARS)
<!-- open -->

## Non-Functional Requirements
<!-- open -->

## Out of Scope & Constraints
<!-- open -->
`,
    },
    {
      path: `${a}/templates/facilitate/arch.md`,
      content: `---
template: arch
output: "${o}/architecture.md"
not_for: ["Marketing copy", "User story point estimates"]
forbid_id_prefixes: ["STORY-"]
---

# System Architecture

## System Context & Boundaries
<!-- open -->

## Key Technical Decisions (ADRs)
<!-- open -->

## Component Map & Data Flow
<!-- open -->

## Security, Failure Modes & Observability
<!-- open -->
`,
    },
    {
      path: `${a}/templates/facilitate/adr.md`,
      content: `---
template: adr
output: "${o}/adr/000N-decision.md"
not_for: ["Full system specification", "Task checklists"]
forbid_id_prefixes: ["FR-", "STORY-"]
---

# ADR-000N: Title

## Status & Context
<!-- open -->

## Options Considered
<!-- open -->

## Decision & Trade-offs
<!-- open -->

## Consequences & Reversibility
<!-- open -->
`,
    },
    {
      path: `${a}/templates/facilitate/security.md`,
      content: `---
template: security
output: "${o}/security-review.md"
not_for: ["Feature roadmap", "UI copywriting"]
forbid_id_prefixes: ["STORY-"]
---

# Security & Threat Model Review

## Assets & Trust Boundaries
<!-- open -->

## Threat Matrix (STRIDE / Abuse Cases)
<!-- open -->

## Mitigations & Verification Tests
<!-- open -->

## Residual Risk & Sign-off
<!-- open -->
`,
    },
    {
      path: `${a}/templates/facilitate/spec.md`,
      content: `---
template: spec
output: "${o}/spec.md"
not_for: ["Broad product vision", "Unscoped brainstorming"]
forbid_id_prefixes: ["EPIC-"]
---

# Implementation Specification

## Intent Contract (REQ / INV / Always / Never)
<!-- open -->

## I/O & Edge-Case Matrix
<!-- open -->

## Code Map (Files & Symbols)
<!-- open -->

## Verification Plan (Unit / Integration / Runtime)
<!-- open -->
`,
    },
  ];
}
