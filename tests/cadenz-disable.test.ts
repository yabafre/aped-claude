import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { disableCadenz, enableCadenz, statusCadenz } from '../src/core/disable.js';
import { scripts } from '../src/templates/scripts.js';

// 6.2.0 contract — `cadenz disable / enable / status` must be
// reversible, idempotent, and produce a snapshot that distinguishes
// originally-unflagged from originally-flagged skills.

let dir: any;

const SKILLS_FLAGGED = [
  'cadenz-arch',
  'cadenz-arch-audit',
  'cadenz-course',
  'cadenz-dev',
];
const SKILLS_UNFLAGGED = [
  'cadenz-analyze',
  'cadenz-brainstorm',
  'cadenz-checkpoint',
  'cadenz-claude',
  'cadenz-context',
];

const config = { cadenzDir: '.cadenz' };

function frontmatter({ disabled }: { disabled?: boolean }) {
  return [
    '---',
    'name: skill',
    "description: 'use when'",
    disabled ? 'disable-model-invocation: true' : null,
    'license: MIT',
    '---',
    '',
    'body content here',
    '',
  ]
    .filter((l) => l !== null)
    .join('\n');
}

function scaffoldSkills() {
  for (const name of SKILLS_FLAGGED) {
    mkdirSync(join(dir, '.cadenz', name), { recursive: true });
    writeFileSync(
      join(dir, '.cadenz', name, 'SKILL.md'),
      frontmatter({ disabled: true }),
      'utf-8',
    );
  }
  for (const name of SKILLS_UNFLAGGED) {
    mkdirSync(join(dir, '.cadenz', name), { recursive: true });
    writeFileSync(
      join(dir, '.cadenz', name, 'SKILL.md'),
      frontmatter({ disabled: false }),
      'utf-8',
    );
  }
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cadenz-disable-'));
  scaffoldSkills();
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('disableCadenz', () => {
  it('flags every previously-unflagged skill and snapshots their names', () => {
    const result = disableCadenz(config, dir);

    expect(result.action).toBe('disabled');
    expect(result.newlySuppressed).toBe(SKILLS_UNFLAGGED.length);
    expect(result.originallyFlagged).toBe(SKILLS_FLAGGED.length);
    expect(result.total).toBe(SKILLS_FLAGGED.length + SKILLS_UNFLAGGED.length);

    for (const name of SKILLS_UNFLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c, `${name} must be flagged`).toMatch(/^disable-model-invocation: true$/m);
    }

    expect(existsSync(join(dir, '.cadenz', '.DISABLED'))).toBe(true);
    const snapshot = JSON.parse(
      readFileSync(join(dir, '.cadenz', '.disable-snapshot.json'), 'utf-8'),
    );
    expect(snapshot.version).toBe(1);
    expect(typeof snapshot.disabled_at).toBe('string');
    expect(snapshot.originally_unflagged.sort()).toEqual([...SKILLS_UNFLAGGED].sort());
  });

  it('is idempotent — re-running while disabled returns noop', () => {
    disableCadenz(config, dir);
    const second = disableCadenz(config, dir);
    expect(second.action).toBe('noop');
    expect(second.already).toBe(true);
  });

  it('does not flip originally-flagged skills (preserves their flag)', () => {
    disableCadenz(config, dir);
    for (const name of SKILLS_FLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      const matches = c.match(/^disable-model-invocation: true$/gm) || [];
      expect(matches.length, `${name} must keep exactly one flag line`).toBe(1);
    }
  });
});

