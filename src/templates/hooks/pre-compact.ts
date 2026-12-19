#!/usr/bin/env node
// PreCompact hook: snapshots active git state and Cadenz context right before
// Claude Code compacts the conversation window so PostCompact can restore
// critical invariants cleanly.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const PROJECT_ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const CADENZ_DIR = '{{CADENZ_DIR}}';
const OUTPUT_DIR = '{{OUTPUT_DIR}}';

function safeGit(args: string[]): string {
  const r = spawnSync('git', args, { cwd: PROJECT_ROOT, encoding: 'utf-8', timeout: 2000 });
  return r.status === 0 ? r.stdout.trim() : '';
}

try {
  const logsDir = join(PROJECT_ROOT, CADENZ_DIR, 'logs');
  mkdirSync(logsDir, { recursive: true });

  let activePhase = 'none';
  let activeEpic = null;

  // v7.4+ JSONL primary source of truth: events/_pipeline.jsonl
  const pipelineLog = join(PROJECT_ROOT, OUTPUT_DIR, 'events', '_pipeline.jsonl');
  if (existsSync(pipelineLog)) {
    const lines = readFileSync(pipelineLog, 'utf-8').split('\n').filter((l) => l.trim());
    for (const line of lines) {
      try {
        const evt = JSON.parse(line);
        if (evt.phase) activePhase = evt.phase;
        if (evt.epic !== undefined && evt.epic !== null) activeEpic = evt.epic;
      } catch {
        // Ignore malformed lines
      }
    }
  }

  // Legacy fallback: state.yaml
  const statePath = join(PROJECT_ROOT, OUTPUT_DIR, 'state.yaml');
  if (activePhase === 'none' && existsSync(statePath)) {
    const raw = readFileSync(statePath, 'utf-8');
    const pm = raw.match(/current_phase:\s*['"]?([a-z-]+)['"]?/);
    if (pm && pm[1]) activePhase = pm[1];
    const em = raw.match(/active_epic:\s*([0-9]+)/);
    if (em && em[1]) activeEpic = Number.parseInt(em[1], 10);
  }

  const snapshot = {
    ts: new Date().toISOString(),
    branch: safeGit(['rev-parse', '--abbrev-ref', 'HEAD']),
    head: safeGit(['rev-parse', '--short', 'HEAD']),
    dirtyFiles: safeGit(['status', '--short']).split('\n').filter(Boolean).slice(0, 30),
    activePhase,
    activeEpic,
  };

  writeFileSync(join(logsDir, 'last-compact-snapshot.json'), JSON.stringify(snapshot, null, 2) + '\n', 'utf-8');
} catch {
  // PreCompact must never block compaction.
}
process.exit(0);
