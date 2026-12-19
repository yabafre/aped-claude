// Template-shape contract for the enable-mcp opt-in install.
import { describe, it, expect } from 'vitest';
import { mcpStateTemplates } from '../src/templates/optional-features.js';

const CADENZ_DIR = '.cadenz';
const OUTPUT_DIR = 'cadenz-output';

describe('mcpStateTemplates (4.13.0 install template)', () => {
  it('produces the MCP server file and a settings.local.json patch', () => {
    const tpls = mcpStateTemplates({ cadenzDir: CADENZ_DIR, outputDir: OUTPUT_DIR });
    expect(tpls).toHaveLength(3);

    const server = tpls.find((t) => t.path === `${CADENZ_DIR}/mcp/cadenz-state-server.mjs`);
    expect(server).toBeDefined();
    expect(server!.executable).toBe(true);
    expect(server!.content).toMatch(/cadenz-state-server/);
    expect(server!.content).toMatch(/cadenz_state\.get/);
    expect(server!.content).toMatch(/cadenz_state\.update/);
    expect(server!.content).toMatch(/cadenz_validate\.phase/);

    const settings = tpls.find((t) => t.path === '.claude/settings.local.json');
    expect(settings).toBeDefined();
    const parsed = JSON.parse(settings!.content);
    expect(parsed.mcpServers).toBeDefined();
    expect(parsed.mcpServers['cadenz-state']).toBeDefined();
    expect(parsed.mcpServers['cadenz-state'].command).toBe('node');
    expect(parsed.mcpServers['cadenz-state'].args[0]).toBe(
      `\${CLAUDE_PROJECT_DIR}/${CADENZ_DIR}/mcp/cadenz-state-server.mjs`,
    );
    expect(parsed.mcpServers['cadenz-state'].env.CADENZ_DIR).toBe(CADENZ_DIR);
  });

  it('substitutes cadenzDir consistently when non-default', () => {
    const tpls = mcpStateTemplates({ cadenzDir: 'cadenz', outputDir: 'docs/cadenz' });
    const server = tpls.find((t) => t.path === 'cadenz/mcp/cadenz-state-server.mjs');
    expect(server).toBeDefined();
    const settings = tpls.find((t) => t.path === '.claude/settings.local.json');
    const parsed = JSON.parse(settings!.content);
    expect(parsed.mcpServers['cadenz-state'].args[0]).toMatch(/cadenz\/mcp\/cadenz-state-server\.mjs/);
    expect(parsed.mcpServers['cadenz-state'].env.CADENZ_DIR).toBe('cadenz');
  });

  it('server respects CLAUDE_PROJECT_DIR + CADENZ_DIR env vars at runtime', () => {
    const tpls = mcpStateTemplates({ cadenzDir: CADENZ_DIR, outputDir: OUTPUT_DIR });
    const server = tpls.find((t) => t.path === `${CADENZ_DIR}/mcp/cadenz-state-server.mjs`);
    // The server resolves PROJECT_ROOT from CLAUDE_PROJECT_DIR and CADENZ_DIR
    // from the env var; both must be referenced in the server source.
    expect(server!.content).toMatch(/process\.env\.CLAUDE_PROJECT_DIR/);
    expect(server!.content).toMatch(/process\.env\.CADENZ_DIR/);
  });

  it('top-level key allowlist includes the canonical state.yaml roots', () => {
    const tpls = mcpStateTemplates({ cadenzDir: CADENZ_DIR, outputDir: OUTPUT_DIR });
    // v5.2.0: constants moved to state-schema.mjs (single source of truth).
    const schema = tpls.find((t) => t.path === `${CADENZ_DIR}/mcp/state-schema.mjs`);
    expect(schema, 'state-schema.mjs template must exist').toBeDefined();
    expect(schema!.content).toMatch(/['"]schema_version['"]/);
    expect(schema!.content).toMatch(/['"]pipeline['"]/);
    expect(schema!.content).toMatch(/['"]sprint['"]/);
    expect(schema!.content).toMatch(/['"]corrections_pointer['"]/);
  });

  it('protocol version locked to spec-compatible value', () => {
    const tpls = mcpStateTemplates({ cadenzDir: CADENZ_DIR, outputDir: OUTPUT_DIR });
    const server = tpls.find((t) => t.path === `${CADENZ_DIR}/mcp/cadenz-state-server.mjs`);
    expect(server!.content).toMatch(/PROTOCOL_VERSION = ['"]2024-11-05['"]/);
  });
});
