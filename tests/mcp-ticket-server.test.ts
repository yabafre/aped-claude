// cadenz-ticket MCP server (4.17.0) — provider-routed ticket adapter.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let sandbox: any;
beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'cadenz-ticket-test-'));
  mkdirSync(join(sandbox, '.cadenz'), { recursive: true });
  process.env.CLAUDE_PROJECT_DIR = sandbox;
  process.env.CADENZ_DIR = '.cadenz';
});
afterEach(() => {
  delete process.env.CLAUDE_PROJECT_DIR;
  delete process.env.CADENZ_DIR;
  rmSync(sandbox, { recursive: true, force: true });
});

async function loadDispatch() {
  const mod = await import('../src/templates/mcp/cadenz-ticket-server.js');
  return mod.dispatch;
}

describe('cadenz-ticket MCP server — provider routing (4.17.0)', () => {
  it('responds to initialize with protocol version', async () => {
    const dispatch = await loadDispatch();
    const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(res!.result.protocolVersion).toBe('2024-11-05');
    expect(res!.result.serverInfo.name).toBe('cadenz-ticket');
  });

  it('lists registered tools via tools/list', async () => {
    const dispatch = await loadDispatch();
    const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const names = res!.result.tools.map((t: any) => t.name).sort();
    expect(names).toEqual([
      'cadenz_ticket.add_comment',
      'cadenz_ticket.create_issue',
      'cadenz_ticket.get_status',
      'cadenz_ticket.link_pr',
      'cadenz_ticket.list_open',
    ]);
  });

  it('returns TICKETS_DISABLED when ticket_system is none', async () => {
    writeFileSync(join(sandbox, '.cadenz', 'config.yaml'), 'ticket_system: none\n');
    const dispatch = await loadDispatch();
    const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'cadenz_ticket.create_issue', arguments: { title: 'test' } } });
    expect(res!.result.isError).toBe(true);
    const payload = JSON.parse(res!.result.content[0].text);
    expect(payload.error).toBe('TICKETS_DISABLED');
  });

  it('returns UNKNOWN_PROVIDER for unsupported provider', async () => {
    writeFileSync(join(sandbox, '.cadenz', 'config.yaml'), 'ticket_system: trello\n');
    const dispatch = await loadDispatch();
    const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'cadenz_ticket.get_status', arguments: { ticket_id: '1' } } });
    expect(res!.result.isError).toBe(true);
    const payload = JSON.parse(res!.result.content[0].text);
    expect(payload.error).toBe('UNKNOWN_PROVIDER');
  });

  it('supports offline local JSONL ticket provider end-to-end (v7.6.1)', async () => {
    writeFileSync(join(sandbox, '.cadenz', 'config.yaml'), 'ticket_system: local\noutput_path: docs/cadenz\n');
    const dispatch = await loadDispatch();

    const created: any = dispatch({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'cadenz_ticket.create_issue', arguments: { title: 'Add JSONL adapter', body: 'Works offline' } },
    });
    expect(created.result.isError).toBeUndefined();
    const createdData = JSON.parse(created.result.content[0].text);
    expect(createdData.provider).toBe('local');
    expect(createdData.id).toBe('local-1');

    const status: any = dispatch({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'cadenz_ticket.get_status', arguments: { ticket_id: 'local-1' } },
    });
    expect(JSON.parse(status.result.content[0].text).title).toBe('Add JSONL adapter');

    const listed: any = dispatch({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'cadenz_ticket.list_open', arguments: {} },
    });
    expect(JSON.parse(listed.result.content[0].text).issues).toHaveLength(1);

    const linked: any = dispatch({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'cadenz_ticket.link_pr', arguments: { ticket_id: 'local-1', pr_url: 'https://github.com/org/repo/pull/1' } },
    });
    expect(JSON.parse(linked.result.content[0].text).ok).toBe(true);
  });

  it('requires real credentials instead of v4.18 stubs for linear and jira providers', async () => {
    const prevLinear = process.env.LINEAR_API_KEY;
    const prevJira = process.env.JIRA_BASE_URL;
    delete process.env.LINEAR_API_KEY;
    delete process.env.JIRA_BASE_URL;
    try {
      for (const [provider, envVar] of [['linear', 'LINEAR_API_KEY'], ['jira', 'JIRA_BASE_URL']] as const) {
        writeFileSync(join(sandbox, '.cadenz', 'config.yaml'), `ticket_system: ${provider}\n`);
        const dispatch = await loadDispatch();
        const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'cadenz_ticket.create_issue', arguments: { title: 'test' } } });
        expect(res!.result.isError).toBe(true);
        const payload = JSON.parse(res!.result.content[0].text);
        expect(payload.error).toBe('MISSING_AUTH');
        expect(payload.message).toContain(envVar);
        expect(payload.message).not.toMatch(/not yet implemented|v4\.18/);
      }
    } finally {
      if (prevLinear !== undefined) process.env.LINEAR_API_KEY = prevLinear;
      if (prevJira !== undefined) process.env.JIRA_BASE_URL = prevJira;
    }
  });

  it('returns method-not-found for unknown methods', async () => {
    const dispatch = await loadDispatch();
    const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'foo/bar' });
    expect(res!.error.code).toBe(-32601);
  });
});
