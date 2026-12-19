#!/usr/bin/env node
// Cadenz ticket MCP server (opt-in via `cadenz enable-mcp`).
//
// Provider-routed ticket adapter. Reads tickets.provider from config.yaml
// and dispatches to the correct backend (github, linear, jira, gitlab).
// ClickUp is intentionally NOT served in-tree — `getProvider()` redirects
// `clickup` projects to the external ClickUp MCP server. See line 57 below.
// Closes H4 "wrong-backend invention" — skills call typed atoms instead
// of branching on provider and inventing CLI flags.
//
// Tools:
//   cadenz_ticket.create_issue(title, body, labels?) → { provider, id, url }
//   cadenz_ticket.get_status(ticket_id)              → { provider, id, status, url }
//   cadenz_ticket.list_open(filter?)                 → { provider, issues[] }
//   cadenz_ticket.link_pr(ticket_id, pr_url)         → { provider, ok }

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function configPath() {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const dir = process.env.CADENZ_DIR || '.cadenz';
  return join(root, dir, 'config.yaml');
}

function readConfigField(key: string, fallback = ''): string {
  try {
    const raw = readFileSync(configPath(), 'utf-8');
    const m = raw.match(new RegExp(`^${key}:\\s*['"]?([^'"\\n#]+?)['"]?\\s*(?:#.*)?$`, 'm'));
    return m && m[1] ? m[1].trim() : fallback;
  } catch {
    return fallback;
  }
}

