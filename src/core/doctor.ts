import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { deriveSkillNames } from '../templates/symlinks.js';
import {
  inspectSkillSymlinks,
  summarizeSymlinkInspection,
  type InspectedSymlink,
} from './symlink-manager.js';
import {
  findRetiredCustomOverrides,
  inspectInstalledSkillMode,
} from './retired-skills.js';

const STATE_LOCK_STALE_SECONDS = 300;
const SPRINT_LOCK_STALE_SECONDS = 900;
const SCOPE_CHANGE_STALE_SECONDS = 7200;

export type DoctorStatus = 'pass' | 'warn' | 'fail';

export interface DoctorConfig {
  cadenzDir: string;
  outputDir: string;
  [key: string]: unknown;
}

export interface DoctorCheck {
  id: string;
  label: string;
  required: boolean;
  status: DoctorStatus;
  message: string;
  fix: string | null;
}

export interface DoctorReport {
  checks: DoctorCheck[];
  exitCode: 0 | 1;
  symlinkResults: InspectedSymlink[];
}

export function inspectInstallation(
  config: DoctorConfig,
  cwd: string = process.cwd(),
): DoctorReport {
  const checks: DoctorCheck[] = [];
  const requiredPaths = [
    { id: 'config', label: 'Config file', path: join(config.cadenzDir, 'config.yaml') },
    { id: 'state', label: 'State file', path: join(config.outputDir, 'state.yaml') },
    { id: 'guardrail', label: 'Guardrail hook', path: join(config.cadenzDir, 'hooks', 'guardrail.sh') },
    { id: 'settings', label: 'Claude local settings', path: '.claude/settings.local.json' },
  ];

  for (const item of requiredPaths) {
    const exists = existsSync(join(cwd, item.path));
    checks.push({
      id: item.id,
      label: item.label,
      required: true,
      status: exists ? 'pass' : 'fail',
      message: exists ? `${item.path} exists` : `${item.path} is missing`,
      fix: exists ? null : `Run \`cadenz --update\` to restore ${item.path}.`,
    });
  }

  const skillNames = deriveSkillNames(config) as string[];
  const skillCount = countInstalledSkills(cwd, config.cadenzDir, skillNames);
  checks.push({
    id: 'skills',
    label: 'Installed skills',
    required: true,
    status: skillCount > 0 ? 'pass' : 'fail',
    message:
      skillCount > 0
        ? `${skillCount}/${skillNames.length} skill directories found under ${config.cadenzDir}`
        : `No Cadenz skills found under ${config.cadenzDir}`,
    fix: skillCount > 0 ? null : 'Run `cadenz --update` to restore skill directories.',
  });

  const settingsPath = join(cwd, '.claude/settings.local.json');
  const settingsStatus = checkJsonFile(settingsPath);
  checks.push({
    id: 'settings-json',
    label: 'settings.local.json validity',
    required: true,
    status: settingsStatus.status,
    message: settingsStatus.message,
    fix: settingsStatus.fix,
  });

  const symlinkResults = inspectSkillSymlinks(config, cwd);
  const symlinkSummary = summarizeSymlinkInspection(symlinkResults);
  const symlinkTotal = symlinkResults.length;
  checks.push({
    id: 'symlinks',
    label: 'Cross-tool skill symlinks',
    required: true,
    status:
      symlinkSummary.broken > 0 || symlinkSummary.missing > 0
        ? 'fail'
        : symlinkSummary.blocked > 0
          ? 'warn'
          : 'pass',
    message:
      symlinkTotal === 0
        ? 'no cross-tool symlinks expected (single-tool install)'
        : `ok=${symlinkSummary.ok} missing=${symlinkSummary.missing} broken=${symlinkSummary.broken} blocked=${symlinkSummary.blocked}`,
    fix:
      symlinkSummary.missing > 0 || symlinkSummary.broken > 0
        ? 'Run `cadenz symlink` to repair missing or broken Cadenz links.'
        : symlinkSummary.blocked > 0
          ? 'Remove conflicting real directories/files before re-running `cadenz symlink`.'
          : null,
  });

  const legacyCheck = checkLegacy4xResidue(cwd, config);
  if (legacyCheck) checks.push(legacyCheck);

  checks.push(checkRetiredSkills(cwd, config));

  checks.push(checkStateLock(cwd, config));
  checks.push(checkSprintLocks(cwd, config));
  checks.push(checkScopeChangeFlag(cwd, config));
  checks.push(checkStateBackup(cwd, config));

  const BINARY_HINTS: Record<string, string> = {
    jq: 'Install jq to unlock the optional Cadenz integrations that use it (sync-log JSON manipulation, doctor smoke-tests).',
    gh: 'Install gh to enable Cadenz ↔ GitHub integration (PR creation, label management, ticket workflows).',
    workmux: 'Install workmux to unlock parallel-sprint dispatch via tmux windows (https://github.com/raine/workmux).',
    yq: 'Install yq for full Cadenz state hygiene: migrate-state.sh (v1 → v2 schema migration on `cadenz --update`) hard-requires it, and mark-story-done falls back to a partial cleanup without it (status + completed_at land, but runtime fields like worktree/started_at stay until yq is installed). `brew install yq` (macOS) or `npm i -g yq`.',
  };
  for (const binary of ['jq', 'gh', 'workmux', 'yq']) {
    const exists = commandExists(binary);
    checks.push({
      id: `bin-${binary}`,
      label: `Optional tool: ${binary}`,
      required: false,
      status: exists ? 'pass' : 'warn',
      message: exists ? `${binary} is available` : `${binary} is not installed`,
      fix: exists
        ? null
        : BINARY_HINTS[binary] ?? `Install ${binary} to unlock the optional Cadenz integrations that use it.`,
    });
  }

  return {
    checks,
    exitCode: checks.some((check) => check.required && check.status === 'fail') ? 1 : 0,
    symlinkResults,
  };
}

