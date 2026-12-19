import { defineConfig } from 'tsup';

const keepRelativeExternal = {
  name: 'keep-relative-external',
  setup(build: {
    onResolve: (
      options: { filter: RegExp },
      callback: (args: { path: string }) => { path: string; external: boolean } | undefined,
    ) => void;
  }) {
    // Keep sibling and cross-directory relative ESM imports external so dist/ mirrors src/
    // cleanly and modules share a single runtime instance.
    build.onResolve({ filter: /^\.\.?\/.+\.(?:m?js)$/ }, (args) => ({
      path: args.path,
      external: true,
    }));
  },
};

export default defineConfig([
  // 1. Unified self-contained zero-dependency runtime CLI (`dist/runtime/cadenz-rt.mjs`)
  {
    entry: {
      'cadenz-rt': 'src/runtime/cadenz-rt.ts',
    },
    outDir: 'dist/runtime',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: true,
    clean: true,
    bundle: true,
    noExternal: ['zod'],
    outExtension() {
      return { js: '.mjs' };
    },
  },
  // 2. CLI entrypoint (`dist/bin/cadenz.js`)
  {
    entry: {
      cadenz: 'src/bin/cadenz.ts',
    },
    outDir: 'dist/bin',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: false,
    clean: true,
    bundle: true,
    esbuildPlugins: [keepRelativeExternal],
    outExtension() {
      return { js: '.js' };
    },
  },
  // 3. Strict TypeScript core CLI modules (`dist/core/*.js`)
  {
    entry: {
      index: 'src/core/index.ts',
      subcommands: 'src/core/subcommands.ts',
      'bash-safety': 'src/core/bash-safety.ts',
      'symlink-manager': 'src/core/symlink-manager.ts',
      'codex-manager': 'src/core/codex-manager.ts',
      doctor: 'src/core/doctor.ts',
      disable: 'src/core/disable.ts',
      'retired-skills': 'src/core/retired-skills.ts',
    },
    outDir: 'dist/core',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: false,
    clean: true,
    bundle: true,
    esbuildPlugins: [keepRelativeExternal],
    outExtension() {
      return { js: '.js' };
    },
  },
  // 4. Strict TypeScript template builders (`dist/templates/*.js` & `providers/*.js`)
  {
    entry: {
      index: 'src/templates/index.ts',
      'resolve-root': 'src/templates/resolve-root.ts',
      agents: 'src/templates/agents.ts',
      checklists: 'src/templates/checklists.ts',
      codex: 'src/templates/codex.ts',
      config: 'src/templates/config.ts',
      ethos: 'src/templates/ethos.ts',
      'facilitate-templates': 'src/templates/facilitate-templates.ts',
      guardrail: 'src/templates/guardrail.ts',
      'optional-features': 'src/templates/optional-features.ts',
      references: 'src/templates/references.ts',
      rules: 'src/templates/rules.ts',
      scripts: 'src/templates/scripts.ts',
      skills: 'src/templates/skills.ts',
      symlinks: 'src/templates/symlinks.ts',
      'providers/git-provider': 'src/templates/providers/git-provider.ts',
      'providers/issue-tracker': 'src/templates/providers/issue-tracker.ts',
    },
    outDir: 'dist/templates',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: false,
    clean: false,
    bundle: true,
    esbuildPlugins: [keepRelativeExternal],
    outExtension() {
      return { js: '.js' };
    },
  },
  // 5. Compiled standalone hooks & statusline scaffolded into user projects (`dist/templates/hooks/*.js`, `scripts/statusline.js`)
  {
    entry: {
      'hooks/allowed-paths-scope': 'src/templates/hooks/allowed-paths-scope.ts',
      'hooks/commit-gate': 'src/templates/hooks/commit-gate.ts',
      'hooks/context-monitor': 'src/templates/hooks/context-monitor.ts',
      'hooks/post-compact': 'src/templates/hooks/post-compact.ts',
      'hooks/post-edit-format': 'src/templates/hooks/post-edit-format.ts',
      'hooks/post-edit-typescript': 'src/templates/hooks/post-edit-typescript.ts',
      'hooks/post-edit-ui-lint': 'src/templates/hooks/post-edit-ui-lint.ts',
      'hooks/post-task-completed': 'src/templates/hooks/post-task-completed.ts',
      'hooks/pre-compact': 'src/templates/hooks/pre-compact.ts',
      'hooks/prompt-injection': 'src/templates/hooks/prompt-injection.ts',
      'hooks/safe-bash': 'src/templates/hooks/safe-bash.ts',
      'hooks/stop-verify': 'src/templates/hooks/stop-verify.ts',
      'hooks/subagent-stop': 'src/templates/hooks/subagent-stop.ts',
      'hooks/tdd-red-marker': 'src/templates/hooks/tdd-red-marker.ts',
      'hooks/verify-claims': 'src/templates/hooks/verify-claims.ts',
      'hooks/worktree-scope': 'src/templates/hooks/worktree-scope.ts',
      'scripts/statusline': 'src/templates/scripts/statusline.ts',
    },
    outDir: 'dist/templates',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: false,
    clean: false,
    bundle: true,
    esbuildPlugins: [keepRelativeExternal],
    outExtension() {
      return { js: '.js' };
    },
  },
  // 6. Compiled `.mjs` template payloads (MCP servers & review merger)
  {
    entry: {
      'scripts/cadenz-review/merge-findings': 'src/templates/scripts/cadenz-review/merge-findings.ts',
      'mcp/cadenz-state-server': 'src/templates/mcp/cadenz-state-server.ts',
      'mcp/cadenz-ticket-server': 'src/templates/mcp/cadenz-ticket-server.ts',
      'mcp/state-schema': 'src/templates/mcp/state-schema.ts',
    },
    outDir: 'dist/templates',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: false,
    clean: false,
    bundle: true,
    outExtension() {
      return { js: '.mjs' };
    },
  },
  // 7. Repo build/check scripts (`dist/scripts/*.mjs`)
  {
    entry: {
      'gen-skill-docs': 'scripts/gen-skill-docs.ts',
      'smoke-pack': 'scripts/smoke-pack.ts',
    },
    outDir: 'dist/scripts',
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    splitting: false,
    sourcemap: false,
    minify: false,
    clean: true,
    bundle: true,
    outExtension() {
      return { js: '.mjs' };
    },
  },
]);