class ToolError extends Error {
  code: string;
  details: Record<string, unknown>;
  constructor(message: string, code = 'INTERNAL', details: Record<string, unknown> = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function getProvider(): 'local' | 'github' | 'linear' | 'jira' | 'gitlab' {
  const p = readConfigField('ticket_system', 'none');
  if (p === 'none' || !p) {
    throw new ToolError('Ticket system is "none" in config.yaml. Set ticket_system to local/github/linear/jira/gitlab/clickup.', 'TICKETS_DISABLED');
  }
  const ALIASES: Record<string, string> = { 'github-issues': 'github', 'gitlab-issues': 'gitlab', jsonl: 'local' };
  const canonical = ALIASES[p] || p;
  const KNOWN = ['local', 'github', 'linear', 'jira', 'gitlab'] as const;
  if (!(KNOWN as readonly string[]).includes(canonical)) {
    if (p === 'clickup') {
      throw new ToolError(`ClickUp is routed through the ClickUp MCP server — call \`mcp__clickup__*\` tools directly via the skill prose, not this server. In-tree adapter is intentionally not implemented; supported in-tree providers: ${KNOWN.join(', ')}.`, 'PROVIDER_ERROR');
    }
    throw new ToolError(`Unknown provider "${p}". Supported: ${KNOWN.join(', ')}`, 'UNKNOWN_PROVIDER');
  }
  return canonical as 'local' | 'github' | 'linear' | 'jira' | 'gitlab';
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new ToolError(`Missing env var ${name}. Set it before using ticket tools.`, 'MISSING_AUTH', { env_var: name });
  return v;
}

function runCli(bin: string, args: string[], options: Record<string, unknown> = {}): string {
  const r = spawnSync(bin, args, { encoding: 'utf-8', timeout: 30000, ...options });
  if (r.error) {
    throw new ToolError(`${bin} CLI not available: ${r.error.message}`, 'PROVIDER_ERROR', { bin, args });
  }
  if (r.status !== 0) {
    const msg = (String(r.stderr || r.stdout || '')).trim();
    throw new ToolError(`${bin} command failed: ${msg}`, 'PROVIDER_ERROR', { bin, args });
  }
  return String(r.stdout ?? '').trim();
}

function gh(args: string[], options: Record<string, unknown> = {}): string {
  return runCli('gh', args, options);
}

function glab(args: string[], options: Record<string, unknown> = {}): string {
  return runCli('glab', args, options);
}

function curlJson(url: string, headers: string[], method = 'GET', body?: unknown): any {
  const args = ['-sS', '--fail-with-body', '-X', method, url];
  for (const h of headers) args.push('-H', h);
  if (body !== undefined) {
    args.push('-H', 'Content-Type: application/json', '-d', JSON.stringify(body));
  }
  const raw = runCli('curl', args);
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new ToolError(`Invalid JSON response from ${url}`, 'PROVIDER_ERROR', { url });
  }
}

function localTicketsFile(): string {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const outputDir = readConfigField('output_path', 'docs/cadenz');
  const eventsDir = join(root, outputDir, 'events');
  mkdirSync(eventsDir, { recursive: true });
  return join(eventsDir, '_tickets.jsonl');
}

function readLocalTickets(): Map<string, any> {
  const fp = localTicketsFile();
  const map = new Map<string, any>();
  if (!existsSync(fp)) return map;
  for (const line of readFileSync(fp, 'utf-8').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try {
      const ev = JSON.parse(t);
      if (!ev.id) continue;
      const prev = map.get(ev.id) || { comments: [] };
      const comments = Array.isArray(prev.comments) ? [...prev.comments] : [];
      if (ev.comment) comments.push(ev.comment);
      map.set(ev.id, { ...prev, ...ev, comments });
    } catch {
      // ignore malformed trailing line
    }
  }
  return map;
}

interface ProviderHandlers {
  create_issue: (args: any) => any;
  get_status: (args: any) => any;
  list_open: (args: any) => any;
  link_pr: (args: any) => any;
  add_comment: (args: any) => any;
}

const PROVIDERS: Record<string, ProviderHandlers> = {
  local: {
    create_issue: ({ title, body, labels }: any) => {
      const fp = localTicketsFile();
      const map = readLocalTickets();
      const id = `local-${map.size + 1}`;
      const ev = {
        ts: new Date().toISOString(),
        id,
        kind: 'story',
        title,
        body: body || '',
        labels: labels || [],
        parent: null,
        status: 'ready',
        depends_on: [],
      };
      appendFileSync(fp, JSON.stringify(ev) + '\n', 'utf-8');
      return { provider: 'local', id, url: `file://${fp}#${id}` };
    },
    get_status: ({ ticket_id }: any) => {
      const ticket = readLocalTickets().get(String(ticket_id));
      if (!ticket) throw new ToolError(`Local ticket "${ticket_id}" not found.`, 'NOT_FOUND');
      return {
        provider: 'local',
        id: ticket.id,
        status: ticket.status || 'ready',
        title: ticket.title,
        url: `file://${localTicketsFile()}#${ticket.id}`,
        assignee: null,
      };
    },
    list_open: () => {
      const fp = localTicketsFile();
      const issues = [...readLocalTickets().values()]
        .filter((t) => t.status !== 'done')
        .map((t) => ({ id: t.id, title: t.title, status: t.status || 'ready', url: `file://${fp}#${t.id}` }));
      return { provider: 'local', issues };
    },
    link_pr: ({ ticket_id, pr_url }: any) => {
      const ticket = readLocalTickets().get(String(ticket_id));
      if (!ticket) throw new ToolError(`Local ticket "${ticket_id}" not found.`, 'NOT_FOUND');
      appendFileSync(
        localTicketsFile(),
        JSON.stringify({ ts: new Date().toISOString(), id: ticket.id, kind: ticket.kind || 'story', title: ticket.title, status: ticket.status || 'in_review', comment: `Linked PR: ${pr_url}` }) + '\n',
        'utf-8',
      );
      return { provider: 'local', ok: true };
    },
    add_comment: ({ ticket_id, body }: any) => {
      const ticket = readLocalTickets().get(String(ticket_id));
      if (!ticket) throw new ToolError(`Local ticket "${ticket_id}" not found.`, 'NOT_FOUND');
      appendFileSync(
        localTicketsFile(),
        JSON.stringify({ ts: new Date().toISOString(), id: ticket.id, kind: ticket.kind || 'story', title: ticket.title, status: ticket.status || 'ready', comment: body }) + '\n',
        'utf-8',
      );
      return { provider: 'local', ok: true };
    },
  },
  github: {
    create_issue: ({ title, body, labels }: any) => {
      const args = ['issue', 'create', '--title', title, '--body', body || ''];
      if (labels?.length) args.push('--label', labels.join(','));
      const url = gh(args);
      const id = url.split('/').pop();
      return { provider: 'github', id, url };
    },
    get_status: ({ ticket_id }: any) => {
      const raw = gh(['issue', 'view', ticket_id, '--json', 'number,title,state,url,assignees']);
      const data = JSON.parse(raw);
      return {
        provider: 'github',
        id: String(data.number),
        status: data.state?.toLowerCase() || 'unknown',
        title: data.title,
        url: data.url,
        assignee: data.assignees?.[0]?.login || null,
      };
    },
    list_open: ({ filter }: any) => {
      const args = ['issue', 'list', '--state', 'open', '--json', 'number,title,state,url', '--limit', '50'];
      if (filter?.label) args.push('--label', filter.label);
      if (filter?.assignee) args.push('--assignee', filter.assignee);
      const raw = gh(args);
      const issues = JSON.parse(raw).map((i: any) => ({
        id: String(i.number),
        title: i.title,
        status: i.state?.toLowerCase() || 'open',
        url: i.url,
      }));
      return { provider: 'github', issues };
    },
    link_pr: ({ ticket_id, pr_url }: any) => {
      gh(['issue', 'comment', ticket_id, '--body', `Linked PR: ${pr_url}`]);
      return { provider: 'github', ok: true };
    },
    add_comment: ({ ticket_id, body }: any) => {
      gh(['issue', 'comment', ticket_id, '--body-file', '-'], { input: body });
      return { provider: 'github', ok: true };
    },
  },
  linear: {
    create_issue: ({ title, body }: any) => {
      const apiKey = requireEnv('LINEAR_API_KEY');
      const teamId = requireEnv('LINEAR_TEAM_ID');
      const data = curlJson(
        'https://api.linear.app/graphql',
        [`Authorization: ${apiKey}`],
        'POST',
        {
          query: 'mutation($teamId:String!,$title:String!,$description:String){issueCreate(input:{teamId:$teamId,title:$title,description:$description}){success issue{identifier url}}}',
          variables: { teamId, title, description: body || '' },
        },
      );
      const issue = data?.data?.issueCreate?.issue;
      if (!issue) throw new ToolError('Linear issueCreate failed.', 'PROVIDER_ERROR', { data });
      return { provider: 'linear', id: issue.identifier, url: issue.url };
    },
    get_status: ({ ticket_id }: any) => {
      const apiKey = requireEnv('LINEAR_API_KEY');
      const data = curlJson(
        'https://api.linear.app/graphql',
        [`Authorization: ${apiKey}`],
        'POST',
        {
          query: 'query($id:String!){issue(id:$id){identifier title url state{name} assignee{name}}}',
          variables: { id: ticket_id },
        },
      );
      const issue = data?.data?.issue;
      if (!issue) throw new ToolError(`Linear issue "${ticket_id}" not found.`, 'NOT_FOUND');
      return {
        provider: 'linear',
        id: issue.identifier,
        status: issue.state?.name?.toLowerCase() || 'unknown',
        title: issue.title,
        url: issue.url,
        assignee: issue.assignee?.name || null,
      };
    },
    list_open: () => {
      const apiKey = requireEnv('LINEAR_API_KEY');
      const data = curlJson(
        'https://api.linear.app/graphql',
        [`Authorization: ${apiKey}`],
        'POST',
        { query: '{issues(first:50,filter:{state:{type:{nin:["completed","canceled"]}}}){nodes{identifier title url state{name}}}}' },
      );
      const issues = (data?.data?.issues?.nodes || []).map((i: any) => ({
        id: i.identifier,
        title: i.title,
        status: i.state?.name?.toLowerCase() || 'open',
        url: i.url,
      }));
      return { provider: 'linear', issues };
    },
    link_pr: ({ ticket_id, pr_url }: any) => PROVIDERS.linear!.add_comment({ ticket_id, body: `Linked PR: ${pr_url}` }),
    add_comment: ({ ticket_id, body }: any) => {
      const apiKey = requireEnv('LINEAR_API_KEY');
      curlJson(
        'https://api.linear.app/graphql',
        [`Authorization: ${apiKey}`],
        'POST',
        {
          query: 'mutation($issueId:String!,$body:String!){commentCreate(input:{issueId:$issueId,body:$body}){success}}',
          variables: { issueId: ticket_id, body },
        },
      );
      return { provider: 'linear', ok: true };
    },
  },
  jira: {
    create_issue: ({ title, body, labels }: any) => {
      const base = requireEnv('JIRA_BASE_URL').replace(/\/+$/, '');
      const auth = Buffer.from(`${requireEnv('JIRA_EMAIL')}:${requireEnv('JIRA_API_TOKEN')}`).toString('base64');
      const projectKey = requireEnv('JIRA_PROJECT_KEY');
      const data = curlJson(`${base}/rest/api/3/issue`, [`Authorization: Basic ${auth}`], 'POST', {
        fields: {
          project: { key: projectKey },
          summary: title,
          issuetype: { name: 'Task' },
          ...(labels?.length ? { labels } : {}),
          ...(body ? { description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }] } } : {}),
        },
      });
      return { provider: 'jira', id: data.key, url: `${base}/browse/${data.key}` };
    },
    get_status: ({ ticket_id }: any) => {
      const base = requireEnv('JIRA_BASE_URL').replace(/\/+$/, '');
      const auth = Buffer.from(`${requireEnv('JIRA_EMAIL')}:${requireEnv('JIRA_API_TOKEN')}`).toString('base64');
      const data = curlJson(`${base}/rest/api/3/issue/${encodeURIComponent(ticket_id)}`, [`Authorization: Basic ${auth}`]);
      return {
        provider: 'jira',
        id: data.key,
        status: data.fields?.status?.name?.toLowerCase() || 'unknown',
        title: data.fields?.summary || '',
        url: `${base}/browse/${data.key}`,
        assignee: data.fields?.assignee?.displayName || null,
      };
    },
    list_open: () => {
      const base = requireEnv('JIRA_BASE_URL').replace(/\/+$/, '');
      const auth = Buffer.from(`${requireEnv('JIRA_EMAIL')}:${requireEnv('JIRA_API_TOKEN')}`).toString('base64');
      const projectKey = requireEnv('JIRA_PROJECT_KEY');
      const jql = encodeURIComponent(`project = "${projectKey}" AND statusCategory != Done ORDER BY updated DESC`);
      const data = curlJson(`${base}/rest/api/3/search/jql?jql=${jql}&maxResults=50`, [`Authorization: Basic ${auth}`]);
      const issues = (data.issues || []).map((i: any) => ({
        id: i.key,
        title: i.fields?.summary || '',
        status: i.fields?.status?.name?.toLowerCase() || 'open',
        url: `${base}/browse/${i.key}`,
      }));
      return { provider: 'jira', issues };
    },
    link_pr: ({ ticket_id, pr_url }: any) => PROVIDERS.jira!.add_comment({ ticket_id, body: `Linked PR: ${pr_url}` }),
    add_comment: ({ ticket_id, body }: any) => {
      const base = requireEnv('JIRA_BASE_URL').replace(/\/+$/, '');
      const auth = Buffer.from(`${requireEnv('JIRA_EMAIL')}:${requireEnv('JIRA_API_TOKEN')}`).toString('base64');
      curlJson(`${base}/rest/api/3/issue/${encodeURIComponent(ticket_id)}/comment`, [`Authorization: Basic ${auth}`], 'POST', {
        body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }] },
      });
      return { provider: 'jira', ok: true };
    },
  },
  gitlab: {
    create_issue: ({ title, body, labels }: any) => {
      const args = ['issue', 'create', '--title', title, '--description', body || ''];
      if (labels?.length) args.push('--label', labels.join(','));
      const out = glab(args);
      const url = out.match(/https?:\/\/\S+/)?.[0] || out;
      const id = url.split('/').pop() || '';
      return { provider: 'gitlab', id, url };
    },
    get_status: ({ ticket_id }: any) => {
      const raw = glab(['issue', 'view', String(ticket_id), '--output', 'json']);
      const data = JSON.parse(raw);
      return {
        provider: 'gitlab',
        id: String(data.iid ?? ticket_id),
        status: String(data.state || 'unknown').toLowerCase(),
        title: data.title || '',
        url: data.web_url || '',
        assignee: data.assignee?.username || null,
      };
    },
    list_open: ({ filter }: any) => {
      const args = ['issue', 'list', '--output', 'json'];
      if (filter?.label) args.push('--label', filter.label);
      if (filter?.assignee) args.push('--assignee', filter.assignee);
      const issues = JSON.parse(glab(args)).map((i: any) => ({
        id: String(i.iid),
        title: i.title,
        status: String(i.state || 'opened').toLowerCase(),
        url: i.web_url,
      }));
      return { provider: 'gitlab', issues };
    },
    link_pr: ({ ticket_id, pr_url }: any) => {
      glab(['issue', 'note', String(ticket_id), '--message', `Linked MR/PR: ${pr_url}`]);
      return { provider: 'gitlab', ok: true };
    },
    add_comment: ({ ticket_id, body }: any) => {
      glab(['issue', 'note', String(ticket_id), '--message', body]);
      return { provider: 'gitlab', ok: true };
    },
  },
};

