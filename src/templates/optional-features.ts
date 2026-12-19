// Loader for the three opt-in features (statusline, safe-bash hook,
// post-edit-typescript hook). Each feature has its runtime script in
// src/templates/{scripts,hooks}/*.js with {{CADENZ_DIR}} / {{OUTPUT_DIR}}
// placeholders so the files stay reviewable on their own (syntax
// highlighting, `node --check`, diffs), then gets substituted at scaffold
// time. Settings-file entries stay inline here because they are small and
// their JSON shape doubles as documentation.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEMPLATES_DIST_DIR, TEMPLATES_SRC_DIR, type FileTemplateEntry, type TemplateConfig } from './resolve-root.js';

function loadTemplate(subpath: string): string {
  const compiled = join(TEMPLATES_DIST_DIR, subpath);
  if (existsSync(compiled)) return readFileSync(compiled, 'utf-8');
  return readFileSync(join(TEMPLATES_SRC_DIR, subpath), 'utf-8');
}

function substitute(content: string, c: TemplateConfig): string {
  return content
    .split('{{CADENZ_DIR}}').join(c.cadenzDir)
    .split('{{OUTPUT_DIR}}').join(c.outputDir);
}

function stringifySettings(content: unknown): string {
  return `${JSON.stringify(content, null, 2)}\n`;
}

