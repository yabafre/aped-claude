# Migrating to `cadenz` v7.6.x

## Upgrading an existing Cadenz / APED project

### 1. Update the engine
```bash
npx cadenz --update
```
Your `.cadenz/config.yaml`, `.cadenz/custom/*.toml` overrides, and `docs/cadenz/` artifacts are preserved automatically.

### 2. Migrate legacy `aped` references, clean `state.yaml`, and switch to JSONL (one command)
If your repository still contains legacy `aped` references or an older `state.yaml` (including inline `{ ... }` YAML flow mappings or out-of-schema `reviewed_at`/`source` fields):

```bash
# Preview changes (dry-run — touches nothing)
npx cadenz migrate --clean-state --migrate-jsonl

# Apply safely (strict word boundaries: zero false positives on escaped/shaped,
# excludes sync-logs/ and ux-preview/, cleans state.yaml, generates events/*.jsonl)
npx cadenz migrate --apply --clean-state --migrate-jsonl
```

Or migrate only `state.yaml` → `docs/cadenz/events/*.jsonl`:
```bash
npx cadenz state --migrate --clean-state
npx cadenz state --write
```

### 3. Optional: switch from 45 skills (compat) to 20 canonical skills
In `v7.5+`, all 25 superseded skills ship with `disable-model-invocation: true` so the model only auto-routes across the 20 canonical skills while explicit `/cadenz-<alias>` calls keep working. To prune the 25 aliases immediately and migrate any `.cadenz/custom/<old>/` overrides:

```bash
npx cadenz skills --prune-retired --dry-run
npx cadenz --update --prune-retired
```

### 4. Harden your environment & verify
```bash
npx cadenz sandbox-setup          # OS Sandbox + hard permissions.deny rules
npx cadenz doctor                 # Verify scaffold, symlinks & retired.toml lifecycle
npx cadenz audit-harness --ledger # Audit prompt anti-patterns & CLAUDE.md/AGENTS.md ledger
```

---

## Version highlights (v7.4 – v7.6)

- **v7.4.0:** 100% pure TypeScript repository (`allowJs: false`), unified JSONL state (`events/*.jsonl`), `audit-harness --unhobble`, `.claude/approvals.yml`, `verify-diff` anti-gaming, `cadenz dream`, and 7th native agent (`cadenz-verifier-voter.md`).
- **v7.5.0:** Non-regressive skill simplification (`retired.toml`: 20 canonical / 25 `disable-model-invocation: true` compat aliases), `cadenz skills`, `--canonical-only`, and `--prune-retired`.
- **v7.6.x:** Composable 2-wave review lens DAG (`lens-plan` / `review-rules`), fractal JSONL `ticket-tree` + upstream continuity, native `type: "prompt"` / `type: "agent"` hooks (`semantic-review-hook`), `sandbox-setup`, trigger precision & A/B eval CLI, Instruction Ledger (`audit-harness --ledger`), -96% ALL-CAPS booster dehobbling, real MCP ticket providers (`local`, `github`, `gitlab`, `linear`, `jira`), deterministic `cadenz migrate`, and lossless `cadenz shard`.

> Earlier structural breaks (4.0.0 slash-command retirement, 6.0.0 skill directories, 7.3.2 `aped → cadenz` rename) are documented in [CHANGELOG.md](./CHANGELOG.md).
