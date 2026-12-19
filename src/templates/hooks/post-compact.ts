#!/usr/bin/env node
// PostCompact hook: re-injects concise Cadenz session invariants (active branch,
// phase, epic context, lessons path, and dirty files) immediately after
// compaction so decisions survive across long sessions.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PROJECT_ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const CADENZ_DIR = '{{CADENZ_DIR}}';
const OUTPUT_DIR = '{{OUTPUT_DIR}}';

try {
  const snapPath = join(PROJECT_ROOT, CADENZ_DIR, 'logs', 'last-compact-snapshot.json');
  const lines = [
    '[Cadenz PostCompact Recovery]',
    `- Re-read active plan/story \`<frozen-after-approval>\` before further edits.`,
    `- Lessons: \`${OUTPUT_DIR}/lessons.md\``,
  ];

  if (existsSync(snapPath)) {
    const snap = JSON.parse(readFileSync(snapPath, 'utf-8'));
    if (snap.branch) lines.push(`- Git: branch \`${snap.branch}\` @ \`${snap.head || 'HEAD'}\``);
    if (snap.activePhase && snap.activePhase !== 'none') lines.push(`- Active phase: \`${snap.activePhase}\``);
    if (snap.activeEpic != null) {
      lines.push(`- Epic context: \`${OUTPUT_DIR}/epics-context/epic-${snap.activeEpic}-context.md\``);
    }
    if (Array.isArray(snap.dirtyFiles) && snap.dirtyFiles.length > 0) {
      lines.push(`- Modified files (${snap.dirtyFiles.length}): ${snap.dirtyFiles.slice(0, 8).join(', ')}`);
    }
  }

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostCompact',
        additionalContext: lines.join('\n'),
      },
    }) + '\n',
  );
} catch {
  // Never crash PostCompact.
}
process.exit(0);
