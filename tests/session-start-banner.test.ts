// session-start.sh runtime contract — emits BOTH:
//   - hookSpecificOutput.additionalContext (SKILL-INDEX.md content, agent-side)
//   - systemMessage (user-visible banner: "✓ Cadenz v<X.Y.Z> ready · N skills…")
//
// Pre-4.12.1 the hook only emitted additionalContext; users couldn't tell
// whether the hook fired. The banner closes that visibility gap. CC docs:
// https://code.claude.com/docs/en/hooks — `systemMessage` field is shown
// to the user; SessionStart `additionalContext` is added to Claude's
// context.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { sessionStartTemplates } from '../src/templates/optional-features.js';

const CADENZ_DIR = '.cadenz';
const OUTPUT_DIR = 'cadenz-output';

function setupSandbox() {
  const root = mkdtempSync(join(tmpdir(), 'cadenz-session-banner-'));
  mkdirSync(join(root, CADENZ_DIR, 'hooks'), { recursive: true });
  mkdirSync(join(root, CADENZ_DIR, 'skills'), { recursive: true });
  return root;
}

function installHook(root: any) {
  const tpls = sessionStartTemplates({ cadenzDir: CADENZ_DIR, outputDir: OUTPUT_DIR });
  const hookTpl = tpls.find((t) => t.path.endsWith('session-start.sh'));
  const dest = join(root, hookTpl!.path);
  writeFileSync(dest, hookTpl!.content);
  chmodSync(dest, 0o755);
  return dest;
}

function writeIndex(root: any, skills: any) {
  const path = join(root, CADENZ_DIR, 'skills', 'SKILL-INDEX.md');
  const body = [
    '# Cadenz Skill Index',
    '',
    '<!-- AUTO-GENERATED -->',
    '',
    ...skills.map((s: any) => `- ${s} — Sample description for ${s}.`),
    '',
  ].join('\n');
  writeFileSync(path, body);
  return path;
}

function writeConfig(root: any, fields: any) {
  const path = join(root, CADENZ_DIR, 'config.yaml');
  const lines = Object.entries(fields).map(([k, v]) => `${k}: ${v}`);
  writeFileSync(path, lines.join('\n') + '\n');
  return path;
}

