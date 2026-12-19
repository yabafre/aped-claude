// Unhobble Prompt & Harness Auditor (v7.4).
// Detects common scaffolding anti-patterns that inflate cost or degrade
// frontier models without adding accuracy:
//   1. ALL-CAPS booster density (IMPORTANT, MUST, CRITICAL, NEVER, MANDATORY, IRON LAW)
//   2. Scripted reasoning / runtime trigger keywords (ultrathink, think hard, <brainstorm>)
//   3. Redundant verification rituals ("double-check your work", "verify twice")
//   4. Hardcoded directory tree dumps in CLAUDE.md / AGENTS.md
//   5. Duplicate instructions across CLAUDE.md and AGENTS.md (prefer @AGENTS.md)
//   6. Hard-rule classification suggestions (prose -> deny rule / hook / CI)
//   7. Harness substrate posture (deny rules, OS sandbox, PostToolUse hook storm, state split-brain)
//   8. Orphan "* 2.*" duplicate files in the project tree.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface UnhobbleFinding {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  category:
    | 'boosters'
    | 'reasoning-scaffold'
    | 'verification-ritual'
    | 'folder-dump'
    | 'duplicate-instructions'
    | 'hard-rule-classification'
    | 'harness-substrate'
    | 'orphan-duplicates'
    | 'stale-reference';
  file: string;
  line?: number;
  message: string;
  suggestion: string;
}

export interface HardRuleClassification {
  file: string;
  line: number;
  rule: string;
  recommendedLayer: 'deny-rule' | 'hook' | 'ci-check' | 'prose-judgment';
  reason: string;
}

export type LedgerDisposition = 'retain' | 'rewrite' | 'relocate' | 'automate' | 'delete';

export interface InstructionLedgerEntry {
  file: string;
  line: number;
  text: string;
  disposition: LedgerDisposition;
  reason: string;
  missingPaths?: string[];
}

export interface UnhobbleAuditReport {
  ok: boolean;
  filesScanned: number;
  totalLines: number;
  boosterCount: number;
  boosterDensityPer1k: number;
  findings: UnhobbleFinding[];
  hardRules: HardRuleClassification[];
  instructionLedger?: InstructionLedgerEntry[];
  summary: {
    high: number;
    medium: number;
    low: number;
    info: number;
  };
}

