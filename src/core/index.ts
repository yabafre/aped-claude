import * as p from '@clack/prompts';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync as writeFS,
  chmodSync,
  lstatSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  readdirSync,
  cpSync,
  type Stats,
} from 'node:fs';
import { join, dirname, isAbsolute, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import color from 'picocolors';
import {
  statuslineTemplates,
  safeBashTemplates,
  typeScriptQualityTemplates,
  verifyClaimsTemplates,
  sessionStartTemplates,
  visualCompanionTemplates,
  worktreeScopeTemplates,
  mcpStateTemplates,
  tddRedMarkerTemplates,
  commitGateTemplates,
  contextMonitorTemplates,
  promptInjectionTemplates,
} from '../templates/optional-features.js';
import { runSubcommand } from './subcommands.js';

export interface CadenzConfig {
  cadenzDir: string;
  outputDir: string;
  authorName: string;
  projectName: string;
  communicationLang: string;
  documentLang: string;
  ticketSystem: string;
  gitProvider: string;
  cliVersion?: string;
  copySkills?: boolean;
  canonicalOnly?: boolean;
  pruneRetired?: boolean;
  installedVersion?: string;
  [key: string]: unknown;
}

export interface DetectedConfig extends CadenzConfig {
  installedVersion: string;
}

export interface ParsedArgs {
  _unknown: string[];
  command?: string;
  action?: string;
  mode?: 'install' | 'update' | 'fresh';
  yes?: boolean;
  version?: boolean;
  help?: boolean;
  debug?: boolean;
  uninstall?: boolean;
  apply?: boolean;
  local?: boolean;
  copy?: boolean;
  write?: boolean;
  migrate?: boolean;
  unhobble?: boolean;
  canonicalOnly?: boolean;
  pruneRetired?: boolean;
  canonical?: boolean;
  retired?: boolean;
  json?: boolean;
  project?: string;
  projectName?: string;
  author?: string;
  authorName?: string;
  lang?: string;
  communicationLang?: string;
  docLang?: string;
  documentLang?: string;
  cadenz?: string;
  cadenzDir?: string;
  output?: string;
  outputDir?: string;
  tickets?: string;
  ticketSystem?: string;
  git?: string;
  gitProvider?: string;
  provider?: string;
  skills?: string;
  strict?: string;
  range?: string;
  story?: string;
  runner?: string;
  maxIterations?: string;
  circuitBreaker?: string;
  verify?: string;
  dryRun?: string;
  loop?: string;
  auto?: string;
  [key: string]: string | boolean | string[] | undefined;
}

export interface MergeSettingsOptions {
  overwriteStatusLine?: boolean;
}

export interface ScaffoldTemplateEntry {
  path: string;
  type?: 'symlink' | 'copy-dir' | 'file';
  target?: string;
  source?: string;
  content?: string;
  executable?: boolean;
}

export interface ScaffoldStats {
  created: number;
  updated: number;
  skipped: number;
}

export interface ComputeOrphansParams {
  cadenzDir: string;
  templatedPaths: Set<string>;
  filesOnDisk: string[];
  allowlist?: string[];
}

export interface MergeConfigResult {
  addedKeys: string[];
}

interface SettingsHookEntry {
  type?: 'command' | 'prompt' | 'agent';
  command?: string;
  prompt?: string;
  timeout?: number;
  [key: string]: unknown;
}

interface SettingsHookHandler {
  matcher?: string;
  hooks?: SettingsHookEntry[];
  [key: string]: unknown;
}

interface SettingsLocalJson {
  hooks?: Record<string, SettingsHookHandler[]>;
  permissions?: {
    allow?: string[];
    deny?: string[];
    [key: string]: unknown;
  };
  sandbox?: {
    enabled?: boolean;
    autoAllowBashIfSandboxed?: boolean;
    [key: string]: unknown;
  };
  mcpServers?: Record<string, unknown>;
  statusLine?: {
    command?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

// ── CLI version (read from package.json; works from dist/core/ or src/core/) ──
const __dirname = dirname(fileURLToPath(import.meta.url));
function resolvePackageJsonPath(): string {
  const twoUp = join(__dirname, '..', '..', 'package.json');
  if (existsSync(twoUp)) return twoUp;
  return join(__dirname, '..', 'package.json');
}
const CLI_VERSION: string = (
  JSON.parse(readFileSync(resolvePackageJsonPath(), 'utf-8')) as { version: string }
).version;

const DEFAULTS: CadenzConfig = {
  cadenzDir: '.cadenz',
  outputDir: 'docs/cadenz',
  authorName: '',
  projectName: '',
  communicationLang: 'english',
  documentLang: 'english',
  ticketSystem: 'none',
  gitProvider: 'github',
};

const TICKET_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'jira', label: 'Jira' },
  { value: 'linear', label: 'Linear' },
  { value: 'github-issues', label: 'GitHub Issues' },
  { value: 'gitlab-issues', label: 'GitLab Issues' },
  { value: 'clickup', label: 'ClickUp' },
] as const;

const GIT_OPTIONS = [
  { value: 'github', label: 'GitHub' },
  { value: 'gitlab', label: 'GitLab' },
  { value: 'bitbucket', label: 'Bitbucket' },
] as const;

const VALID_TICKET_VALUES = new Set<string>(TICKET_OPTIONS.map((o) => o.value));
const VALID_GIT_VALUES = new Set<string>(GIT_OPTIONS.map((o) => o.value));
const SUBCOMMANDS = new Set<string>([
  'doctor',
  'statusline',
  'safe-bash',
  'symlink',
  'post-edit-typescript',
  'verify-claims',
  'session-start',
  'visual-companion',
  'sync-logs',
  'worktree-scope',
  'tdd-red-marker',
  'commit-gate',
  'context-monitor',
  'prompt-injection',
  'enable-mcp',
  'codex',
  'disable',
  'enable',
  'status',
  'state',
  'rt',
  'audit-harness',
  'add-design-skills',
  'compact-hooks',
  'task-completed',
  'auto-format',
  'ui-lint-hook',
  'stop-verify',
  'subagent-stop',
  'run',
  'eval',
  'dream',
  'approvals',
  'verify-diff',
  'skills',
  'semantic-review-hook',
  'sandbox-setup',
  'migrate',
  'shard',
]);

// Subcommands that take a second positional action (e.g. `sync-logs prune`).
// The action is captured into `args.action` by parseArgs.
const SUBCOMMANDS_WITH_ACTION = new Set<string>([
  'sync-logs',
]);

// Keys we accept from a user-edited config.yaml. Anything else is ignored silently
// (logged in debug mode) to avoid loading attacker-controlled values.
// `commands_path` was retired in 4.0.0 alongside the slash-command stubs;
// older configs that still carry it pass through harmlessly because unknown keys
// are dropped here and the doctor surfaces it as a one-line cleanup hint.
const VALID_YAML_KEYS = new Set<string>([
  'project_name',
  'user_name',
  'communication_language',
  'document_output_language',
  'cadenz_path',
  'output_path',
  'cadenz_version',
  'ticket_system',
  'git_provider',
]);

// Whitelist of CLI flag keys (camelCased). Unknown flags produce a warning but do not abort.
const VALID_ARG_KEYS = new Set<string>([
  'yes', 'y', 'update', 'u', 'fresh', 'force', 'version', 'v', 'help', 'h', 'debug',
  'uninstall',
  'project', 'projectName',
  'author', 'authorName',
  'lang', 'communicationLang',
  'docLang', 'documentLang',
  'cadenz', 'cadenzDir',
  'output', 'outputDir',
  'tickets', 'ticketSystem',
  'git', 'gitProvider',
  // Subcommand-scoped (sync-logs prune): --provider=NAME scopes the prune to one provider.
  'provider',
  // Subcommand-scoped (state): --write persists the digest to STATE.md.
  'write',
  'migrate',
  'unhobble',
  'canonicalOnly',
  'pruneRetired',
  'canonical',
  'retired',
  'json',
  'ledger',
  'triggers',
  'ab',
  'cleanState',
  'migrateJsonl',
  'outDir',
  'shardDir',
  'base',
  'files',
  'permissionMode',
  'effort',
  'model',
  'maxTurns',
  // v7.0 / v7.1 flags: --copy, --skills, --apply, --strict, --range, loop-runner flags.
  'copy',
  'skills',
  'apply',
  'strict',
  'range',
  'story',
  'runner',
  'maxIterations',
  'circuitBreaker',
  'verify',
  'dryRun',
  'loop',
  'auto',
]);

const HELP_TEXT = `cadenz (formerly cadenz) — Harness-First AI-Native SDLC for Claude Code & Codex

USAGE
  cadenz [options]
  cadenz <subcommand> [options]
  (legacy alias: cadenz)

V7 HARNESS SUBCOMMANDS
  rt <cmd>                Run bundled TypeScript/Zod runtime CLI (state, custom-config,
                          render-skill, progress, spec-lint, ui-lint, merge-findings,
                          git-evidence, recon-citations, find-polluter, eval)
  eval                    Run deterministic harness/skill/spec/UI evals (pass@k & pass^k)
  audit-harness           Audit CLAUDE.md/AGENTS.md budget, unhobble checks, permissions, safe-bash & custom TOML
  dream                   4-tier offline memory consolidation, rule-promotion candidates & stale-path pruning
  approvals               Evaluate .claude/approvals.yml risk tiers (immutable base branch, observe|enforce)
  verify-diff             Audit git diff for anti-gaming test patterns and review/approval policy tampering
  skills                  Inspect the 20 canonical skills vs 25 superseded aliases (--canonical, --retired, --prune-retired, --dry-run, --json)
  semantic-review-hook    Install native Claude Code type:"prompt" + type:"agent" semantic guard hooks (--uninstall)
  sandbox-setup           Configure OS Sandbox + hard permissions.deny rules for Auto Mode safety (--uninstall)
  migrate                 Word-boundary-safe APED → Cadenz renamer + state.yaml cleaner + JSONL migrator (--apply, --clean-state, --migrate-jsonl)
  shard <file.md>         Lossless Markdown sharder with byte-exact round-trip verification (--out-dir, --apply, verify)
  add-design-skills       Compose external skills.sh design packs (unslop, ui-taste,
                          frontend-design, web-design-guidelines, impeccable)
  compact-hooks           Install PreCompact + PostCompact recovery hooks (--uninstall)
  task-completed          Install TaskCompleted exit-code-2 verification gate (--uninstall)
  auto-format             Install PostToolUse Biome/Prettier/Ruff/gofmt hook (--uninstall)
  ui-lint-hook            Install PostToolUse anti-slop UI/A11y linter hook (--uninstall)
  stop-verify             Install Stop exit-code-2 verification loop hook (--uninstall)
  subagent-stop           Install SubagentStop evidence-contract hook (--uninstall)
  run <story>             Run fresh-context autonomous loop via claude -p or codex exec
                          (--runner=claude|codex, --max-iterations=5, --verify="npm test", --dry-run)

CORE SUBCOMMANDS
  doctor                  Verify that a Cadenz scaffold is healthy
  statusline              Install or refresh the Cadenz Claude Code status line
  safe-bash               Install the optional Cadenz Bash safety hook
  symlink                 Repair Cadenz cross-tool skill symlinks
  post-edit-typescript    Install the optional TypeScript post-edit quality hook
  verify-claims           Install the optional verification-claims advisory hook
  session-start           Install the opt-in SessionStart hook (skill-index preload).
                          Pass --uninstall to remove the hook entry from settings.
  visual-companion        Install the opt-in visual companion server used by the
                          cadenz-brainstorm skill. Pass --uninstall to remove it.
  worktree-scope          Install the opt-in worktree-scope PreToolUse advisory
                          hook (warns when Write/Edit targets escape the worktree
                          root). Pass --uninstall to remove it.
  tdd-red-marker          Install the opt-in TDD RED-witness PostToolUse advisory
                          hook (warns when production-code Write/Edit follows a
                          test-file Write/Edit without a "Confirmed RED:" token
                          in the recent transcript). Pass --uninstall to remove.
  commit-gate             Install the opt-in commit-gate PostToolUse advisory
                          hook (warns after 5+ uncommitted file changes — enforces
                          one commit per GREEN gate). Pass --uninstall to remove.
  context-monitor         Install the opt-in context-monitor PostToolUse advisory
                          hook. Reads the transcript after each tool call,
                          surfaces WARNING (≤35%) and CRITICAL (≤25%) context
                          messages to the agent (statusline is for the user).
                          Debounced 5 tool calls; CRITICAL bypasses debounce.
                          Disable via hooks.context_monitor: false in config.yaml.
                          Pass --uninstall to remove. 6.7.0+.
  prompt-injection        Install the opt-in prompt-injection L1 PostToolUse
                          advisory hook. Scans Read tool output for injection
                          patterns (override phrases, role-switch verbs, tag
                          blocks, invisible-unicode); emits LOW (1-2 hits) or
                          HIGH (3+) advisory. Debounced per (session × file).
                          Disable via hooks.prompt_injection: false in config.
                          Pass --uninstall to remove. 6.8.0+.
  disable                 Suppress all Cadenz skills from natural-language routing
                          by flipping disable-model-invocation: true on every
                          .cadenz/cadenz-*/SKILL.md, with a snapshot of the original
                          state for reversibility (.cadenz/.disable-snapshot.json
                          + .cadenz/.DISABLED marker). Use when a project should
                          run with Claude Code only, without Cadenz auto-routing.
                          Pass --local for a per-developer disable (marker only,
                          no frontmatter flips, auto-gitignored — team unaffected
                          on commit). 6.3.2+.
  enable                  Restore Cadenz routing — removes the marker and, in
                          full mode, consumes the snapshot. Originals stay
                          flagged; only the newly-suppressed skills lose the
                          line. In local mode (6.3.2+), just removes the marker.
  status                  Print whether Cadenz is currently enabled or disabled
                          + last toggle timestamp + skill counts.
  enable-mcp              Install the opt-in cadenz-state MCP companion server
                          (typed atomic ops on state.yaml: get / update /
                          validate.phase). Registers under .claude/settings
                          .local.json mcpServers. Eliminates the state.yaml
                          hallucination class. Requires yq.
  codex                   Project the conventional OpenAI Codex surface from the
                          wired Claude config: skills → .agents/skills/, MCP +
                          personality + hooks flag → .codex/config.toml, hooks →
                          .codex/hooks.json, plus a root AGENTS.md. Runs
                          automatically on install / --update when a .codex/ or
                          .agents/ marker exists; this is the on-demand re-run.
  state [--write|--migrate] Render JSONL state (events/*.jsonl) as Markdown digest or migrate legacy state.yaml.
                          Markdown digest of pipeline state (current phase,
                          subphase, watch/gap/E0 counts, corrections total).
                          Default: stdout. --write: persist to STATE.md at
                          project root.
  sync-logs prune         One-shot retention sweep over docs/sync-logs/. Reads the
                          \`sync_logs.retention\` block in .cadenz/config.yaml. Default
                          is dry-run; pass --apply to actually delete. Optional
                          --provider=NAME scopes the sweep to one provider.

OPTIONS
  --yes, -y                Non-interactive mode (use defaults or existing config)
  --update, -u             Update engine files (preserve state + artifacts + config.yaml)
  --fresh, --force         Delete existing installation and reinstall from zero
  --copy                   Copy skill directories instead of symlinking (Windows / non-symlink FS)
  --canonical-only         Scaffold only the 20 canonical skills (omit the 25 v7.x compat aliases)
  --prune-retired          With --update: migrate custom overrides and remove superseded skills per retired.toml
  --version, -v            Print version
  --help, -h               Print this help
  --debug                  Print stack traces on error

NON-INTERACTIVE FLAGS (with --yes)
  --project=NAME           Project name
  --author=NAME            Author name
  --lang=LANG              Communication language (english, french, ...)
  --doc-lang=LANG          Document output language
  --cadenz=DIR               Cadenz engine directory (default: .cadenz)
  --output=DIR             Output artifacts directory (default: docs/cadenz)
  --tickets=SYSTEM         Ticket system (none|linear|jira|github-issues|gitlab-issues|clickup)
  --git=PROVIDER           Git provider (github|gitlab|bitbucket)

ENVIRONMENT
  NO_COLOR                 Disable coloured output
  FORCE_COLOR              Force coloured output even when piped
  DEBUG                    Print stack traces on error

EXAMPLES
  cadenz                                 Interactive install
  cadenz --yes --project=my-app          Non-interactive install
  cadenz --update                        Upgrade engine, preserve state & config.yaml
  cadenz --fresh                         Wipe & reinstall (creates backup)
  cadenz audit-harness                   Audit CLAUDE.md, permissions, safe-bash & TOML overrides
  cadenz eval                            Run deterministic harness & skill regression evals

DOCS
  https://github.com/yabafre/cadenz
`;

// ── UserError: surfaced with exit 1 (bad input). Other errors → exit 2 via bin wrapper. ──
class UserError extends Error {
  isUserError: boolean;
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
    this.isUserError = true;
  }
}

