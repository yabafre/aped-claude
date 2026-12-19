// `2>/dev/null` swallow sentinel.
//
// Some skill bodies legitimately swallow stderr from probes that are
// expected-to-fail (out-of-scope-KB scans against directories that may not
// exist, optional-dependency `which` checks). Those are listed in
// ALLOWED_SWALLOWS below.
//
// Anything not on the allowlist is a regression: a swallow that hides a real
// failure from the model and lets it default to a wrong branch.
//
// 6.0.0: skills moved from flat cadenz-X.md to directory cadenz-X/{SKILL.md,
// workflow.md, steps/...}. The allowlist key drops the `.md` suffix and
// matches the skill *directory* name; the whole skill is scanned (every .md
// inside it).
import { describe, it, expect } from 'vitest';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSkillFullContent } from './_helpers/resolve-skills.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = join(__dirname, '..', 'src', 'templates', 'skills');

// Each entry: '<skill-name>:<reason>' — keys match skill directory names (no `.md`).
const ALLOWED_SWALLOWS = new Set([
  // OOS-KB scans — directory may legitimately not exist on greenfield projects
  'cadenz-arch-audit:OOS-KB scan',
  'cadenz-debug:OOS-KB scan',
  'cadenz-iterate:OOS-KB scan',
  'cadenz-from-ticket:OOS-KB scan',
  'cadenz-quick:OOS-KB scan',
  // cadenz-context Phase 5 doc-freshness — paired with shallow-repo guard so
  // an empty git log result is interpreted as `unknown` not `fresh`.
  'cadenz-context:doc-freshness git log',
  // cadenz-lead jq read — stderr is captured to a temp file and surfaced via
  // a fallback to NEEDS_CONTEXT (NOT silent default to DONE).
  'cadenz-lead:jq parse with stderr capture',
  // cadenz-status stat fallback — paired with empty-string check that forces
  // cache stale, never silently treats `now` as the mtime.
  'cadenz-status:stat fallback with empty-check',
  // cadenz-sprint workmux cleanup — `workmux close` may already have been
  // closed by a peer; the `|| true` chain makes this idempotent.
  'cadenz-sprint:workmux idempotent close',
  // cadenz-story step-01 / cadenz-dev step-01: branch detection — `git symbolic-ref`
  // fails on detached HEAD; we explicitly set CURRENT_BRANCH=DETACHED and HALT
  // before any state mutation.
  'cadenz-story:branch detection || DETACHED',
  'cadenz-dev:branch detection || DETACHED',
  // cadenz-story step-03 branch creation: `git checkout -b "$BRANCH" 2>/dev/null
  // || git checkout "$BRANCH"` — explicit fallback when the branch already
  // exists (user re-invoking after partial setup).
  'cadenz-story:idempotent branch checkout',
  // cadenz-review step-11 idempotent PR open — `gh pr view 2>/dev/null`
  // probes for an existing PR. On miss, the script EXPLICITLY falls
  // through to `gh pr create`; on hit, it edits the existing PR. The
  // commented-out glab variant uses the same idempotency pattern.
  // Surfaces noisy on real auth/network errors via the subsequent gh
  // call (no silent default to wrong branch).
  'cadenz-review:idempotent gh pr view probe',
  // cadenz-ship trap-protected git checkout — the trap fallback runs
  // `git checkout "$ORIGINAL_BRANCH" 2>/dev/null || true` precisely
  // because (a) we are inside a trap and re-raising would mask the
  // original cause of the EXIT/INT/TERM, and (b) the explicit
  // `git checkout` AFTER the runner is the primary path; the trap is
  // a safety net for the agent crash case. See workflow.md "Trap-protect
  // the checkout".
  'cadenz-ship:trap-protected checkout fallback',
]);

function findSwallows(content: any) {
  const lines = content.split('\n');
  const hits: any[] = [];
  lines.forEach((line: any, idx: any) => {
    if (line.includes('2>/dev/null')) {
      hits.push({ lineNo: idx + 1, line: line.trim() });
    }
  });
  return hits;
}

const SKILL_ENTRIES = resolveSkillFullContent(SKILLS_DIR);

describe('error-swallow discipline lint', () => {
  it.each(SKILL_ENTRIES.map((s) => [s.name, s]))('%s — every 2>/dev/null is on the allowlist', (_name, skill) => {
    const swallows = findSwallows(skill.content);
    if (swallows.length === 0) return;

    // Skill may have several legit swallows. Allowlist matches by skill-name prefix.
    const allowed = [...ALLOWED_SWALLOWS].some((entry) => entry.startsWith(`${skill.name}:`));
    if (!allowed) {
      throw new Error(
        `${skill.name} introduces a 2>/dev/null swallow not on the allowlist:\n` +
          swallows.map((s) => `  L${s.lineNo}: ${s.line}`).join('\n') +
          `\n\nEither pair the swallow with an explicit fallback that fails-noisy (mark 'unknown', surface NEEDS_CONTEXT, force cache stale, …) and add an entry to ALLOWED_SWALLOWS in tests/error-swallow-discipline.test.js, or remove the swallow.`,
      );
    }
  });

  it('cadenz-context gates doc-freshness behind shallow-repo check', () => {
    const skill = SKILL_ENTRIES.find((s) => s.name === 'cadenz-context');
    expect(skill).toBeDefined();
    expect(skill!.content).toMatch(/git rev-parse --is-shallow-repository/);
    expect(skill!.content).toMatch(/marking every doc as unknown/);
  });

  it('cadenz-lead surfaces jq failure as NEEDS_CONTEXT (never silent DONE)', () => {
    const skill = SKILL_ENTRIES.find((s) => s.name === 'cadenz-lead');
    expect(skill).toBeDefined();
    expect(skill!.content).toMatch(/agent_status=NEEDS_CONTEXT/);
    expect(skill!.content).toMatch(/never silently default to DONE/);
  });

  it('cadenz-status forces cache stale when stat unavailable', () => {
    const skill = SKILL_ENTRIES.find((s) => s.name === 'cadenz-status');
    expect(skill).toBeDefined();
    expect(skill!.content).toMatch(/forcing ticket-cache refresh/);
  });
});
