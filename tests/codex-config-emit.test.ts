// Pure-builder contract for .codex/config.toml generation (greenfield).
import { describe, it, expect } from 'vitest';
import { buildCodexConfigToml, rewriteCommandForCodex } from '../src/templates/codex.js';

const cadenzState = {
  command: 'node',
  args: ['.cadenz/mcp/cadenz-state-server.mjs'],
  env: { CADENZ_DIR: '.cadenz' },
};

describe('buildCodexConfigToml — greenfield', () => {
  it('emits personality, the cadenz-state mcp table, env sub-table, and the features flag', () => {
    const toml = buildCodexConfigToml(
      { mcpServers: { 'cadenz-state': cadenzState }, hooksEnabled: true },
      {},
    );
    expect(toml).toContain('personality = "friendly"');
    expect(toml).toContain('[mcp_servers.cadenz-state]');
    expect(toml).toContain('command = "node"');
    expect(toml).toContain('args = [".cadenz/mcp/cadenz-state-server.mjs"]');
    expect(toml).toContain('[mcp_servers.cadenz-state.env]');
    expect(toml).toContain('CADENZ_DIR = ".cadenz"');
    expect(toml).toContain('[features]');
    expect(toml).toContain('codex_hooks = true');
  });

  it('args are cwd-relative — never a CLAUDE_PROJECT_DIR / CODEX_PROJECT_DIR literal', () => {
    const toml = buildCodexConfigToml(
      { mcpServers: { 'cadenz-state': cadenzState }, hooksEnabled: false },
      {},
    );
    expect(toml).not.toMatch(/CLAUDE_PROJECT_DIR/);
    expect(toml).not.toMatch(/CODEX_PROJECT_DIR/);
  });

  it('omits [features] when no hooks are wired', () => {
    const toml = buildCodexConfigToml(
      { mcpServers: { 'cadenz-state': cadenzState }, hooksEnabled: false },
      {},
    );
    expect(toml).not.toContain('[features]');
    expect(toml).not.toContain('codex_hooks');
  });

  it('a bare personality file is valid when nothing else is wired', () => {
    const toml = buildCodexConfigToml({ mcpServers: {}, hooksEnabled: false }, {});
    expect(toml).toBe('personality = "friendly"\n');
  });

  it('greenfield output is a fixed point under re-projection (no churn)', () => {
    const inputs = { mcpServers: { 'cadenz-state': cadenzState }, hooksEnabled: true };
    const first = buildCodexConfigToml(inputs, {});
    const second = buildCodexConfigToml(inputs, { existingToml: first });
    expect(second).toBe(first);
  });
});

describe('rewriteCommandForCodex', () => {
  it('strips the ${CLAUDE_PROJECT_DIR}/ prefix', () => {
    expect(rewriteCommandForCodex('${CLAUDE_PROJECT_DIR}/.cadenz/hooks/safe-bash.js'))
      .toBe('.cadenz/hooks/safe-bash.js');
  });
  it('strips the bare $CLAUDE_PROJECT_DIR/ form', () => {
    expect(rewriteCommandForCodex('$CLAUDE_PROJECT_DIR/.cadenz/mcp/x.mjs'))
      .toBe('.cadenz/mcp/x.mjs');
  });
  it('handles the `bash ${CLAUDE_PROJECT_DIR}/…sh` wrapper shape', () => {
    expect(rewriteCommandForCodex('bash ${CLAUDE_PROJECT_DIR}/.cadenz/hooks/session-start.sh'))
      .toBe('bash .cadenz/hooks/session-start.sh');
  });
  it('leaves an already cwd-relative command unchanged', () => {
    expect(rewriteCommandForCodex('.cadenz/mcp/cadenz-state-server.mjs'))
      .toBe('.cadenz/mcp/cadenz-state-server.mjs');
  });
});
