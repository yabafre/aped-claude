import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseToml, stringifyToml } from '../src/runtime/toml.js';
import { resolveCustomization } from '../src/runtime/custom-config.js';
import { appendStoryEvent, computeState, nextReadyStories } from '../src/runtime/state.js';
import { lintUiContent } from '../src/runtime/ui-lint.js';
import { lintSpecMarkdown } from '../src/runtime/spec-lint.js';
import { analyzeProgress } from '../src/runtime/progress.js';
import { mergeReviewFindings } from '../src/runtime/merge-findings.js';
import { renderSkill } from '../src/runtime/render-skill.js';
import { bisectPolluter } from '../src/runtime/find-polluter.js';
import { verifyCitations } from '../src/runtime/recon-citations.js';
import { collectGitEvidence } from '../src/runtime/git-evidence.js';
import { guardrail } from '../src/templates/guardrail.js';
import { buildSkillSymlinkEntries } from '../src/templates/symlinks.js';
import { computeOrphans } from '../src/core/index.js';

const PKG_ROOT = join(import.meta.dirname, '..');
const BIN = join(PKG_ROOT, 'dist', 'bin', 'cadenz.js');
const RT_BIN = join(PKG_ROOT, 'dist', 'runtime', 'cadenz-rt.mjs');

describe('Cadenz v7 Phase 1 — Strict TypeScript + Zod runtime engine', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cadenz-v7-p1-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('TOML parser & serializer round-trips scalars, arrays, tables, and [[array_of_tables]]', () => {
    const src = `
# Team rules
tone = "direct"
max_loops = 5
enabled = true

[[rules]]
match = "cadenz-*"
persistent_facts = ["Fact A", "Fact B"]

[[rules]]
match = "cadenz-review"
review_depth = "thorough"
`;
    const parsed = parseToml(src);
    expect(parsed.tone).toBe('direct');
    expect(parsed.max_loops).toBe(5);
    expect(parsed.enabled).toBe(true);
    expect(Array.isArray(parsed.rules)).toBe(true);
    expect((parsed.rules as Array<Record<string, unknown>>).length).toBe(2);

    const serialized = stringifyToml(parsed);
    expect(parseToml(serialized)).toEqual(parsed);
  });

  it('5-layer customization merges precedence cleanly, disables lenses via empty instruction, and rejects invalid keys', () => {
    const customDir = join(dir, '.cadenz', 'custom');
    mkdirSync(customDir, { recursive: true });

    // Layer 2: team cross-skill rules
    writeFileSync(
      join(customDir, 'rules.toml'),
      `
[[rules]]
match = "cadenz-*"
persistent_facts = ["Team fact"]
tone = "team-tone"
`,
      'utf-8',
    );

    // Layer 3: team per-skill override
    writeFileSync(
      join(customDir, 'cadenz-review.toml'),
      `
review_depth = "thorough"
persistent_facts = ["Review fact"]
[[lenses]]
id = "old-lens"
instruction = ""
[[lenses]]
id = "security"
instruction = "Check tenant isolation"
`,
      'utf-8',
    );

    // Layer 5: personal per-skill override
    writeFileSync(
      join(customDir, 'cadenz-review.user.toml'),
      `
tone = "personal-terse"
persistent_facts = ["Personal fact"]
`,
      'utf-8',
    );

    const res = resolveCustomization({
      projectRoot: dir,
      skillName: 'cadenz-review',
      defaults: {
        tone: 'default-tone',
        review_depth: 'standard',
        lenses: [{ id: 'old-lens', instruction: 'Remove me' }],
      },
    });

    expect(res.resolved.tone).toBe('personal-terse');
    expect(res.resolved.review_depth).toBe('thorough');
    expect(res.resolved.persistent_facts).toEqual(['Team fact', 'Review fact', 'Personal fact']);
    expect(res.resolved.lenses).toEqual([{ id: 'security', instruction: 'Check tenant isolation' }]);
    expect(res.layersLoaded.length).toBe(3);

    // Strict schema check catches misspelled override keys
    writeFileSync(join(customDir, 'cadenz-dev.toml'), 'unknown_typo_key = "boom"\n', 'utf-8');
    expect(() =>
      resolveCustomization({ projectRoot: dir, skillName: 'cadenz-dev', strict: true }),
    ).toThrow(/Invalid override/);
  });

  it('Beads-inspired conflict-free event state computes StateV5 and resolves DAG dependencies', () => {
    const eventsDir = join(dir, 'docs', 'cadenz', 'events');
    appendStoryEvent(eventsDir, {
      story: '1-1-auth',
      epic: 1,
      kind: 'created',
      status: 'pending',
    });
    appendStoryEvent(eventsDir, {
      story: '1-2-profile',
      epic: 1,
      kind: 'created',
      status: 'pending',
      depends_on: ['1-1-auth'],
    });

    let state = computeState(eventsDir);
    expect(nextReadyStories(state).map((s) => s.key)).toEqual(['1-1-auth']);

    appendStoryEvent(eventsDir, { story: '1-1-auth', kind: 'done', status: 'done' });
    state = computeState(eventsDir);
    expect(state.stories['1-1-auth']?.status).toBe('done');
    expect(nextReadyStories(state).map((s) => s.key)).toEqual(['1-2-profile']);
  });

  it('ui-lint detects AI slop & a11y defects and passes crafted UI code', () => {
    const slopTsx = `
export function Hero() {
  return (
    <div className="bg-gradient-to-r from-purple-500 to-blue-500 mt-[13px] transition-all">
      <span className="uppercase tracking-widest animate-pulse">New ✨</span>
      <h1 className="font-extrabold bg-clip-text text-transparent">Supercharge your workflow</h1>
      <img src="/hero.png" />
      <button className="outline-none">Go</button>
    </div>
  );
}
`;
    const slopIssues = lintUiContent('Hero.tsx', slopTsx);
    const rules = new Set(slopIssues.map((i) => i.rule));
    expect(rules.has('no-transition-all')).toBe(true);
    expect(rules.has('no-hue-gradient-surface')).toBe(true);
    expect(rules.has('no-off-grid-spacing')).toBe(true);
    expect(rules.has('no-slop-uppercase-label')).toBe(true);
    expect(rules.has('no-decorative-loop-motion')).toBe(true);
    expect(rules.has('no-ui-emoji')).toBe(true);
    expect(rules.has('no-heavy-heading-weight')).toBe(true);
    expect(rules.has('no-gradient-text')).toBe(true);
    expect(rules.has('no-hype-copy')).toBe(true);
    expect(rules.has('a11y-img-alt')).toBe(true);
    expect(rules.has('a11y-focus-ring')).toBe(true);

    const craftedTsx = `
export function MetricCard() {
  return (
    <section className="bg-zinc-950 p-6 border border-white/10 rounded-xl transition-colors">
      <h2 className="text-sm font-medium text-zinc-400">Monthly revenue</h2>
      <p className="text-2xl font-medium tabular-nums text-zinc-100">$48,210</p>
      <img src="/receipt.png" alt="Paid invoice receipt" />
      <button className="focus:outline-none focus-visible:ring-2 rounded-lg px-4 py-2">Export</button>
    </section>
  );
}
`;
    expect(lintUiContent('MetricCard.tsx', craftedTsx)).toEqual([]);
  });

  it('spec-lint flags placeholders, vague qualifiers, multi-shall, and ignores fenced code', () => {
    const md = [
      '# Spec',
      '- FR-1: When a user submits a form, the API shall validate input and shall persist the record seamlessly.',
      '- FR-2: TODO define retention window.',
      '```md',
      '- FR-99: TODO inside code fence should be ignored seamlessly.',
      '```',
      '- FR-3: When a token expires, the auth service shall return HTTP 401 within 200ms.',
    ].join('\n');

    const report = lintSpecMarkdown('spec.md', md);
    expect(report.ok).toBe(false);
    const rules = report.issues.map((i) => i.rule);
    expect(rules).toContain('ears-multiple-shall');
    expect(rules).toContain('ste-vague-qualifier');
    expect(rules).toContain('spec-no-placeholder');
    // Line 5 (inside fence) and line 7 (clean FR-3) must not fail
    expect(report.issues.some((i) => i.line === 5 || i.line === 7)).toBe(false);
  });

  it('progress gate keeps next_phase="draft" until zero <!-- open --> markers remain', () => {
    const drafting = `## Goal\nShip v7.\n## Scope\n<!-- open -->\n## Risks\n<!-- settled out: covered in ADR-1 -->\n`;
    const r1 = analyzeProgress('prd.md', drafting);
    expect(r1.open).toBe(1);
    expect(r1.settled).toBe(1);
    expect(r1.next_phase).toBe('draft');
    expect(r1.load).toBeUndefined();

    const ready = drafting.replace('<!-- open -->', 'Scoped to CLI + runtime.');
    const r2 = analyzeProgress('prd.md', ready);
    expect(r2.open).toBe(0);
    expect(r2.next_phase).toBe('finalize');
    expect(r2.load).toBe('references/finalize.md');
  });

  it('mergeReviewFindings deduplicates by shared root_cause and preserves multi-lens provenance', () => {
    const report = mergeReviewFindings([
      {
        auditor: 'blind-hunter',
        severity: 'MEDIUM',
        file: 'src/auth.ts',
        line: 42,
        root_cause: 'missing-null-check-session',
        issue: 'Session can be null',
      },
      {
        auditor: 'edge-case-hunter',
        severity: 'CRITICAL',
        file: 'src/auth.ts',
        line: 44,
        root_cause: 'missing-null-check-session',
        issue: 'Null dereference when cookie expired',
        suggested_fix: 'Guard session before reading userId',
      },
    ]);

    expect(report.rawCount).toBe(2);
    expect(report.mergedCount).toBe(1);
    expect(report.findings[0]?.severity).toBe('CRITICAL');
    expect(report.findings[0]?.provenance).toEqual(['blind-hunter', 'edge-case-hunter']);
    expect(report.findings[0]?.suggested_fix).toBe('Guard session before reading userId');
  });

  it('renderSkill eliminates dead branches, injects custom layers, and writes content-addressed snapshot', () => {
    mkdirSync(join(dir, '.cadenz', 'custom'), { recursive: true });
    writeFileSync(
      join(dir, '.cadenz', 'custom', 'rules.toml'),
      '[[rules]]\nmatch = "cadenz-*"\npersistent_facts = ["Always run vitest"]\n',
      'utf-8',
    );

    const tpl = [
      '# Build ({{route}})',
      '{{#if route == "oneshot"}}ONESHOT_BODY{{else}}FULL_BODY{{/if}}',
    ].join('\n');

    const res = renderSkill({
      projectRoot: dir,
      skillName: 'cadenz-build',
      templateContent: tpl,
      vars: { route: 'oneshot' },
      writeSnapshot: true,
    });

    expect(res.rendered).toContain('ONESHOT_BODY');
    expect(res.rendered).not.toContain('FULL_BODY');
    expect(res.rendered).toContain('Always run vitest');
    expect(res.snapshotPath && existsSync(res.snapshotPath)).toBe(true);
  });

  it('bisectPolluter isolates a single polluting test in O(log n) steps', () => {
    const candidates = ['a.test.ts', 'b.test.ts', 'bad.test.ts', 'd.test.ts', 'e.test.ts'];
    const result = bisectPolluter('target.test.ts', candidates, (files) => !files.includes('bad.test.ts'));
    expect(result.polluter).toBe('bad.test.ts');
    expect(result.steps).toBeLessThanOrEqual(6);
  });

  it('recon-citations verifies git-anchored citations and detects staleness; git-evidence measures churn', () => {
    spawnSync('git', ['init', '-b', 'main'], { cwd: dir });
    spawnSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
    spawnSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
    writeFileSync(join(dir, 'app.ts'), 'export function greet() {\n  return "hi";\n}\n', 'utf-8');
    spawnSync('git', ['add', '.'], { cwd: dir });
    spawnSync('git', ['commit', '-m', 'init'], { cwd: dir });
    const sha1 = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: dir, encoding: 'utf-8' }).stdout.trim();

    const fresh = verifyCitations(dir, `See \`app.ts:1 (greet) @ ${sha1}\``);
    expect(fresh.ok).toBe(true);
    expect(fresh.stale).toBe(0);

    // Mutate app.ts in a second commit -> citation becomes stale!
    writeFileSync(join(dir, 'app.ts'), 'export function greet() {\n  return "hello";\n}\n', 'utf-8');
    spawnSync('git', ['add', '.'], { cwd: dir });
    spawnSync('git', ['commit', '-m', 'update greet'], { cwd: dir });

    const afterEdit = verifyCitations(dir, `See \`app.ts:1 (greet) @ ${sha1}\``);
    expect(afterEdit.ok).toBe(true);
    expect(afterEdit.stale).toBe(1);

    const ev = collectGitEvidence(dir, `${sha1}..HEAD`);
    expect(ev.commitCount).toBe(1);
    expect(ev.files[0]?.path).toBe('app.ts');
  });

  it('Security-First guardrail ships safe-bash by default without blanket Bash(bash:*), copySkills emits copy-dir, and custom/ is protected', () => {
    const gTemplates = guardrail({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
    const safeBashFile = gTemplates.find((t) => t.path === '.cadenz/hooks/safe-bash.js');
    expect(safeBashFile).toBeDefined();
    const settings = JSON.parse(gTemplates.find((t) => t.path === '.claude/settings.local.json')!.content);
    expect(settings.permissions.allow).not.toContain('Bash(bash:*)');
    expect(settings.permissions.allow).not.toContain('Bash(node:*)');
    expect(JSON.stringify(settings.hooks.PreToolUse)).toContain('safe-bash.js');

    const copyEntries = buildSkillSymlinkEntries({
      cadenzDir: '.cadenz',
      copySkills: true,
      skillSymlinks: ['.claude/skills'],
    });
    expect(copyEntries.length).toBeGreaterThan(0);
    expect(copyEntries[0]?.type).toBe('copy-dir');

    const orphans = computeOrphans({
      cadenzDir: '.cadenz',
      templatedPaths: new Set(),
      filesOnDisk: ['.cadenz/custom/rules.toml', '.cadenz/custom/cadenz-dev.user.toml', '.cadenz/render/cadenz-build/abc/SKILL.rendered.md'],
    });
    expect(orphans).toEqual([]);

    // Bundled cadenz-rt.mjs CLI works standalone
    const rtHelp = spawnSync(process.execPath, [RT_BIN, '--help'], { encoding: 'utf-8' });
    expect(rtHelp.status).toBe(0);
    expect(JSON.parse(rtHelp.stdout).commands).toContain('ui-lint');

    // New CLI subcommands dry-run cleanly
    const designDry = spawnSync(process.execPath, [BIN, 'add-design-skills', '--skills=unslop,ui-taste'], {
      cwd: dir,
      encoding: 'utf-8',
    });
    expect(designDry.status).toBe(0);
    expect(designDry.stdout).toContain('heydamir/unslop');
    expect(designDry.stdout).toContain('uizze/ui-taste');
  });
});