function countInstalledSkills(cwd: string, cadenzDir: string, skillNames: readonly string[]): number {
  return skillNames.filter((name) => existsSync(join(cwd, cadenzDir, name, 'SKILL.md'))).length;
}

function checkJsonFile(filePath: string): { status: DoctorStatus; message: string; fix: string | null } {
  if (!existsSync(filePath)) {
    return {
      status: 'fail',
      message: `${filePath} is missing`,
      fix: 'Run `cadenz --update` to restore `.claude/settings.local.json`.',
    };
  }

  try {
    JSON.parse(readFileSync(filePath, 'utf8'));
    return {
      status: 'pass',
      message: `${filePath} contains valid JSON`,
      fix: null,
    };
  } catch {
    return {
      status: 'fail',
      message: `${filePath} contains invalid JSON`,
      fix: 'Fix the JSON syntax, or rerun `cadenz --update` to restore a valid settings file.',
    };
  }
}

function commandExists(binary: string): boolean {
  const tool = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(tool, [binary], { stdio: 'ignore' });
  return result.status === 0;
}

function checkLegacy4xResidue(cwd: string, config: DoctorConfig): DoctorCheck | null {
  const stubs = listLegacyCommandStubs(cwd);
  const hasLegacyConfigKey = configHasLegacyCommandsPath(cwd, config.cadenzDir);
  if (stubs.length === 0 && !hasLegacyConfigKey) return null;

  const messages: string[] = [];
  const fixes: string[] = [];
  if (stubs.length > 0) {
    messages.push(`${stubs.length} legacy slash-command stub(s) under .claude/commands/`);
    fixes.push('rm -rf .claude/commands/cadenz-*.md');
  }
  if (hasLegacyConfigKey) {
    messages.push(`legacy "commands_path" key in ${join(config.cadenzDir, 'config.yaml')}`);
    fixes.push(`remove the "commands_path:" line from ${join(config.cadenzDir, 'config.yaml')}`);
  }
  return {
    id: 'legacy-4x-residue',
    label: 'Legacy 3.x slash-command residue',
    required: false,
    status: 'warn',
    message: messages.join('; ') + ' — safe to remove',
    fix: fixes.join(' && '),
  };
}

function listLegacyCommandStubs(cwd: string): string[] {
  const dir = join(cwd, '.claude', 'commands');
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir).filter((name) => /^cadenz-.*\.md$/.test(name));
  } catch {
    return [];
  }
}

