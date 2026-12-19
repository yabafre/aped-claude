#!/usr/bin/env bash
# End-to-end scaffold test: installs, validates layout, runs --update, verifies
# idempotence. Expected to run under GitHub Actions with $GITHUB_WORKSPACE set
# to the repo checkout.
set -euo pipefail

BIN="${GITHUB_WORKSPACE:-$(pwd)}/dist/bin/cadenz.js"
if [[ ! -f "$BIN" ]]; then
  echo "::error::CLI entry point not found: $BIN" >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
echo "::group::Working directory"
pwd
echo "::endgroup::"

echo "::group::Phase 1 — fresh install"
node "$BIN" --yes --project=ci-e2e --author=ci
echo "::endgroup::"

echo "::group::Phase 2 — engine files present"
test -f .cadenz/config.yaml       || { echo "::error::.cadenz/config.yaml missing";       exit 1; }
test -f docs/cadenz/state.yaml    || { echo "::error::docs/cadenz/state.yaml missing";    exit 1; }
test -f .cadenz/hooks/guardrail.sh || { echo "::error::.cadenz/hooks/guardrail.sh missing"; exit 1; }
test -x .cadenz/hooks/guardrail.sh || { echo "::error::guardrail.sh not executable";     exit 1; }
echo "OK"
echo "::endgroup::"

echo "::group::Phase 3 — no legacy .claude/commands stubs"
# 4.0.0 removed the slash-command shells. The directory should not be
# created on a fresh install.
if [[ -d .claude/commands ]]; then
  legacy_count=$(find .claude/commands -maxdepth 1 -type f -name 'cadenz-*.md' | wc -l | tr -d ' ')
  if (( legacy_count > 0 )); then
    echo "::error::4.0.0 contract violated: $legacy_count cadenz-*.md stubs found under .claude/commands/" >&2
    ls .claude/commands
    exit 1
  fi
fi
echo "OK — no slash-command stubs scaffolded"
echo "::endgroup::"

echo "::group::Phase 4 — skill directories count"
skill_count=$(find .cadenz -maxdepth 1 -type d -name 'cadenz-*' | wc -l | tr -d ' ')
echo "skill directories found: $skill_count"
if (( skill_count < 8 )); then
  echo "::error::Expected at least 8 cadenz-* skill dirs, got $skill_count" >&2
  ls .cadenz || true
  exit 1
fi
echo "::endgroup::"

