// `.cadenz/.last-test-exit` discipline lint.
//
// 4.9.0 standardises on `.cadenz/.last-test-exit` as the canonical evidence
// file. This lint locks the standardisation: every skill claiming "tests
// pass" must reference the canonical path.
//
// 6.0.0: skills moved from flat cadenz-X.md to cadenz-X/{SKILL.md, workflow.md, steps/...}.
// readSkillContent returns the concatenated body of the entire skill.
import { describe, it, expect } from 'vitest';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSkillContent } from './_helpers/resolve-skills.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = join(__dirname, '..', 'src', 'templates', 'skills');

const SKILL_TEST_CHECKS = [
  { skill: 'cadenz-status', rationale: 'Step 7 ticket cache + test status display' },
  { skill: 'cadenz-qa', rationale: 'Test Coverage Report — verify tests pass' },
  { skill: 'cadenz-quick', rationale: 'Self-Review checkbox — Tests pass' },
  { skill: 'cadenz-retro', rationale: 'Phase 6 Readiness Assessment — testing column' },
  { skill: 'cadenz-debug', rationale: 'Discovery — failing artefacts (already canonical pre-4.9.0)' },
];

describe('.cadenz/.last-test-exit discipline (4.9.0 standardisation)', () => {
  it.each(SKILL_TEST_CHECKS.map((c) => [c.skill, c]))(
    '%s — references the canonical .cadenz/.last-test-exit path',
    (_name, check) => {
      const content = readSkillContent(SKILLS_DIR, check.skill);
      expect(content).toMatch(/\.cadenz\/\.last-test-exit/);
    },
  );

  it('cadenz-status drops the legacy "last test log is fresh" prose', () => {
    const content = readSkillContent(SKILLS_DIR, 'cadenz-status');
    expect(content).toMatch(/canonical path; written by/);
  });

  it('cadenz-qa says "do NOT report QA complete based on stdout"', () => {
    const content = readSkillContent(SKILLS_DIR, 'cadenz-qa');
    expect(content).toMatch(/Do NOT report.*QA complete/);
  });

  it('cadenz-quick gate references .cadenz/.last-test-exit returned 0', () => {
    const content = readSkillContent(SKILLS_DIR, 'cadenz-quick');
    expect(content).toMatch(/cat \.cadenz\/\.last-test-exit.*returned `0`/);
  });
});