interface ToolDef {
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: any) => any;
}

const TOOLS: Record<string, ToolDef> = {
  'cadenz_ticket.create_issue': {
    description: 'Create a ticket/issue in the configured provider (github/linear/jira/gitlab).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Issue title.' },
        body: { type: 'string', description: 'Issue body (markdown).' },
        labels: { type: 'array', items: { type: 'string' }, description: 'Labels to apply.' },
      },
      required: ['title'],
    },
    handler: (args: any) => {
      const p = getProvider();
      return PROVIDERS[p]!.create_issue(args);
    },
  },
  'cadenz_ticket.get_status': {
    description: 'Get the status of a ticket by ID/number.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket_id: { type: 'string', description: 'Ticket ID or number.' },
      },
      required: ['ticket_id'],
    },
    handler: (args: any) => {
      const p = getProvider();
      return PROVIDERS[p]!.get_status(args);
    },
  },
  'cadenz_ticket.list_open': {
    description: 'List open tickets with optional filters.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'object',
          properties: {
            assignee: { type: 'string' },
            label: { type: 'string' },
          },
        },
      },
      required: [],
    },
    handler: (args: any) => {
      const p = getProvider();
      return PROVIDERS[p]!.list_open(args);
    },
  },
  'cadenz_ticket.link_pr': {
    description: 'Link a PR URL to a ticket (adds a comment).',
    inputSchema: {
      type: 'object',
      properties: {
        ticket_id: { type: 'string', description: 'Ticket ID or number.' },
        pr_url: { type: 'string', description: 'Pull request URL.' },
      },
      required: ['ticket_id', 'pr_url'],
    },
    handler: (args: any) => {
      const p = getProvider();
      return PROVIDERS[p]!.link_pr(args);
    },
  },
  'cadenz_ticket.add_comment': {
    description: 'Post a markdown comment on a ticket. Used by cadenz-dev/story/review finalizers.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket_id: { type: 'string', minLength: 1, description: 'Ticket ID or number.' },
        body: { type: 'string', minLength: 1, description: 'Comment body (markdown).' },
      },
      required: ['ticket_id', 'body'],
    },
    handler: (args: any) => {
      const p = getProvider();
      return PROVIDERS[p]!.add_comment(args);
    },
  },
};

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'cadenz-ticket', version: '1.0.0' };

