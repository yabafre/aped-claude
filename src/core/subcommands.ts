// Subcommand handlers for `cadenz <doctor|statusline|safe-bash|symlink|...>`.
// Split out from index.ts to keep the main file focused on the primary scaffolding flow.
//
// Circular import note: this module imports shared helpers (DEFAULTS,
// UserError, validateSafePath, mergeSettings, CLI_VERSION, detectExisting)
// from './index.js'. Those imports are only consumed inside function bodies,
// so the live bindings are resolved by the time any of the exported handlers
// is actually called — no TDZ hazards.
import * as p from '@clack/prompts';
import {
  existsSync,
  readFileSync,
  writeFileSync as writeFS,
  chmodSync,
  lstatSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  mkdirSync,
  statSync,
  type Stats,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import color from 'picocolors';
import { inspectInstallation, type DoctorReport } from './doctor.js';
import {
  loadRetiredRegistry,
  inspectInstalledSkillMode,
  pruneRetiredSkills,
} from './retired-skills.js';
import { repairSkillSymlinks, summarizeSymlinkInspection } from './symlink-manager.js';
import { projectCodexSurface } from './codex-manager.js';
import { isCodexTargeted } from '../templates/codex.js';
import { disableCadenz, enableCadenz, statusCadenz } from './disable.js';
import {
  statuslineTemplates,
  safeBashTemplates,
  typeScriptQualityTemplates,
  verifyClaimsTemplates,
  sessionStartTemplates,
  visualCompanionTemplates,
  worktreeScopeTemplates,
  tddRedMarkerTemplates,
  commitGateTemplates,
  contextMonitorTemplates,
  promptInjectionTemplates,
  mcpStateTemplates,
  compactHooksTemplates,
  taskCompletedTemplates,
  autoFormatTemplates,
  uiLintHookTemplates,
  stopVerifyTemplates,
  subagentStopTemplates,
  semanticReviewHookTemplates,
  sandboxSetupTemplates,
  DEFAULT_HARD_DENY_RULES,
} from '../templates/optional-features.js';
import {
  DEFAULTS,
  UserError,
  validateSafePath,
  mergeSettings,
  CLI_VERSION,
  detectExisting,
  type CadenzConfig,
  type ParsedArgs,
  type MergeSettingsOptions,
  type ScaffoldTemplateEntry,
  type ScaffoldStats,
} from './index.js';

interface HarnessFinding {
  status: 'pass' | 'warn' | 'fail';
  label: string;
  message: string;
}

interface UninstallHookSpec {
  name: string;
  event: string;
  hookFragment: string;
  scriptRelPath: string;
}

interface ApplyTemplatesOptions {
  overwrite?: boolean;
  mergeSettingsOptions?: MergeSettingsOptions;
}

interface SettingsHookItem {
  command?: string;
  [key: string]: unknown;
}

interface SettingsHookGroup {
  hooks?: SettingsHookItem[];
  [key: string]: unknown;
}

interface SettingsFile {
  hooks?: Record<string, SettingsHookGroup[]>;
  permissions?: { allow?: string[] };
  statusLine?: { command?: string };
  [key: string]: unknown;
}

function resolveBundledRtScript(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const siblingDist = join(here, '..', 'runtime', 'cadenz-rt.mjs');
  if (existsSync(siblingDist)) return siblingDist;
  return join(here, '..', '..', 'dist', 'runtime', 'cadenz-rt.mjs');
}

export async function runSubcommand(command: string, args: ParsedArgs): Promise<void> {
  if (args._unknown.length > 0) {
    for (const flag of args._unknown) {
      console.warn(`${color.yellow('warn')} unknown flag: ${flag}`);
    }
    console.warn(color.dim('Run `cadenz --help` for the full list.'));
  }

  const config = resolveCommandConfig(args);

  if (command === 'doctor') {
    printDoctorReport(inspectInstallation(config));
    return;
  }

  if (command === 'skills') {
    runSkillsSubcommand(config, args);
    return;
  }

  if (command === 'rt') {
    runRuntimeSubcommand(config);
    return;
  }

  if (command === 'audit-harness') {
    runAuditHarnessSubcommand(config, args);
    return;
  }

  if (command === 'dream') {
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'dream', '--root', process.cwd(), '--output-dir', config.outputDir],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (command === 'approvals') {
    const idx = process.argv.indexOf('approvals');
    const forwardArgs = idx !== -1 ? process.argv.slice(idx + 1) : [];
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'approvals', '--cwd', process.cwd(), ...forwardArgs],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (command === 'verify-diff') {
    const idx = process.argv.indexOf('verify-diff');
    const forwardArgs = idx !== -1 ? process.argv.slice(idx + 1) : [];
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'verify-diff', '--cwd', process.cwd(), ...forwardArgs],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (command === 'add-design-skills') {
    runAddDesignSkillsSubcommand(args);
    return;
  }

  if (command === 'semantic-review-hook') {
    if (args.uninstall) {
      uninstallPromptHooks(config, '[cadenz:semantic-review-hook]');
      return;
    }
    await installFeature(
      'semantic-review-hook',
      semanticReviewHookTemplates(config) as ScaffoldTemplateEntry[],
      config,
    );
    return;
  }

  if (command === 'sandbox-setup') {
    if (args.uninstall) {
      uninstallSandboxSetup();
      return;
    }
    await installFeature(
      'sandbox-setup',
      sandboxSetupTemplates(config) as ScaffoldTemplateEntry[],
      config,
    );
    return;
  }

  if (command === 'migrate') {
    const idx = process.argv.indexOf('migrate');
    const forwardArgs = idx !== -1 ? process.argv.slice(idx + 1) : [];
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'migrate-aped', '--root', process.cwd(), '--output-dir', config.outputDir, ...forwardArgs],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (command === 'shard') {
    const idx = process.argv.indexOf('shard');
    const forwardArgs = idx !== -1 ? process.argv.slice(idx + 1) : [];
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'shard-pro', ...forwardArgs],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (command === 'eval') {
    const idx = process.argv.indexOf('eval');
    const forwardArgs = idx !== -1 ? process.argv.slice(idx + 1) : [];
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'eval', '--root', process.cwd(), '--cadenz-dir', config.cadenzDir, '--output-dir', config.outputDir, ...forwardArgs],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (command === 'run') {
    const runIdx = process.argv.indexOf('run');
    const forwardArgs = runIdx !== -1 ? process.argv.slice(runIdx + 1) : [];
    const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
    const bundledScript = resolveBundledRtScript();
    const scriptPath = existsSync(localScript) ? localScript : bundledScript;
    if (!existsSync(scriptPath)) {
      throw new UserError('cadenz-rt.mjs not found — run `npm run build` or `cadenz --update`.');
    }
    const r = spawnSync(
      process.execPath,
      [scriptPath, 'run', '--cwd', process.cwd(), '--output-dir', config.outputDir, ...forwardArgs],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  if (!existsSync(join(process.cwd(), config.cadenzDir, 'config.yaml'))) {
    throw new UserError(`No Cadenz installation found at ${config.cadenzDir}/config.yaml`);
  }

  if (command === 'statusline') {
    const overwriteStatusLine = await confirmStatuslineOverwrite(args);
    if (overwriteStatusLine === null) {
      p.cancel('Statusline install cancelled.');
      return;
    }
    await installFeature('statusline', statuslineTemplates(config) as ScaffoldTemplateEntry[], config, {
      mergeSettingsOptions: { overwriteStatusLine },
    });
    return;
  }

  if (command === 'safe-bash') {
    await installFeature('safe-bash', safeBashTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'post-edit-typescript') {
    await installFeature('post-edit-typescript', typeScriptQualityTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'verify-claims') {
    await installFeature('verify-claims', verifyClaimsTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'worktree-scope') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'worktree-scope',
        event: 'PreToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/worktree-scope.js`,
        scriptRelPath: 'hooks/worktree-scope.js',
      });
      return;
    }
    await installFeature('worktree-scope', worktreeScopeTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'tdd-red-marker') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'tdd-red-marker',
        event: 'PostToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/tdd-red-marker.js`,
        scriptRelPath: 'hooks/tdd-red-marker.js',
      });
      return;
    }
    await installFeature('tdd-red-marker', tddRedMarkerTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'commit-gate') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'commit-gate',
        event: 'PostToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/commit-gate.js`,
        scriptRelPath: 'hooks/commit-gate.js',
      });
      return;
    }
    await installFeature('commit-gate', commitGateTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'context-monitor') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'context-monitor',
        event: 'PostToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/context-monitor.js`,
        scriptRelPath: 'hooks/context-monitor.js',
      });
      return;
    }
    await installFeature('context-monitor', contextMonitorTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'prompt-injection') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'prompt-injection',
        event: 'PostToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/prompt-injection.js`,
        scriptRelPath: 'hooks/prompt-injection.js',
      });
      return;
    }
    await installFeature('prompt-injection', promptInjectionTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'compact-hooks') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'compact-hooks (PreCompact)',
        event: 'PreCompact',
        hookFragment: `/${config.cadenzDir}/hooks/pre-compact.js`,
        scriptRelPath: 'hooks/pre-compact.js',
      });
      uninstallHookFeature(config, {
        name: 'compact-hooks (PostCompact)',
        event: 'PostCompact',
        hookFragment: `/${config.cadenzDir}/hooks/post-compact.js`,
        scriptRelPath: 'hooks/post-compact.js',
      });
      return;
    }
    await installFeature('compact-hooks', compactHooksTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'task-completed') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'task-completed',
        event: 'TaskCompleted',
        hookFragment: `/${config.cadenzDir}/hooks/post-task-completed.js`,
        scriptRelPath: 'hooks/post-task-completed.js',
      });
      return;
    }
    await installFeature('task-completed', taskCompletedTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'auto-format') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'auto-format',
        event: 'PostToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/post-edit-format.js`,
        scriptRelPath: 'hooks/post-edit-format.js',
      });
      return;
    }
    await installFeature('auto-format', autoFormatTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'ui-lint-hook') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'ui-lint-hook',
        event: 'PostToolUse',
        hookFragment: `/${config.cadenzDir}/hooks/post-edit-ui-lint.js`,
        scriptRelPath: 'hooks/post-edit-ui-lint.js',
      });
      return;
    }
    await installFeature('ui-lint-hook', uiLintHookTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'stop-verify') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'stop-verify',
        event: 'Stop',
        hookFragment: `/${config.cadenzDir}/hooks/stop-verify.js`,
        scriptRelPath: 'hooks/stop-verify.js',
      });
      return;
    }
    await installFeature('stop-verify', stopVerifyTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'subagent-stop') {
    if (args.uninstall) {
      uninstallHookFeature(config, {
        name: 'subagent-stop',
        event: 'SubagentStop',
        hookFragment: `/${config.cadenzDir}/hooks/subagent-stop.js`,
        scriptRelPath: 'hooks/subagent-stop.js',
      });
      return;
    }
    await installFeature('subagent-stop', subagentStopTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'enable-mcp') {
    await installFeature('enable-mcp', mcpStateTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'codex') {
    runCodexSubcommand(config);
    return;
  }

  if (command === 'session-start') {
    if (args.uninstall) {
      uninstallSessionStart(config);
      return;
    }
    await installFeature('session-start', sessionStartTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'visual-companion') {
    if (args.uninstall) {
      uninstallVisualCompanion(config);
      return;
    }
    await installFeature('visual-companion', visualCompanionTemplates(config) as ScaffoldTemplateEntry[], config);
    return;
  }

  if (command === 'symlink') {
    runSymlinkRepair(config);
    return;
  }

  if (command === 'sync-logs') {
    runSyncLogsSubcommand(config, args);
    return;
  }

  if (command === 'disable') {
    runDisableSubcommand(config, args);
    return;
  }

  if (command === 'enable') {
    runEnableSubcommand(config);
    return;
  }

  if (command === 'status') {
    runStatusSubcommand(config);
    return;
  }

  if (command === 'state') {
    runStateSubcommand(config, args);
    return;
  }
}

function runRuntimeSubcommand(config: CadenzConfig): void {
  const rtIdx = process.argv.indexOf('rt');
  const forwardArgs = rtIdx !== -1 ? process.argv.slice(rtIdx + 1) : ['--help'];
  const localScript = join(process.cwd(), config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
  const bundledScript = resolveBundledRtScript();
  const scriptPath = existsSync(localScript) ? localScript : bundledScript;
  if (!existsSync(scriptPath)) {
    throw new UserError('cadenz-rt.mjs not found — run `npm run build` or `cadenz --update`.');
  }
  const r = spawnSync(process.execPath, [scriptPath, ...forwardArgs], { stdio: 'inherit' });
  if (r.status !== 0) {
    process.exitCode = r.status ?? 1;
  }
}

function runAuditHarnessSubcommand(config: CadenzConfig, args: Partial<ParsedArgs> = {}): void {
  p.intro(`${color.green(color.bold('Cadenz Harness Audit'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const cwd = process.cwd();
  const findings: HarnessFinding[] = [];

  // 1. Check CLAUDE.md / AGENTS.md line budget (Hashimoto/Cherny <= 100-line map discipline)
  for (const name of ['CLAUDE.md', 'AGENTS.md']) {
    const fp = join(cwd, name);
    if (!existsSync(fp)) continue;
    const lines = readFileSync(fp, 'utf-8').split('\n').length;
    if (lines > 120) {
      findings.push({
        status: 'warn',
        label: `${name} bloat`,
        message: `${lines} lines (target <= 100 lines; move domain rules into .claude/rules/*.md with paths: globs).`,
      });
    } else {
      findings.push({
        status: 'pass',
        label: `${name} budget`,
        message: `${lines} lines (lean).`,
      });
    }
  }

  // 2. Check .claude/settings.local.json for overly permissive blanket Bash(*) allowlists
  const settingsPath = join(cwd, '.claude', 'settings.local.json');
  if (existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(settingsPath, 'utf-8')) as SettingsFile;
      const allow = Array.isArray(parsed?.permissions?.allow) ? parsed.permissions.allow : [];
      const overlyBroad = allow.filter((rule) =>
        ['Bash(bash:*)', 'Bash(sh:*)', 'Bash(node:*)', 'Bash(python3:*)'].includes(rule),
      );
      if (overlyBroad.length > 0) {
        findings.push({
          status: 'warn',
          label: 'Permissions hygiene',
          message: `Overly broad allowlist rules detected: ${overlyBroad.join(', ')}. Replace with scoped commands.`,
        });
      } else {
        findings.push({
          status: 'pass',
          label: 'Permissions hygiene',
          message: 'No blanket shell interpreter wildcards found.',
        });
      }
      const preTool = JSON.stringify(parsed?.hooks?.PreToolUse || []);
      findings.push({
        status: preTool.includes('safe-bash') ? 'pass' : 'warn',
        label: 'safe-bash guardrail',
        message: preTool.includes('safe-bash')
          ? 'Active on PreToolUse(Bash).'
          : 'Not wired — run `cadenz safe-bash` or `cadenz --update`.',
      });
    } catch {
      findings.push({ status: 'fail', label: 'settings.local.json', message: 'Invalid JSON.' });
    }
  }

  // 3. Verify bundled TS/Zod runtime CLI presence & custom TOML validity
  const rtPath = join(cwd, config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
  if (existsSync(rtPath)) {
    const checkCustom = spawnSync(
      process.execPath,
      [rtPath, 'custom-config', '--skill', 'cadenz-build', '--root', cwd, '--cadenz-dir', config.cadenzDir],
      { encoding: 'utf-8' },
    );
    findings.push({
      status: checkCustom.status === 0 ? 'pass' : 'fail',
      label: 'Custom TOML schema',
      message: checkCustom.status === 0
        ? 'All .cadenz/custom/*.toml overrides pass strict Zod validation.'
        : (checkCustom.stderr.trim() || 'Validation failed.'),
    });
  } else {
    findings.push({
      status: 'warn',
      label: 'cadenz-rt.mjs runtime',
      message: `Missing at ${config.cadenzDir}/scripts/cadenz-rt.mjs — run \`cadenz --update\`.`,
    });
  }

  // 4. Unhobble prompt & harness anti-pattern audit (v7.4 + v7.6 Instruction Ledger)
  const auditRt = existsSync(rtPath) ? rtPath : resolveBundledRtScript();
  if (existsSync(auditRt)) {
    const auditArgs = [auditRt, 'unhobble-audit', '--root', cwd, '--cadenz-dir', config.cadenzDir, '--output-dir', config.outputDir];
    if (args.ledger) auditArgs.push('--ledger');
    const unhobbleRes = spawnSync(process.execPath, auditArgs, { encoding: 'utf-8' });
    if (unhobbleRes.stdout) {
      try {
        const rep = JSON.parse(unhobbleRes.stdout) as {
          ok: boolean;
          boosterCount: number;
          boosterDensityPer1k: number;
          findings: Array<{ severity: string; category: string; file: string; message: string; suggestion: string }>;
          hardRules: Array<{ file: string; line: number; recommendedLayer: string }>;
          instructionLedger?: Array<{ file: string; line: number; disposition: string; reason: string }>;
        };
        if (rep.instructionLedger && rep.instructionLedger.length > 0) {
          const counts = rep.instructionLedger.reduce<Record<string, number>>((acc, item) => {
            acc[item.disposition] = (acc[item.disposition] ?? 0) + 1;
            return acc;
          }, {});
          findings.push({
            status: (counts.delete ?? 0) > 0 ? 'warn' : 'pass',
            label: 'Instruction Ledger (CLAUDE.md / AGENTS.md)',
            message: `retain=${counts.retain ?? 0} rewrite=${counts.rewrite ?? 0} relocate=${counts.relocate ?? 0} automate=${counts.automate ?? 0} delete=${counts.delete ?? 0}`,
          });
        }
        if (rep.findings.length === 0) {
          findings.push({
            status: 'pass',
            label: 'Unhobble prompt/harness audit',
            message: `Clean (${rep.boosterCount} boosters, ${rep.boosterDensityPer1k}/1k lines).`,
          });
        } else {
          for (const uf of rep.findings) {
            findings.push({
              status: uf.severity === 'HIGH' ? 'fail' : 'warn',
              label: `Unhobble [${uf.category}]`,
              message: `${uf.message} → ${uf.suggestion}`,
            });
          }
        }
        if (args.unhobble && rep.hardRules.length > 0) {
          const byLayer: Record<string, number> = {};
          for (const hr of rep.hardRules) {
            byLayer[hr.recommendedLayer] = (byLayer[hr.recommendedLayer] ?? 0) + 1;
          }
          const summary = Object.entries(byLayer).map(([k, v]) => `${k}:${v}`).join(', ');
          findings.push({
            status: 'pass',
            label: 'Hard-rule classifier',
            message: `${rep.hardRules.length} prose rule(s) classified (${summary}).`,
          });
        }
      } catch {
        // Ignore unparseable output
      }
    }
  }

  let hasFail = false;
  for (const f of findings) {
    const icon = f.status === 'pass' ? color.green('✓') : f.status === 'warn' ? color.yellow('!') : color.red('x');
    if (f.status === 'fail') hasFail = true;
    p.log.message(`${icon} ${color.bold(f.label)} — ${f.message}`);
  }
  if (hasFail) {
    process.exitCode = 1;
    p.outro(color.red('Harness audit found blocking issues.'));
  } else {
    p.outro(color.green('Harness audit complete.'));
  }
}

const DESIGN_SKILL_CATALOG: Record<string, string> = {
  'unslop': 'heydamir/unslop',
  'ui-taste': 'uizze/ui-taste',
  'frontend-design': 'anthropics/skills@frontend-design',
  'web-design-guidelines': 'vercel-labs/agent-skills@web-design-guidelines',
  'impeccable': 'pbakaus/impeccable',
};

function runAddDesignSkillsSubcommand(args: Partial<ParsedArgs> = {}): void {
  p.intro(`${color.green(color.bold('Cadenz Design Skills Bridge (skills.sh)'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const requested = typeof args.skills === 'string' && args.skills.trim()
    ? args.skills.split(',').map((s) => s.trim()).filter(Boolean)
    : Object.keys(DESIGN_SKILL_CATALOG);

  const commands: Array<{ name: string; cmd: string[] }> = [];
  for (const name of requested) {
    const pkg = DESIGN_SKILL_CATALOG[name];
    if (!pkg) {
      p.log.warn(`Unknown design skill "${name}". Known: ${Object.keys(DESIGN_SKILL_CATALOG).join(', ')}`);
      continue;
    }
    commands.push({ name, cmd: ['skills', 'add', pkg, '-y'] });
  }

  if (commands.length === 0) {
    p.outro(color.yellow('No valid design skills selected.'));
    return;
  }

  if (!args.apply) {
    p.log.info('Dry-run (pass `--apply` to execute). External skills preserve their original licenses (CC-BY-4.0 / Apache-2.0 / MIT):');
    for (const item of commands) {
      p.log.message(`  npx ${item.cmd.join(' ')}`);
    }
    p.outro(color.dim('Run `cadenz add-design-skills --apply` to install into .agents/skills/.'));
    return;
  }

  for (const item of commands) {
    p.log.step(`Installing ${color.bold(item.name)} via skills.sh...`);
    const r = spawnSync('npx', ['--yes', ...item.cmd], { cwd: process.cwd(), stdio: 'inherit' });
    if (r.status !== 0) {
      p.log.warn(`Failed to install ${item.name} (exit ${r.status}).`);
    }
  }
  p.outro(color.green('Design skill composition finished.'));
}

function runStateSubcommand(config: CadenzConfig, args: Partial<ParsedArgs> = {}): void {
  const cwd = process.cwd();
  const localRt = join(cwd, config.cadenzDir, 'scripts', 'cadenz-rt.mjs');
  const bundledRt = resolveBundledRtScript();
  const rtPath = existsSync(localRt) ? localRt : bundledRt;

  if (args.migrate === true) {
    if (!existsSync(rtPath)) {
      throw new UserError('cadenz-rt.mjs not found — run `npm run build` or `cadenz --update`.');
    }
    const migrateArgs = [
      rtPath,
      'state',
      'migrate',
      '--root',
      cwd,
      '--cadenz-dir',
      config.cadenzDir,
      '--output-dir',
      config.outputDir,
      ...(args.cleanState === true ? ['--clean-state'] : []),
    ];
    const r = spawnSync(process.execPath, migrateArgs, { stdio: 'inherit' });
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  // JSONL-first (v7.4+): render STATE.md directly from events/*.jsonl without yq/bash.
  const eventsDir = join(cwd, config.outputDir, 'events');
  if (existsSync(eventsDir) && existsSync(rtPath)) {
    const rtArgs = [
      rtPath,
      'state',
      'digest',
      '--root',
      cwd,
      '--cadenz-dir',
      config.cadenzDir,
      '--output-dir',
      config.outputDir,
      ...(args.write === true ? ['--write'] : []),
    ];
    const r = spawnSync(process.execPath, rtArgs, { stdio: 'inherit' });
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }

  const scriptPath = join(cwd, config.cadenzDir, 'scripts', 'digest-state.sh');
  if (!existsSync(scriptPath)) {
    throw new UserError(
      `digest-state.sh not found at ${scriptPath}. Run \`npx cadenz --update\` to install it.`,
    );
  }
  const scriptArgs = args.write === true ? ['--write'] : [];
  const r = spawnSync('bash', [scriptPath, ...scriptArgs], { stdio: 'inherit' });
  if (r.status !== 0) {
    process.exitCode = r.status ?? 1;
  }
}

function runDisableSubcommand(config: CadenzConfig, args: Partial<ParsedArgs> = {}): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const local = args.local === true;
  const result = disableCadenz(config, process.cwd(), { local });

  if (result.action === 'mode-conflict') {
    p.log.error(
      `Cadenz is already disabled (${result.currentMode}). ` +
      `Run \`cadenz enable\` first to switch to ${result.requestedMode} mode.`,
    );
    process.exitCode = 1;
    return;
  }

  if (result.action === 'noop') {
    const modeLabel = result.mode === 'local' ? ' (local)' : '';
    p.log.warn(`Cadenz is already disabled${modeLabel}.`);
    p.outro(color.dim(`${result.total} skills suppressed. Run \`cadenz enable\` to restore routing.`));
    return;
  }

  if (result.mode === 'local') {
    p.log.success(`Disabled Cadenz locally — marker + gitignored config.local.yaml override, no team-wide changes.`);
    if (typeof result.gitignore?.added === 'number' && result.gitignore.added > 0) {
      p.log.message(color.dim(`Added ${result.gitignore.added} entrie(s) to ${result.gitignore.path}: \`${config.cadenzDir}/.DISABLED\`, \`${config.cadenzDir}/config.local.yaml\`.`));
    } else if (result.gitignore?.skipped === 'no-git') {
      p.log.message(color.dim(`Not a git repo — local artefacts won't be committed (no .git/).`));
    } else if (result.gitignore?.skipped === 'already-present') {
      p.log.message(color.dim('Gitignore already excludes the local artefacts.'));
    }
    p.outro(color.dim(`${result.total} skills total. Run \`cadenz enable\` to restore routing.`));
    return;
  }

  p.log.success(`Disabled Cadenz — ${result.newlySuppressed} newly suppressed, ${result.originallyFlagged} already opt-out.`);
  p.outro(color.dim(`${result.total} skills total. Run \`cadenz enable\` to restore routing.`));
}

function runEnableSubcommand(config: CadenzConfig): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const result = enableCadenz(config);
  if (result.action === 'noop') {
    p.log.warn('Cadenz is already enabled.');
    p.outro(color.dim(`${result.total} skills routing normally.`));
    return;
  }
  if (result.bestEffort) {
    p.log.warn('Snapshot missing — best-effort restore stripped the flag from all skills.');
  }
  p.log.success(`Enabled Cadenz — restored ${result.restored} skill${result.restored === 1 ? '' : 's'}, ${result.kept} kept opt-out.`);
  p.outro(color.dim(`${result.total} skills total.`));
}

function runStatusSubcommand(config: CadenzConfig): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const result = statusCadenz(config);
  if (result.state === 'no-install') {
    p.log.error(`No Cadenz installation at ${config.cadenzDir}.`);
    p.outro(color.dim('Run `cadenz` to scaffold one.'));
    process.exitCode = 1;
    return;
  }
  if (result.state === 'enabled') {
    p.log.success(`Cadenz is ${color.green('enabled')} — ${result.total} skills routing normally.`);
    p.outro(color.dim('Run `cadenz disable` to suppress natural-language routing.'));
    return;
  }
  if (result.state === 'disabled-stale') {
    p.log.warn(`Cadenz is ${color.yellow('disabled')} (stale snapshot — enable to recover).`);
    if (result.lastToggle) p.log.message(color.dim(`Last toggle: ${result.lastToggle}`));
    p.outro(color.dim(`${result.total} skills suppressed. Run \`cadenz enable\` to restore.`));
    return;
  }
  if (result.state === 'disabled-local') {
    p.log.success(`Cadenz is ${color.yellow('disabled')} (local) — marker only, ${result.total} skills unchanged.`);
    if (result.lastToggle) p.log.message(color.dim(`Last toggle: ${result.lastToggle}`));
    p.outro(color.dim('Run `cadenz enable` to restore routing.'));
    return;
  }
  p.log.success(
    `Cadenz is ${color.yellow('disabled')} — ${result.total} skills (${result.newlySuppressed} newly suppressed, ${result.originallyFlagged} already opt-out).`,
  );
  if (result.lastToggle) p.log.message(color.dim(`Last toggle: ${result.lastToggle}`));
  p.outro(color.dim('Run `cadenz enable` to restore routing.'));
}

function runSyncLogsSubcommand(config: CadenzConfig, args: ParsedArgs): void {
  const action = args.action;
  if (action !== 'prune') {
    console.error(
      `${color.red('Error:')} sync-logs requires an action. Known actions: prune`
    );
    console.error(color.dim('Example: cadenz sync-logs prune --apply'));
    throw new UserError(`Unknown sync-logs action: ${action || '(none)'}`);
  }

  const script = join(process.cwd(), config.cadenzDir, 'scripts/sync-log.sh');
  if (!existsSync(script)) {
    throw new UserError(
      `sync-log.sh not found at ${config.cadenzDir}/scripts/sync-log.sh — re-run \`cadenz --update\` to install it.`
    );
  }

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PRUNE_DRY_RUN: args.apply ? '0' : '1',
  };
  if (args.provider) env.PRUNE_PROVIDER_FILTER = String(args.provider);

  const label = args.apply ? color.green('APPLY') : color.dim('dry-run');
  const scope = args.provider ? ` provider=${args.provider}` : '';
  p.log.message(`sync-logs prune (${label})${scope}`);

  const result = spawnSync('bash', [script, 'prune'], {
    cwd: process.cwd(),
    env,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    throw new UserError(`sync-log.sh prune exited with code ${result.status}`);
  }
}

function uninstallHookFeature(
  config: CadenzConfig,
  { name, event, hookFragment, scriptRelPath }: UninstallHookSpec,
): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const settingsPath = join(process.cwd(), '.claude/settings.local.json');
  if (!existsSync(settingsPath)) {
    p.log.warn('No .claude/settings.local.json to uninstall from.');
    p.outro(color.dim(`${name}: nothing to do.`));
    return;
  }

  let parsed: SettingsFile;
  try {
    parsed = JSON.parse(readFileSync(settingsPath, 'utf-8')) as SettingsFile;
  } catch {
    p.log.error('settings.local.json is not valid JSON — refusing to edit.');
    process.exitCode = 1;
    return;
  }

  const entries = parsed?.hooks?.[event];
  if (!Array.isArray(entries) || entries.length === 0) {
    p.log.warn(`No ${event} hook entries found.`);
    p.outro(color.dim(`${name}: nothing to do.`));
    return;
  }

  let removed = 0;
  const filteredOuter: SettingsHookGroup[] = [];
  for (const handler of entries) {
    const inner = Array.isArray(handler.hooks) ? handler.hooks : [];
    const keptInner = inner.filter((hk) => {
      const cmd = String(hk.command || '');
      const isOurs = cmd.includes(hookFragment);
      if (isOurs) removed++;
      return !isOurs;
    });
    if (keptInner.length > 0) {
      filteredOuter.push({ ...handler, hooks: keptInner });
    }
  }

  if (parsed.hooks) {
    if (filteredOuter.length === 0) {
      delete parsed.hooks[event];
      if (Object.keys(parsed.hooks).length === 0) {
        delete parsed.hooks;
      }
    } else {
      parsed.hooks[event] = filteredOuter;
    }
  }

  writeFS(settingsPath, JSON.stringify(parsed, null, 2) + '\n', 'utf-8');
  if (isCodexTargeted()) {
    projectCodexSurface(config);
  }
  p.log.success(`Removed ${removed} Cadenz ${event} hook entr${removed === 1 ? 'y' : 'ies'} from settings.local.json.`);
  p.outro(color.dim(`${name} uninstalled. Hook script kept at ${scriptRelPath} — re-run install to re-enable.`));
}

function uninstallSessionStart(config: CadenzConfig): void {
  uninstallHookFeature(config, {
    name: 'session-start',
    event: 'SessionStart',
    hookFragment: `/${config.cadenzDir}/hooks/session-start.sh`,
    scriptRelPath: 'hooks/session-start.sh',
  });
}

function uninstallVisualCompanion(config: CadenzConfig): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const dir = join(process.cwd(), config.cadenzDir, 'visual-companion');
  if (!existsSync(dir)) {
    p.log.warn(`No visual-companion directory at ${color.dim(dir)}.`);
    p.outro(color.dim('visual-companion: nothing to do.'));
    return;
  }
  let isDir = false;
  try { isDir = statSync(dir).isDirectory(); } catch { /* missing */ }
  if (!isDir) {
    p.log.warn(`Skipping non-directory at ${color.dim(dir)}.`);
    p.outro(color.dim('visual-companion: nothing to do.'));
    return;
  }
  rmSync(dir, { recursive: true, force: true });
  p.log.success(`Removed ${color.dim(dir)}.`);
  p.outro(color.dim('visual-companion uninstalled.'));
}

async function confirmStatuslineOverwrite(args: ParsedArgs): Promise<boolean | null> {
  const settingsPath = join(process.cwd(), '.claude/settings.local.json');
  let existingStatusLine: { command?: string } | null = null;
  if (existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(settingsPath, 'utf-8')) as SettingsFile;
      existingStatusLine = parsed.statusLine || null;
    } catch {
      // Invalid JSON is not our problem here — mergeSettings will rewrite.
    }
  }

  if (!existingStatusLine) return true;
  const existingCmd = String(existingStatusLine.command || '');
  if (existingCmd.includes('/scripts/statusline.')) return true;

  if (args.yes) return true;

  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  p.log.warn(`Existing statusLine detected: ${color.dim(existingCmd.slice(0, 80))}`);
  const choice = await p.confirm({
    message: 'Overwrite the existing statusLine with the Cadenz statusline?',
    initialValue: false,
  });
  if (p.isCancel(choice) || choice === false) return null;
  return true;
}

function resolveCommandConfig(args: ParsedArgs): CadenzConfig {
  const cadenzDir = validateSafePath(args.cadenz || args.cadenzDir, '--cadenz') || DEFAULTS.cadenzDir;
  const existing = detectExisting(cadenzDir);

  return {
    ...DEFAULTS,
    ...(existing || {}),
    cadenzDir,
    outputDir: validateSafePath(args.output || args.outputDir, '--output') || existing?.outputDir || DEFAULTS.outputDir,
    cliVersion: CLI_VERSION,
  };
}

async function installFeature(
  name: string,
  templates: ScaffoldTemplateEntry[],
  config: CadenzConfig,
  options: ApplyTemplatesOptions = {},
): Promise<void> {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  p.log.step(`Installing ${color.bold(name)}...`);
  const stats = applyTemplates(templates, options);
  p.log.success(`${name} installed  ${color.green(`+${stats.created}`)} created  ${color.yellow(`↑${stats.updated}`)} updated  ${color.dim(`=${stats.skipped}`)} kept`);

  if (isCodexTargeted()) {
    const codex = projectCodexSurface(config);
    if (codex.written?.length) {
      p.log.message(color.dim(`Codex surface synced (${codex.written.join(', ')}).`));
    }
  }

  p.outro(color.dim(`Run \`cadenz doctor\` to verify the scaffold after installing ${name}.`));
}

function runCodexSubcommand(config: CadenzConfig): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  if (!isCodexTargeted()) {
    p.log.warn('No Codex marker found — create a `.codex/` or `.agents/` directory first.');
    p.outro(color.dim('mkdir .codex && cadenz codex  — projects skills, config.toml, hooks.json, AGENTS.md.'));
    return;
  }
  const result = projectCodexSurface(config);
  const written = result.written ?? [];
  const mcpServers = result.mcpServers ?? [];
  p.log.success(`Codex surface projected  ${color.dim('(' + (written.join(', ') || 'no changes') + ')')}`);
  if (mcpServers.length) p.log.message(color.dim(`MCP servers: ${mcpServers.join(', ')}`));
  p.log.message(color.dim(`Hooks: ${result.hooksEnabled ? 'enabled (codex_hooks)' : 'none wired'} · AGENTS.md: ${result.agentsAction} · skills repaired: ${result.symlinks?.repaired ?? 0}`));
  p.outro(color.dim('Validate with: python3 ~/.codex/skills/migrate-to-codex/scripts/migrate-to-codex.py --validate-target ./.codex/'));
}

function runSymlinkRepair(config: CadenzConfig): void {
  p.intro(`${color.green(color.bold('Cadenz'))} ${color.dim(`v${CLI_VERSION}`)}`);
  const result = repairSkillSymlinks(config);
  const afterSummary = summarizeSymlinkInspection(inspectInstallation(config).symlinkResults);

  for (const item of result.repaired.slice(0, 8)) {
    p.log.success(`Repaired ${color.dim(item.path)} → ${color.dim(item.target)}`);
  }
  if (result.repaired.length > 8) {
    p.log.message(color.dim(`...and ${result.repaired.length - 8} more symlinks`));
  }
  for (const item of result.skipped.slice(0, 5)) {
    p.log.warn(`Skipped ${color.dim(item.path)} because a real file/directory already exists there`);
  }

  p.note(
    [
      `Before: ok=${result.summary.ok} missing=${result.summary.missing} broken=${result.summary.broken} blocked=${result.summary.blocked}`,
      `After:  ok=${afterSummary.ok} missing=${afterSummary.missing} broken=${afterSummary.broken} blocked=${afterSummary.blocked}`,
    ].join('\n'),
    'Symlink repair'
  );

  p.outro(color.dim('Cadenz symlink check complete'));
}

function printDoctorReport(report: DoctorReport): void {
  p.intro(`${color.green(color.bold('Cadenz Doctor'))} ${color.dim(`v${CLI_VERSION}`)}`);
  for (const check of report.checks) {
    const icon = check.status === 'pass'
      ? color.green('✓')
      : check.status === 'warn'
        ? color.yellow('!')
        : color.red('x');
    const importance = check.required ? '' : color.dim(' (optional)');
    p.log.message(`${icon} ${color.bold(check.label)}${importance} — ${check.message}`);
    if (check.fix) {
      p.log.message(color.dim(`    fix: ${check.fix}`));
    }
  }
  if (report.exitCode === 0) {
    p.outro(color.green('Doctor passed — required Cadenz scaffold pieces look healthy.'));
  } else {
    p.outro(color.red('Doctor found required Cadenz issues.'));
    process.exitCode = report.exitCode;
  }
}

function applyTemplates(
  templates: ScaffoldTemplateEntry[],
  options: ApplyTemplatesOptions = {},
): ScaffoldStats {
  const overwrite = options.overwrite ?? true;
  const mergeSettingsOptions = options.mergeSettingsOptions || {};
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const tpl of templates) {
    const fullPath = join(process.cwd(), tpl.path);
    mkdirSync(dirname(fullPath), { recursive: true });

    if (tpl.type === 'symlink') {
      const target = tpl.target ?? '';
      let existingLink: Stats | null = null;
      try { existingLink = lstatSync(fullPath); } catch { /* absent */ }
      if (existingLink && existingLink.isSymbolicLink() && readlinkSync(fullPath) === target) {
        skipped++;
      } else if (existingLink && existingLink.isSymbolicLink()) {
        rmSync(fullPath, { force: true, recursive: true });
        symlinkSync(target, fullPath, 'dir');
        updated++;
      } else if (existingLink) {
        skipped++;
      } else {
        symlinkSync(target, fullPath, 'dir');
        created++;
      }
      continue;
    }

    const content = tpl.content ?? '';
    if (!existsSync(fullPath)) {
      writeFS(fullPath, content, 'utf-8');
      if (tpl.executable) chmodSync(fullPath, 0o755);
      created++;
      continue;
    }

    if (tpl.path.endsWith('settings.local.json')) {
      mergeSettings(fullPath, content, mergeSettingsOptions);
      updated++;
      continue;
    }

    if (!overwrite) {
      skipped++;
      continue;
    }

    writeFS(fullPath, content, 'utf-8');
    if (tpl.executable) chmodSync(fullPath, 0o755);
    updated++;
  }

  return { created, updated, skipped };
}