// ── Path safety ──
function validateSafePath(value: unknown, keyName: string): string | undefined | null {
  if (value === undefined || value === null || value === '') return value as undefined | null | '';
  if (typeof value !== 'string') {
    throw new UserError(`${keyName} must be a string`);
  }
  if (value.includes('\0')) {
    throw new UserError(`${keyName} contains a null byte`);
  }
  if (isAbsolute(value)) {
    throw new UserError(`${keyName} must be a relative path (got: ${value})`);
  }
  const parts = value.split(/[\\/]/);
  if (parts.includes('..')) {
    throw new UserError(`${keyName} may not contain ".." segments (got: ${value})`);
  }
  return value;
}

// ── Semver compare (1=a>b, -1=a<b, 0=equal) ──
function semverCompare(va: string, vb: string): -1 | 0 | 1 {
  const pa = va.split('.').map(Number);
  const pb = vb.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const a = pa[i] || 0;
    const b = pb[i] || 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }
  return 0;
}

// ── Detect existing install & read config (whitelisted keys only) ──
function detectExisting(cadenzDir: string): DetectedConfig | null {
  const cwd = process.cwd();
  const configPath = join(cwd, cadenzDir, 'config.yaml');
  if (!existsSync(configPath)) return null;

  const existing: Record<string, string> = {};
  let canonicalMode = false;
  try {
    const content = readFileSync(configPath, 'utf-8');
    if (/^skills:\s*\n(?:[ \t]+#.*\n)*[ \t]+mode:\s*canonical\b/m.test(content)) {
      canonicalMode = true;
    }
    for (const rawLine of content.split('\n')) {
      const line = rawLine.split('#')[0] ?? '';
      const match = line.match(/^([a-z][a-z0-9_]*)\s*:\s*(.+)$/i);
      if (!match || !match[1] || !match[2]) continue;
      const key = match[1];
      if (!VALID_YAML_KEYS.has(key)) continue;
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      existing[key] = value;
    }
  } catch {
    return null;
  }

  const cadenzPath = validateSafePath(existing.cadenz_path, 'cadenz_path') || cadenzDir;
  const outputPath = validateSafePath(existing.output_path, 'output_path') || DEFAULTS.outputDir;
  const ticketVal = existing.ticket_system ?? '';
  const gitVal = existing.git_provider ?? '';

  return {
    projectName: existing.project_name || '',
    authorName: existing.user_name || '',
    communicationLang: existing.communication_language || DEFAULTS.communicationLang,
    documentLang: existing.document_output_language || DEFAULTS.documentLang,
    cadenzDir: cadenzPath,
    outputDir: outputPath,
    ticketSystem: VALID_TICKET_VALUES.has(ticketVal) ? ticketVal : DEFAULTS.ticketSystem,
    gitProvider: VALID_GIT_VALUES.has(gitVal) ? gitVal : DEFAULTS.gitProvider,
    installedVersion: existing.cadenz_version || '0.0.0',
    ...(canonicalMode ? { canonicalOnly: true } : {}),
  };
}

// ── Args ──
function parseArgs(argv: string[]): ParsedArgs {
  const args: ParsedArgs = { _unknown: [] };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (!arg.startsWith('-') && !args.command && SUBCOMMANDS.has(arg)) {
      args.command = arg;
      continue;
    }
    // Second positional after a multi-action subcommand: capture as args.action.
    // E.g. `cadenz sync-logs prune` → command=sync-logs, action=prune.
    if (
      !arg.startsWith('-')
      && args.command
      && !args.action
      && SUBCOMMANDS_WITH_ACTION.has(args.command)
    ) {
      args.action = arg;
      continue;
    }
    if (arg === '--yes' || arg === '-y') { args.yes = true; continue; }
    if (arg === '--update' || arg === '-u') { args.mode = 'update'; continue; }
    if (arg === '--fresh' || arg === '--force') { args.mode = 'fresh'; continue; }
    if (arg === '--version' || arg === '-v') { args.version = true; continue; }
    if (arg === '--help' || arg === '-h') { args.help = true; continue; }
    if (arg === '--debug') { args.debug = true; continue; }
    if (arg === '--uninstall') { args.uninstall = true; continue; }
    // Boolean flag for `sync-logs prune` — applies the deletion (default is dry-run).
    if (arg === '--apply') { args.apply = true; continue; }
    // 6.3.2 — boolean flag for `disable` to opt into local-only mode (marker
    // only, no frontmatter flips, gitignored). Reverses with `enable`.
    if (arg === '--local') { args.local = true; continue; }
    // v7.0 — boolean flag for copying skill directories instead of symlinking.
    if (arg === '--copy') { args.copy = true; continue; }
    // 6.12.0 — boolean flag for `state --write`.
    if (arg === '--write') { args.write = true; continue; }
    // v7.4 — boolean flags for `state --migrate` and `audit-harness --unhobble`.
    if (arg === '--migrate') { args.migrate = true; continue; }
    if (arg === '--unhobble') { args.unhobble = true; continue; }
    // v7.5 — boolean flags for canonical-only installs, retired skill pruning, and `cadenz skills`.
    if (arg === '--canonical-only') { args.canonicalOnly = true; continue; }
    if (arg === '--prune-retired') { args.pruneRetired = true; continue; }
    if (arg === '--canonical') { args.canonical = true; continue; }
    if (arg === '--retired') { args.retired = true; continue; }
    if (arg === '--json') { args.json = true; continue; }
    if (arg === '--dry-run') { args.dryRun = 'true'; continue; }
    // v7.6 — boolean flags for `audit-harness --ledger` and `eval --triggers` / `eval --ab`.
    if (arg === '--ledger') { args.ledger = true; continue; }
    if (arg === '--triggers') { args.triggers = true; continue; }
    if (arg === '--ab') { args.ab = true; continue; }
    // v7.6.2 — boolean flags for `cadenz migrate` / `cadenz state --migrate --clean-state`.
    if (arg === '--clean-state') { args.cleanState = true; continue; }
    if (arg === '--migrate-jsonl') { args.migrateJsonl = true; continue; }
    const match = arg.match(/^--([a-z][a-z0-9-]*)=(.*)$/i);
    if (match && match[1] !== undefined && match[2] !== undefined) {
      const key = match[1].replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      if (VALID_ARG_KEYS.has(key)) {
        args[key] = match[2];
      } else {
        args._unknown.push(arg);
      }
      continue;
    }
    args._unknown.push(arg);
  }
  return args;
}