function runHook(root: any) {
  const hook = join(root, CADENZ_DIR, 'hooks', 'session-start.sh');
  const r = spawnSync('bash', [hook], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });
  return { code: r.status ?? -1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

let sandbox: any;
beforeEach(() => { sandbox = setupSandbox(); });
afterEach(() => { rmSync(sandbox, { recursive: true, force: true }); });

describe('session-start.sh banner (4.12.1)', () => {
  it('exits silently when SKILL-INDEX.md is missing (pre-scaffold safety)', () => {
    installHook(sandbox);
    const r = runHook(sandbox);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('');
  });

  it('emits both systemMessage and additionalContext when index is present', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd', 'cadenz-dev', 'cadenz-review']);
    writeConfig(sandbox, {
      cadenz_version: '"4.12.1"',
      ticket_system: 'linear',
      git_provider: 'github',
    });
    const r = runHook(sandbox);
    expect(r.code).toBe(0);
    expect(r.stdout).not.toBe('');
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toBeDefined();
    expect(payload.hookSpecificOutput).toBeDefined();
    expect(payload.hookSpecificOutput.hookEventName).toBe('SessionStart');
    expect(payload.hookSpecificOutput.additionalContext).toMatch(/# Cadenz Skill Index/);
  });

  it('banner includes Cadenz version when cadenz_version is set in config.yaml', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd', 'cadenz-dev']);
    writeConfig(sandbox, { cadenz_version: '4.12.1', ticket_system: 'none', git_provider: 'github' });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toMatch(/✓ Cadenz v4\.12\.1 ready/);
  });

  it('banner counts skills correctly from SKILL-INDEX.md', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd', 'cadenz-dev', 'cadenz-review', 'cadenz-arch', 'cadenz-epics']);
    writeConfig(sandbox, { cadenz_version: '4.12.1', ticket_system: 'linear', git_provider: 'github' });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toMatch(/5 skills indexed/);
  });

  it('banner includes ticket_system + git_provider', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd']);
    writeConfig(sandbox, { cadenz_version: '4.12.1', ticket_system: 'linear', git_provider: 'gitlab' });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toMatch(/tickets: linear/);
    expect(payload.systemMessage).toMatch(/git: gitlab/);
  });

  it('banner gracefully degrades when config.yaml is missing', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd', 'cadenz-dev']);
    // No config.yaml.
    const r = runHook(sandbox);
    expect(r.code).toBe(0);
    const payload = JSON.parse(r.stdout);
    // Banner still emitted; just no version / providers segment.
    expect(payload.systemMessage).toMatch(/✓ Cadenz ready · 2 skills indexed/);
    // No version slot.
    expect(payload.systemMessage).not.toMatch(/v\d/);
  });

  it('banner gracefully degrades when ticket_system / git_provider are absent', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd']);
    writeConfig(sandbox, { cadenz_version: '4.12.1' }); // no ticket/git keys
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toMatch(/✓ Cadenz v4\.12\.1 ready · 1 skills indexed/);
    // No tickets / git segments when keys are missing.
    expect(payload.systemMessage).not.toMatch(/tickets:/);
    expect(payload.systemMessage).not.toMatch(/git:/);
  });

  it('JSON is well-formed (no trailing comma, escaped properly)', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd']);
    writeConfig(sandbox, {
      cadenz_version: '4.12.1',
      ticket_system: 'linear',
      git_provider: 'github',
    });
    const r = runHook(sandbox);
    expect(r.code).toBe(0);
    expect(() => JSON.parse(r.stdout)).not.toThrow();
  });

  it('banner shows 0 skills when SKILL-INDEX.md has no cadenz-* entries (grep -c discipline)', () => {
    installHook(sandbox);
    const indexPath = join(sandbox, CADENZ_DIR, 'skills', 'SKILL-INDEX.md');
    writeFileSync(indexPath, '# Cadenz Skill Index\n\n<!-- AUTO-GENERATED -->\n\n');
    writeConfig(sandbox, { cadenz_version: '4.13.1', ticket_system: 'none', git_provider: 'github' });
    const r = runHook(sandbox);
    expect(r.code).toBe(0);
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toMatch(/0 skills indexed/);
  });

  it('escapes special characters (quotes, backslashes, newlines) in banner', () => {
    installHook(sandbox);
    // Inject an awkward provider name to test escaping. The yaml_get
    // helper strips quotes — single double-quote around a value is
    // tolerated; we test the post-strip raw value passes through escape.
    writeIndex(sandbox, ['cadenz-prd']);
    // Use a value with backslashes / quotes — config.yaml allows quoted
    // strings. The hook should escape these in the JSON output.
    writeConfig(sandbox, {
      cadenz_version: '4.12.1',
      ticket_system: '"value with \\"escaped\\" quotes"',
      git_provider: 'github',
    });
    const r = runHook(sandbox);
    expect(r.code).toBe(0);
    // Crucial: the JSON must still parse.
    expect(() => JSON.parse(r.stdout)).not.toThrow();
  });
});

// communication_language directive (6.13.1) — the hook surfaces the configured
// language as an explicit context directive so the model speaks it even for
// terse progress narration, independent of whether the CLAUDE.md Cadenz block is
// present. Skipped when the language is unset or English (the default).
describe('session-start.sh communication language directive (6.13.1)', () => {
  it('injects the language directive into additionalContext when language is non-English', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd', 'cadenz-dev']);
    writeConfig(sandbox, {
      cadenz_version: '6.13.1',
      ticket_system: 'linear',
      git_provider: 'github',
      communication_language: 'French',
    });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    const ctx = payload.hookSpecificOutput.additionalContext;
    expect(ctx).toMatch(/communication language/i);
    expect(ctx).toMatch(/Speak French in every message/);
    // The directive must come before the skill index so it reads first.
    expect(ctx.indexOf('Speak French')).toBeLessThan(ctx.indexOf('# Cadenz Skill Index'));
  });

  it('shows the language in the banner when set to a non-English language', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd']);
    writeConfig(sandbox, { cadenz_version: '6.13.1', communication_language: 'French' });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.systemMessage).toMatch(/· lang: French/);
  });

  it('omits the directive and lang segment when language is English (the default)', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd']);
    writeConfig(sandbox, { cadenz_version: '6.13.1', communication_language: 'english' });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.hookSpecificOutput.additionalContext).not.toMatch(/communication language/i);
    expect(payload.systemMessage).not.toMatch(/lang:/);
  });

  it('omits the directive when communication_language is absent', () => {
    installHook(sandbox);
    writeIndex(sandbox, ['cadenz-prd']);
    writeConfig(sandbox, { cadenz_version: '6.13.1', ticket_system: 'none' });
    const r = runHook(sandbox);
    const payload = JSON.parse(r.stdout);
    expect(payload.hookSpecificOutput.additionalContext).not.toMatch(/communication language/i);
    expect(payload.systemMessage).not.toMatch(/lang:/);
  });
});