function configHasLegacyCommandsPath(cwd: string, cadenzDir: string): boolean {
  const configPath = join(cwd, cadenzDir, 'config.yaml');
  if (!existsSync(configPath)) return false;
  try {
    return /^[ \t]*commands_path[ \t]*:/m.test(readFileSync(configPath, 'utf-8'));
  } catch {
    return false;
  }
}

function mtimeAgeSeconds(filePath: string): number | null {
  try {
    const stats = statSync(filePath);
    return Math.max(0, Math.floor((Date.now() - stats.mtimeMs) / 1000));
  } catch {
    return null;
  }
}

function checkStateLock(cwd: string, config: DoctorConfig): DoctorCheck {
  const lockDir = join(cwd, config.cadenzDir, '.state.lock');
  if (!existsSync(lockDir)) {
    return {
      id: 'state-lock',
      label: 'state.yaml lock',
      required: false,
      status: 'pass',
      message: 'no active lock',
      fix: null,
    };
  }
  const age = mtimeAgeSeconds(lockDir);
  const isStale = age != null && age > STATE_LOCK_STALE_SECONDS;
  return {
    id: 'state-lock',
    label: 'state.yaml lock',
    required: false,
    status: isStale ? 'warn' : 'pass',
    message: isStale
      ? `stale lock detected (${age}s old, threshold ${STATE_LOCK_STALE_SECONDS}s) — previous sync-state.sh likely crashed`
      : `lock held (${age}s old) — another sync-state.sh may be running`,
    fix: isStale
      ? `Remove the stale lock with: rm -rf ${join(config.cadenzDir, '.state.lock')}. Then verify ${join(config.outputDir, 'state.yaml')} is intact.`
      : null,
  };
}

function checkSprintLocks(cwd: string, config: DoctorConfig): DoctorCheck {
  const locksDir = join(cwd, config.cadenzDir, '.sprint-locks');
  if (!existsSync(locksDir)) {
    return {
      id: 'sprint-locks',
      label: 'sprint dispatch locks',
      required: false,
      status: 'pass',
      message: 'no active dispatch locks',
      fix: null,
    };
  }
  let entries: string[] = [];
  try {
    entries = readdirSync(locksDir);
  } catch {
    entries = [];
  }
  if (entries.length === 0) {
    return {
      id: 'sprint-locks',
      label: 'sprint dispatch locks',
      required: false,
      status: 'pass',
      message: 'no active dispatch locks',
      fix: null,
    };
  }
  const stale: Array<{ entry: string; age: number }> = [];
  for (const entry of entries) {
    const age = mtimeAgeSeconds(join(locksDir, entry));
    if (age != null && age > SPRINT_LOCK_STALE_SECONDS) stale.push({ entry, age });
  }
  if (stale.length === 0) {
    return {
      id: 'sprint-locks',
      label: 'sprint dispatch locks',
      required: false,
      status: 'pass',
      message: `${entries.length} active dispatch lock(s) — none stale`,
      fix: null,
    };
  }
  return {
    id: 'sprint-locks',
    label: 'sprint dispatch locks',
    required: false,
    status: 'warn',
    message: `${stale.length} stale dispatch lock(s): ${stale.map((s) => `${s.entry} (${s.age}s)`).join(', ')}`,
    fix: `Remove stale dispatch locks with: rm -rf ${join(config.cadenzDir, '.sprint-locks')}/{${stale.map((s) => s.entry).join(',')}}`,
  };
}