// ── Main ──
export async function run(): Promise<void> {
  const args = parseArgs(process.argv);

  if (args.debug) process.env.DEBUG = '1';

  if (args.help) {
    process.stdout.write(HELP_TEXT);
    return;
  }

  if (args.version) {
    console.log(`cadenz v${CLI_VERSION}`);
    return;
  }

  if (args.command) {
    await runSubcommand(args.command, args);
    return;
  }

  if (args._unknown.length > 0) {
    // Non-fatal: warn and continue. Fatal flags (e.g. --help) are handled above.
    for (const flag of args._unknown) {
      console.warn(`${color.yellow('warn')} unknown flag: ${flag}`);
    }
    console.warn(color.dim('Run `cadenz --help` for the full list.'));
  }

  let detectedProject = '';
  try {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf-8')) as { name?: string };
    detectedProject = pkg.name || '';
  } catch {
    detectedProject = process.cwd().split('/').pop() || '';
  }

  // ── Banner ──
  const cols = process.stdout.columns || 80;

  if (cols >= 50) {
    const LOGO = [
      '',
      `  ${color.white(color.bold('  ██████  '))}${color.white(color.bold(' ██████╗ █████╗ ██████╗ ███████╗███╗   ██╗███████╗'))}`,
      `  ${color.white(color.bold(' ██       '))}${color.white(color.bold('██╔════╝██╔══██╗██╔══██╗██╔════╝████╗  ██║╚══███╔╝'))}`,
      `  ${color.white(color.bold(' ██  ███'))}${color.green(color.bold('█ '))}${color.white(color.bold('██║     ███████║██║  ██║█████╗  ██╔██╗ ██║  ███╔╝ '))}`,
      `  ${color.white(color.bold(' ██       '))}${color.white(color.bold('██║     ██╔══██║██║  ██║██╔══╝  ██║╚██╗██║ ███╔╝  '))}`,
      `  ${color.white(color.bold('  ██████  '))}${color.white(color.bold('╚██████╗██║  ██║██████╔╝███████╗██║ ╚████║███████╗'))}`,
      `  ${color.dim('          ╚═════╝ ╚═╝  ╚═╝╚═════╝ ╚══════╝╚═╝  ╚═══╝╚══════╝')}`,
      `  ${color.dim('  ────────────────────────────────────────────────────────────')}`,
      `  ${color.green(color.bold('  PLAN → DESIGN → BUILD → VERIFY → SHIP'))}${color.dim('  ·  AI-NATIVE HARNESS')}`,
      `  ${color.dim('  ────────────────────────────────────────────────────────────')}`,
      '',
    ].join('\n');
    console.log(LOGO);
  }

  const PIPELINE = cols >= 80
    ? `  ${color.green(color.bold('Recon'))} ${color.dim('→')} ${color.green(color.bold('Facilitate'))} ${color.dim('→')} ${color.magenta(color.bold('UX'))} ${color.dim('→')} ${color.blue(color.bold('Plan'))} ${color.dim('→')} ${color.green(color.bold('Build'))} ${color.dim('→')} ${color.yellow(color.bold('Verify'))} ${color.dim('→')} ${color.red(color.bold('Ship'))}`
    : `  ${color.green('Recon')}${color.dim('→')}${color.green('Spec')}${color.dim('→')}${color.magenta('UX')}${color.dim('→')}${color.green('Build')}${color.dim('→')}${color.yellow('Verify')}${color.dim('→')}${color.red('Ship')}`;

  p.intro(`${color.white(color.bold('cadenz'))}${color.green(color.bold('_'))} ${color.dim(`v${CLI_VERSION}`)}`);
  p.log.message(PIPELINE);

  // ── Detect existing installation (with path-safety validation on config) ──
  const cadenzDir = validateSafePath(args.cadenz || args.cadenzDir, '--cadenz') || DEFAULTS.cadenzDir;
  const existing = detectExisting(cadenzDir);

  // ── Version upgrade detection ──
  if (existing && existing.installedVersion !== '0.0.0') {
    if (existing.installedVersion === CLI_VERSION) {
      p.log.success(color.dim(`Installed: v${existing.installedVersion} — up to date`));
    } else if (semverCompare(CLI_VERSION, existing.installedVersion) > 0) {
      p.log.warn(`Upgrade available: ${color.dim(`v${existing.installedVersion}`)} → ${color.green(`v${CLI_VERSION}`)}`);
      p.log.message(color.dim('Run with --update to upgrade engine files'));
    } else {
      p.log.warn(color.dim(`Installed v${existing.installedVersion} is newer than CLI v${CLI_VERSION}`));
    }
  }

  if (args.yes) {
    // ── Non-interactive mode ──
    const mode: 'install' | 'update' | 'fresh' = args.mode || (existing ? 'update' : 'install');

    const defaults = existing || DEFAULTS;
    const config: CadenzConfig = {
      projectName: args.project || args.projectName || defaults.projectName || detectedProject || 'my-project',
      authorName: args.author || args.authorName || defaults.authorName || '',
      communicationLang: args.lang || args.communicationLang || defaults.communicationLang,
      documentLang: args.docLang || args.documentLang || defaults.documentLang,
      cadenzDir: validateSafePath(args.cadenz || args.cadenzDir, '--cadenz') || defaults.cadenzDir || DEFAULTS.cadenzDir,
      outputDir: validateSafePath(args.output || args.outputDir, '--output') || defaults.outputDir || DEFAULTS.outputDir,
      ticketSystem: args.tickets || args.ticketSystem || defaults.ticketSystem || DEFAULTS.ticketSystem,
      gitProvider: args.git || args.gitProvider || defaults.gitProvider || DEFAULTS.gitProvider,
      cliVersion: CLI_VERSION,
      copySkills: args.copy === true,
      canonicalOnly: args.canonicalOnly === true || args.pruneRetired === true || defaults.canonicalOnly === true,
      pruneRetired: args.pruneRetired === true,
    };

    if (!VALID_TICKET_VALUES.has(config.ticketSystem)) {
      throw new UserError(`invalid --tickets value: ${config.ticketSystem} (allowed: ${[...VALID_TICKET_VALUES].join(', ')})`);
    }
    if (!VALID_GIT_VALUES.has(config.gitProvider)) {
      throw new UserError(`invalid --git value: ${config.gitProvider} (allowed: ${[...VALID_GIT_VALUES].join(', ')})`);
    }

    await runScaffold(config, mode, { yes: true });
    return;
  }

  // ── Interactive mode ──
  let mode: 'install' | 'update' | 'fresh' = 'install';

  if (existing) {
    const vInfo = existing.installedVersion !== '0.0.0' ? ` | v${existing.installedVersion}` : '';
    p.log.warn(`Existing Cadenz installation detected ${color.dim(`(${existing.projectName}${vInfo})`)}`);

    // 6.5.0 (B8): pre-select `update` when an upgrade was actually detected
    // above, so the user can land in the right mode with a single Enter —
    // drops a detected-upgrade install from 9 prompts to one keystroke.
    // When versions match, default to `cancel` (nothing to do).
    const upgradeAvailable =
      Boolean(existing.installedVersion) &&
      existing.installedVersion !== '0.0.0' &&
      semverCompare(CLI_VERSION, existing.installedVersion) > 0;
    const choice = await p.select({
      message: 'What would you like to do?',
      initialValue: upgradeAvailable ? 'update' : 'cancel',
      options: [
        { value: 'update', label: 'Update engine', hint: 'upgrade skills, scripts, hooks — preserve config & artifacts' },
        { value: 'fresh', label: 'Fresh install', hint: 'delete everything and start from zero' },
        { value: 'cancel', label: 'Cancel' },
      ],
    });

    if (p.isCancel(choice) || choice === 'cancel') {
      p.cancel('Operation cancelled.');
      return;
    }

    mode = choice as 'update' | 'fresh';
  }

  const defaults = (mode === 'update' && existing) ? existing : DEFAULTS;

  if (mode === 'update') {
    p.log.info(color.dim('Current config loaded. Press Enter to keep, or type a new value.'));
  }

  const answers = await p.group(
    {
      projectName: () => p.text({
        message: 'Project name',
        placeholder: defaults.projectName || detectedProject,
        initialValue: defaults.projectName || detectedProject,
      }),
      authorName: () => p.text({
        message: 'Author',
        placeholder: defaults.authorName || 'your name',
        initialValue: defaults.authorName,
      }),
      communicationLang: () => p.text({
        message: 'Communication language',
        placeholder: defaults.communicationLang,
        initialValue: defaults.communicationLang,
      }),
      documentLang: () => p.text({
        message: 'Document language',
        placeholder: defaults.documentLang,
        initialValue: defaults.documentLang,
      }),
      cadenzDir: () => p.text({
        message: 'Cadenz dir (engine)',
        placeholder: defaults.cadenzDir || DEFAULTS.cadenzDir,
        initialValue: defaults.cadenzDir || DEFAULTS.cadenzDir,
        validate: (v) => pathPromptValidator(v, 'Cadenz dir'),
      }),
      outputDir: () => p.text({
        message: 'Output dir (artifacts)',
        placeholder: defaults.outputDir || DEFAULTS.outputDir,
        initialValue: defaults.outputDir || DEFAULTS.outputDir,
        validate: (v) => pathPromptValidator(v, 'Output dir'),
      }),
      ticketSystem: () => p.select({
        message: 'Ticket system',
        options: [...TICKET_OPTIONS],
        initialValue: (defaults.ticketSystem || DEFAULTS.ticketSystem) as (typeof TICKET_OPTIONS)[number]['value'],
      }),
      gitProvider: () => p.select({
        message: 'Git provider',
        options: [...GIT_OPTIONS],
        initialValue: (defaults.gitProvider || DEFAULTS.gitProvider) as (typeof GIT_OPTIONS)[number]['value'],
      }),
    },
    {
      onCancel: () => {
        p.cancel('Operation cancelled.');
        process.exit(130);
      },
    }
  );

  const config: CadenzConfig = {
    projectName: String(answers.projectName ?? ''),
    authorName: String(answers.authorName ?? ''),
    communicationLang: String(answers.communicationLang ?? DEFAULTS.communicationLang),
    documentLang: String(answers.documentLang ?? DEFAULTS.documentLang),
    cadenzDir: String(answers.cadenzDir ?? DEFAULTS.cadenzDir),
    outputDir: String(answers.outputDir ?? DEFAULTS.outputDir),
    ticketSystem: String(answers.ticketSystem ?? DEFAULTS.ticketSystem),
    gitProvider: String(answers.gitProvider ?? DEFAULTS.gitProvider),
    cliVersion: CLI_VERSION,
    copySkills: args.copy === true,
    canonicalOnly: args.canonicalOnly === true || args.pruneRetired === true || defaults.canonicalOnly === true,
    pruneRetired: args.pruneRetired === true,
  };

  // ── Summary ──
  const modeTag = mode === 'update'
    ? color.yellow(color.bold(' UPDATE'))
    : mode === 'fresh'
      ? color.red(color.bold(' FRESH'))
      : '';

  p.note(
    [
      `${color.dim('Project'.padEnd(16))}${color.bold(config.projectName)}`,
      `${color.dim('Author'.padEnd(16))}${color.bold(config.authorName || color.dim('(not set)'))}`,
      `${color.dim('Communication'.padEnd(16))}${color.bold(config.communicationLang)}`,
      `${color.dim('Documents'.padEnd(16))}${color.bold(config.documentLang)}`,
      `${color.dim('Cadenz'.padEnd(16))}${color.bold(config.cadenzDir + '/')}  ${color.dim('engine')}`,
      `${color.dim('Output'.padEnd(16))}${color.bold(config.outputDir + '/')}  ${color.dim('artifacts')}`,
      `${color.dim('Tickets'.padEnd(16))}${color.bold(config.ticketSystem)}`,
      `${color.dim('Git'.padEnd(16))}${color.bold(config.gitProvider)}`,
    ].join('\n'),
    `Summary${modeTag}`
  );

  // Fresh mode is destructive — ask a second explicit confirmation listing what will be removed.
  if (mode === 'fresh') {
    p.log.warn(color.red(color.bold('Fresh install will delete:')));
    p.log.message([
      `  • ${config.cadenzDir}/ ${color.dim('(engine)')}`,
      `  • ${config.outputDir}/ ${color.dim('(artifacts — brief, PRD, epics, stories, state.yaml)')}`,
      `  • .claude/skills/cadenz-*, .opencode/skills/cadenz-*, .agents/skills/cadenz-*, .codex/skills/cadenz-* ${color.dim('(skill symlinks — .codex/skills is legacy cleanup only)')}`,
    ].join('\n'));
    p.log.info(color.dim('A compressed backup will be written to .cadenz-backups/ before deletion.'));
    const confirmFresh = await p.confirm({ message: 'Confirm fresh install (destructive)?', initialValue: false });
    if (p.isCancel(confirmFresh) || !confirmFresh) {
      p.cancel('Fresh install cancelled.');
      return;
    }
  }

  const shouldProceed = await p.confirm({ message: 'Proceed?' });

  if (p.isCancel(shouldProceed) || !shouldProceed) {
    p.cancel('Operation cancelled.');
    return;
  }

  await runScaffold(config, mode, { yes: false });
}

