import { defineConfig } from 'tsup';

export default defineConfig([
  // Unified self-contained zero-dependency runtime CLI (`dist/runtime/aped-rt.mjs`)
  // scaffolded into user projects at `.aped/scripts/aped-rt.mjs`. Bundles Zod once
  // and minifies so user repos need only Node >= 20 (zero npm install, zero Python/uv/yq/jq).
  {
    entry: {
      'aped-rt': 'src/runtime/aped-rt.ts',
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
]);