function checkScopeChangeFlag(cwd: string, config: DoctorConfig): DoctorCheck {
  const statePath = join(cwd, config.outputDir, 'state.yaml');
  if (!existsSync(statePath)) {
    return {
      id: 'scope-change',
      label: 'scope_change_active flag',
      required: false,
      status: 'pass',
      message: 'state.yaml not present yet',
      fix: null,
    };
  }
  let content = '';
  try {
    content = readFileSync(statePath, 'utf8');
  } catch {
    return {
      id: 'scope-change',
      label: 'scope_change_active flag',
      required: false,
      status: 'fail',
      message: `cannot read ${config.outputDir}/state.yaml`,
      fix: 'Restore the file from backup or rerun `cadenz --update`.',
    };
  }
  const match = content.match(/scope_change_active:\s*(true|false)/);
  if (!match || match[1] !== 'true') {
    return {
      id: 'scope-change',
      label: 'scope_change_active flag',
      required: false,
      status: 'pass',
      message: 'clear',
      fix: null,
    };
  }
  const age = mtimeAgeSeconds(statePath);
  const isStale = age != null && age > SCOPE_CHANGE_STALE_SECONDS;
  return {
    id: 'scope-change',
    label: 'scope_change_active flag',
    required: false,
    status: isStale ? 'warn' : 'pass',
    message: isStale
      ? `set for ${Math.round(age / 3600)}h — likely stuck from a crashed /cadenz-course run`
      : `set (age ${age}s) — an /cadenz-course session may still be active`,
    fix: isStale
      ? `Clear with: echo 'set-scope-change false' | bash ${join(config.cadenzDir, 'scripts', 'sync-state.sh')}`
      : null,
  };
}

function checkStateBackup(cwd: string, config: DoctorConfig): DoctorCheck {
  const backupPath = join(cwd, config.cadenzDir, 'state.yaml.backup');
  const statePath = join(cwd, config.outputDir, 'state.yaml');
  if (!existsSync(backupPath)) {
    return {
      id: 'state-backup',
      label: 'state.yaml backup',
      required: false,
      status: 'pass',
      message: 'no backup yet (normal until first mutation via sync-state.sh)',
      fix: null,
    };
  }
  const backupAge = mtimeAgeSeconds(backupPath);
  const stateReadable =
    existsSync(statePath) &&
    (() => {
      try {
        readFileSync(statePath, 'utf8');
        return true;
      } catch {
        return false;
      }
    })();
  if (!stateReadable) {
    return {
      id: 'state-backup',
      label: 'state.yaml backup',
      required: false,
      status: 'warn',
      message: 'current state.yaml is unreadable but a backup is present',
      fix: `Restore from backup: cp ${join(config.cadenzDir, 'state.yaml.backup')} ${join(config.outputDir, 'state.yaml')}`,
    };
  }
  return {
    id: 'state-backup',
    label: 'state.yaml backup',
    required: false,
    status: 'pass',
    message: `backup present (${backupAge}s old)`,
    fix: null,
  };
}

function checkRetiredSkills(cwd: string, config: DoctorConfig): DoctorCheck {
  const mode = inspectInstalledSkillMode(cwd, config.cadenzDir);
  const retiredOverrides = findRetiredCustomOverrides(cwd, config.cadenzDir);

  if (mode.retiredModelInvocable.length > 0) {
    return {
      id: 'retired-skills',
      label: 'Skill catalog lifecycle (retired.toml)',
      required: false,
      status: 'warn',
      message: `${mode.retiredModelInvocable.length} superseded skill(s) are still auto-routable (${mode.retiredModelInvocable.slice(0, 3).join(', ')})`,
      fix: 'Run `cadenz --update` to refresh `disable-model-invocation: true` or `cadenz --update --prune-retired` for canonical-only mode.',
    };
  }

  if (retiredOverrides.length > 0) {
    return {
      id: 'retired-skills',
      label: 'Skill catalog lifecycle (retired.toml)',
      required: false,
      status: 'warn',
      message: `${retiredOverrides.length} custom override(s) target retired skill name(s): ${retiredOverrides.map((o) => `${o.fromSkill}→${o.toSkill}`).join(', ')}`,
      fix: 'Run `cadenz --update` or `cadenz skills --prune-retired` to migrate overrides to their canonical skill names.',
    };
  }

  if (mode.retiredInstalled.length === 0) {
    return {
      id: 'retired-skills',
      label: 'Skill catalog lifecycle (retired.toml)',
      required: false,
      status: 'pass',
      message: `${mode.canonicalInstalled.length} canonical skills installed (canonical-only mode)`,
      fix: null,
    };
  }

  return {
    id: 'retired-skills',
    label: 'Skill catalog lifecycle (retired.toml)',
    required: false,
    status: 'pass',
    message: `${mode.canonicalInstalled.length} canonical + ${mode.retiredInstalled.length} compat alias(es) (all aliases disable-model-invocation: true)`,
    fix: null,
  };
}
