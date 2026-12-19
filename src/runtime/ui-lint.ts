#!/usr/bin/env node
// Deterministic Anti-Slop UI & A11y Linter for Cadenz v7 (`cadenz-ux` + Aria + PostToolUse).
// Checks React/JSX/HTML/CSS/Vue/Svelte files for predictable AI-UI slop patterns
// and baseline accessibility regressions. Pure Node/TS — zero external deps.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LintIssue } from './schemas.js';

const UI_EXTENSIONS = new Set(['.tsx', '.jsx', '.html', '.htm', '.css', '.vue', '.svelte']);
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', '.cadenz']);

// Common decorative UI emojis (sparkles, rockets, party, fire, waving hand, etc.)
const UI_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

// Multi-hue AI-slop gradient combinations (violet/purple/indigo/pink/fuchsia -> blue/cyan/pink)
const HUE_GRADIENT_RE =
  /\bfrom-(purple|violet|indigo|fuchsia|pink)-\d{2,3}\b[^\n"']*?\bto-(blue|cyan|pink|purple|indigo|fuchsia|emerald)-\d{2,3}\b/i;

// Arbitrary Tailwind spacing values off the 4px (or 2px nudge) scale: e.g. mt-[13px], p-[11px], gap-[7px]
const OFF_GRID_SPACING_RE =
  /\b(?:m|mt|mr|mb|ml|mx|my|p|pt|pr|pb|pl|px|py|gap|gap-x|gap-y|space-x|space-y)-\[(\d+)px\]/g;

// Hype / AI-template copy patterns
const HYPE_COPY_RE =
  /\b(supercharge|revolutionize|game-changing|unlock the power|welcome back,\s*[A-Z][a-z]+!)/i;

export interface UiLintReport {
  ok: boolean;
  filesScanned: number;
  issueCount: number;
  bySeverity: Record<string, number>;
  issues: LintIssue[];
}

export function lintUiContent(filePath: string, content: string): LintIssue[] {
  const issues: LintIssue[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const isCss = extname(filePath) === '.css';

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const line = lines[idx]!;
    const trimmed = line.trim();

    // Skip single-line comments
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('<!--')) {
      continue;
    }

    // 1. transition-all (layout jank & sloppy motion)
    if (/\btransition-all\b/.test(line) || /transition\s*:\s*all\b/.test(line)) {
      issues.push({
        rule: 'no-transition-all',
        severity: 'MEDIUM',
        file: filePath,
        line: lineNum,
        message: 'Avoid `transition-all`; animate only explicit properties (colors, opacity, transform).',
        snippet: trimmed.slice(0, 120),
        suggestion: 'Replace with `transition-colors` or `transition-[transform,opacity]`.',
      });
    }

    // 2. Decorative looping motion (animate-pulse / animate-bounce / animate-ping) outside skeleton/live status
    if (/\b(animate-pulse|animate-bounce|animate-ping)\b/.test(line) && !/(skeleton|loading|live|status|recording|indicator)/i.test(line)) {
      issues.push({
        rule: 'no-decorative-loop-motion',
        severity: 'LOW',
        file: filePath,
        line: lineNum,
        message: 'Avoid looping animation (`animate-pulse`/`bounce`/`ping`) on non-live, non-skeleton elements.',
        snippet: trimmed.slice(0, 120),
      });
    }

    // 3. Gradient text
    if (/\bbg-clip-text\b/.test(line) && /\btext-transparent\b/.test(line)) {
      issues.push({
        rule: 'no-gradient-text',
        severity: 'MEDIUM',
        file: filePath,
        line: lineNum,
        message: 'Gradient text (`bg-clip-text text-transparent`) is a classic AI-slop tell.',
        snippet: trimmed.slice(0, 120),
      });
    }

    // 4. Multi-hue surface gradients
    if (HUE_GRADIENT_RE.test(line)) {
      issues.push({
        rule: 'no-hue-gradient-surface',
        severity: 'MEDIUM',
        file: filePath,
        line: lineNum,
        message: 'Multi-hue gradient surface detected; keep chrome neutral and reserve color for one focal moment.',
        snippet: trimmed.slice(0, 120),
      });
    }

    // 5. Off-4px-grid arbitrary spacing
    OFF_GRID_SPACING_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = OFF_GRID_SPACING_RE.exec(line)) !== null) {
      const px = Number.parseInt(m[1]!, 10);
      if (px > 2 && px % 4 !== 0) {
        issues.push({
          rule: 'no-off-grid-spacing',
          severity: 'LOW',
          file: filePath,
          line: lineNum,
          message: `Off-grid spacing \`${m[0]}\` (${px}px is not on the 4px rhythm scale).`,
          snippet: trimmed.slice(0, 120),
          suggestion: `Snap to ${Math.round(px / 4) * 4}px or standard Tailwind spacing token.`,
        });
      }
    }

    // 6. Uppercase wide-tracked slop labels
    if (/\buppercase\b/.test(line) && /\btracking-(?:widest|wider|\[0\.[1-9]\d*em\])\b/.test(line)) {
      issues.push({
        rule: 'no-slop-uppercase-label',
        severity: 'LOW',
        file: filePath,
        line: lineNum,
        message: 'Uppercase wide-tracked label detected; prefer crisp sentence case.',
        snippet: trimmed.slice(0, 120),
      });
    }

    // 7. Heavy heading weights (font-extrabold / font-black)
    if (/\b(font-extrabold|font-black)\b/.test(line)) {
      issues.push({
        rule: 'no-heavy-heading-weight',
        severity: 'LOW',
        file: filePath,
        line: lineNum,
        message: 'Overweight font (`font-extrabold`/`font-black`); build hierarchy via size and color (400–600).',
        snippet: trimmed.slice(0, 120),
      });
    }

    if (!isCss) {
      // 8. Raw UI emoji in markup/JSX text
      if (UI_EMOJI_RE.test(line)) {
        issues.push({
          rule: 'no-ui-emoji',
          severity: 'MEDIUM',
          file: filePath,
          line: lineNum,
          message: 'Emoji detected in UI source; use one consistent line-icon set (e.g. Lucide, 1.5 stroke) or quiet text.',
          snippet: trimmed.slice(0, 120),
        });
      }

      // 9. Hype / generic AI marketing copy
      if (HYPE_COPY_RE.test(line)) {
        issues.push({
          rule: 'no-hype-copy',
          severity: 'LOW',
          file: filePath,
          line: lineNum,
          message: 'Generic AI hype/greeting copy detected; replace with specific, plain product language.',
          snippet: trimmed.slice(0, 120),
        });
      }

      // 10. A11y: <img> without alt attribute
      if (/<img\b(?![^>]*\balt=)[^>]*>/i.test(line)) {
        issues.push({
          rule: 'a11y-img-alt',
          severity: 'HIGH',
          file: filePath,
          line: lineNum,
          message: '<img> element is missing an `alt` attribute (use `alt=""` for decorative images).',
          snippet: trimmed.slice(0, 120),
        });
      }

      // 11. A11y: outline-none without focus-visible ring
      if (/\boutline-none\b/.test(line) && !/\b(focus-visible:|focus:ring|ring-)/.test(line)) {
        issues.push({
          rule: 'a11y-focus-ring',
          severity: 'HIGH',
          file: filePath,
          line: lineNum,
          message: '`outline-none` removes keyboard focus visibility without a replacement focus-visible ring.',
          snippet: trimmed.slice(0, 120),
          suggestion: 'Pair with `focus-visible:ring-2 focus-visible:ring-offset-2` or use `focus:outline-none focus-visible:ring-2`.',
        });
      }
    }
  }

  return issues;
}

function collectUiFiles(targetPath: string, root: string): string[] {
  const st = statSync(targetPath);
  if (st.isFile()) {
    return UI_EXTENSIONS.has(extname(targetPath)) ? [targetPath] : [];
  }
  const out: string[] = [];
  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = join(targetPath, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectUiFiles(full, root));
    } else if (entry.isFile() && UI_EXTENSIONS.has(extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

export function lintUiPaths(targets: string[], cwd = process.cwd()): UiLintReport {
  const files: string[] = [];
  for (const t of targets) {
    const abs = resolve(cwd, t);
    files.push(...collectUiFiles(abs, cwd));
  }

  const issues: LintIssue[] = [];
  for (const absFile of files) {
    const rel = relative(cwd, absFile) || absFile;
    const content = readFileSync(absFile, 'utf-8');
    issues.push(...lintUiContent(rel, content));
  }

  const bySeverity: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  for (const iss of issues) {
    bySeverity[iss.severity] = (bySeverity[iss.severity] ?? 0) + 1;
  }

  return {
    ok: (bySeverity.CRITICAL ?? 0) === 0 && (bySeverity.HIGH ?? 0) === 0,
    filesScanned: files.length,
    issueCount: issues.length,
    bySeverity,
    issues,
  };
}