function dispatch(request: any): any {
  const { id, method, params = {} } = request;
  try {
    if (method === 'initialize') {
      return { jsonrpc: '2.0', id, result: { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: SERVER_INFO } };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: Object.entries(TOOLS).map(([name, def]) => ({ name, description: def.description, inputSchema: def.inputSchema })) } };
    }
    if (method === 'tools/call') {
      const { name, arguments: args = {} } = params;
      const tool = TOOLS[String(name)];
      if (!tool) return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] } };
      try {
        const result = tool.handler(args);
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } };
      } catch (e: unknown) {
        if (e instanceof ToolError) {
          return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: e.code, message: e.message, details: e.details }, null, 2) }] } };
        }
        return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: `Internal error: ${e instanceof Error ? e.message : String(e)}` }] } };
      }
    }
    if (method === 'notifications/initialized' || method === 'ping') {
      return method === 'ping' ? { jsonrpc: '2.0', id, result: {} } : null;
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (e: unknown) {
    return { jsonrpc: '2.0', id, error: { code: -32603, message: 'Internal error', data: { message: e instanceof Error ? e.message : String(e) } } };
  }
}

function setupStdio(): void {
  let buffer = '';
  process.stdin.setEncoding('utf-8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let nl: number;
    while ((nl = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      if (!line.trim()) continue;
      try {
        const req = JSON.parse(line);
        const res = dispatch(req);
        if (res) process.stdout.write(JSON.stringify(res) + '\n');
      } catch (e: unknown) {
        process.stderr.write(`[cadenz-ticket] parse error: ${e instanceof Error ? e.message : String(e)}\n`);
      }
    }
  });
  process.stdin.on('end', () => process.exit(0));
}

process.on('uncaughtException', (e) => { process.stderr.write(`[cadenz-ticket] uncaught: ${e.message}\n`); });
process.on('unhandledRejection', (r) => { process.stderr.write(`[cadenz-ticket] unhandled: ${r}\n`); });

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) setupStdio();

export { dispatch, TOOLS, ToolError, PROVIDERS };