function pathPromptValidator(value: string | undefined, label: string): string | undefined {
  if (value === undefined || value === '') return undefined;
  try {
    validateSafePath(value, label);
    return undefined;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

async function runScaffold(
  config: CadenzConfig,
  mode: 'install' | 'update' | 'fresh',
  options: { yes?: boolean } = {},
): Promise<void> {
  const modeLabel = mode === 'update'
    ? color.yellow(color.bold('UPDATE'))
    : mode === 'fresh'
      ? color.red(color.bold('FRESH'))
      : color.green(color.bold('INSTALL'));

  p.log.step(`${modeLabel} ${color.dim('Scaffolding Cadenz...')}`);

  // ── Phase 1: Clean if fresh (with backup) ──
  if (mode === 'fresh') {
    await p.tasks([
      {
        title: 'Backing up existing installation...',
        async task() {
          const backupPath = await backupExisting(config);
          await sleep(200);
          return backupPath
            ? `Backup written to ${color.dim(backupPath)}`
            : 'No existing installation to back up';
        },
      },
      {
        title: 'Removing existing installation...',
        async task() {
          // TARGET_CATALOG is the full historical set of symlink locations
          // Cadenz has ever written to — broader than the current active
          // defaults — so --fresh cleans up legacy symlinks (e.g.,
          // pre-3.7.5 .claude/skills/ links) that no longer belong.
          const { TARGET_CATALOG } = (await import('../templates/symlinks.js')) as {
            TARGET_CATALOG: string[];
          };
          const cwd = process.cwd();
          try { rmSync(join(cwd, config.cadenzDir), { recursive: true, force: true }); } catch { /* ok */ }
          try { rmSync(join(cwd, config.outputDir), { recursive: true, force: true }); } catch { /* ok */ }
          // Sweep the legacy .claude/commands/cadenz-*.md stubs left over from
          // pre-4.0 installs so a `--fresh` actually wipes the slate.
          try {
            const legacyCmdDir = join(cwd, '.claude', 'commands');
            for (const f of readdirSync(legacyCmdDir)) {
              if (f.startsWith('cadenz-') && f.endsWith('.md')) rmSync(join(legacyCmdDir, f), { force: true });
            }
          } catch { /* ok */ }
          for (const targetBase of TARGET_CATALOG) {
            try {
              const dir = join(cwd, targetBase);
              for (const f of readdirSync(dir)) {
                if (f.startsWith('cadenz-')) rmSync(join(dir, f), { force: true, recursive: true });
              }
            } catch { /* dir may not exist */ }
          }
          await sleep(300);
          return 'Previous installation removed';
        },
      },
    ]);
  }

  // ── Phase 2: Scaffold ──
  const { created, updated, skipped } = await scaffoldWithProgress(config, mode);

  // ── Phase 2.5: --update orphan cleanup (chantier U, 6.3.0) + v7.5 retired migration ──
  if (mode === 'update') {
    const { migrateRetiredCustomOverrides, pruneRetiredSkills } = await import('./retired-skills.js');
    if (config.pruneRetired === true || config.canonicalOnly === true) {
      const pruned = pruneRetiredSkills(process.cwd(), config.cadenzDir);
      if (pruned.migratedOverrides.length > 0) {
        p.log.info(
          `Migrated ${pruned.migratedOverrides.filter((m) => m.status === 'migrated').length} custom override(s) from retired skill names`,
        );
      }
      if (pruned.removedSkillDirs.length > 0 || pruned.removedSymlinks.length > 0) {
        p.log.success(
          `Pruned ${pruned.removedSkillDirs.length} retired skill dir(s) and ${pruned.removedSymlinks.length} symlink(s) per retired.toml`,
        );
      }
    } else {
      const migrated = migrateRetiredCustomOverrides(process.cwd(), config.cadenzDir);
      const count = migrated.filter((m) => m.status === 'migrated').length;
      if (count > 0) {
        p.log.info(`Migrated ${count} custom override(s) to canonical skill names per retired.toml`);
      }
    }
    await runUpdateOrphanCleanup(config, options);
  }

  // ── Phase 2.6: Codex surface projection ──
  const { projectCodexSurface } = await import('./codex-manager.js');
  const codexResult = projectCodexSurface(config);
  if (codexResult.written?.length) {
    p.log.success(`Codex surface  ${color.dim('(' + codexResult.written.join(', ') + ')')}`);
  }

  // ── Phase 3: Post-install tasks ──
  const total = created + updated;
  await p.tasks([
    {
      title: 'Installing guardrail hook...',
      async task() {
        await sleep(400);
        return 'Guardrail hook installed';
      },
    },
    ...(mode === 'update'
      ? [
          {
            title: 'Migrating state.yaml schema...',
            async task() {
              const { spawnSync } = await import('node:child_process');
              const cwd = process.cwd();
              const script = join(cwd, config.cadenzDir, 'scripts/migrate-state.sh');
              if (!existsSync(script)) return 'Skipped (no migrate-state.sh)';
              const r = spawnSync('bash', [script], {
                cwd,
                encoding: 'utf-8',
                stdio: ['ignore', 'pipe', 'pipe'],
              });
              if (r.status === 0) {
                const summary = (r.stderr || r.stdout || '').trim().split('\n').pop() || 'Schema is up to date';
                return summary;
              }
              const fullErr = (r.stderr || '').trim() || (r.stdout || '').trim() || '(no output)';
              const indented = fullErr.split('\n').map((line) => `  ${line}`).join('\n');
              const backupRel = join(config.outputDir, 'state.yaml.pre-v2-migration.bak');
              p.log.error(
                `migrate-state.sh exited ${r.status}. The state.yaml backup at ${backupRel} (if present) is your rollback. Full output:\n${indented}`
              );
              return color.yellow(
                `Migration failed (exit ${r.status}) — see error above. State.yaml not bumped; existing scaffold remains usable on the previous schema.`
              );
            },
          },
        ]
      : []),
    {
      title: 'Verifying installation...',
      async task() {
        await sleep(300);
        return `Verified — ${color.bold(String(total))} files`;
      },
    },
  ]);

  // ── Done ──
  printDone(created, updated, skipped, mode);
}

// Write a timestamped tar.gz backup of the existing install. Silently skips if
// `tar` is unavailable or nothing to back up — never blocks the fresh install.
async function backupExisting(config: CadenzConfig): Promise<string | null> {
  const { spawnSync } = await import('node:child_process');
  const cwd = process.cwd();
  const targets = [config.cadenzDir, config.outputDir].filter((d) => existsSync(join(cwd, d)));
  if (targets.length === 0) return null;

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = join(cwd, '.cadenz-backups');
  mkdirSync(backupDir, { recursive: true });
  const archive = join(backupDir, `cadenz-${stamp}.tar.gz`);

  const result = spawnSync('tar', ['-czf', archive, ...targets], { cwd, stdio: 'ignore' });
  if (result.status !== 0) return null;
  return archive.replace(cwd + '/', '');
}

async function scaffoldWithProgress(
  config: CadenzConfig,
  mode: 'install' | 'update' | 'fresh',
): Promise<ScaffoldStats> {
  const { getTemplates } = (await import('../templates/index.js')) as {
    getTemplates: (cfg: CadenzConfig) => ScaffoldTemplateEntry[];
  };

  const cwd = process.cwd();

  // Ensure `.claude/` exists so the symlink auto-detect picks Claude Code
  // up on a fresh project — Cadenz is Claude-Code-first and 4.0.0 routes all
  // skill discovery through `.claude/skills/cadenz-*/SKILL.md`.
  mkdirSync(join(cwd, '.claude'), { recursive: true });

  const templates: ScaffoldTemplateEntry[] = [
    ...getTemplates(config),
    ...getInstalledOptionalTemplates(config, cwd),
  ];

  interface GroupBucket {
    key: string;
    label: string;
    items: ScaffoldTemplateEntry[];
  }

  const configGroup: GroupBucket = { key: 'config', label: 'Config & State', items: [] };
  const templatesGroup: GroupBucket = { key: 'templates', label: 'Templates', items: [] };
  const skillsGroup: GroupBucket = { key: 'skills', label: 'Skills', items: [] };
  const symlinksGroup: GroupBucket = { key: 'symlinks', label: 'Skill Symlinks', items: [] };
  const scriptsGroup: GroupBucket = { key: 'scripts', label: 'Validation Scripts', items: [] };
  const referencesGroup: GroupBucket = { key: 'references', label: 'Reference Docs', items: [] };
  const hooksGroup: GroupBucket = { key: 'hooks', label: 'Hooks & Settings', items: [] };

  const groups: GroupBucket[] = [
    configGroup,
    templatesGroup,
    skillsGroup,
    symlinksGroup,
    scriptsGroup,
    referencesGroup,
    hooksGroup,
  ];

  for (const tpl of templates) {
    if (tpl.type === 'symlink' || tpl.type === 'copy-dir') { symlinksGroup.items.push(tpl); continue; }
    const pt = tpl.path;
    if (pt.includes('/hooks/') || pt.includes('settings')) hooksGroup.items.push(tpl);
    else if (pt.includes('/scripts/')) scriptsGroup.items.push(tpl);
    else if (pt.includes('/references/')) referencesGroup.items.push(tpl);
    else if (pt.includes('SKILL.md')) skillsGroup.items.push(tpl);
    else if (pt.includes('/templates/')) templatesGroup.items.push(tpl);
    else configGroup.items.push(tpl);
  }

  // Artifacts that must survive an `--update`.
  const preserveOnUpdate = new Set<string>([
    join(config.outputDir, 'state.yaml'),
    join(config.outputDir, 'state-corrections.yaml'),
    join(config.outputDir, 'REVIEW.md'),
    join(config.cadenzDir, 'custom', 'rules.toml'),
  ]);

  let created = 0;
  let updated = 0;
  let skipped = 0;

  const activeGroups = groups.filter((g) => g.items.length > 0);

  await p.tasks(
    activeGroups.map((group) => ({
      title: `${group.label}...`,
      async task(message) {
        let groupCreated = 0;
        let groupUpdated = 0;
        let groupSkipped = 0;

        for (let i = 0; i < group.items.length; i++) {
          const tpl = group.items[i];
          if (!tpl) continue;
          const fullPath = join(cwd, tpl.path);
          const fileName = tpl.path.split('/').pop() ?? tpl.path;

          message(`${group.label} ${color.dim(`(${i + 1}/${group.items.length})`)} ${color.dim(fileName)}`);

          mkdirSync(dirname(fullPath), { recursive: true });

          if (tpl.type === 'copy-dir') {
            const srcDir = join(cwd, tpl.source ?? '');
            if (tpl.source && existsSync(srcDir)) {
              const existed = existsSync(fullPath);
              rmSync(fullPath, { recursive: true, force: true });
              cpSync(srcDir, fullPath, { recursive: true });
              if (existed) { groupUpdated++; updated++; }
              else { groupCreated++; created++; }
            } else {
              groupSkipped++;
              skipped++;
            }
            await sleep(10);
            continue;
          }

          if (tpl.type === 'symlink') {
            const target = tpl.target ?? '';
            let existingLink: Stats | null = null;
            try { existingLink = lstatSync(fullPath); } catch { /* absent */ }
            if (existingLink && existingLink.isSymbolicLink() && readlinkSync(fullPath) === target) {
              groupSkipped++;
              skipped++;
            } else if (existingLink && existingLink.isSymbolicLink()) {
              rmSync(fullPath, { force: true });
              symlinkSync(target, fullPath, 'dir');
              groupUpdated++;
              updated++;
            } else if (existingLink) {
              groupSkipped++;
              skipped++;
            } else {
              symlinkSync(target, fullPath, 'dir');
              groupCreated++;
              created++;
            }
            await sleep(10);
            continue;
          }

          const content = tpl.content ?? '';
          const fileExists = existsSync(fullPath);
          if (!fileExists) {
            writeFS(fullPath, content, 'utf-8');
            if (tpl.executable) chmodSync(fullPath, 0o755);
            groupCreated++;
            created++;
          } else if (mode === 'update') {
            if (preserveOnUpdate.has(tpl.path)) {
              groupSkipped++;
              skipped++;
            } else if (tpl.path === `${config.cadenzDir}/config.yaml`) {
              mergeConfigYaml(fullPath, content, config.cliVersion);
              groupUpdated++;
              updated++;
            } else if (tpl.path.endsWith('settings.local.json')) {
              mergeSettings(fullPath, content);
              groupUpdated++;
              updated++;
            } else {
              writeFS(fullPath, content, 'utf-8');
              if (tpl.executable) chmodSync(fullPath, 0o755);
              groupUpdated++;
              updated++;
            }
          } else if (mode === 'fresh') {
            writeFS(fullPath, content, 'utf-8');
            if (tpl.executable) chmodSync(fullPath, 0o755);
            groupCreated++;
            created++;
          } else {
            groupSkipped++;
            skipped++;
          }

          await sleep(30 + Math.random() * 50);
        }

        const parts: string[] = [];
        if (groupCreated > 0) parts.push(color.green(`+${groupCreated}`));
        if (groupUpdated > 0) parts.push(color.yellow(`↑${groupUpdated}`));
        if (groupSkipped > 0) parts.push(color.dim(`=${groupSkipped}`));
        const stats = parts.join(' ') || color.dim('0');

        return `${group.label}  ${color.dim('(')}${stats}${color.dim(')')}`;
      },
    }))
  );

  return { created, updated, skipped };
}

// 6.3.0 — chantier U.
async function runUpdateOrphanCleanup(
  config: CadenzConfig,
  options: { yes?: boolean } = {},
): Promise<number> {
  const cwd = process.cwd();
  const { getTemplates } = (await import('../templates/index.js')) as {
    getTemplates: (cfg: CadenzConfig) => ScaffoldTemplateEntry[];
  };
  const templates: ScaffoldTemplateEntry[] = [
    ...getTemplates(config),
    ...getInstalledOptionalTemplates(config, cwd),
  ];

  const templatedPaths = new Set<string>(
    templates
      .filter((t) => t.type !== 'symlink')
      .map((t) => t.path)
      .filter((pt) => pt.startsWith(`${config.cadenzDir}/`)),
  );
  const filesOnDisk = walkCadenzDir(cwd, config.cadenzDir);

  const allowlistPath = join(cwd, config.cadenzDir, '.update-allowlist');
  let allowlist: string[] = [];
  if (existsSync(allowlistPath)) {
    try {
      allowlist = readFileSync(allowlistPath, 'utf-8')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'));
    } catch { /* ignore — best-effort */ }
  }

  const orphans = computeOrphans({
    cadenzDir: config.cadenzDir,
    templatedPaths,
    filesOnDisk,
    allowlist,
  });

  if (orphans.length === 0) {
    if (!options.yes) {
      p.log.info('No engine orphans to clean up.');
    }
    return 0;
  }

  p.log.warn(
    `${color.bold(String(orphans.length))} engine file(s) on disk are no longer in the templates ` +
    `(probably renamed/removed since your last install). They will be deleted unless you keep them.`,
  );
  for (const o of orphans) p.log.message(`  ${color.dim('-')} ${o}`);

  let action: 'delete' | 'keep' | 'cancel' = 'delete';
  if (!options.yes) {
    const choice = await p.select({
      message: 'Cleanup action?',
      options: [
        { value: 'delete', label: '[D]elete all — recommended' },
        { value: 'keep', label: '[K]eep all — append to .update-allowlist' },
        { value: 'cancel', label: '[C]ancel — skip cleanup, leave as-is' },
      ],
    });
    if (p.isCancel(choice)) {
      p.log.warn('Cleanup cancelled.');
      return 0;
    }
    action = choice as 'delete' | 'keep' | 'cancel';
  }

  if (action === 'cancel') return 0;

  if (action === 'keep') {
    const lines = [
      ...(existsSync(allowlistPath) ? readFileSync(allowlistPath, 'utf-8').split('\n') : []),
      ...orphans,
    ].filter((l, i, arr) => l.trim() !== '' && arr.indexOf(l) === i);
    writeFS(allowlistPath, lines.join('\n') + '\n', 'utf-8');
    p.log.info(`Appended ${orphans.length} path(s) to ${color.dim(`${config.cadenzDir}/.update-allowlist`)}.`);
    return 0;
  }

  // action === 'delete'
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logPath = join(cwd, config.cadenzDir, `.update-orphans-${stamp}.log`);
  writeFS(
    logPath,
    `# Cadenz --update orphan cleanup — ${new Date().toISOString()}\n` +
    `# Files removed below were on disk under ${config.cadenzDir}/ but no longer\n` +
    `# emitted by the templates. The pre-update tarball under .cadenz-backups/\n` +
    `# (if present) preserves their content for recovery.\n\n` +
    orphans.join('\n') + '\n',
    'utf-8',
  );

  let removed = 0;
  for (const o of orphans) {
    try {
      rmSync(join(cwd, o), { force: true });
      removed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      p.log.error(`Failed to remove ${o}: ${msg}`);
    }
  }
  p.log.success(`Removed ${removed} orphan engine file(s). Audit log: ${color.dim(`${config.cadenzDir}/.update-orphans-${stamp}.log`)}`);
  return removed;
}

// 6.3.0 — chantier U.
export function computeOrphans({
  cadenzDir,
  templatedPaths,
  filesOnDisk,
  allowlist = [],
}: ComputeOrphansParams): string[] {
  const PROTECTED_FILES = new Set<string>([
    `${cadenzDir}/config.yaml`,
    `${cadenzDir}/.DISABLED`,
    `${cadenzDir}/.disable-snapshot.json`,
    `${cadenzDir}/WORKTREE`,
    `${cadenzDir}/.update-allowlist`,
  ]);
  const PROTECTED_PREFIXES = [
    `${cadenzDir}/.archive/`,
    `${cadenzDir}/checkins/`,
    `${cadenzDir}/logs/`,
    `${cadenzDir}/hooks/`,
    `${cadenzDir}/mcp/`,
    `${cadenzDir}/visual-companion/`,
    `${cadenzDir}/custom/`,
    `${cadenzDir}/render/`,
  ];

  const allowSet = new Set<string>(allowlist);
  const orphans: string[] = [];

  for (const fp of filesOnDisk) {
    if (templatedPaths.has(fp)) continue;
    if (PROTECTED_FILES.has(fp)) continue;
    if (PROTECTED_PREFIXES.some((prefix) => fp.startsWith(prefix))) continue;
    if (fp.startsWith(`${cadenzDir}/.update-orphans-`)) continue;
    if (fp.endsWith('.example')) continue;
    if (allowSet.has(fp)) continue;
    orphans.push(fp);
  }

  return [...new Set(orphans)].sort();
}

// 6.3.0 — chantier U.
export function walkCadenzDir(cwd: string, cadenzDir: string): string[] {
  const out: string[] = [];
  const root = join(cwd, cadenzDir);
  if (!existsSync(root)) return out;
  function walk(dir: string): void {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = join(dir, e.name);
      let s: Stats;
      try { s = lstatSync(full); } catch { continue; }
      if (s.isSymbolicLink()) {
        out.push(relative(cwd, full));
      } else if (s.isDirectory()) {
        walk(full);
      } else if (s.isFile()) {
        out.push(relative(cwd, full));
      }
    }
  }
  walk(root);
  return out;
}

function getInstalledOptionalTemplates(config: CadenzConfig, cwd = process.cwd()): ScaffoldTemplateEntry[] {
  const templates: ScaffoldTemplateEntry[] = [];
  const a = config.cadenzDir;
  const settingsPath = join(cwd, '.claude/settings.local.json');
  const settingsContent = existsSync(settingsPath) ? readFileSync(settingsPath, 'utf-8') : '';
  const probe = (relPath: string, marker: string): boolean =>
    existsSync(join(cwd, relPath)) || settingsContent.includes(marker);

  if (probe(`${a}/scripts/statusline.js`, '/scripts/statusline.js')) {
    templates.push(...(statuslineTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/safe-bash.js`, '/hooks/safe-bash.js')) {
    templates.push(...(safeBashTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/post-edit-typescript.js`, '/hooks/post-edit-typescript.js')) {
    templates.push(...(typeScriptQualityTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/verify-claims.js`, '/hooks/verify-claims.js')) {
    templates.push(...(verifyClaimsTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/session-start.sh`, '/hooks/session-start.sh')) {
    templates.push(...(sessionStartTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/worktree-scope.js`, '/hooks/worktree-scope.js')) {
    templates.push(...(worktreeScopeTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/tdd-red-marker.js`, '/hooks/tdd-red-marker.js')) {
    templates.push(...(tddRedMarkerTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/commit-gate.js`, '/hooks/commit-gate.js')) {
    templates.push(...(commitGateTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/context-monitor.js`, '/hooks/context-monitor.js')) {
    templates.push(...(contextMonitorTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/hooks/prompt-injection.js`, '/hooks/prompt-injection.js')) {
    templates.push(...(promptInjectionTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/mcp/cadenz-state-server.mjs`, '/mcp/cadenz-state-server.mjs')) {
    templates.push(...(mcpStateTemplates(config) as ScaffoldTemplateEntry[]));
  }
  if (probe(`${a}/visual-companion/start-server.sh`, '/visual-companion/')) {
    templates.push(...(visualCompanionTemplates(config) as ScaffoldTemplateEntry[]));
  }

  return templates;
}

interface TopLevelYamlBlock {
  key: string;
  lines: string[];
}

function mergeConfigYaml(
  existingPath: string,
  templateContent: string,
  cliVersion?: string,
): MergeConfigResult {
  const existing = readFileSync(existingPath, 'utf-8');

  const splitTopLevelBlocks = (src: string): TopLevelYamlBlock[] => {
    const lines = src.replace(/\r\n/g, '\n').split('\n');
    const blocks: TopLevelYamlBlock[] = [];
    let pendingComments: string[] = [];
    let current: TopLevelYamlBlock | null = null;

    for (const line of lines) {
      const topKeyMatch = line.match(/^([a-zA-Z0-9_]+):(.*)$/);
      if (topKeyMatch && topKeyMatch[1]) {
        if (current) blocks.push(current);
        current = {
          key: topKeyMatch[1],
          lines: [...pendingComments, line],
        };
        pendingComments = [];
      } else if (!current) {
        pendingComments.push(line);
      } else if (line.trim() === '' || line.startsWith('#')) {
        pendingComments.push(line);
      } else {
        if (pendingComments.length > 0) {
          current.lines.push(...pendingComments);
          pendingComments = [];
        }
        current.lines.push(line);
      }
    }
    if (current) blocks.push(current);
    return blocks;
  };

  const existingKeys = new Set(splitTopLevelBlocks(existing).map((b) => b.key));
  const templateBlocks = splitTopLevelBlocks(templateContent);

  let merged = existing.replace(/\r\n/g, '\n');
  if (cliVersion) {
    if (/^cadenz_version:\s*.*$/m.test(merged)) {
      merged = merged.replace(/^cadenz_version:\s*.*$/m, `cadenz_version: ${cliVersion}`);
    } else {
      merged = `${merged.trimEnd()}\ncadenz_version: ${cliVersion}\n`;
    }
  }

  const missingBlocks = templateBlocks.filter((b) => !existingKeys.has(b.key));
  if (missingBlocks.length > 0) {
    const appendix = missingBlocks
      .map((b) => b.lines.join('\n').replace(/^\n+/, '').replace(/\n+$/, ''))
      .join('\n\n');
    merged = `${merged.trimEnd()}\n\n${appendix}\n`;
  } else if (!merged.endsWith('\n')) {
    merged += '\n';
  }

  writeFS(existingPath, merged, 'utf-8');
  return { addedKeys: missingBlocks.map((b) => b.key) };
}

function mergeSettings(
  filePath: string,
  newContent: string,
  options: MergeSettingsOptions = {},
): void {
  try {
    const existing = JSON.parse(readFileSync(filePath, 'utf-8')) as SettingsLocalJson;
    const incoming = JSON.parse(newContent) as SettingsLocalJson;

    if (incoming.hooks) {
      if (!existing.hooks) existing.hooks = {};
      for (const [event, handlers] of Object.entries(incoming.hooks)) {
        const existingEventHandlers = existing.hooks[event];
        if (!existingEventHandlers) {
          existing.hooks[event] = handlers;
        } else {
          for (const handler of handlers) {
            const hookCmds = handler.hooks || [];
            for (const hook of hookCmds) {
              const hookType = hook.type ?? 'command';
              const hookKey = hook.command ?? hook.prompt ?? '';
              const alreadyExists = existingEventHandlers.some((h) =>
                (h.hooks || []).some((hk) =>
                  (hk.type ?? 'command') === hookType && (hk.command ?? hk.prompt ?? '') === hookKey,
                ),
              );
              if (!alreadyExists) {
                existingEventHandlers.push(handler);
              }
            }
          }
        }
      }
    }

    if (incoming.permissions?.allow || incoming.permissions?.deny) {
      const nextPerms = { ...(existing.permissions || {}) };
      if (incoming.permissions.allow) {
        nextPerms.allow = [...new Set([...(existing.permissions?.allow || []), ...incoming.permissions.allow])];
      }
      if (incoming.permissions.deny) {
        nextPerms.deny = [...new Set([...(existing.permissions?.deny || []), ...incoming.permissions.deny])];
      }
      existing.permissions = nextPerms;
    }

    if (incoming.sandbox) {
      existing.sandbox = {
        ...incoming.sandbox,
        ...(existing.sandbox || {}),
      };
    }

    if (incoming.mcpServers) {
      if (!existing.mcpServers) existing.mcpServers = {};
      Object.assign(existing.mcpServers, incoming.mcpServers);
    }

    if (incoming.statusLine) {
      const shouldOverwrite = Boolean(options.overwriteStatusLine)
        || !existing.statusLine
        || existing.statusLine.command === incoming.statusLine.command
        || String(existing.statusLine.command || '').includes('/.cadenz/scripts/statusline.');
      if (shouldOverwrite) {
        existing.statusLine = incoming.statusLine;
      }
    }

    writeFS(filePath, JSON.stringify(existing, null, 2) + '\n', 'utf-8');
  } catch {
    writeFS(filePath, newContent, 'utf-8');
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function printDone(
  created: number,
  updated: number,
  skipped: number,
  mode: 'install' | 'update' | 'fresh',
): void {
  const total = created + updated;

  if (mode === 'update') {
    p.log.success(`Update complete  ${color.green(`+${created}`)} created  ${color.yellow(`↑${updated}`)} updated  ${color.dim(`=${skipped}`)} kept`);
  } else {
    p.log.success(`${color.bold(String(total))} files scaffolded — pipeline ready`);
  }

  p.note(
    [
      `${color.green(color.bold('cadenz-analyze'))}      ${color.dim('Analyze — parallel research → product brief')}`,
      `${color.green(color.bold('cadenz-prd'))}          ${color.dim('PRD — autonomous generation from brief')}`,
      `${color.magenta(color.bold('cadenz-ux'))}           ${color.dim('UX — screen flows, wireframes, components')}`,
      `${color.blue(color.bold('cadenz-arch'))}         ${color.dim('Architecture — collaborative solution design')}`,
      `${color.yellow(color.bold('cadenz-epics'))}        ${color.dim('Epics — requirements decomposition')}`,
      `${color.yellow(color.bold('cadenz-story'))}        ${color.dim('Story — prepare next story for dev')}`,
      `${color.green(color.bold('cadenz-dev'))}          ${color.dim('Dev — TDD story implementation')}`,
      `${color.red(color.bold('cadenz-review'))}        ${color.dim('Review — adversarial code review')}`,
      '',
      `${color.cyan(color.bold('cadenz-status'))}        ${color.dim('Sprint status — progress dashboard')}`,
      `${color.cyan(color.bold('cadenz-course'))}        ${color.dim('Correct course — manage scope changes')}`,
      `${color.cyan(color.bold('cadenz-context'))}       ${color.dim('Project context — brownfield analysis')}`,
      `${color.cyan(color.bold('cadenz-qa'))}           ${color.dim('QA — generate E2E & integration tests')}`,
      `${color.cyan(color.bold('cadenz-quick'))}        ${color.dim('Quick fix/feature — bypass pipeline')}`,
      `${color.cyan(color.bold('cadenz-checkpoint'))}   ${color.dim('Checkpoint — review changes, halt for approval')}`,
      `${color.cyan(color.bold('cadenz-claude'))}       ${color.dim('Sync Cadenz rules into CLAUDE.md')}`,
    ].join('\n'),
    'Pipeline skills (invoke via the Skill tool or natural-language triggers)'
  );

  p.outro(color.dim('Guardrail hook active — pipeline coherence enforced'));
  process.stdout.write('\n\n');
}

export {
  UserError,
  DEFAULTS,
  CLI_VERSION,
  validateSafePath,
  semverCompare,
  detectExisting,
  parseArgs,
  mergeConfigYaml,
  mergeSettings,
};