describe('enableCadenz', () => {
  it('removes the flag from originally-unflagged skills only', () => {
    disableCadenz(config, dir);
    const result = enableCadenz(config, dir);

    expect(result.action).toBe('enabled');
    expect(result.restored).toBe(SKILLS_UNFLAGGED.length);
    expect(result.kept).toBe(SKILLS_FLAGGED.length);

    for (const name of SKILLS_UNFLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c, `${name} must NOT be flagged`).not.toMatch(/^disable-model-invocation: true$/m);
    }
    for (const name of SKILLS_FLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c, `${name} must STILL be flagged`).toMatch(/^disable-model-invocation: true$/m);
    }

    expect(existsSync(join(dir, '.cadenz', '.DISABLED'))).toBe(false);
    expect(existsSync(join(dir, '.cadenz', '.disable-snapshot.json'))).toBe(false);
  });

  it('is idempotent — re-running while already enabled returns noop', () => {
    const result = enableCadenz(config, dir);
    expect(result.action).toBe('noop');
    expect(result.already).toBe(true);
  });

  it('best-effort restore when snapshot is missing but marker remains', () => {
    disableCadenz(config, dir);
    rmSync(join(dir, '.cadenz', '.disable-snapshot.json'), { force: true });
    const result = enableCadenz(config, dir);
    expect(result.bestEffort).toBe(true);
    // Without the snapshot we strip the flag from ALL — including the originals.
    expect(result.restored).toBe(SKILLS_FLAGGED.length + SKILLS_UNFLAGGED.length);
  });
});

describe('statusCadenz', () => {
  it('reports enabled on a fresh install', () => {
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('enabled');
    expect(s.total).toBe(SKILLS_FLAGGED.length + SKILLS_UNFLAGGED.length);
  });

  it('reports disabled with totals after a disable call', () => {
    disableCadenz(config, dir);
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('disabled');
    expect(s.newlySuppressed).toBe(SKILLS_UNFLAGGED.length);
    expect(s.originallyFlagged).toBe(SKILLS_FLAGGED.length);
    expect(typeof s.lastToggle).toBe('string');
  });

  it('reports disabled-stale when marker exists but snapshot is missing', () => {
    disableCadenz(config, dir);
    rmSync(join(dir, '.cadenz', '.disable-snapshot.json'), { force: true });
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('disabled-stale');
  });

  it('reports enabled again after enable', () => {
    disableCadenz(config, dir);
    enableCadenz(config, dir);
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('enabled');
  });
});

