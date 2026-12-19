// adr-sharding (v6.0.0+) — verifies that the scaffolder ships an ADR template
// and an empty adr/ directory under the output dir, and that cadenz-arch's
// step-04 + step-05 reference the ADR sharding pattern in their bodies.
//
// Pattern inspired by Matt Pocock's docs/adr/ convention (see references/pocock-skills/
// skills/engineering/grill-with-docs/ADR-FORMAT.md).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTemplates } from '../src/templates/index.js';

const config = {
  cadenzDir: '.cadenz',
  outputDir: 'docs/cadenz',
  projectName: 'demo',
  authorName: 'tester',
  communicationLang: 'english',
  documentLang: 'english',
  ticketSystem: 'linear',
  gitProvider: 'github',
  cliVersion: 'test',
};

const all = getTemplates(config) as any[];
const universe = new Map(all.map((t) => [t.path, t.content]));

describe('ADR sharding (v6.0.0)', () => {
  it('scaffolds the ADR template at .cadenz/templates/adr.md', () => {
    const adrTemplate = universe.get('.cadenz/templates/adr.md');
    expect(adrTemplate, '.cadenz/templates/adr.md must be in the scaffold').toBeDefined();
    expect(adrTemplate).toMatch(/Short title of the decision/);
    expect(adrTemplate).toMatch(/^## Context/m);
    expect(adrTemplate).toMatch(/^## Decision/m);
    expect(adrTemplate).toMatch(/^## Why/m);
  });

  it('scaffolds the docs/cadenz/adr/ directory via .gitkeep', () => {
    expect(universe.has('docs/cadenz/adr/.gitkeep'), 'docs/cadenz/adr/.gitkeep must be in the scaffold').toBe(true);
  });

  const SKILLS_DIR = join(import.meta.dirname, '..', 'src', 'templates', 'skills');

  it('cadenz-arch step-04 references ADR sharding with the 3 Pocock criteria', () => {
    const path = join(SKILLS_DIR, 'cadenz-arch', 'steps', 'step-04-technology-decisions.md');
    const content = readFileSync(path, 'utf8');
    expect(content).toMatch(/ADR SHARDING/);
    expect(content).toMatch(/Hard to reverse/);
    expect(content).toMatch(/Surprising without context/);
    expect(content).toMatch(/Real trade-off/i);
    expect(content).toMatch(/\{\{OUTPUT_DIR\}\}\/adr\//);
    expect(content).toMatch(/\{\{CADENZ_DIR\}\}\/templates\/adr\.md/);
  });

  it('cadenz-arch step-05 instructs Council decisions to also write an ADR', () => {
    const path = join(SKILLS_DIR, 'cadenz-arch', 'steps', 'step-05-council-dispatch.md');
    const content = readFileSync(path, 'utf8');
    expect(content).toMatch(/ADR/);
    expect(content).toMatch(/\{\{OUTPUT_DIR\}\}\/adr\//);
  });

  it('cadenz-arch workflow.md mentions ADR sharding as a critical rule', () => {
    const path = join(SKILLS_DIR, 'cadenz-arch', 'workflow.md');
    const content = readFileSync(path, 'utf8');
    expect(content).toMatch(/ADR sharding/);
  });
});
