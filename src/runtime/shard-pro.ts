// Lossless Markdown Document Sharder (`cadenz-rt shard-pro`, v7.6.2).
//
// Splits long Markdown specifications (`prd.md`, `architecture.md`, `epics.md`)
// at level-2 (`## `) headings into ordered shard files plus a navigational
// `index.md`, with byte-exact lossless round-trip verification so zero content
// is ever lost or silently altered.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface ShardChunk {
  fileName: string;
  heading: string;
  lineCount: number;
  content: string;
}

export interface ShardPlanResult {
  ok: boolean;
  sourceFile: string;
  totalLines: number;
  shardCount: number;
  losslessVerified: boolean;
  shards: ShardChunk[];
  indexMarkdown: string;
}

export interface ShardVerifyResult {
  ok: boolean;
  originalBytes: number;
  reconstructedBytes: number;
  shardFiles: string[];
  firstDiffLine?: number;
}

function slugifyHeading(heading: string): string {
  return (
    heading
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'section'
  );
}

export function shardMarkdownLossless(sourceFile: string, content: string): ShardPlanResult {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  // Identify level-2 heading indices outside fenced code blocks
  const headingIndices: number[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence && /^##\s+\S/.test(lines[i]!)) {
      headingIndices.push(i);
    }
  }

  const shards: ShardChunk[] = [];
  const usedNames = new Set<string>();

  const uniqueName = (idx: number, slug: string): string => {
    const prefix = String(idx).padStart(2, '0');
    let candidate = `${prefix}-${slug}.md`;
    let n = 2;
    while (usedNames.has(candidate)) {
      candidate = `${prefix}-${slug}-${n++}.md`;
    }
    usedNames.add(candidate);
    return candidate;
  };

  if (headingIndices.length === 0) {
    shards.push({
      fileName: '00-document.md',
      heading: basename(sourceFile),
      lineCount: lines.length,
      content: normalized,
    });
  } else {
    const firstH2 = headingIndices[0]!;
    if (firstH2 > 0) {
      // Preserve exact trailing newline boundary between overview and first H2
      const preambleText = lines.slice(0, firstH2).join('\n') + '\n';
      shards.push({
        fileName: uniqueName(0, 'overview'),
        heading: 'Overview',
        lineCount: firstH2,
        content: preambleText,
      });
    }

    for (let s = 0; s < headingIndices.length; s++) {
      const start = headingIndices[s]!;
      const end = s + 1 < headingIndices.length ? headingIndices[s + 1]! : lines.length;
      const isLast = s + 1 === headingIndices.length;
      const headingText = lines[start]!.replace(/^##\s+/, '').trim();
      const chunkLines = lines.slice(start, end);
      const chunkContent = chunkLines.join('\n') + (isLast ? '' : '\n');
      shards.push({
        fileName: uniqueName(shards.length, slugifyHeading(headingText)),
        heading: headingText,
        lineCount: chunkLines.length,
        content: chunkContent,
      });
    }
  }

  const reconstructed = shards.map((s) => s.content).join('');
  const losslessVerified = reconstructed === normalized;

  const tocLines = [
    `# ${basename(sourceFile)} — Sharded Index`,
    '',
    `> Lossless shard map (${shards.length} sections, ${lines.length} lines). Verified byte-identical round-trip: \`${losslessVerified}\`.`,
    '',
    '| # | Section | File | Lines |',
    '|---|---|---|---|',
    ...shards.map(
      (s, idx) => `| ${String(idx).padStart(2, '0')} | ${s.heading.replace(/\|/g, '\\|')} | [${s.fileName}](./${s.fileName}) | ${s.lineCount} |`,
    ),
    '',
  ];

  return {
    ok: losslessVerified,
    sourceFile,
    totalLines: lines.length,
    shardCount: shards.length,
    losslessVerified,
    shards,
    indexMarkdown: tocLines.join('\n'),
  };
}

export function writeShardedDocument(sourcePath: string, outDir: string): ShardPlanResult {
  const content = readFileSync(sourcePath, 'utf-8');
  const plan = shardMarkdownLossless(sourcePath, content);
  if (!plan.losslessVerified) {
    throw new Error(`Lossless verification failed for ${sourcePath} — aborting write.`);
  }
  mkdirSync(outDir, { recursive: true });
  for (const shard of plan.shards) {
    writeFileSync(join(outDir, shard.fileName), shard.content, 'utf-8');
  }
  writeFileSync(join(outDir, 'index.md'), plan.indexMarkdown, 'utf-8');
  return plan;
}

export function verifyShardsAgainstSource(sourcePath: string, shardDir: string): ShardVerifyResult {
  const original = readFileSync(sourcePath, 'utf-8').replace(/\r\n/g, '\n');
  const shardFiles = existsSync(shardDir)
    ? readdirSync(shardDir)
        .filter((f) => /^\d{2}-.*\.md$/.test(f))
        .sort()
    : [];
  const reconstructed = shardFiles.map((f) => readFileSync(join(shardDir, f), 'utf-8')).join('');
  const ok = reconstructed === original;

  let firstDiffLine: number | undefined;
  if (!ok) {
    const a = original.split('\n');
    const b = reconstructed.split('\n');
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i++) {
      if (a[i] !== b[i]) {
        firstDiffLine = i + 1;
        break;
      }
    }
  }

  return {
    ok,
    originalBytes: Buffer.byteLength(original, 'utf-8'),
    reconstructedBytes: Buffer.byteLength(reconstructed, 'utf-8'),
    shardFiles,
    ...(firstDiffLine !== undefined ? { firstDiffLine } : {}),
  };
}
