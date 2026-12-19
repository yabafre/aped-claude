// NL routing rubric (4.14.0) — deterministic verification that each expected
// trigger phrase has at least one skill with that substring in its description.
// No model invocation — pure frontmatter shape check.
//
// 6.0.0: skills moved from flat cadenz-X.md to cadenz-X/SKILL.md.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { resolveSkillEntries } from './_helpers/resolve-skills.js';

const SKILLS_DIR = join(import.meta.dirname, '..', 'src', 'templates', 'skills');

function getSkillDescriptions() {
  return resolveSkillEntries(SKILLS_DIR).map(({ name, content }) => {
    const descMatch = content.match(/^description:\s*(.+)$/m);
    return { name, description: descMatch ? descMatch[1]!.toLowerCase() : '' };
  });
}

const SKILLS = getSkillDescriptions();

const ROUTING_RUBRIC = [
  { phrase: 'diff', expectedSkill: 'cadenz-checkpoint' },
  { phrase: 'checkpoint', expectedSkill: 'cadenz-checkpoint' },
  { phrase: 'tdd', expectedSkill: 'cadenz-dev' },
  { phrase: 'unit test', expectedSkill: 'cadenz-dev' },
  { phrase: 'umbrella', expectedSkill: 'cadenz-ship' },
  { phrase: 'sprint', expectedSkill: 'cadenz-ship' },
  { phrase: 'pr comment', expectedSkill: 'cadenz-receive-review' },
  { phrase: 'review comment', expectedSkill: 'cadenz-receive-review' },
  { phrase: 'grill', expectedSkill: 'cadenz-grill' },
  { phrase: 'align', expectedSkill: 'cadenz-grill' },
  { phrase: 'ticket', expectedSkill: 'cadenz-from-ticket' },
  { phrase: 'linear', expectedSkill: 'cadenz-from-ticket' },
  { phrase: 'zoom out', expectedSkill: 'cadenz-zoom-out' },
  { phrase: 'right problem', expectedSkill: 'cadenz-zoom-out' },
  { phrase: 'debug', expectedSkill: 'cadenz-debug' },
  { phrase: 'prd', expectedSkill: 'cadenz-prd' },
  { phrase: 'generate prd', expectedSkill: 'cadenz-prd' },
  { phrase: 'architecture', expectedSkill: 'cadenz-arch' },
  { phrase: 'epic', expectedSkill: 'cadenz-epics' },
  { phrase: 'story', expectedSkill: 'cadenz-story' },
  { phrase: 'brainstorm', expectedSkill: 'cadenz-brainstorm' },
  { phrase: 'status', expectedSkill: 'cadenz-status' },
  { phrase: 'review', expectedSkill: 'cadenz-review' },
  { phrase: 'triage', expectedSkill: 'cadenz-triage' },
  { phrase: 'draft requirements', expectedSkill: 'cadenz-prd' },
  { phrase: 'system design', expectedSkill: 'cadenz-arch' },
  { phrase: 'small change', expectedSkill: 'cadenz-quick' },
];

// 6.5.0 (B13): anti-triggers. Assert that a phrase does NOT appear in the
// description of a skill it should never route to. Catches over-matching
// caused by weak skill descriptions. Add a new entry whenever a routing
// regression is reported.
const ANTI_TRIGGERS = [
  // PR/review-comment intake belongs to cadenz-receive-review, never cadenz-review.
  { phrase: 'pr comment', forbiddenSkill: 'cadenz-review' },
  { phrase: 'review comment', forbiddenSkill: 'cadenz-review' },
  // "Story-level review" is cadenz-review's job; "draft story" stays on cadenz-story.
  { phrase: 'review report', forbiddenSkill: 'cadenz-story' },
  // Architecture audit / triage are NOT story drafting.
  { phrase: 'audit', forbiddenSkill: 'cadenz-story' },
  // "from-ticket" is the external intake bridge, not the planning prd skill.
  { phrase: 'external ticket', forbiddenSkill: 'cadenz-prd' },
];

describe('NL routing rubric (4.14.0)', () => {
  it('every expected skill exists', () => {
    const expectedSkills = [...new Set(ROUTING_RUBRIC.map((r) => r.expectedSkill))];
    const existingNames = SKILLS.map((s) => s.name);
    for (const skill of expectedSkills) {
      expect(existingNames).toContain(skill);
    }
  });

  for (const { phrase, expectedSkill } of ROUTING_RUBRIC) {
    it(`"${phrase}" routes to ${expectedSkill}`, () => {
      const target = SKILLS.find((s) => s.name === expectedSkill);
      expect(target, `${expectedSkill} not found`).toBeDefined();
      expect(
        target!.description.includes(phrase.toLowerCase()),
        `${expectedSkill} description does not contain "${phrase}". Description: "${target!.description}"`,
      ).toBe(true);
    });
  }

  // 6.5.0 (B13): anti-triggers — forbidden phrase × skill combos.
  for (const { phrase, forbiddenSkill } of ANTI_TRIGGERS) {
    it(`"${phrase}" does NOT route to ${forbiddenSkill}`, () => {
      const target = SKILLS.find((s) => s.name === forbiddenSkill);
      expect(target, `${forbiddenSkill} not found`).toBeDefined();
      expect(
        target!.description.includes(phrase.toLowerCase()),
        `${forbiddenSkill} description SHOULD NOT contain "${phrase}" (anti-trigger). Description: "${target!.description}"`,
      ).toBe(false);
    });
  }
});