function uninstallPromptHooks(_config: CadenzConfig, marker: string): void {
  const settingsPath = join(process.cwd(), '.claude', 'settings.local.json');
  if (!existsSync(settingsPath)) {
    p.log.info('No .claude/settings.local.json found — nothing to uninstall.');
    return;
  }
  const settings = JSON.parse(readFileSync(settingsPath, 'utf-8')) as {
    hooks?: Record<string, Array<{ hooks?: Array<{ prompt?: string; command?: string }> }>>;
  };
  let removed = 0;
  if (settings.hooks) {
    for (const [event, groups] of Object.entries(settings.hooks)) {
      const next = groups.filter((group) => {
        const hasMarker = (group.hooks || []).some((h) => String(h.prompt || '').includes(marker));
        if (hasMarker) removed++;
        return !hasMarker;
      });
      if (next.length === 0) delete settings.hooks[event];
      else settings.hooks[event] = next;
    }
  }
  writeFS(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf-8');
  p.log.success(`Removed ${removed} semantic hook group(s) from .claude/settings.local.json.`);
}

function uninstallSandboxSetup(): void {
  const settingsPath = join(process.cwd(), '.claude', 'settings.local.json');
  if (!existsSync(settingsPath)) {
    p.log.info('No .claude/settings.local.json found — nothing to uninstall.');
    return;
  }
  const settings = JSON.parse(readFileSync(settingsPath, 'utf-8')) as {
    sandbox?: unknown;
    permissions?: { deny?: string[]; [key: string]: unknown };
  };
  delete settings.sandbox;
  if (settings.permissions?.deny) {
    const denySet = new Set<string>(DEFAULT_HARD_DENY_RULES);
    const remaining = settings.permissions.deny.filter((d) => !denySet.has(d));
    if (remaining.length === 0) delete settings.permissions.deny;
    else settings.permissions.deny = remaining;
  }
  writeFS(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf-8');
  p.log.success('Removed Cadenz sandbox & default deny rules from .claude/settings.local.json.');
}

function runSkillsSubcommand(config: CadenzConfig, args: ParsedArgs): void {
  const cwd = process.cwd();
  const reg = loadRetiredRegistry();
  const dryRun = args.dryRun === 'true';

  if (args.pruneRetired) {
    const result = pruneRetiredSkills(cwd, config.cadenzDir, reg, { dryRun });
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    const prefix = dryRun ? color.yellow('[DRY-RUN] ') : '';
    console.log(`${prefix}Cadenz retired-skill prune (${config.cadenzDir})`);
    console.log(`  Overrides migrated: ${result.migratedOverrides.length}`);
    for (const m of result.migratedOverrides) {
      console.log(`    - ${m.fromPath} → ${m.toPath} (${m.status})`);
    }
    console.log(`  Retired skill dirs: ${result.removedSkillDirs.length}`);
    console.log(`  Retired symlinks:   ${result.removedSymlinks.length}`);
    if (dryRun) {
      console.log(color.dim('Re-run without --dry-run to apply deletions.'));
    }
    return;
  }

  const installed = inspectInstalledSkillMode(cwd, config.cadenzDir, reg);
  const showCanonical = args.canonical || !args.retired;
  const showRetired = args.retired || !args.canonical;

  if (args.json) {
    console.log(
      JSON.stringify(
        {
          canonicalSince: reg.canonicalSince,
          compatRemovalTarget: reg.compatRemovalTarget,
          canonical: showCanonical ? reg.canonical : undefined,
          renamed: showRetired ? reg.renamed : undefined,
          installed,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (showCanonical) {
    console.log(color.bold(`Canonical v${reg.canonicalSince} skills (${reg.canonical.length}):`));
    for (const name of reg.canonical) {
      const present = installed.canonicalInstalled.includes(name) ? color.green('✓') : color.dim('·');
      console.log(`  ${present} ${name}`);
    }
  }

  if (showRetired) {
    if (showCanonical) console.log('');
    console.log(
      color.bold(
        `Superseded compatibility aliases (${reg.renamed.length}, disable-model-invocation: true, target removal v${reg.compatRemovalTarget}):`,
      ),
    );
    for (const r of reg.renamed) {
      const present = installed.retiredInstalled.includes(r.from) ? color.yellow('alias') : color.dim('pruned');
      console.log(`  [${present}] ${r.from.padEnd(22)} → ${color.cyan(r.to.padEnd(20))} ${color.dim(r.reason)}`);
    }
  }
}
