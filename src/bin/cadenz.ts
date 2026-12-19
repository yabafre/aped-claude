#!/usr/bin/env node

import { run } from '../core/index.js';

const useColor = !process.env.NO_COLOR && (Boolean(process.env.FORCE_COLOR) || Boolean(process.stderr.isTTY));
const red = (s: string): string => (useColor ? `\x1b[31m${s}\x1b[0m` : s);
const dim = (s: string): string => (useColor ? `\x1b[90m${s}\x1b[0m` : s);

run().catch((err: unknown) => {
  const e = err as { isUserError?: boolean; name?: string; message?: string; stack?: string } | null;
  const isUserError = Boolean(e && (e.isUserError || e.name === 'UserError'));
  const prefix = red('Error:');
  if (isUserError) {
    console.error(`${prefix} ${e?.message ?? String(err)}`);
    process.exit(1);
  }
  console.error(`${prefix} ${e?.message ?? String(err)}`);
  if (process.env.DEBUG || process.env.NODE_DEBUG) {
    console.error(e?.stack ?? '');
  } else {
    console.error(dim('Run with --debug for a stack trace.'));
  }
  process.exit(2);
});
