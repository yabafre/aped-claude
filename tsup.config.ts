import { defineConfig } from 'tsup';

const rewriteCoreTemplateImports = {
  name: 'rewrite-core-template-imports',
  setup(build: {
    onResolve: (
      options: { filter: RegExp },
      callback: (args: { path: string }) => { path: string; external: boolean } | undefined,
    ) => void;
  }) {
    // From `dist/core/<name>.js`, `src/templates/*.js` lives at `../../src/templates/*.js`.
    // Keep template modules external so `import.meta.url`-relative skill/data reads stay anchored in `src/templates/`.
    build.onResolve({ filter: /^\.\.\/templates\/.+\.js$/ }, (args) => ({
      path: args.path.replace(/^\.\.\/templates\//, '../../src/templates/'),
      external: true,
    }));
    // Keep sibling `src/core/*.js` imports external so compiled modules share one copy in `dist/core/`.
    build.onResolve({ filter: /^\.\/[^/]+\.js$/ }, (args) => ({
      path: args.path,
      external: true,
    }));
  },
};

export default defineConfig([
  // Unified self-contained zero-dependency runtime CLI (`dist/runtime/cadenz-rt.mjs`)
  // scaffolded into user projects at `.cadenz/scripts/cadenz-rt.mjs`. Bundles Zod once
  // and minifies so user repos need only Node >= 20 (zero npm install, zero Python/uv/yq/jq).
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
  // Strict TypeScript core CLI modules compiled to `dist/core/*.js`, re-exported
  // via 1-line ESM shims in `src/*.js` for 100% backwards compatibility.
  {
    entry: {
      index: 'src/core/index.ts',
      subcommands: 'src/core/subcommands.ts',
      'bash-safety': 'src/core/bash-safety.ts',
      'symlink-manager': 'src/core/symlink-manager.ts',
      'codex-manager': 'src/core/codex-manager.ts',
      doctor: 'src/core/doctor.ts',
      disable: 'src/core/disable.ts',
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
    esbuildPlugins: [rewriteCoreTemplateImports],
    outExtension() {
      return { js: '.js' };
    },
  },
]);
