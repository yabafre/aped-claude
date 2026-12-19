# Migrating between cadenz / APED major versions

## From 6.x (`aped-method`) → 7.0 (`cadenz`)

`aped-method` is now **`cadenz`** (`npx cadenz`, with `aped-method` retained as a backward-compatible CLI alias). All existing `.aped/` installations upgrade in place without losing configuration, `lessons.md`, `epic-N-context.md`, or artifacts:

```bash
npx cadenz --update
```

- **Preserved `.aped/config.yaml`:** `--update` merges your existing config instead of resetting custom keys (`base_branch`, `sprint.*`, `from_ticket.*`, `sync_logs.*`).
- **5-layer customization:** put team and personal overrides under `.aped/custom/rules.toml`, `<skill>.toml`, `*.user.toml` so future updates never overwrite your customizations.
- **Security-first defaults:** blanket `Bash(bash:*)` / `Bash(node:*)` allowlists are replaced by scoped commands + `safe-bash.js` active by default. Run `cadenz audit-harness` after upgrading.

## What's new in 7.1 – 7.3

All `7.x` upgrades are additive and non-breaking (`npx cadenz --update`):
- **v7.1.0:** 6 declarative `aped-facilitate` templates (`.aped/templates/facilitate/{intent,prd,arch,adr,security,spec}.md`), `aped-customize` (45th skill), fresh-context autonomous loop runner (`cadenz run <story>`), `stop-verify` & `subagent-stop` hooks, Dumb Zone FIC mode in `context-monitor.js` (`APED_DUMB_ZONE_MODE=1`), `context: fork` on `review`/`retro`/`qa`, and `aped-context` v7 governance.
- **v7.2.0 – v7.3.0:** 100% strict TypeScript CLI (`src/core/*.ts` → `dist/core/*.js` with backwards-compatible ESM shims in `src/*.js`) and 100% TypeScript Vitest suite (`tests/**/*.ts`, 0 errors under `tsc --noEmit`).

---

APED previously shipped two structural breaks:

- **4.0.0** retired the `/aped-X` slash-command surface; skills became the only invocation path (Skill tool + natural-language routing via `description:` triggers).
- **6.0.0** moved every skill into a directory (`aped-X/SKILL.md` + optional `workflow.md` + `steps/step-NN-*.md`).

Both migrations preserve `state.yaml` and the `docs/aped/` artefacts. The scaffolder (`npx cadenz --update`, legacy alias `npx aped-method --update`) handles the on-disk rewrite. The notes below cover what changes outside that auto-migration.

> Need to go further back? See [CHANGELOG.md](./CHANGELOG.md). 3.x → 4.x and 5.x → 6.x are the two breaks worth a dedicated page; everything else is additive.

---

## From 5.x

The 5.x flat-file scaffolds (`.aped/aped-X.md`) still work — the loader handles both layouts. To pick up the v6.0.0 directory structure on an existing install:

```bash
npx cadenz --update                 # rewrites every skill into directory layout, preserves state.yaml, config.yaml + artefacts
```

The branch-creation responsibility also moved in v6.0.0:

- `aped-story` is now the canonical place that creates `feature/{ticket}-{slug}` and refuses to operate on `main`/`master`/`prod`/`production`/`develop`/`release/*`/detached HEAD.
- `aped-dev` only verifies the branch — never creates it.

Existing `lessons.md` rules referring to `aped-dev` branch creation should be re-scoped to `aped-story`.

---

## From 3.x

The 3.x slash-command surface (`/aped-X`, scaffolded as `.claude/commands/aped-*.md`) was retired in **4.0.0**. To upgrade an existing 3.12 install:

```bash
npx cadenz --update                                       # rewrites the engine; legacy stubs are left in place
rm -rf .claude/commands/aped-*.md                         # remove the now-obsolete shells
sed -i '' '/^commands_path:/d' .aped/config.yaml          # drop the dead key (macOS; use `sed -i` on Linux)
```

`cadenz doctor` reports both leftovers as warn-level diagnostics (non-blocking — exitCode stays 0) until they are cleaned up. Existing `lessons.md` entries that filter by `Scope: /aped-X` should be rewritten to `Scope: aped-X` so 4.0+ skills load them.

After cleanup, every skill invocation goes through the Skill tool or natural-language routing matching the skill's `description:` field. There is no slash-command alternative anymore.

---

## After upgrade

- Run `cadenz doctor` to verify the scaffold, hooks, state, skills, symlinks, and optional binaries.
- Run `cadenz audit-harness` to check `CLAUDE.md`/`AGENTS.md` line budget, scoped permissions, `safe-bash`, and `.aped/custom/*.toml` overrides.
- Re-run `cadenz symlink` (or `cadenz --update --copy` on Windows/non-symlink filesystems) if you added a new IDE marker directory (`.opencode/`, `.agents/`, `.codex/`) since the last install.
- Review `state.yaml` for any phase that needs re-anchoring against the new skill layout. The schema is `state.yaml.schema.vN.json` under `.aped/data/`; mismatches surface as WARN on `validate-state.sh`.

If anything resists the auto-migration, file an issue at [yabafre/cadenz](https://github.com/yabafre/cadenz/issues) with the output of `cadenz doctor` attached.