export function statuslineTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/scripts/statusline.js`,
      executable: true,
      content: substitute(loadTemplate('scripts/statusline.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        statusLine: {
          type: 'command',
          command: `\${CLAUDE_PROJECT_DIR}/${a}/scripts/statusline.js`,
          padding: 0,
        },
      }),
    },
  ];
}

export function safeBashTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/safe-bash.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/safe-bash.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PreToolUse: [
            {
              matcher: 'Bash',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/safe-bash.js`,
                  timeout: 3,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function verifyClaimsTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/verify-claims.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/verify-claims.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: 'Bash',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/verify-claims.js`,
                  // 8 s — Node cold-start + reading config + scanning multi-MB
                  // test logs can exceed 3 s on shared CI runners. Hook stays
                  // advisory either way: timeout means "no advisory this turn",
                  // never blocks tool use.
                  timeout: 8,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

// SessionStart hook (opt-in via `cadenz session-start`).
// Reads cadenz/skills/SKILL-INDEX.md and emits it as additionalContext at
// session start / clear / compact. The index file is generated at
// scaffold time by templates/scripts.js.
export function sessionStartTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/session-start.sh`,
      executable: true,
      content: substitute(loadTemplate('hooks/session-start.sh'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          SessionStart: [
            {
              matcher: 'startup|clear|compact',
              hooks: [
                {
                  type: 'command',
                  // Wrap with bash -c so the hook runs even when CLAUDE_PROJECT_DIR
                  // is set but the OS doesn't honour the script's executable bit
                  // (e.g. some Windows / WSL configurations).
                  command: `bash \${CLAUDE_PROJECT_DIR}/${a}/hooks/session-start.sh`,
                  // 30s — cold WSL/macOS filesystems and large SKILL-INDEX.md
                  // files can take longer than the original 5s budget.
                  timeout: 30,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

// Visual companion (opt-in via `cadenz visual-companion`). Copies the
// bash HTTP server + frame template into the project. No settings.json
// change — the user starts the server manually from /cadenz-brainstorm.
export function visualCompanionTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/visual-companion/start-server.sh`,
      executable: true,
      content: substitute(loadTemplate('visual-companion/start-server.sh'), c),
    },
    {
      path: `${a}/visual-companion/frame-template.html`,
      content: substitute(loadTemplate('visual-companion/frame-template.html'), c),
    },
  ];
}

export function worktreeScopeTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/worktree-scope.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/worktree-scope.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PreToolUse: [
            {
              matcher: 'Write|Edit|MultiEdit',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/worktree-scope.js`,
                  // 5 s — Node cold-start + 2 realpath syscalls + a couple
                  // existsSync probes. Stays advisory; timeout = no warning,
                  // never blocks the tool call.
                  timeout: 5,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

// MCP companion (opt-in via `cadenz enable-mcp`). Ships the
// cadenz-state MCP server + registers it under .claude/settings.local.json
// `mcpServers` so Claude Code launches it on session start.
//
// See src/templates/mcp/cadenz-state-server.mjs for the server itself.
export function mcpStateTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/mcp/state-schema.mjs`,
      executable: false,
      content: substitute(loadTemplate('mcp/state-schema.mjs'), c),
    },
    {
      path: `${a}/mcp/cadenz-state-server.mjs`,
      executable: true,
      content: substitute(loadTemplate('mcp/cadenz-state-server.mjs'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        mcpServers: {
          'cadenz-state': {
            command: 'node',
            args: [`\${CLAUDE_PROJECT_DIR}/${a}/mcp/cadenz-state-server.mjs`],
            env: { CADENZ_DIR: a },
          },
        },
      }),
    },
  ];
}

export function tddRedMarkerTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/tdd-red-marker.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/tdd-red-marker.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: 'Write|Edit|MultiEdit',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/tdd-red-marker.js`,
                  // 6 s — Node cold-start + transcript tail (200 lines, a
                  // few KB on average) + regex scan. Stays advisory; on
                  // timeout no warning is emitted, never blocks.
                  timeout: 6,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function contextMonitorTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/context-monitor.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/context-monitor.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: '.*',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/context-monitor.js`,
                  // 10 s — Node cold-start + transcript tail read + JSON parse
                  // of the most recent usage record. Advisory; on timeout the
                  // hook self-exits silently, never blocks the tool call.
                  timeout: 10,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function promptInjectionTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/prompt-injection.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/prompt-injection.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: '.*',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/prompt-injection.js`,
                  // 5 s — Node cold-start + content scan against ~18 regex.
                  // Advisory; on timeout the hook self-exits silently, never
                  // blocks the tool call.
                  timeout: 5,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function commitGateTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/commit-gate.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/commit-gate.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: 'Write|Edit|MultiEdit',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/commit-gate.js`,
                  timeout: 6,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function typeScriptQualityTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/post-edit-typescript.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/post-edit-typescript.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: 'Write|Edit|MultiEdit',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/post-edit-typescript.js`,
                  timeout: 8,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function compactHooksTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/pre-compact.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/pre-compact.js'), c),
    },
    {
      path: `${a}/hooks/post-compact.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/post-compact.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PreCompact: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/pre-compact.js`,
                  timeout: 5,
                },
              ],
            },
          ],
          PostCompact: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/post-compact.js`,
                  timeout: 5,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function taskCompletedTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/post-task-completed.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/post-task-completed.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          TaskCompleted: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/post-task-completed.js`,
                  timeout: 120,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function autoFormatTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/post-edit-format.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/post-edit-format.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: 'Write|Edit|MultiEdit',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/post-edit-format.js`,
                  timeout: 6,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function uiLintHookTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/post-edit-ui-lint.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/post-edit-ui-lint.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PostToolUse: [
            {
              matcher: 'Write|Edit|MultiEdit',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/post-edit-ui-lint.js`,
                  timeout: 6,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function stopVerifyTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/stop-verify.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/stop-verify.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          Stop: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/stop-verify.js`,
                  timeout: 120,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

export function subagentStopTemplates(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  return [
    {
      path: `${a}/hooks/subagent-stop.js`,
      executable: true,
      content: substitute(loadTemplate('hooks/subagent-stop.js'), c),
    },
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          SubagentStop: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: `\${CLAUDE_PROJECT_DIR}/${a}/hooks/subagent-stop.js`,
                  timeout: 5,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

// v7.6 — Native Claude Code semantic Prompt & Agent hooks (no brittle shell regexes).
// Opt-in via `cadenz semantic-review-hook` (--uninstall to remove).
export function semanticReviewHookTemplates(_c: TemplateConfig): FileTemplateEntry[] {
  return [
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        hooks: {
          PreToolUse: [
            {
              matcher: 'Bash',
              hooks: [
                {
                  type: 'prompt',
                  prompt:
                    '[cadenz:semantic-review-hook] Evaluate the Bash command in $ARGUMENTS. Allow normal dev/test/git commands immediately. Block ONLY if the command clearly bypasses verification (--no-verify), tampers with REVIEW.md/.claude/approvals.yml on a PR branch, or performs an irreversible destructive action outside the workspace. Return JSON {"ok": true} or {"ok": false, "reason": "..."}.',
                  timeout: 15,
                },
              ],
            },
          ],
          Stop: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'agent',
                  prompt:
                    '[cadenz:semantic-review-hook] If source code was edited in this turn, verify that tests/typecheck actually passed after the final edit and no TODO/skip/mock shortcuts were introduced. If this turn was pure Q&A or read-only exploration with zero edits, approve immediately.',
                  timeout: 45,
                },
              ],
            },
          ],
        },
      }),
    },
  ];
}

// v7.6 — Anthropic-recommended OS Sandbox + Hard Deny Rules for Auto Mode safety.
// Opt-in via `cadenz sandbox-setup` (--uninstall to remove).
export const DEFAULT_HARD_DENY_RULES = [
  'Bash(rm -rf /:*)',
  'Bash(rm -rf ~:*)',
  'Bash(git push --force:*)',
  'Bash(git push -f:*)',
  'Bash(git reset --hard:*)',
  'Read(.env)',
  'Read(.env.*)',
  'Read(**/*.pem)',
  'Read(**/*.key)',
] as const;

export function sandboxSetupTemplates(_c: TemplateConfig): FileTemplateEntry[] {
  return [
    {
      path: '.claude/settings.local.json',
      content: stringifySettings({
        sandbox: {
          enabled: true,
          autoAllowBashIfSandboxed: true,
        },
        permissions: {
          deny: [...DEFAULT_HARD_DENY_RULES],
        },
      }),
    },
  ];
}