// 6.3.2 — local mode: marker-only disable for per-developer suppression
// without committing frontmatter flips. The activation guard
// (check-enabled.sh) HALTs on the marker regardless of mode, so the
// runtime UX is identical; only the file footprint differs.
describe('disableCadenz — local mode (6.3.2)', () => {
  // Stub a git repo so .gitignore handling fires.
  beforeEach(() => {
    mkdirSync(join(dir, '.git'), { recursive: true });
  });

  it('writes marker with mode: local and skips frontmatter + snapshot', () => {
    const result = disableCadenz(config, dir, { local: true });

    expect(result.action).toBe('disabled');
    expect(result.mode).toBe('local');

    // Marker present, snapshot absent.
    expect(existsSync(join(dir, '.cadenz', '.DISABLED'))).toBe(true);
    expect(existsSync(join(dir, '.cadenz', '.disable-snapshot.json'))).toBe(false);

    // Marker carries mode: local.
    const markerContent = readFileSync(join(dir, '.cadenz', '.DISABLED'), 'utf-8');
    expect(markerContent).toMatch(/^mode:\s*local$/m);
    expect(markerContent).toMatch(/^disabled_at:\s*\d{4}-\d{2}-\d{2}T/m);

    // Frontmatters untouched — originals stay flagged, unflagged stay clean.
    for (const name of SKILLS_UNFLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c, `${name} unflagged should remain unflagged`).not.toMatch(/^disable-model-invocation: true$/m);
    }
    for (const name of SKILLS_FLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c, `${name} originally flagged stays flagged`).toMatch(/^disable-model-invocation: true$/m);
    }
  });

  it('auto-appends .cadenz/.DISABLED to .gitignore (creates if absent)', () => {
    disableCadenz(config, dir, { local: true });
    const gitignorePath = join(dir, '.gitignore');
    expect(existsSync(gitignorePath)).toBe(true);
    const ignore = readFileSync(gitignorePath, 'utf-8');
    expect(ignore).toMatch(/^\.cadenz\/\.DISABLED$/m);
  });

  it('appends to existing .gitignore without duplicating', () => {
    writeFileSync(join(dir, '.gitignore'), 'node_modules\n', 'utf-8');
    disableCadenz(config, dir, { local: true });
    let ignore = readFileSync(join(dir, '.gitignore'), 'utf-8');
    expect((ignore.match(/^\.cadenz\/\.DISABLED$/gm) || []).length).toBe(1);

    // Re-running disable while already local-disabled is a noop —
    // gitignore must NOT grow further.
    disableCadenz(config, dir, { local: true });
    ignore = readFileSync(join(dir, '.gitignore'), 'utf-8');
    expect((ignore.match(/^\.cadenz\/\.DISABLED$/gm) || []).length).toBe(1);
  });

  it('skips .gitignore in non-git directories (no .git/)', () => {
    rmSync(join(dir, '.git'), { recursive: true, force: true });
    const result = disableCadenz(config, dir, { local: true });
    expect(result.gitignore!.skipped).toBe('no-git');
    expect(existsSync(join(dir, '.gitignore'))).toBe(false);
  });

  it('refuses --local when full-disabled is already in effect (mode-conflict)', () => {
    disableCadenz(config, dir);
    const result = disableCadenz(config, dir, { local: true });
    expect(result.action).toBe('mode-conflict');
    expect(result.currentMode).toBe('full');
    expect(result.requestedMode).toBe('local');
  });

  it('refuses default disable when local-disabled is already in effect (mode-conflict)', () => {
    disableCadenz(config, dir, { local: true });
    const result = disableCadenz(config, dir);
    expect(result.action).toBe('mode-conflict');
    expect(result.currentMode).toBe('local');
    expect(result.requestedMode).toBe('full');
  });

  it('is idempotent — re-running --local while already local returns noop', () => {
    disableCadenz(config, dir, { local: true });
    const second = disableCadenz(config, dir, { local: true });
    expect(second.action).toBe('noop');
    expect(second.mode).toBe('local');
  });
});

describe('enableCadenz — local mode (6.3.2)', () => {
  beforeEach(() => {
    mkdirSync(join(dir, '.git'), { recursive: true });
  });

  it('removes the marker without touching frontmatters', () => {
    disableCadenz(config, dir, { local: true });
    const result = enableCadenz(config, dir);

    expect(result.action).toBe('enabled');
    expect(result.mode).toBe('local');
    expect(result.restored).toBe(0);
    expect(existsSync(join(dir, '.cadenz', '.DISABLED'))).toBe(false);

    // Frontmatters never changed by local-disable, still in original shape.
    for (const name of SKILLS_FLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c).toMatch(/^disable-model-invocation: true$/m);
    }
    for (const name of SKILLS_UNFLAGGED) {
      const c = readFileSync(join(dir, '.cadenz', name, 'SKILL.md'), 'utf-8');
      expect(c).not.toMatch(/^disable-model-invocation: true$/m);
    }
  });

  it('keeps the .gitignore line after enable (future-proof guard)', () => {
    disableCadenz(config, dir, { local: true });
    enableCadenz(config, dir);
    const ignore = readFileSync(join(dir, '.gitignore'), 'utf-8');
    expect(ignore).toMatch(/^\.cadenz\/\.DISABLED$/m);
  });
});

