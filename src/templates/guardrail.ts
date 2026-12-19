import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEMPLATES_DIST_DIR, type FileTemplateEntry, type TemplateConfig } from './resolve-root.js';

export function guardrail(c: TemplateConfig): FileTemplateEntry[] {
  const a = c.cadenzDir;
  const o = c.outputDir;
  return [
    {
      path: `${a}/hooks/guardrail.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz Guardrail — UserPromptSubmit hook
# Injects pipeline coherence warnings into Claude's context.
# Does NOT block — warns and asks for confirmation.
#
# stdin:  JSON with hook_event_name + prompt
# stdout: JSON with hookSpecificOutput.additionalContext
# exit 0 = allow; any non-zero return from this hook is ignored by Claude Code.

set -u
set -o pipefail
# No set -e: many commands (grep -q, glob tests) return non-zero as expected.

# ── Small helpers ──────────────────────────────────────────────────────────
#
# json_encode <string>
# Emits a JSON-encoded string (with surrounding quotes). Prefers jq, falls back
# to node. Claude Code itself runs on node, so node is always available in
# environments where this hook fires.
json_encode() {
  local input="\$1"
  if command -v jq >/dev/null 2>&1; then
    printf '%s' "\$input" | jq -Rs '.'
  elif command -v node >/dev/null 2>&1; then
    CADENZ_GUARDRAIL_INPUT="\$input" node -e 'process.stdout.write(JSON.stringify(process.env.CADENZ_GUARDRAIL_INPUT))'
  else
    # No safe encoder available — emit nothing and let Claude proceed unannotated.
    return 1
  fi
}

# ── Read stdin JSON ────────────────────────────────────────────────────────
INPUT=""
if ! IFS= read -r -t 2 INPUT; then
  exit 0
fi

# Extract the prompt (jq → node → grep, in order of robustness).
PROMPT=""
if command -v jq >/dev/null 2>&1; then
  PROMPT=\$(printf '%s' "\$INPUT" | jq -r '.prompt // empty' 2>/dev/null || true)
elif command -v node >/dev/null 2>&1; then
  PROMPT=\$(CADENZ_GUARDRAIL_STDIN="\$INPUT" node -e 'try { const o = JSON.parse(process.env.CADENZ_GUARDRAIL_STDIN); process.stdout.write(o.prompt || ""); } catch {}' 2>/dev/null || true)
else
  PROMPT=\$(printf '%s' "\$INPUT" | grep -o '"prompt":"[^"]*"' | sed 's|"prompt":"||;s|"$||' 2>/dev/null || true)
fi

# Empty prompt → allow silently.
if [[ -z "\${PROMPT:-}" ]]; then
  exit 0
fi

# ── Resolve paths (must stay under the project root) ───────────────────────
PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-}"
if [[ -z "\$PROJECT_ROOT" ]]; then
  PROJECT_ROOT=\$(git rev-parse --show-toplevel 2>/dev/null || pwd)
fi
CONFIG_FILE="\$PROJECT_ROOT/${a}/config.yaml"
if [[ -f "\$PROJECT_ROOT/${a}/scripts/lib-output-path.sh" ]]; then
  # shellcheck disable=SC1091
  source "\$PROJECT_ROOT/${a}/scripts/lib-output-path.sh"
  OUTPUT_PATH=\$(cadenz_resolve_output_path "\$PROJECT_ROOT" "${o}")
else
  OUTPUT_PATH="${o}"
  if [[ -f "\$CONFIG_FILE" ]]; then
    _cadenz_op=\$(sed -n 's/^[[:space:]]*output_path:[[:space:]]*//p' "\$CONFIG_FILE" 2>/dev/null | head -n 1 | sed 's/[[:space:]]*#.*\$//' | tr -d "\\"'[:space:]")
    _cadenz_op="\${_cadenz_op%/}"
    [[ -n "\$_cadenz_op" ]] && OUTPUT_PATH="\$_cadenz_op"
  fi
fi
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
OUTPUT_DIR="\$PROJECT_ROOT/\$OUTPUT_PATH"

# ── Read + validate current phase (JSONL primary, state.yaml fallback) ─────
# Whitelist guards against garbage (or injected) values flowing into the
# context we hand back to Claude.
CURRENT_PHASE="none"
PIPELINE_JSONL="\$OUTPUT_DIR/events/_pipeline.jsonl"
if [[ -f "\$PIPELINE_JSONL" ]]; then
  RAW_PHASE=\$(grep -o '"phase"[[:space:]]*:[[:space:]]*"[^"]*"' "\$PIPELINE_JSONL" 2>/dev/null | tail -n 1 | sed 's/.*"phase"[[:space:]]*:[[:space:]]*"//;s/"\$//' || true)
  case "\$RAW_PHASE" in
    none|brainstorm|analyze|context|prd|ux|arch|architecture|epics|stories|sprint|dev|review|ship|retro) CURRENT_PHASE="\$RAW_PHASE" ;;
    *)                                                                                                  CURRENT_PHASE="none" ;;
  esac
elif [[ -f "\$STATE_FILE" ]]; then
  RAW_PHASE=\$(grep 'current_phase:' "\$STATE_FILE" 2>/dev/null | head -n 1 | sed 's|.*current_phase:[[:space:]]*||;s|["'\\'']||g;s|[[:space:]]*$||' || true)
  case "\$RAW_PHASE" in
    none|brainstorm|analyze|context|prd|ux|arch|architecture|epics|stories|sprint|dev|review|ship|retro) CURRENT_PHASE="\$RAW_PHASE" ;;
    *)                                                                                                  CURRENT_PHASE="none" ;;
  esac
fi

# ── Read + validate communication language ────────────────────────────────
COMM_LANG="english"
if [[ -f "\$CONFIG_FILE" ]]; then
  RAW_LANG=\$(grep 'communication_language:' "\$CONFIG_FILE" 2>/dev/null | head -n 1 | sed 's|.*communication_language:[[:space:]]*||;s|["'\\'']||g;s|[[:space:]]*$||' || true)
  case "\$RAW_LANG" in
    french|français|francais) COMM_LANG="french" ;;
    *)                        COMM_LANG="english" ;;
  esac
fi

# ── Detect intent (semantic, not bare-keyword) ─────────────────────────────
#
# A prompt expresses *command intent* for phase X only when one of these
# holds:
#   1. the literal slash command "/cadenz-X" appears in the prompt
#   2. the prompt is a single-word match (e.g. just "review" alone)
#   3. the prompt is short (< 80 chars) AND starts with an imperative verb
#      tied to that phase (in the first 40 chars)
#
# Conversational connectors anywhere in the prompt suppress all bare-keyword
# matches — they signal the user is talking *about* a phase, not invoking it.
# Concrete user-reported false positive that motivated this refactor:
#   "bon petite review par rapport à ta proposition pour le prd"
# Bare keyword match would fire WANTS_REVIEW + WANTS_PRD; intent detection
# correctly classifies it as conversational and emits no warning.
#
# /cadenz-X slash form is always honoured — that is the unambiguous command.

PROMPT_LOWER=\$(printf '%s' "\$PROMPT" | tr '[:upper:]' '[:lower:]')
PROMPT_LEN=\${#PROMPT}
PROMPT_HEAD=\$(printf '%s' "\$PROMPT_LOWER" | cut -c1-40)
# Whitespace-only trim. Internal punctuation is preserved so that
# "prd?" (a question about the PRD) does NOT collapse to "prd" and trip
# trimmed_equals_any — that was a real false-positive class flagged by
# the edge-case review.
PROMPT_TRIMMED=\$(printf '%s' "\$PROMPT_LOWER" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*\$//')

# Short prompts are eligible for imperative-at-start detection. Anything
# longer is treated as prose and only the slash form fires.
PROMPT_SHORT=false
(( PROMPT_LEN < 80 )) && PROMPT_SHORT=true

# Conversational connectors — FR + EN. If any appears, bare keywords are
# treated as nominal mentions, not commands. /cadenz-X slashes still fire.
CONVERSATIONAL=false
case "\$PROMPT_LOWER" in
  *'par rapport'*|*'à propos'*|*'a propos'*|*'concernant'*\
  |*'ta proposition'*|*'votre proposition'*|*'ton avis'*|*'votre avis'*\
  |*'petite '*|*'petit '*|*'la review'*|*'la story'*|*'le prd'*|*'le dev'*\
  |*'about your'*|*'regarding your'*|*'about the '*|*'regarding the '*\
  |*'your proposal'*|*'your suggestion'*|*'speaking of'*|*'with respect to'*)
    CONVERSATIONAL=true ;;
esac

# Helper: does the head start with one of the given space-separated words?
# Args: \$1..N = candidate first-word imperatives.
head_starts_with_any() {
  local head="\$PROMPT_HEAD" word
  for word in "\$@"; do
    case "\$head" in
      "\$word"|"\$word "*|"\$word,"*|"\$word."*|"\$word:"*|"\$word!"*|"\$word?"*) return 0 ;;
    esac
  done
  return 1
}

# Helper: is the (whitespace-trimmed) prompt one of these single tokens,
# optionally with a trailing terminator? A trailing "?" disqualifies — a
# question is never a command intent ("prd?" is "where's the prd?", not
# "run /cadenz-prd").
trimmed_equals_any() {
  local word
  case "\$PROMPT_TRIMMED" in *'?') return 1 ;; esac
  for word in "\$@"; do
    [[ "\$PROMPT_TRIMMED" == "\$word" ]] && return 0
    [[ "\$PROMPT_TRIMMED" == "\$word"[.,!:] ]] && return 0
  done
  return 1
}

# Helper: does the prompt contain the literal slash command?
has_slash() {
  case "\$PROMPT_LOWER" in
    *"/cadenz-\$1"*) return 0 ;;
    *) return 1 ;;
  esac
}

WANTS_ANALYZE=false
WANTS_PRD=false
WANTS_EPICS=false
WANTS_DEV=false
WANTS_REVIEW=false
WANTS_QUICK=false
WANTS_CODE=false

# /cadenz-X slash always wins — explicit command, no ambiguity.
has_slash analyze && WANTS_ANALYZE=true
has_slash prd     && WANTS_PRD=true
has_slash epics   && WANTS_EPICS=true
has_slash dev     && WANTS_DEV=true
has_slash review  && WANTS_REVIEW=true
has_slash quick   && WANTS_QUICK=true

# Single-word prompts (e.g. "review", "prd") count as command intent.
trimmed_equals_any analyze analyse research              && WANTS_ANALYZE=true
trimmed_equals_any prd                                    && WANTS_PRD=true
trimmed_equals_any epics epic stories                     && WANTS_EPICS=true
trimmed_equals_any dev develop implement                  && WANTS_DEV=true
trimmed_equals_any review audit                           && WANTS_REVIEW=true
trimmed_equals_any quick hotfix                           && WANTS_QUICK=true
trimmed_equals_any code refactor                          && WANTS_CODE=true

# Imperative-at-start, short prompt, no conversational connectors.
if [[ "\$CONVERSATIONAL" == "false" && "\$PROMPT_SHORT" == "true" ]]; then
  head_starts_with_any analyze analyse research                  && WANTS_ANALYZE=true
  head_starts_with_any 'write' 'draft' 'create'                  && {
    case "\$PROMPT_LOWER" in *prd*) WANTS_PRD=true ;; esac
    case "\$PROMPT_LOWER" in *epic*|*stor*) WANTS_EPICS=true ;; esac
  }
  head_starts_with_any review audit                              && WANTS_REVIEW=true
  head_starts_with_any implement build develop refactor          && WANTS_DEV=true
  head_starts_with_any code                                      && WANTS_CODE=true
  head_starts_with_any hotfix                                    && WANTS_QUICK=true
fi

# WANTS_CODE catches generic code-writing requests (paired with Rule 1).
# Only fires on imperative form, never on prose mentions of "code".
if [[ "\$CONVERSATIONAL" == "false" && "\$PROMPT_SHORT" == "true" ]]; then
  case "\$PROMPT_HEAD" in
    'fix the bug'*|'fix bug'*|'add feature'*|'write a function'*|'create a file'*)
      WANTS_CODE=true ;;
  esac
fi

# ── Check artifact existence (nullglob-safe) ──────────────────────────────
HAS_BRIEF=false
HAS_PRD=false
HAS_EPICS=false

if [[ -d "\$OUTPUT_DIR" ]]; then
  shopt -s nullglob
  brief_matches=("\$OUTPUT_DIR"/*brief*)
  prd_matches=("\$OUTPUT_DIR"/*prd*)
  epic_matches=("\$OUTPUT_DIR"/*epic*)
  shopt -u nullglob
  (( \${#brief_matches[@]} > 0 )) && HAS_BRIEF=true
  (( \${#prd_matches[@]} > 0 )) && HAS_PRD=true
  (( \${#epic_matches[@]} > 0 )) && HAS_EPICS=true
fi

# ── Derive effective phase ────────────────────────────────────────────────
IN_SPRINT=false
[[ "\$CURRENT_PHASE" == "sprint" ]] && IN_SPRINT=true

HAS_STORY_IN_REVIEW=false
if [[ -f "\$STATE_FILE" ]]; then
  # Strip comment lines first — the scaffolded template documents the status
  # lifecycle in a comment ("# Per-story status: pending → … → in-progress → …"),
  # and we don't want those strings to trip the sprint detector.
  STATE_BODY=\$(grep -v '^[[:space:]]*#' "\$STATE_FILE" 2>/dev/null || true)
  printf '%s' "\$STATE_BODY" | grep -q 'status:[[:space:]]*"*\\(in-progress\\|review\\|ready-for-dev\\)"*' && IN_SPRINT=true
  printf '%s' "\$STATE_BODY" | grep -q 'status:[[:space:]]*"*review"*' && HAS_STORY_IN_REVIEW=true
fi

# ── Rules ──────────────────────────────────────────────────────────────────
WARNINGS=""

# Rule 0: /cadenz-quick bypasses pipeline checks entirely.
if [[ "\$WANTS_QUICK" == "true" ]]; then
  exit 0
fi

# Rule 1: coding without going through the pipeline
if [[ "\$WANTS_CODE" == "true" || "\$WANTS_DEV" == "true" ]] && [[ "\$IN_SPRINT" == "false" ]]; then
  if [[ "\$HAS_EPICS" == "false" ]]; then
    WARNINGS="\$WARNINGS
SKIP_DETECTED: Attempting dev/code without epics. Current phase: \$CURRENT_PHASE. Run cadenz-analyze, cadenz-prd, cadenz-epics first."
  elif [[ "\$HAS_PRD" == "false" ]]; then
    WARNINGS="\$WARNINGS
SKIP_DETECTED: Attempting dev/code without PRD. Current phase: \$CURRENT_PHASE. Run cadenz-analyze, cadenz-prd first."
  fi
fi

# Rule 2: PRD without brief
if [[ "\$WANTS_PRD" == "true" ]] && [[ "\$HAS_BRIEF" == "false" ]] && [[ "\$CURRENT_PHASE" != "prd" ]]; then
  WARNINGS="\$WARNINGS
MISSING_ARTIFACT: No product brief found. Run cadenz-analyze first."
fi

# Rule 3: Epics without PRD
if [[ "\$WANTS_EPICS" == "true" ]] && [[ "\$HAS_PRD" == "false" ]]; then
  WARNINGS="\$WARNINGS
MISSING_ARTIFACT: No PRD found. Run cadenz-prd first."
fi

# Rule 4: Review without a story in review status
if [[ "\$WANTS_REVIEW" == "true" ]] && [[ "\$HAS_STORY_IN_REVIEW" == "false" ]]; then
  WARNINGS="\$WARNINGS
PREMATURE_REVIEW: No story in review status. Run cadenz-dev first."
fi

# Rule 5: Modifying upstream during sprint
if [[ "\$IN_SPRINT" == "true" ]]; then
  if [[ "\$WANTS_PRD" == "true" || "\$WANTS_ANALYZE" == "true" ]]; then
    WARNINGS="\$WARNINGS
SCOPE_CHANGE: Sprint is active. Modifying PRD/brief invalidates epics and stories. Use cadenz-course instead."
  fi
fi

# Rule 6: dev without entering sprint
if [[ "\$WANTS_DEV" == "true" ]] && [[ "\$IN_SPRINT" == "false" ]] && [[ "\$HAS_EPICS" == "true" ]]; then
  WARNINGS="\$WARNINGS
PHASE_SKIP: Epics exist but sprint not started. Run cadenz-epics to finalize and enter sprint phase."
fi

# No warnings → allow silently.
if [[ -z "\$WARNINGS" ]]; then
  exit 0
fi

# ── Build + emit context ──────────────────────────────────────────────────
CONTEXT="[Cadenz GUARDRAIL] Pipeline coherence check. Current phase: \$CURRENT_PHASE | Artifacts: brief=\$HAS_BRIEF, prd=\$HAS_PRD, epics=\$HAS_EPICS
Warnings:\$WARNINGS"

if [[ "\$COMM_LANG" == "french" ]]; then
  CONTEXT="\$CONTEXT
INSTRUCTION: Signale ces avertissements a l'utilisateur en francais AVANT d executer quoi que ce soit. Explique le probleme et propose le chemin correct. Demande confirmation pour continuer."
else
  CONTEXT="\$CONTEXT
INSTRUCTION: Report these warnings to the user BEFORE executing anything. Explain the issue and suggest the correct pipeline path. Ask for confirmation to proceed."
fi

ENCODED=\$(json_encode "\$CONTEXT") || exit 0
printf '{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext":%s}}\\n' "\$ENCODED"
`,
    },
    {
      path: `${a}/hooks/upstream-lock.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz Upstream Lock — PreToolUse hook
# Denies Write/Edit on upstream docs (PRD, architecture, UX, product-brief)
# while any story is "in-progress" in state.yaml. Exception: cadenz-course
# sets \`scope_change_active: true\` in state.yaml to unlock temporarily.
#
# stdin:  JSON with tool_name + tool_input.file_path
# stdout: PreToolUse JSON (permissionDecision=deny) on block; empty on allow.
# exit 0 always.

set -u
set -o pipefail

INPUT=""
IFS= read -r -t 2 INPUT || exit 0

# Extract tool_name and file_path (jq → node → bail).
if command -v jq >/dev/null 2>&1; then
  TOOL_NAME=\$(printf '%s' "\$INPUT" | jq -r '.tool_name // empty' 2>/dev/null || true)
  FILE_PATH=\$(printf '%s' "\$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null || true)
elif command -v node >/dev/null 2>&1; then
  TOOL_NAME=\$(CADENZ_I="\$INPUT" node -e 'try{const o=JSON.parse(process.env.CADENZ_I);process.stdout.write(o.tool_name||"")}catch{}' 2>/dev/null || true)
  FILE_PATH=\$(CADENZ_I="\$INPUT" node -e 'try{const o=JSON.parse(process.env.CADENZ_I);process.stdout.write((o.tool_input&&o.tool_input.file_path)||"")}catch{}' 2>/dev/null || true)
else
  exit 0
fi

# Only Write/Edit/NotebookEdit are relevant.
case "\${TOOL_NAME:-}" in
  Write|Edit|NotebookEdit) ;;
  *) exit 0 ;;
esac

[[ -n "\${FILE_PATH:-}" ]] || exit 0

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-}"
if [[ -z "\$PROJECT_ROOT" ]]; then
  PROJECT_ROOT=\$(git rev-parse --show-toplevel 2>/dev/null || pwd)
fi
if [[ -f "\$PROJECT_ROOT/${a}/scripts/lib-output-path.sh" ]]; then
  # shellcheck disable=SC1091
  source "\$PROJECT_ROOT/${a}/scripts/lib-output-path.sh"
  OUTPUT_PATH=\$(cadenz_resolve_output_path "\$PROJECT_ROOT" "${o}")
else
  OUTPUT_PATH="${o}"
  if [[ -f "\$PROJECT_ROOT/${a}/config.yaml" ]]; then
    _cadenz_op=\$(sed -n 's/^[[:space:]]*output_path:[[:space:]]*//p' "\$PROJECT_ROOT/${a}/config.yaml" 2>/dev/null | head -n 1 | sed 's/[[:space:]]*#.*\$//' | tr -d "\\"'[:space:]")
    _cadenz_op="\${_cadenz_op%/}"
    [[ -n "\$_cadenz_op" ]] && OUTPUT_PATH="\$_cadenz_op"
  fi
fi
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
OUTPUT_DIR="\$PROJECT_ROOT/\$OUTPUT_PATH"

# Normalise FILE_PATH to absolute (defensive — tool usually passes absolute already).
case "\$FILE_PATH" in
  /*) ABS_PATH="\$FILE_PATH" ;;
  *)  ABS_PATH="\$PROJECT_ROOT/\$FILE_PATH" ;;
esac

# Target only upstream docs.
IS_UPSTREAM=false
case "\$ABS_PATH" in
  "\$OUTPUT_DIR"/prd.md|"\$OUTPUT_DIR"/architecture.md|"\$OUTPUT_DIR"/product-brief.md)
    IS_UPSTREAM=true ;;
  "\$OUTPUT_DIR"/ux/*)
    IS_UPSTREAM=true ;;
esac

[[ "\$IS_UPSTREAM" == "true" ]] || exit 0

# No state.yaml → no sprint → allow.
[[ -f "\$STATE_FILE" ]] || exit 0

# Any story under sprint.stories in-progress?
# Scope strictly to sprint.stories (ignore comment lines and pipeline.phases.*
# so fresh scaffolds and in-progress phases like cadenz-arch never self-lock).
HAS_STORY_IN_PROGRESS=false
if command -v yq >/dev/null 2>&1; then
  IN_PROG_COUNT=\$(yq eval '[.sprint.stories // {} | to_entries[] | select(.value.status == "in-progress")] | length' "\$STATE_FILE" 2>/dev/null || echo "0")
  if [[ "\$IN_PROG_COUNT" =~ ^[0-9]+\$ ]] && (( IN_PROG_COUNT > 0 )); then
    HAS_STORY_IN_PROGRESS=true
  fi
else
  if awk '
    /^[[:space:]]*#/ { next }
    /^sprint:[[:space:]]*\$/ { in_sprint=1; in_stories=0; next }
    /^[^[:space:]#]/ { in_sprint=0; in_stories=0; next }
    in_sprint && /^  stories:[[:space:]]*(\\{\\})?[[:space:]]*(#.*)?\$/ {
      in_stories = (\$0 ~ /\\{\\}/) ? 0 : 1
      next
    }
    in_sprint && /^  [^[:space:]#]/ { in_stories=0; next }
    in_stories && /^[[:space:]]+status:[[:space:]]*["\\047]?in-progress["\\047]?[[:space:]]*(#.*)?\$/ {
      found=1; exit 0
    }
    END { exit (found ? 0 : 1) }
  ' "\$STATE_FILE" 2>/dev/null; then
    HAS_STORY_IN_PROGRESS=true
  fi
fi

if [[ "\$HAS_STORY_IN_PROGRESS" != "true" ]]; then
  exit 0
fi

# cadenz-course unlocked writes? (ignore comment lines)
if grep -v '^[[:space:]]*#' "\$STATE_FILE" 2>/dev/null | grep -q 'scope_change_active:[[:space:]]*true'; then
  exit 0
fi

# ── Block ──────────────────────────────────────────────────────────────────
REASON="Upstream doc write blocked.

Stories are in-progress (see \${STATE_FILE#\$PROJECT_ROOT/}) and modifying \${ABS_PATH#\$PROJECT_ROOT/} now would invalidate epic-context caches and confuse running worktrees.

Run cadenz-course to go through the coordinated scope-change workflow: it notifies active worktrees via ticket comments, then unlocks upstream writes for the duration of the change."

if command -v jq >/dev/null 2>&1; then
  REASON_ENC=\$(printf '%s' "\$REASON" | jq -Rs '.')
elif command -v node >/dev/null 2>&1; then
  REASON_ENC=\$(CADENZ_R="\$REASON" node -e 'process.stdout.write(JSON.stringify(process.env.CADENZ_R))')
else
  # No safe encoder — fall through without blocking.
  exit 0
fi

printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":%s}}\\n' "\$REASON_ENC"
exit 0
`,
    },
    {
      path: `${a}/hooks/safe-bash.js`,
      executable: true,
      content: readFileSync(join(TEMPLATES_DIST_DIR, 'hooks/safe-bash.js'), 'utf-8')
        .split('{{CADENZ_DIR}}').join(a)
        .split('{{OUTPUT_DIR}}').join(o),
    },
    {
      path: `.claude/settings.local.json`,
      content: `{
  "hooks": {
    "UserPromptSubmit": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "\${CLAUDE_PROJECT_DIR}/${a}/hooks/guardrail.sh",
            "timeout": 5
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Write|Edit|NotebookEdit",
        "hooks": [
          {
            "type": "command",
            "command": "\${CLAUDE_PROJECT_DIR}/${a}/hooks/upstream-lock.sh",
            "timeout": 3
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "\${CLAUDE_PROJECT_DIR}/${a}/hooks/safe-bash.js",
            "timeout": 3
          }
        ]
      }
    ]
  },
  "permissions": {
    "allow": [
      "Bash(git status:*)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Bash(git branch:*)",
      "Bash(git rev-parse:*)",
      "Bash(node ${a}/scripts/cadenz-rt.mjs:*)",
      "Bash(bash ${a}/scripts/check-enabled.sh:*)",
      "Bash(npm test:*)",
      "Bash(npm run:*)",
      "Bash(pnpm test:*)",
      "Bash(pnpm run:*)",
      "Bash(gh pr view:*)",
      "Bash(gh issue view:*)"
    ]
  }
}
`,
    },
  ];
}
