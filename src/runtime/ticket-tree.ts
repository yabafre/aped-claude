// Fractal Ticket Tree (`Program -> Initiative -> Epic -> Story | Spike | Bug`)
// + Upstream Plan Continuity (`Code Map`, `Design Notes`, `Plan Change Log`)
// built natively on Cadenz's conflict-free JSONL event log (`events/_tickets.jsonl`).

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

export const TicketKindSchema = z.enum([
  'program',
  'initiative',
  'epic',
  'story',
  'spike',
  'bug',
]);
export type TicketKind = z.infer<typeof TicketKindSchema>;

export const TicketStatusSchema = z.enum([
  'draft',
  'ready',
  'in_progress',
  'in_review',
  'done',
  'blocked',
]);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const TicketEventSchema = z.object({
  ts: z.string(),
  id: z.string().min(1),
  kind: TicketKindSchema,
  title: z.string().min(1),
  parent: z.string().nullable().default(null),
  status: TicketStatusSchema.default('draft'),
  depends_on: z.array(z.string()).default([]),
  plan_path: z.string().optional(),
  note: z.string().optional(),
});
export type TicketEvent = z.infer<typeof TicketEventSchema>;

export interface TicketNode {
  id: string;
  kind: TicketKind;
  title: string;
  parent: string | null;
  status: TicketStatus;
  depends_on: string[];
  plan_path?: string;
  updated_at: string;
  children: string[];
}

export interface TicketTreeSummary {
  total: number;
  byKind: Record<TicketKind, number>;
  byStatus: Record<TicketStatus, number>;
  roots: string[];
  readyLeaves: string[];
  orphans: string[];
  nodes: Record<string, TicketNode>;
}

export interface UpstreamContinuitySnippet {
  file: string;
  codeMap: string[];
  designNotes: string[];
  planChangeLog: string[];
}

const TICKETS_JSONL_FILE = '_tickets.jsonl';

export function appendTicketEvent(
  eventsDir: string,
  input: Omit<TicketEvent, 'ts'> & { ts?: string },
): TicketEvent {
  mkdirSync(eventsDir, { recursive: true });
  const event = TicketEventSchema.parse({
    ts: input.ts ?? new Date().toISOString(),
    ...input,
  });
  appendFileSync(join(eventsDir, TICKETS_JSONL_FILE), JSON.stringify(event) + '\n', 'utf-8');
  return event;
}

export function readTicketEvents(eventsDir: string): TicketEvent[] {
  const filePath = join(eventsDir, TICKETS_JSONL_FILE);
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf-8');
  const events: TicketEvent[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = TicketEventSchema.safeParse(JSON.parse(trimmed));
      if (parsed.success) events.push(parsed.data);
    } catch {
      // ignore corrupted trailing line
    }
  }
  return events;
}

export function computeTicketTree(eventsDir: string): TicketTreeSummary {
  const events = readTicketEvents(eventsDir);
  const nodes: Record<string, TicketNode> = {};

  for (const ev of events) {
    const prev = nodes[ev.id];
    nodes[ev.id] = {
      id: ev.id,
      kind: ev.kind,
      title: ev.title,
      parent: ev.parent ?? prev?.parent ?? null,
      status: ev.status,
      depends_on: ev.depends_on.length > 0 ? ev.depends_on : (prev?.depends_on ?? []),
      plan_path: ev.plan_path ?? prev?.plan_path,
      updated_at: ev.ts,
      children: prev?.children ?? [],
    };
  }

  const roots: string[] = [];
  const orphans: string[] = [];

  for (const node of Object.values(nodes)) {
    node.children = [];
  }

  for (const node of Object.values(nodes)) {
    if (node.parent === null) {
      roots.push(node.id);
    } else if (nodes[node.parent]) {
      nodes[node.parent]!.children.push(node.id);
    } else {
      orphans.push(node.id);
    }
  }

  for (const node of Object.values(nodes)) {
    node.children.sort();
  }

  const byKind: Record<TicketKind, number> = {
    program: 0,
    initiative: 0,
    epic: 0,
    story: 0,
    spike: 0,
    bug: 0,
  };
  const byStatus: Record<TicketStatus, number> = {
    draft: 0,
    ready: 0,
    in_progress: 0,
    in_review: 0,
    done: 0,
    blocked: 0,
  };

  const leafKinds = new Set<TicketKind>(['story', 'spike', 'bug']);
  const readyLeaves: string[] = [];

  for (const node of Object.values(nodes)) {
    byKind[node.kind]++;
    byStatus[node.status]++;
    if (leafKinds.has(node.kind) && node.status === 'ready') {
      const depsMet = node.depends_on.every((depId) => nodes[depId]?.status === 'done');
      if (depsMet) readyLeaves.push(node.id);
    }
  }

  return {
    total: Object.keys(nodes).length,
    byKind,
    byStatus,
    roots: roots.sort(),
    readyLeaves: readyLeaves.sort(),
    orphans: orphans.sort(),
    nodes,
  };
}

function extractSectionBullets(markdown: string, heading: string): string[] {
  const re = new RegExp(`^##\\s+${heading}\\s*$`, 'im');
  const m = re.exec(markdown);
  if (!m) return [];
  const after = markdown.slice(m.index + m[0].length);
  const nextHeadingIdx = after.search(/\n##\s+/);
  const block = nextHeadingIdx === -1 ? after : after.slice(0, nextHeadingIdx);
  return block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*]\s+/.test(l) || /^\d+\.\s+/.test(l))
    .map((l) => l.replace(/^([-*]|\d+\.)\s+/, '').trim())
    .filter(Boolean);
}

export function extractUpstreamContinuity(
  projectRoot: string,
  outputDir: string,
  epicPrefix?: string,
): UpstreamContinuitySnippet[] {
  const storiesDir = join(projectRoot, outputDir, 'stories');
  if (!existsSync(storiesDir)) return [];

  const snippets: UpstreamContinuitySnippet[] = [];
  const files = readdirSync(storiesDir)
    .filter((f) => f.endsWith('-plan.md'))
    .filter((f) => (!epicPrefix ? true : f.startsWith(epicPrefix)))
    .sort();

  for (const file of files) {
    const content = readFileSync(join(storiesDir, file), 'utf-8');
    const codeMap = extractSectionBullets(content, 'Code Map');
    const designNotes = extractSectionBullets(content, 'Design Notes');
    const planChangeLog = extractSectionBullets(content, 'Plan Change Log');
    if (codeMap.length === 0 && designNotes.length === 0 && planChangeLog.length === 0) continue;
    snippets.push({
      file: `${outputDir}/stories/${file}`,
      codeMap,
      designNotes,
      planChangeLog,
    });
  }

  return snippets;
}
