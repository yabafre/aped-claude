# Migrating between cadenz versions

## Upgrading to `cadenz` v7.3.2+

`cadenz` is the sole canonical brand, CLI binary (`npx cadenz`), skill prefix (`cadenz-*`), runtime (`cadenz-rt.mjs`), engine directory (`.cadenz/`), output directory (`docs/cadenz/`), MCP servers (`cadenz-state`, `cadenz-ticket`), and environment variable prefix (`CADENZ_*`).

To refresh an existing installation:

```bash
npx cadenz --update
```

- **Preserved `.cadenz/config.yaml`:** `--update` merges your existing config instead of resetting custom keys (`base_branch`, `sprint.*`, `from_ticket.*`, `sync_logs.*`).
- **5-layer customization:** put team and personal overrides under `.cadenz/custom/rules.toml`, `<skill>.toml`, `*.user.toml` so future updates never overwrite your customizations.
- **Security-first defaults:** blanket `Bash(bash:*)` / `Bash(node:*)` allowlists are replaced by scoped commands + `safe-bash.js` active by default. Run `cadenz audit-harness` after upgrading.

## What's new in 7.1 – 7.3

- **v7.1.0:** 6 declarative `cadenz-facilitate` templates (`.cadenz/templates/facilitate/{intent,prd,arch,adr,security,spec}.md`), `cadenz-customize` (45th skill), fresh-context autonomous loop runner (`cadenz run <story>`), `stop-verify` & `subagent-stop` hooks, Dumb Zone FIC mode in `context-monitor.js` (`CADENZ_DUMB_ZONE_MODE=1`), `context: fork` on `review`/`retro`/`qa`, and `cadenz-context` v7 governance.
- **v7.2.0 – v7.3.0:** 100% strict TypeScript CLI (`src/core/*.ts` → `dist/core/*.js` with ESM shims in `src/*.js`) and 100% TypeScript Vitest suite (`tests/**/*.ts`, 0 errors under `tsc --noEmit`).
- **v7.3.2:** Full `cadenz` naming unification across all 45 skills (`cadenz-*`), 6 native subagents, runtime (`cadenz-rt.mjs`), `.cadenz/` engine directory, `docs/cadenz/` output directory, `CADENZ_*` environment variables, MCP servers (`cadenz-state`, `cadenz-ticket`), documentation, and CLI (`cadenz` binary only).

---

## Historical structural breaks

Two earlier major versions introduced on-disk layout changes:

- **4.0.0** retired slash-command shells under `.claude/commands/`; skills became the only invocation path (Skill tool + natural-language routing via `description:` triggers).
- **6.0.0** moved every skill into a directory (`cadenz-X/SKILL.md` + optional `workflow.md` + `steps/step-NN-*.md`) and moved feature-branch creation from `cadenz-dev` into `cadenz-story`.

> Need to go further back? See [CHANGELOG.md](./CHANGELOG.md).

---

## After upgrade

- Run `cadenz doctor` to verify the scaffold, hooks, state, skills, symlinks, and optional binaries.
- Run `cadenz audit-harness` to check `CLAUDE.md`/`AGENTS.md` line budget, scoped permissions, `safe-bash`, and `.cadenz/custom/*.toml` overrides.
- Re-run `cadenz symlink` (or `cadenz --update --copy` on Windows/non-symlink filesystems) if you added a new IDE marker directory (`.opencode/`, `.agents/`, `.codex/`) since the last install.
- Review `state.yaml` for any phase that needs re-anchoring against the skill layout. The schema is `state.yaml.schema.vN.json` under `.cadenz/data/`; mismatches surface as WARN on `validate-state.sh`.

If anything resists the auto-migration, file an issue at [yabafre/cadenz](https://github.com/yabafre/cadenz/issues) with the output of `cadenz doctor` attached.
