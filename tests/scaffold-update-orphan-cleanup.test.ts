import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { computeOrphans, walkCadenzDir } from '../src/core/index.js';

const CADENZ_DIR = '.cadenz';
const OUTPUT_DIR = 'cadenz-output';

let sandbox: any;
beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'cadenz-orphans-'));
  mkdirSync(join(sandbox, CADENZ_DIR, 'cadenz-review', 'steps'), { recursive: true });
  mkdirSync(join(sandbox, CADENZ_DIR, 'scripts'), { recursive: true });
  mkdirSync(join(sandbox, OUTPUT_DIR, 'stories'), { recursive: true });
});
afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function touch(rel: any, content = 'x') {
  const full = join(sandbox, rel);
  writeFileSync(full, content);
}

describe('computeOrphans (chantier U)', () => {
  it('returns the diff between disk and templates as orphans', () => {
    // Disk: 12 step files. Templates: 5 step files (5 in new layout).
    const onDisk = Array.from({ length: 12 }, (_, i) =>
      `${CADENZ_DIR}/cadenz-review/steps/step-${String(i + 1).padStart(2, '0')}-old.md`,
    );
    const templated = new Set(
      Array.from({ length: 5 }, (_, i) =>
        `${CADENZ_DIR}/cadenz-review/steps/step-${String(i + 1).padStart(2, '0')}-new.md`,
      ),
    );
    const orphans = computeOrphans({
      cadenzDir: CADENZ_DIR,
      templatedPaths: templated,
      filesOnDisk: onDisk,
      allowlist: [],
    });
    expect(orphans).toHaveLength(12);
    expect(orphans[0]).toBe(`${CADENZ_DIR}/cadenz-review/steps/step-01-old.md`);
  });

  it('honours .update-allowlist (kept paths excluded from orphans)', () => {
    const onDisk = [
      `${CADENZ_DIR}/cadenz-review/steps/step-99-custom.md`,
      `${CADENZ_DIR}/cadenz-review/steps/step-old-stale.md`,
    ];
    const orphans = computeOrphans({
      cadenzDir: CADENZ_DIR,
      templatedPaths: new Set(),
      filesOnDisk: onDisk,
      allowlist: [`${CADENZ_DIR}/cadenz-review/steps/step-99-custom.md`],
    });
    expect(orphans).toEqual([`${CADENZ_DIR}/cadenz-review/steps/step-old-stale.md`]);
  });

  it('NEVER returns config.yaml / .DISABLED / .disable-snapshot.json / WORKTREE / .archive/ / checkins/ / logs/ as orphans', () => {
    const onDisk = [
      `${CADENZ_DIR}/config.yaml`,
      `${CADENZ_DIR}/.DISABLED`,
      `${CADENZ_DIR}/.disable-snapshot.json`,
      `${CADENZ_DIR}/WORKTREE`,
      `${CADENZ_DIR}/.archive/old-spec.md`,
      `${CADENZ_DIR}/checkins/2026-05-07.md`,
      `${CADENZ_DIR}/logs/sync-state.log`,
      `${CADENZ_DIR}/.update-allowlist`,
      `${CADENZ_DIR}/.update-orphans-2026-05-07T15-00-00Z.log`,
      `${CADENZ_DIR}/cadenz-review/steps/step-01-stale.md`, // genuine orphan
    ];
    const orphans = computeOrphans({
      cadenzDir: CADENZ_DIR,
      templatedPaths: new Set(),
      filesOnDisk: onDisk,
      allowlist: [],
    });
    expect(orphans).toEqual([`${CADENZ_DIR}/cadenz-review/steps/step-01-stale.md`]);
  });

  // 6.3.1 — opt-in installation surfaces (`hooks/`, `mcp/`, `visual-companion/`)
  // and `.example` files. The 6.3.0 GA shipped with getInstalledOptionalTemplates
  // only detecting 3 of 10 opt-in features, so a real upgrade flagged installed
  // hooks (commit-gate, session-start, tdd-red-marker, worktree-scope), MCP
  // server files, and config.yaml.example as orphans. The safety-net
  // protection prevents loss when probe-detection misses an opt-in.
  it('NEVER returns hooks/, mcp/, visual-companion/, or *.example files as orphans (6.3.1 safety net)', () => {
    const onDisk = [
      `${CADENZ_DIR}/hooks/commit-gate.js`,
      `${CADENZ_DIR}/hooks/session-start.sh`,
      `${CADENZ_DIR}/hooks/tdd-red-marker.js`,
      `${CADENZ_DIR}/hooks/worktree-scope.js`,
      `${CADENZ_DIR}/hooks/safe-bash.js`,
      `${CADENZ_DIR}/hooks/post-edit-typescript.js`,
      `${CADENZ_DIR}/hooks/verify-claims.js`,
      `${CADENZ_DIR}/mcp/cadenz-state-server.mjs`,
      `${CADENZ_DIR}/mcp/state-schema.mjs`,
      `${CADENZ_DIR}/visual-companion/start-server.sh`,
      `${CADENZ_DIR}/visual-companion/frame-template.html`,
      `${CADENZ_DIR}/config.yaml.example`,
      `${CADENZ_DIR}/templates/workmux.yaml.example`,
      `${CADENZ_DIR}/cadenz-review/steps/step-01-stale.md`, // genuine orphan
    ];
    const orphans = computeOrphans({
      cadenzDir: CADENZ_DIR,
      templatedPaths: new Set(),
      filesOnDisk: onDisk,
      allowlist: [],
    });
    expect(orphans).toEqual([`${CADENZ_DIR}/cadenz-review/steps/step-01-stale.md`]);
  });

  it('does not consider paths outside cadenzDir/ (outputDir/ artefacts are caller-filtered)', () => {
    // Caller passes only cadenzDir/ files. computeOrphans should not need to
    // know about outputDir/ — the protection is the caller's responsibility.
    const onDisk = [`${CADENZ_DIR}/cadenz-review/steps/step-01-stale.md`];
    const orphans = computeOrphans({
      cadenzDir: CADENZ_DIR,
      templatedPaths: new Set(),
      filesOnDisk: onDisk,
      allowlist: [],
    });
    expect(orphans).toEqual([`${CADENZ_DIR}/cadenz-review/steps/step-01-stale.md`]);
  });

  it('returns empty when every disk file has a corresponding template', () => {
    const paths = [
      `${CADENZ_DIR}/scripts/foo.sh`,
      `${CADENZ_DIR}/cadenz-review/steps/step-01-new.md`,
    ];
    const orphans = computeOrphans({
      cadenzDir: CADENZ_DIR,
      templatedPaths: new Set(paths),
      filesOnDisk: paths,
      allowlist: [],
    });
    expect(orphans).toEqual([]);
  });
});

describe('walkCadenzDir', () => {
  it('lists every file under cadenzDir/ recursively (paths relative to cwd)', () => {
    touch(`${CADENZ_DIR}/a.md`);
    touch(`${CADENZ_DIR}/scripts/b.sh`);
    touch(`${CADENZ_DIR}/cadenz-review/steps/step-01.md`);
    touch(`${OUTPUT_DIR}/stories/1-1-foo.md`);  // outside cadenzDir — must be ignored

    const files = walkCadenzDir(sandbox, CADENZ_DIR);
    expect(files.sort()).toEqual([
      `${CADENZ_DIR}/a.md`,
      `${CADENZ_DIR}/cadenz-review/steps/step-01.md`,
      `${CADENZ_DIR}/scripts/b.sh`,
    ]);
    expect(files.find((f) => f.startsWith(OUTPUT_DIR))).toBeUndefined();
  });

  it('returns [] when cadenzDir does not exist', () => {
    rmSync(join(sandbox, CADENZ_DIR), { recursive: true, force: true });
    expect(walkCadenzDir(sandbox, CADENZ_DIR)).toEqual([]);
  });
});