echo "::group::Phase 5 — skill symlinks (POSIX only)"
# Windows is skipped by the scaffolder itself; this script only runs on
# linux/macos in CI, so we always expect symlinks.
for base in .claude/skills .opencode/skills .agents/skills; do
  if [[ -d "$base" ]]; then
    link_count=0
    while IFS= read -r entry; do
      [[ -z "$entry" ]] && continue
      if [[ -L "$entry" ]]; then
        target="$(readlink "$entry")"
        case "$target" in
          ../*/.cadenz/cadenz-*|../*../*/.cadenz/*|../*/*/cadenz-*)
            : # relative path into .cadenz — expected shape
            ;;
          *)
            if [[ "$target" != ../*.cadenz* ]]; then
              echo "::error::symlink $entry points to unexpected target: $target" >&2
              exit 1
            fi
            ;;
        esac
        link_count=$((link_count + 1))
      else
        echo "::error::$entry exists but is not a symlink" >&2
        exit 1
      fi
    done < <(find "$base" -maxdepth 1 -name 'cadenz-*' ! -name '.' -print 2>/dev/null || true)
    echo "  $base  → $link_count symlinks"
    if (( link_count == 0 )); then
      echo "::warning::$base has no cadenz-* symlinks (scaffolder may have skipped this target)"
    fi
  else
    echo "  $base  → directory not created (expected for some targets)"
  fi
done
echo "::endgroup::"

echo "::group::Phase 6 — --update is idempotent"
# Run update twice. The second run should produce zero errors and should not
# change the content of preserved files.
before_state="$(sha256sum docs/cadenz/state.yaml | cut -d' ' -f1)"
node "$BIN" --yes --update --project=ci-e2e --author=ci
after_state="$(sha256sum docs/cadenz/state.yaml | cut -d' ' -f1)"
if [[ "$before_state" != "$after_state" ]]; then
  echo "::error::docs/cadenz/state.yaml was modified by --update (must be preserved)" >&2
  exit 1
fi
# Second --update should still succeed
node "$BIN" --yes --update --project=ci-e2e --author=ci
echo "::endgroup::"

echo "::group::Phase 7 — settings.local.json is valid JSON after merge"
if [[ -f .claude/settings.local.json ]]; then
  node -e 'JSON.parse(require("node:fs").readFileSync(".claude/settings.local.json","utf-8"))'
  echo "OK"
else
  echo "::warning::settings.local.json not present after install"
fi
echo "::endgroup::"

echo "::group::Phase 8 — --fresh creates a backup"
node "$BIN" --yes --fresh --project=ci-e2e --author=ci
backup_count=$(find .cadenz-backups -maxdepth 1 -name 'cadenz-*.tar.gz' 2>/dev/null | wc -l | tr -d ' ')
if (( backup_count == 0 )); then
  echo "::warning::.cadenz-backups/ has no archive (tar may be missing, not fatal)"
else
  echo "found $backup_count backup archive(s)"
fi
# After --fresh, the install should look fresh again
test -f .cadenz/config.yaml
test -f docs/cadenz/state.yaml
echo "::endgroup::"

echo "::group::Phase 9 — doctor passes on a healthy scaffold"
node "$BIN" doctor
doctor_exit=$?
if (( doctor_exit != 0 )); then
  echo "::error::doctor exited $doctor_exit on a fresh scaffold" >&2
  exit 1
fi
echo "::endgroup::"

echo "::group::Phase 10 — Codex surface + symlink repair (.agents/skills)"
# Simulate a Codex user: a .codex marker triggers the conventional Codex
# surface (6.14.0+). Skills go to .agents/skills/ (Codex reads there, NOT
# .codex/skills/); .codex/ holds config.toml + hooks.json; AGENTS.md at root.
mkdir -p .codex
node "$BIN" --yes --update --project=ci-e2e --author=ci > /dev/null

# Codex config surface must exist.
test -f .codex/config.toml || { echo "::error::.codex/config.toml not generated for a .codex marker" >&2; exit 1; }
grep -q 'personality = "friendly"' .codex/config.toml || { echo "::error::.codex/config.toml missing personality" >&2; cat .codex/config.toml; exit 1; }
test -e AGENTS.md || { echo "::error::AGENTS.md not generated for a Codex target" >&2; exit 1; }
# Codex must NOT get a .codex/skills/ tree — it never reads there.
if find .codex/skills -maxdepth 1 -name 'cadenz-*' -print -quit 2>/dev/null | grep -q .; then
  echo "::error::.codex/skills/cadenz-* should not be created (Codex reads .agents/skills/)" >&2
  exit 1
fi
echo "  .codex/config.toml + AGENTS.md present; no stray .codex/skills tree (correct)"

# Codex skills live in .agents/skills/ — exercise symlink repair there.
broken_link="$(find .agents/skills -maxdepth 1 -name 'cadenz-*' -print -quit 2>/dev/null || true)"
if [[ -n "$broken_link" && -L "$broken_link" ]]; then
  rm "$broken_link"
  test ! -e "$broken_link"
  node "$BIN" symlink
  if [[ ! -L "$broken_link" ]]; then
    echo "::error::symlink repair did not recreate $broken_link" >&2
    exit 1
  fi
  target="$(readlink "$broken_link")"
  echo "  repaired: $broken_link → $target"
else
  echo "::error::symlink repair test could not find a .agents/skills candidate after --update" >&2
  ls -la .agents/skills 2>&1 || true
  exit 1
fi
echo "::endgroup::"

echo "::group::Phase 11 — optional subcommands install without errors"
# statusline (with --yes to bypass the overwrite prompt)
node "$BIN" statusline --yes
test -f .cadenz/scripts/statusline.js  || { echo "::error::statusline.js missing";           exit 1; }
test -x .cadenz/scripts/statusline.js  || { echo "::error::statusline.js not executable";    exit 1; }

# safe-bash
node "$BIN" safe-bash
test -f .cadenz/hooks/safe-bash.js     || { echo "::error::safe-bash.js missing";            exit 1; }
test -x .cadenz/hooks/safe-bash.js     || { echo "::error::safe-bash.js not executable";     exit 1; }
node --check .cadenz/hooks/safe-bash.js

# post-edit-typescript
node "$BIN" post-edit-typescript
test -f .cadenz/hooks/post-edit-typescript.js || { echo "::error::post-edit-typescript.js missing"; exit 1; }
node --check .cadenz/hooks/post-edit-typescript.js

# verify-claims
node "$BIN" verify-claims
test -f .cadenz/hooks/verify-claims.js || { echo "::error::verify-claims.js missing"; exit 1; }
node --check .cadenz/hooks/verify-claims.js

# session-start
node "$BIN" session-start
test -f .cadenz/hooks/session-start.sh  || { echo "::error::session-start.sh missing"; exit 1; }
test -x .cadenz/hooks/session-start.sh  || { echo "::error::session-start.sh not executable"; exit 1; }
# Verify banner fires (non-empty systemMessage in JSON output)
BANNER_OUT=$(CLAUDE_PROJECT_DIR="$(pwd)" bash .cadenz/hooks/session-start.sh 2>/dev/null || true)
if [[ -n "$BANNER_OUT" ]]; then
  echo "$BANNER_OUT" | node -e '
    let d=""; process.stdin.on("data",c=>d+=c);
    process.stdin.on("end",()=>{
      const j=JSON.parse(d);
      if(!j.systemMessage) { console.error("::error::systemMessage missing"); process.exit(1); }
      console.log("  banner: "+j.systemMessage);
    });
  '
fi

# worktree-scope
node "$BIN" worktree-scope
test -f .cadenz/hooks/worktree-scope.js || { echo "::error::worktree-scope.js missing"; exit 1; }
node --check .cadenz/hooks/worktree-scope.js

# tdd-red-marker
node "$BIN" tdd-red-marker
test -f .cadenz/hooks/tdd-red-marker.js || { echo "::error::tdd-red-marker.js missing"; exit 1; }
node --check .cadenz/hooks/tdd-red-marker.js

# enable-mcp
node "$BIN" enable-mcp
test -f .claude/settings.local.json || { echo "::error::settings.local.json missing after enable-mcp"; exit 1; }
node -e '
  const s = JSON.parse(require("node:fs").readFileSync(".claude/settings.local.json","utf-8"));
  if (!s.mcpServers || !s.mcpServers["cadenz-state"]) {
    console.error("::error::mcpServers.cadenz-state not found in settings.local.json");
    process.exit(1);
  }
  console.log("  MCP server registered: cadenz-state");
'

# settings.local.json still parses after all merges
node -e 'JSON.parse(require("node:fs").readFileSync(".claude/settings.local.json","utf-8"))'
echo "::endgroup::"

echo "::group::Phase 12 — doctor still passes after optional installs"
node "$BIN" doctor
echo "::endgroup::"

echo "scaffold e2e: OK"