const BOOSTER_RE = /\b(IMPORTANT|CRITICAL|MUST|NEVER|MANDATORY|FORBIDDEN|IRON LAW)\b/g;
const REASONING_SCAFFOLD_RE = /\b(ultrathink|ultra-think|think hard|think harder|think deeply|megathink)\b|<brainstorm>|<thinking>/i;
const VERIFICATION_RITUAL_RE = /\b(double[- ]check your work|always verify twice|re-?read every file before answering|check your answer twice)\b/i;
const TREE_DUMP_RE = /[├└]──\s+\S+/;
const HARD_RULE_LINE_RE = /^\s*[-*]\s+.*\b(never|always|must|do not|don't|forbid)\b/i;

function classifyHardRule(rule: string): { layer: HardRuleClassification['recommendedLayer']; reason: string } {
  const lower = rule.toLowerCase();
  if (/\b(\.env|secret|credential|force push|reset --hard|rm -rf|drop table|delete|production|push to main|commit secrets)\b/.test(lower)) {
    return {
      layer: 'deny-rule',
      reason: 'Irreversible or security-boundary action — enforce via permissions.deny or PreToolUse hook.',
    };
  }
  if (/\b(format|prettier|biome|eslint|lint|typecheck|tsc|import order|trailing|semicolon|indent|ui-lint)\b/.test(lower)) {
    return {
      layer: 'hook',
      reason: 'Deterministic style/static rule — enforce via PostToolUse formatter/linter hook or CI instead of prompt prose.',
    };
  }
  if (/\b(test|coverage|build|migration|schema|ci|pr|changelog|lockfile)\b/.test(lower)) {
    return {
      layer: 'ci-check',
      reason: 'Verifiable repo invariant — enforce via required CI check or Stop/TaskCompleted verification gate.',
    };
  }
  return {
    layer: 'prose-judgment',
    reason: 'Requires architectural or contextual judgment — keep as plain sentence explaining WHY.',
  };
}

function collectFiles(dir: string, exts: string[], out: string[] = [], maxDepth = 4, depth = 0): string[] {
  if (!existsSync(dir) || depth > maxDepth) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git' || entry === 'dist') continue;
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      collectFiles(full, exts, out, maxDepth, depth + 1);
    } else if (exts.some((e) => entry.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

export function buildInstructionLedger(projectRoot: string): InstructionLedgerEntry[] {
  const entries: InstructionLedgerEntry[] = [];
  const pathRefRe = /`((?:src|tests|docs|scripts|\.claude|\.cadenz)\/[A-Za-z0-9._/@-]+)`/g;

  for (const rootDoc of ['CLAUDE.md', 'AGENTS.md']) {
    const abs = join(projectRoot, rootDoc);
    if (!existsSync(abs)) continue;
    const lines = readFileSync(abs, 'utf-8').split('\n');
    lines.forEach((raw, idx) => {
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('```') || trimmed.startsWith('<!--')) return;
      if (!/^[-*]\s+/.test(trimmed) && !/^\d+\.\s+/.test(trimmed)) return;

      const lineNo = idx + 1;
      const missingPaths: string[] = [];
      let m: RegExpExecArray | null;
      pathRefRe.lastIndex = 0;
      while ((m = pathRefRe.exec(trimmed)) !== null) {
        const ref = m[1]!;
        if (ref.includes('*') || ref.includes('<') || ref.includes('{')) continue;
        if (!existsSync(join(projectRoot, ref))) missingPaths.push(ref);
      }

      if (missingPaths.length > 0) {
        entries.push({
          file: rootDoc,
          line: lineNo,
          text: trimmed.slice(0, 120),
          disposition: 'delete',
          reason: `References missing path(s): ${missingPaths.join(', ')}`,
          missingPaths,
        });
        return;
      }

      if (REASONING_SCAFFOLD_RE.test(trimmed) || VERIFICATION_RITUAL_RE.test(trimmed)) {
        entries.push({
          file: rootDoc,
          line: lineNo,
          text: trimmed.slice(0, 120),
          disposition: 'delete',
          reason: 'Scripted reasoning or redundant verification ritual — remove and control depth via effort.',
        });
        return;
      }

      const ruleClass = classifyHardRule(trimmed);
      if (ruleClass.layer !== 'prose-judgment') {
        entries.push({
          file: rootDoc,
          line: lineNo,
          text: trimmed.slice(0, 120),
          disposition: 'automate',
          reason: `Move to deterministic ${ruleClass.layer}: ${ruleClass.reason}`,
        });
        return;
      }

      if (BOOSTER_RE.test(trimmed)) {
        entries.push({
          file: rootDoc,
          line: lineNo,
          text: trimmed.slice(0, 120),
          disposition: 'rewrite',
          reason: 'Contains ALL-CAPS booster — rewrite in calm prose explaining why.',
        });
        return;
      }

      if (trimmed.length > 220) {
        entries.push({
          file: rootDoc,
          line: lineNo,
          text: trimmed.slice(0, 120),
          disposition: 'relocate',
          reason: 'Long domain-specific directive — relocate to path-scoped `.claude/rules/*.md`.',
        });
        return;
      }

      entries.push({
        file: rootDoc,
        line: lineNo,
        text: trimmed.slice(0, 120),
        disposition: 'retain',
        reason: 'Concise contextual directive.',
      });
    });
  }

  return entries;
}

export function runUnhobbleAudit(opts: {
  projectRoot: string;
  cadenzDir?: string;
  outputDir?: string;
  includeLedger?: boolean;
}): UnhobbleAuditReport {
  const cadenzDir = opts.cadenzDir ?? '.cadenz';
  const outputDir = opts.outputDir ?? 'docs/cadenz';
  const findings: UnhobbleFinding[] = [];
  const hardRules: HardRuleClassification[] = [];

  const targetFiles: string[] = [];
  for (const rootDoc of ['CLAUDE.md', 'AGENTS.md']) {
    const p = join(opts.projectRoot, rootDoc);
    if (existsSync(p)) targetFiles.push(p);
  }
  collectFiles(join(opts.projectRoot, '.claude', 'rules'), ['.md'], targetFiles, 2);
  collectFiles(join(opts.projectRoot, '.claude', 'agents'), ['.md'], targetFiles, 2);

  let totalLines = 0;
  let boosterCount = 0;

  for (const fp of targetFiles) {
    const rel = relative(opts.projectRoot, fp).replace(/\\/g, '/');
    const content = readFileSync(fp, 'utf-8');
    const lines = content.split('\n');
    totalLines += lines.length;

    let fileBoosters = 0;
    let treeLines = 0;

    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      const matches = line.match(BOOSTER_RE);
      if (matches) {
        fileBoosters += matches.length;
        boosterCount += matches.length;
      }
      if (REASONING_SCAFFOLD_RE.test(line)) {
        findings.push({
          id: `reasoning-scaffold:${rel}:${lineNo}`,
          severity: 'HIGH',
          category: 'reasoning-scaffold',
          file: rel,
          line: lineNo,
          message: `Scripted reasoning / trigger phrase detected: "${line.trim().slice(0, 80)}".`,
          suggestion: 'Remove scripted thinking tags or trigger words; control depth via native `effort` level.',
        });
      }
      if (VERIFICATION_RITUAL_RE.test(line)) {
        findings.push({
          id: `verification-ritual:${rel}:${lineNo}`,
          severity: 'MEDIUM',
          category: 'verification-ritual',
          file: rel,
          line: lineNo,
          message: `Redundant verification ritual detected: "${line.trim().slice(0, 80)}".`,
          suggestion: 'Replace prose double-checking rituals with an objective verification command or Stop/CI gate.',
        });
      }
      if (TREE_DUMP_RE.test(line)) {
        treeLines += 1;
      }
      if ((rel === 'CLAUDE.md' || rel === 'AGENTS.md') && HARD_RULE_LINE_RE.test(line)) {
        const cls = classifyHardRule(line);
        hardRules.push({
          file: rel,
          line: lineNo,
          rule: line.trim().slice(0, 140),
          recommendedLayer: cls.layer,
          reason: cls.reason,
        });
      }
    });

    if (fileBoosters >= 4) {
      findings.push({
        id: `boosters:${rel}`,
        severity: fileBoosters >= 10 ? 'HIGH' : 'MEDIUM',
        category: 'boosters',
        file: rel,
        message: `${fileBoosters} ALL-CAPS booster tokens (IMPORTANT/MUST/CRITICAL/NEVER) in ${rel}.`,
        suggestion: 'Rewrite as normal sentences explaining WHY each constraint matters; use native `effort` instead of shouting.',
      });
    }

    if ((rel === 'CLAUDE.md' || rel === 'AGENTS.md') && treeLines >= 4) {
      findings.push({
        id: `folder-dump:${rel}`,
        severity: 'MEDIUM',
        category: 'folder-dump',
        file: rel,
        message: `${treeLines} directory-tree lines found in ${rel}.`,
        suggestion: 'Remove static folder dumps — the agent reads the repository directly and static trees drift quickly.',
      });
    }
  }

  // Check CLAUDE.md vs AGENTS.md duplication
  const claudeMdPath = join(opts.projectRoot, 'CLAUDE.md');
  const agentsMdPath = join(opts.projectRoot, 'AGENTS.md');
  if (existsSync(claudeMdPath) && existsSync(agentsMdPath)) {
    const cRaw = readFileSync(claudeMdPath, 'utf-8');
    const aRaw = readFileSync(agentsMdPath, 'utf-8');
    if (!cRaw.includes('@AGENTS.md')) {
      const cBullets = new Set(
        cRaw.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- ') && l.length > 25),
      );
      let dupCount = 0;
      for (const l of aRaw.split('\n')) {
        if (cBullets.has(l.trim())) dupCount += 1;
      }
      if (dupCount >= 3) {
        findings.push({
          id: 'duplicate-instructions:CLAUDE.md+AGENTS.md',
          severity: 'MEDIUM',
          category: 'duplicate-instructions',
          file: 'CLAUDE.md',
          message: `${dupCount} duplicate rule lines appear in both CLAUDE.md and AGENTS.md.`,
          suggestion: 'Keep one canonical AGENTS.md and reduce CLAUDE.md to `@AGENTS.md` plus Claude-only overrides.',
        });
      }
    }
  }

  // Check harness substrate (.claude/settings.local.json + approvals.yml + state split-brain)
  const settingsPath = join(opts.projectRoot, '.claude', 'settings.local.json');
  if (existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(settingsPath, 'utf-8')) as Record<string, unknown>;
      const perms = (parsed.permissions ?? {}) as { allow?: string[]; deny?: string[] };
      const deny = Array.isArray(perms.deny) ? perms.deny : [];
      if (deny.length === 0) {
        findings.push({
          id: 'harness-substrate:missing-deny-rules',
          severity: 'LOW',
          category: 'harness-substrate',
          file: '.claude/settings.local.json',
          message: 'No explicit `permissions.deny` rules configured for irreversible actions.',
          suggestion: 'Add hard deny rules for destructive commands/secrets so Auto Mode stays safely bounded.',
        });
      }
      const hooksObj = (parsed.hooks ?? {}) as Record<string, Array<{ matcher?: string; hooks?: unknown[] }>>;
      const postToolUse = Array.isArray(hooksObj.PostToolUse) ? hooksObj.PostToolUse : [];
      const editHooks = postToolUse.filter((g) => !g.matcher || /Write|Edit|\.\*/.test(g.matcher));
      if (editHooks.length > 4) {
        findings.push({
          id: 'harness-substrate:post-tool-storm',
          severity: 'MEDIUM',
          category: 'harness-substrate',
          file: '.claude/settings.local.json',
          message: `${editHooks.length} PostToolUse hook groups match every Edit/Tool call (cold-start latency risk).`,
          suggestion: 'Keep only hooks addressing a real observed pain point and prefer targeted matchers.',
        });
      }
    } catch {
      findings.push({
        id: 'harness-substrate:invalid-settings',
        severity: 'HIGH',
        category: 'harness-substrate',
        file: '.claude/settings.local.json',
        message: 'Malformed JSON in .claude/settings.local.json.',
        suggestion: 'Fix JSON syntax and re-run `cadenz audit-harness`.',
      });
    }
  }

  // Check state split-brain (legacy state.yaml alongside JSONL events/)
  const legacyYaml = join(opts.projectRoot, outputDir, 'state.yaml');
  const eventsDir = join(opts.projectRoot, outputDir, 'events');
  const pipelineJsonl = join(eventsDir, '_pipeline.jsonl');
  if (existsSync(legacyYaml) && !existsSync(pipelineJsonl)) {
    findings.push({
      id: 'harness-substrate:legacy-yaml-state',
      severity: 'INFO',
      category: 'harness-substrate',
      file: `${outputDir}/state.yaml`,
      message: 'Project still uses legacy state.yaml without JSONL event logs.',
      suggestion: 'Run `cadenz state --migrate` to migrate state cleanly to conflict-free JSONL (`events/*.jsonl`).',
    });
  }

  // Check retired skills accidentally left auto-routable (missing disable-model-invocation: true)
  const retiredTomlPath = join(opts.projectRoot, cadenzDir, 'retired.toml');
  if (existsSync(retiredTomlPath)) {
    try {
      const tomlRaw = readFileSync(retiredTomlPath, 'utf-8');
      const renamedBlock = tomlRaw.match(/^renamed\s*=\s*\[([\s\S]*?)^\]/m)?.[1] ?? '';
      const retiredNames: string[] = [];
      for (const line of renamedBlock.split('\n')) {
        const from = line.match(/from\s*=\s*"([^"]+)"/)?.[1];
        if (from) retiredNames.push(from);
      }
      const autoRoutableRetired: string[] = [];
      for (const name of retiredNames) {
        const skillMd = join(opts.projectRoot, cadenzDir, name, 'SKILL.md');
        if (!existsSync(skillMd)) continue;
        const skillContent = readFileSync(skillMd, 'utf-8');
        const fm = skillContent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
        if (!/^disable-model-invocation:\s*true\s*$/m.test(fm)) {
          autoRoutableRetired.push(name);
        }
      }
      if (autoRoutableRetired.length > 0) {
        findings.push({
          id: 'harness-substrate:auto-routable-retired-skills',
          severity: 'MEDIUM',
          category: 'harness-substrate',
          file: `${cadenzDir}/retired.toml`,
          message: `${autoRoutableRetired.length} superseded skill(s) remain auto-routable without \`disable-model-invocation: true\` (${autoRoutableRetired.slice(0, 4).join(', ')}).`,
          suggestion: 'Run `cadenz --update` to disable auto-routing on compat aliases or `cadenz --update --prune-retired` for canonical-only mode.',
        });
      }
    } catch {
      // ignore malformed retired.toml
    }
  }

  // Check orphan "* 2.*" duplicate files in cadenzDir or .claude
  for (const scanDir of [join(opts.projectRoot, cadenzDir), join(opts.projectRoot, '.claude')]) {
    if (!existsSync(scanDir)) continue;
    const all = collectFiles(scanDir, ['.md', '.js', '.mjs', '.ts', '.json', '.toml'], [], 4);
    const dups = all.filter((f) => / 2\.[^/\\]+$/.test(f));
    if (dups.length > 0) {
      findings.push({
        id: `orphan-duplicates:${relative(opts.projectRoot, scanDir)}`,
        severity: 'HIGH',
        category: 'orphan-duplicates',
        file: relative(opts.projectRoot, scanDir).replace(/\\/g, '/'),
        message: `${dups.length} duplicate "* 2.*" file(s) detected (e.g. ${relative(opts.projectRoot, dups[0]!)})`,
        suggestion: 'Delete untracked Finder/sync duplicate files to prevent scaffold and routing pollution.',
      });
    }
  }

  const instructionLedger = opts.includeLedger ? buildInstructionLedger(opts.projectRoot) : undefined;
  const stalePathEntries = (instructionLedger ?? buildInstructionLedger(opts.projectRoot)).filter(
    (e) => (e.missingPaths?.length ?? 0) > 0,
  );
  for (const stale of stalePathEntries.slice(0, 10)) {
    findings.push({
      id: `stale-path-ref:${stale.file}:${stale.line}`,
      severity: 'MEDIUM',
      category: 'stale-reference',
      file: stale.file,
      line: stale.line,
      message: stale.reason,
      suggestion: 'Delete or update stale path references from CLAUDE.md/AGENTS.md.',
    });
  }

  const summary = {
    high: findings.filter((f) => f.severity === 'HIGH').length,
    medium: findings.filter((f) => f.severity === 'MEDIUM').length,
    low: findings.filter((f) => f.severity === 'LOW').length,
    info: findings.filter((f) => f.severity === 'INFO').length,
  };
  const boosterDensityPer1k = totalLines > 0 ? Number(((boosterCount / totalLines) * 1000).toFixed(1)) : 0;

  return {
    ok: summary.high === 0,
    filesScanned: targetFiles.length,
    totalLines,
    boosterCount,
    boosterDensityPer1k,
    findings,
    hardRules,
    ...(instructionLedger ? { instructionLedger } : {}),
    summary,
  };
}