describe('statusCadenz — local mode (6.3.2)', () => {
  beforeEach(() => {
    mkdirSync(join(dir, '.git'), { recursive: true });
  });

  it('reports disabled-local after a local disable', () => {
    disableCadenz(config, dir, { local: true });
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('disabled-local');
    expect(typeof s.lastToggle).toBe('string');
    expect(s.total).toBe(SKILLS_FLAGGED.length + SKILLS_UNFLAGGED.length);
  });

  it('reports enabled after a local-disable + enable round-trip', () => {
    disableCadenz(config, dir, { local: true });
    enableCadenz(config, dir);
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('enabled');
  });

  it('still differentiates legacy disabled-stale from disabled-local', () => {
    // Legacy marker — single ISO line, no `mode:` key, no snapshot.
    writeFileSync(join(dir, '.cadenz', '.DISABLED'), '2026-04-01T10:00:00Z\n', 'utf-8');
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('disabled-stale');
    expect(s.lastToggle).toBe('2026-04-01T10:00:00Z');
  });
});

// 6.3.3 — local mode also writes a gitignored `.cadenz/config.local.yaml`
// override so `cadenz.enabled: false` is visible to anyone (or any script)
// reading config files. The activation guard reads the local file with
// precedence over config.yaml.
describe('disableCadenz --local — config.local.yaml override (6.3.3)', () => {
  beforeEach(() => {
    mkdirSync(join(dir, '.git'), { recursive: true });
  });

  it('writes config.local.yaml with cadenz.enabled and skill_invocation_discipline flipped', () => {
    disableCadenz(config, dir, { local: true });
    const localCfgPath = join(dir, '.cadenz', 'config.local.yaml');
    expect(existsSync(localCfgPath)).toBe(true);
    const yaml = readFileSync(localCfgPath, 'utf-8');
    expect(yaml).toMatch(/^cadenz:$/m);
    expect(yaml).toMatch(/^\s+enabled:\s+false$/m);
    expect(yaml).toMatch(/^skill_invocation_discipline:$/m);
  });

  it('appends BOTH .DISABLED and config.local.yaml to .gitignore', () => {
    disableCadenz(config, dir, { local: true });
    const ignore = readFileSync(join(dir, '.gitignore'), 'utf-8');
    expect(ignore).toMatch(/^\.cadenz\/\.DISABLED$/m);
    expect(ignore).toMatch(/^\.cadenz\/config\.local\.yaml$/m);
  });

  it('enable removes both the marker AND config.local.yaml (gitignore line stays)', () => {
    disableCadenz(config, dir, { local: true });
    enableCadenz(config, dir);
    expect(existsSync(join(dir, '.cadenz', '.DISABLED'))).toBe(false);
    expect(existsSync(join(dir, '.cadenz', 'config.local.yaml'))).toBe(false);
    // Gitignore lines are kept as future-proof guards.
    const ignore = readFileSync(join(dir, '.gitignore'), 'utf-8');
    expect(ignore).toMatch(/^\.cadenz\/\.DISABLED$/m);
    expect(ignore).toMatch(/^\.cadenz\/config\.local\.yaml$/m);
  });

  it('enable cleans up an orphan config.local.yaml (marker hand-deleted)', () => {
    disableCadenz(config, dir, { local: true });
    rmSync(join(dir, '.cadenz', '.DISABLED'), { force: true });  // hand-clobber
    expect(existsSync(join(dir, '.cadenz', 'config.local.yaml'))).toBe(true);
    const result = enableCadenz(config, dir);
    expect(result.action).toBe('enabled');
    expect(result.mode).toBe('local');
    expect(existsSync(join(dir, '.cadenz', 'config.local.yaml'))).toBe(false);
  });

  it('status reports disabled-local when only config.local.yaml remains (no marker)', () => {
    disableCadenz(config, dir, { local: true });
    rmSync(join(dir, '.cadenz', '.DISABLED'), { force: true });
    const s = statusCadenz(config, dir);
    expect(s.state).toBe('disabled-local');
  });

  it('full disable cleans up an orphan config.local.yaml left from a prior local run', () => {
    // Simulate: user ran `disable --local`, hand-deleted the marker, then
    // runs `enable` then `disable`. The full disable cleanup should remove
    // any stale config.local.yaml at enable time.
    disableCadenz(config, dir, { local: true });
    rmSync(join(dir, '.cadenz', '.DISABLED'), { force: true });
    enableCadenz(config, dir);
    expect(existsSync(join(dir, '.cadenz', 'config.local.yaml'))).toBe(false);
  });
});

