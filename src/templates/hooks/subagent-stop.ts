#!/usr/bin/env node
// SubagentStop contract hook (v7.1.0+).
// Verifies that subagent responses carry grounded evidence before returning
// to the parent orchestrator; emits advisory additionalContext when a review
// or verification subagent returns an ungrounded LGTM-only reply.

import { readFileSync } from 'node:fs';

let payload: { agent_name?: string; subagent_type?: string; last_assistant_message?: string; result?: string } = {};
try {
  const raw = readFileSync(0, 'utf-8').trim();
  if (raw) payload = JSON.parse(raw);
} catch {
  process.exit(0);
}

const agentName = String(payload.agent_name || payload.subagent_type || '').toLowerCase();
const message = String(payload.last_assistant_message || payload.result || '').trim();

if (!message) process.exit(0);

const isAuditAgent = /review|hunter|auditor|verify|recon|retro/.test(agentName);
if (!isAuditAgent) process.exit(0);

const looksLikeBareLgtm =
  message.length < 160 && /\b(lgtm|looks good|all good|no issues|approved)\b/i.test(message);
const hasEvidenceAnchor =
  /([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+:\d+|exit\s+0|\bPASS\b|✓|\bsha\b|@[0-9a-f]{7})/i.test(message);

if (looksLikeBareLgtm && !hasEvidenceAnchor) {
  const out = {
    hookSpecificOutput: {
      hookEventName: 'SubagentStop',
      additionalContext:
        `[cadenz subagent-stop] Subagent "${agentName}" returned a short approval without file:line or command evidence. ` +
        'Treat as unverified and require concrete evidence before accepting.',
    },
  };
  process.stdout.write(JSON.stringify(out) + '\n');
}

process.exit(0);
