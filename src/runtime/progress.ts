#!/usr/bin/env node
// Deterministic Document-as-State phase gate for `cadenz-facilitate`.
// Counts <!-- open --> and <!-- settled out: ... --> markers outside code fences.
// Only emits next_phase: "finalize" when open === 0.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface SectionProgress {
  heading: string;
  line: number;
  state: 'open' | 'settled' | 'complete';
  reason?: string;
}

export interface ProgressReport {
  ok: true;
  file: string;
  total: number;
  open: number;
  settled: number;
  complete: number;
  next_phase: 'draft' | 'finalize';
  load?: string;
  sections: SectionProgress[];
}

export function analyzeProgress(filePath: string, content: string): ProgressReport {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let currentHeading = '(document)';
  let currentHeadingLine = 1;
  const sections: SectionProgress[] = [];
  const headingMarkers = new Map<string, SectionProgress>();

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i]!;
    const trimmed = line.trim();

    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const hMatch = trimmed.match(/^##\s+(.+)$/);
    if (hMatch) {
      currentHeading = hMatch[1]!.trim();
      currentHeadingLine = lineNum;
      const entry: SectionProgress = { heading: currentHeading, line: currentHeadingLine, state: 'complete' };
      sections.push(entry);
      headingMarkers.set(`${currentHeading}:${currentHeadingLine}`, entry);
      continue;
    }

    if (/<!--\s*open\s*-->/i.test(trimmed)) {
      const key = `${currentHeading}:${currentHeadingLine}`;
      const existing = headingMarkers.get(key);
      if (existing) {
        existing.state = 'open';
      } else {
        sections.push({ heading: currentHeading, line: lineNum, state: 'open' });
      }
      continue;
    }

    const settledMatch = trimmed.match(/<!--\s*settled\s+out:\s*(.+?)\s*-->/i);
    if (settledMatch) {
      const key = `${currentHeading}:${currentHeadingLine}`;
      const existing = headingMarkers.get(key);
      if (existing) {
        existing.state = 'settled';
        existing.reason = settledMatch[1]!;
      } else {
        sections.push({ heading: currentHeading, line: lineNum, state: 'settled', reason: settledMatch[1]! });
      }
    }
  }

  const open = sections.filter((s) => s.state === 'open').length;
  const settled = sections.filter((s) => s.state === 'settled').length;
  const complete = sections.filter((s) => s.state === 'complete').length;

  return {
    ok: true,
    file: filePath,
    total: sections.length,
    open,
    settled,
    complete,
    next_phase: open === 0 ? 'finalize' : 'draft',
    load: open === 0 ? 'references/finalize.md' : undefined,
    sections,
  };
}
