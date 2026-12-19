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
  const mod = await import('../src/templates/mcp/cadenz-ticket-server.mjs');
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

  it('returns PROVIDER_ERROR for unimplemented providers (linear/jira/gitlab)', async () => {
    for (const provider of ['linear', 'jira', 'gitlab']) {
      writeFileSync(join(sandbox, '.cadenz', 'config.yaml'), `ticket_system: ${provider}\n`);
      const dispatch = await loadDispatch();
      const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'cadenz_ticket.create_issue', arguments: { title: 'test' } } });
      expect(res!.result.isError).toBe(true);
      const payload = JSON.parse(res!.result.content[0].text);
      expect(payload.error).toBe('PROVIDER_ERROR');
      expect(payload.message).toMatch(/not yet implemented/);
    }
  });

  it('returns method-not-found for unknown methods', async () => {
    const dispatch = await loadDispatch();
    const res: any = dispatch({ jsonrpc: '2.0', id: 1, method: 'foo/bar' });
    expect(res!.error.code).toBe(-32601);
  });
});