// 6.3.3 — check-enabled.sh activation guard contract. The runtime guard
// must HALT (exit 1) on any of: marker, config.local.yaml override,
// config.yaml. The local override must take precedence over config.yaml
// (so `cadenz.enabled: false` in config.local.yaml halts even when
// config.yaml says `cadenz.enabled: true`).
describe('check-enabled.sh — local override precedence (6.3.3)', () => {
  const ALL_SCRIPTS = scripts({ cadenzDir: '.cadenz', outputDir: 'docs/cadenz' });
  const guardScript = ALL_SCRIPTS.find((s) => s.path.endsWith('scripts/check-enabled.sh'));

  function setupGuardSandbox() {
    const root = mkdtempSync(join(tmpdir(), 'cadenz-check-enabled-'));
    mkdirSync(join(root, '.cadenz', 'scripts'), { recursive: true });
    const dest = join(root, guardScript!.path);
    writeFileSync(dest, guardScript!.content);
    chmodSync(dest, 0o755);
    return root;
  }

  function runGuard(root: any) {
    const r = spawnSync('bash', [join(root, '.cadenz', 'scripts', 'check-enabled.sh')], {
      cwd: root,
      env: { ...process.env, CADENZ_DIR: '.cadenz' },
      encoding: 'utf8',
    });
    return { code: r.status ?? -1, stderr: r.stderr ?? '' };
  }

  let guardSandbox: any;
  beforeEach(() => { guardSandbox = setupGuardSandbox(); });
  afterEach(() => { rmSync(guardSandbox, { recursive: true, force: true }); });

  it('exits 0 when nothing is set', () => {
    expect(runGuard(guardSandbox).code).toBe(0);
  });

  it('exits 1 on .DISABLED marker presence', () => {
    writeFileSync(join(guardSandbox, '.cadenz', '.DISABLED'), 'mode: local\n', 'utf-8');
    expect(runGuard(guardSandbox).code).toBe(1);
  });

  it('exits 1 on config.local.yaml with cadenz.enabled: false', () => {
    writeFileSync(
      join(guardSandbox, '.cadenz', 'config.local.yaml'),
      'cadenz:\n  enabled: false\n',
      'utf-8',
    );
    expect(runGuard(guardSandbox).code).toBe(1);
  });

  it('exits 1 on config.yaml with cadenz.enabled: false (legacy 6.2.0 contract)', () => {
    writeFileSync(
      join(guardSandbox, '.cadenz', 'config.yaml'),
      'cadenz:\n  enabled: false\n',
      'utf-8',
    );
    expect(runGuard(guardSandbox).code).toBe(1);
  });

  it('local override takes precedence: config.local.yaml false > config.yaml true', () => {
    writeFileSync(
      join(guardSandbox, '.cadenz', 'config.yaml'),
      'cadenz:\n  enabled: true\n',
      'utf-8',
    );
    writeFileSync(
      join(guardSandbox, '.cadenz', 'config.local.yaml'),
      'cadenz:\n  enabled: false\n',
      'utf-8',
    );
    expect(runGuard(guardSandbox).code).toBe(1);
  });

  it('exits 0 when both files say enabled: true', () => {
    writeFileSync(
      join(guardSandbox, '.cadenz', 'config.yaml'),
      'cadenz:\n  enabled: true\n',
      'utf-8',
    );
    writeFileSync(
      join(guardSandbox, '.cadenz', 'config.local.yaml'),
      'cadenz:\n  enabled: true\n',
      'utf-8',
    );
    expect(runGuard(guardSandbox).code).toBe(0);
  });
});
