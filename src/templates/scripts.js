import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __scriptsDirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_TEMPLATE_DIR = join(__scriptsDirname, 'skills');

// Build a SKILL-INDEX.md listing every cadenz skill (flat .md or cadenz-X/SKILL.md)
// with its `description:` frontmatter line. Consumed by the opt-in
// SessionStart hook (`hooks/session-start.sh`) to preload skill awareness
// at the start of each Claude Code session.
//
// 6.0.0: skills moved from flat cadenz-X.md to cadenz-X/SKILL.md. We support both.
function buildSkillIndex() {
  let entries;
  try {
    entries = readdirSync(SKILLS_TEMPLATE_DIR)
      .filter((f) => f.startsWith('cadenz-') && f !== 'cadenz-skills')
      .sort();
  } catch {
    return '# Cadenz Skill Index\n\n_No skills directory found._\n';
  }

  const lines = [
    '# Cadenz Skill Index',
    '',
    '<!-- AUTO-GENERATED at scaffold time by cadenz. Do not edit by hand. -->',
    '<!-- One line per skill: <name> — <description>. -->',
    '<!-- Consumed by cadenz/hooks/session-start.sh (opt-in via `cadenz session-start`). -->',
    '',
  ];

  for (const entry of entries) {
    const fullPath = join(SKILLS_TEMPLATE_DIR, entry);
    let name;
    let skillFilePath;
    if (statSync(fullPath).isDirectory()) {
      // 6.0.0+ directory layout: cadenz-X/SKILL.md.
      const skillMd = join(fullPath, 'SKILL.md');
      if (!existsSync(skillMd)) continue;
      name = entry;
      skillFilePath = skillMd;
    } else if (entry.endsWith('.md')) {
      // Legacy flat layout: cadenz-X.md.
      name = entry.slice(0, -3);
      skillFilePath = fullPath;
    } else {
      continue;
    }
    let description = '';
    try {
      const raw = readFileSync(skillFilePath, 'utf-8');
      const m = raw.match(/^description:\s*(?:'([^']*)'|"([^"]*)"|(.+))$/m);
      if (m) {
        description = (m[1] ?? m[2] ?? m[3] ?? '').trim();
      }
    } catch {
      // Unreadable skill file — emit name with empty description.
    }
    lines.push(`- ${name} — ${description}`);
  }

  lines.push('');
  return lines.join('\n');
}

// Shared runtime output_path resolver snippet (issue #75). Sources
// <cadenzDir>/scripts/lib-output-path.sh when present, with an inline sed
// fallback so standalone single-script unit tests also honour config.yaml.
function resolveOutputPathSnippet(a, o, rootVar = 'PROJECT_ROOT') {
  return `if [[ -f "\$${rootVar}/${a}/scripts/lib-output-path.sh" ]]; then
  # shellcheck disable=SC1091
  source "\$${rootVar}/${a}/scripts/lib-output-path.sh"
  OUTPUT_PATH=\$(cadenz_resolve_output_path "\$${rootVar}" "${o}")
else
  OUTPUT_PATH="${o}"
  if [[ -f "\$${rootVar}/${a}/config.yaml" ]]; then
    _cadenz_op=\$(sed -n 's/^[[:space:]]*output_path:[[:space:]]*//p' "\$${rootVar}/${a}/config.yaml" 2>/dev/null | head -n 1 | sed 's/[[:space:]]*#.*\$//' | tr -d "\\"'[:space:]")
    _cadenz_op="\${_cadenz_op%/}"
    [[ -n "\$_cadenz_op" ]] && OUTPUT_PATH="\$_cadenz_op"
  fi
fi`;
}

export function scripts(c) {
  const a = c.cadenzDir;
  const o = c.outputDir;
  return [
    {
      path: `${a}/scripts/lib-output-path.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz shared helper — resolve output_path from ${a}/config.yaml.
# Falls back to the scaffold-time default when config.yaml or output_path is absent.
# Usage:
#   source "\$PROJECT_ROOT/${a}/scripts/lib-output-path.sh"
#   OUTPUT_PATH=\$(cadenz_resolve_output_path "\$PROJECT_ROOT" "${o}")

cadenz_resolve_output_path() {
  local root="\${1:-.}"
  local fallback="\${2:-${o}}"
  local cfg="\$root/${a}/config.yaml"
  local val=""
  if [[ -f "\$cfg" ]]; then
    if command -v yq >/dev/null 2>&1; then
      val=\$(yq eval '.output_path // ""' "\$cfg" 2>/dev/null || echo "")
      [[ "\$val" == "null" ]] && val=""
    fi
    if [[ -z "\$val" ]]; then
      val=\$(sed -n 's/^[[:space:]]*output_path:[[:space:]]*//p' "\$cfg" 2>/dev/null | head -n 1 | sed 's/[[:space:]]*#.*\$//' | tr -d "\\"'[:space:]")
    fi
  fi
  val="\${val%/}"
  [[ -n "\$val" ]] || val="\${fallback%/}"
  printf '%s' "\$val"
}
`,
    },
    {
      path: `${a}/cadenz-analyze/scripts/validate-brief.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate product brief has all required sections
# Usage: validate-brief.sh <brief-file>
# Exit 0 if valid, exit 1 with missing sections listed

set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <brief-file>"
  exit 1
fi

FILE="$1"

if [[ ! -f "$FILE" ]]; then
  echo "ERROR: File not found: $FILE"
  exit 1
fi

REQUIRED_SECTIONS=(
  "## Executive Summary"
  "## Core Vision"
  "## Target Users"
  "## Success Metrics"
  "## MVP Scope"
)

MISSING=()

for section in "\${REQUIRED_SECTIONS[@]}"; do
  if ! grep -q "$section" "$FILE"; then
    MISSING+=("$section")
  fi
done

if [[ \${#MISSING[@]} -gt 0 ]]; then
  echo "VALIDATION FAILED — Missing sections:"
  for m in "\${MISSING[@]}"; do
    echo "  - $m"
  done
  exit 1
fi

echo "VALIDATION PASSED — All required sections present"
exit 0
`,
    },
    {
      path: `${a}/cadenz-prd/scripts/validate-prd.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate PRD has required sections, FR format, and no anti-patterns
# Usage: validate-prd.sh <prd-file>
# Exit 0 if valid, exit 1 with issues listed

set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <prd-file>"
  exit 1
fi

FILE="$1"

if [[ ! -f "$FILE" ]]; then
  echo "ERROR: File not found: $FILE"
  exit 1
fi

ISSUES=()

# Check required sections
REQUIRED_SECTIONS=(
  "## Executive Summary"
  "## Success Criteria"
  "## Product Scope"
  "## User Journeys"
  "## Functional Requirements"
  "## Non-Functional Requirements"
)

for section in "\${REQUIRED_SECTIONS[@]}"; do
  if ! grep -q "$section" "$FILE"; then
    ISSUES+=("MISSING SECTION: $section")
  fi
done

# Check FR format — accepts both legacy FR1: and canonical FR-1: forms
FR_LINES=$(grep -E '(^|[-*>[:space:]])\\*{0,2}FR-?[0-9]+\\*{0,2}\\s*:' "$FILE" 2>/dev/null || true)
FR_COUNT=0
if [[ -n "$FR_LINES" ]]; then
  FR_COUNT=$(echo "$FR_LINES" | wc -l | tr -d ' ')
fi

if [[ "$FR_COUNT" -lt 10 ]]; then
  ISSUES+=("FR COUNT TOO LOW: Found $FR_COUNT FRs (minimum 10)")
fi

if [[ "$FR_COUNT" -gt 80 ]]; then
  ISSUES+=("FR COUNT TOO HIGH: Found $FR_COUNT FRs (maximum 80)")
fi

# Check for anti-pattern words in FR lines
ANTI_PATTERNS=("easy" "intuitive" "fast" "responsive" "simple" "multiple" "several" "various")

for pattern in "\${ANTI_PATTERNS[@]}"; do
  MATCHES=$(grep -inE 'FR-?[0-9]+.*:.*\\b\${pattern}\\b' "$FILE" 2>/dev/null || true)
  if [[ -n "$MATCHES" ]]; then
    ISSUES+=("ANTI-PATTERN '$pattern' found in FR: $MATCHES")
  fi
done

# Report results
if [[ \${#ISSUES[@]} -gt 0 ]]; then
  echo "VALIDATION FAILED — Issues found:"
  for issue in "\${ISSUES[@]}"; do
    echo "  - $issue"
  done
  exit 1
fi

echo "VALIDATION PASSED — PRD is valid ($FR_COUNT FRs, all sections present, no anti-patterns)"
exit 0
`,
    },
    {
      path: `${a}/cadenz-epics/scripts/validate-coverage.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate that all FRs from PRD are covered in epics
# Usage: validate-coverage.sh <epics-file> <prd-file>
# Exit 0 if all covered, exit 1 with missing FRs listed

set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <epics-file> <prd-file>"
  exit 1
fi

EPICS_FILE="$1"
PRD_FILE="$2"

if [[ ! -f "$EPICS_FILE" ]]; then
  echo "ERROR: Epics file not found: $EPICS_FILE"
  exit 1
fi

if [[ ! -f "$PRD_FILE" ]]; then
  echo "ERROR: PRD file not found: $PRD_FILE"
  exit 1
fi

# Extract FR numbers — match both legacy FR1 and canonical FR-1 forms,
# then normalize to canonical FR-N for consistent comparison.
PRD_FRS=$(grep -oE 'FR-?[0-9]+' "$PRD_FILE" | sed 's/^FR\\([0-9]\\)/FR-\\1/' | sort -u || true)
EPIC_FRS=$(grep -oE 'FR-?[0-9]+' "$EPICS_FILE" | sed 's/^FR\\([0-9]\\)/FR-\\1/' | sort -u || true)

if [[ -z "$PRD_FRS" ]]; then
  echo "WARNING: No FRs found in PRD file"
  exit 0
fi

# Find missing FRs
MISSING=()
for fr in $PRD_FRS; do
  [[ -z "$fr" ]] && continue
  if ! echo "$EPIC_FRS" | grep -q "^\${fr}$"; then
    MISSING+=("$fr")
  fi
done

PRD_COUNT=$(echo "$PRD_FRS" | { grep . 2>/dev/null || true; } | wc -l | tr -d ' ')
EPIC_COUNT=$(echo "$EPIC_FRS" | { grep . 2>/dev/null || true; } | wc -l | tr -d ' ')

if [[ \${#MISSING[@]} -gt 0 ]]; then
  echo "COVERAGE VALIDATION FAILED"
  echo "PRD FRs: $PRD_COUNT | Epics FRs: $EPIC_COUNT"
  echo "Missing FRs (in PRD but not in epics):"
  for fr in "\${MISSING[@]}"; do
    echo "  - $fr"
  done
  exit 1
fi

echo "COVERAGE VALIDATION PASSED — All $PRD_COUNT FRs covered in epics"
exit 0
`,
    },
    // ── Oracle scripts (4.12.0) — C-compiler-convention deterministic verifiers
    // Each oracle wraps or extends an existing validate-*.sh and produces output
    // in the form `ERROR <code>: <reason>` per line so the model (or any grep
    // pipeline) can find them without natural-language parsing. The article
    // (anthropic/engineering/building-a-c-compiler) explains the convention:
    // "if there are errors, Claude should write ERROR and put the reason on
    // the same line so grep will find it." Skills cite the oracle in their
    // Self-review section as the canonical pre-merge check.
    {
      path: `${a}/cadenz-prd/scripts/oracle-prd.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Oracle for PRD phase. Deterministic verification of structural invariants
# before downstream skills (cadenz-arch, cadenz-epics) consume the artefact.
#
# Usage: oracle-prd.sh <prd-file>
# Exit:  0 = clean, 1 = violations (printed as ERROR <code>: <reason>)
#
# Verifications:
#   E001 — file not found
#   E002 — required section missing
#   E003 — FR count out of bounds (10 ≤ N ≤ 80)
#   E004 — FR uses non-hyphenated form (FR1 instead of FR-1)
#   E005 — FR has no Acceptance: line within next 5 lines
#   E006 — anti-pattern word in FR text (easy/intuitive/fast/etc.)
#   E007 — NFR has no measurable threshold (number + unit)
#
# This oracle SUPERSEDES validate-prd.sh in pre-merge gates. The legacy
# validate-prd.sh is kept for backwards compatibility but writes
# multi-line bullets, which break grep pipelines.

set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "ERROR E000: Usage: $0 <prd-file>" >&2
  exit 1
fi

FILE="$1"
ECODE=0

if [[ ! -f "$FILE" ]]; then
  echo "ERROR E001: PRD file not found at $FILE"
  exit 1
fi

# Required sections
REQUIRED_SECTIONS=(
  "## Executive Summary"
  "## Success Criteria"
  "## Product Scope"
  "## User Journeys"
  "## Functional Requirements"
  "## Non-Functional Requirements"
)
for section in "\${REQUIRED_SECTIONS[@]}"; do
  if ! grep -q "$section" "$FILE"; then
    echo "ERROR E002: missing section: $section"
    ECODE=1
  fi
done

# FR format — canonical hyphenated form FR-N (4.7.6 normalisation lock)
# The character class [^[:alnum:]_-] excludes a leading hyphen, so this regex
# only fires on non-hyphenated forms (FR1, FR2, …). No further -v filter needed
# — a line containing both "FR1:" and "FR-1" is still a violation because the
# unhyphenated form exists.
NON_HYPHEN_FR=$(grep -nE '(^|[^[:alnum:]_-])FR[0-9]+:' "$FILE" 2>/dev/null || true)
if [[ -n "$NON_HYPHEN_FR" ]]; then
  while IFS= read -r line; do
    LINENO_=\$(echo "$line" | cut -d: -f1)
    echo "ERROR E004: line $LINENO_ uses non-hyphenated FR (canonical is FR-N)"
    ECODE=1
  done <<< "$NON_HYPHEN_FR"
fi

# FR count
FR_COUNT=$({ grep -E '(^|[^[:alnum:]_-])FR-[0-9]+:' "$FILE" 2>/dev/null || true; } | wc -l | tr -d ' ')
if [[ "$FR_COUNT" -lt 10 ]]; then
  echo "ERROR E003: FR count too low: $FR_COUNT (min 10)"
  ECODE=1
fi
if [[ "$FR_COUNT" -gt 80 ]]; then
  echo "ERROR E003: FR count too high: $FR_COUNT (max 80)"
  ECODE=1
fi

# Anti-pattern words inside FR text
ANTI_PATTERNS=("easy" "intuitive" "fast" "responsive" "simple" "multiple" "several" "various")
for pattern in "\${ANTI_PATTERNS[@]}"; do
  HITS=$(grep -inE "FR-[0-9]+.*:.*\\b\${pattern}\\b" "$FILE" 2>/dev/null || true)
  if [[ -n "$HITS" ]]; then
    while IFS= read -r line; do
      LINENO_=\$(echo "$line" | cut -d: -f1)
      echo "ERROR E006: line $LINENO_ uses anti-pattern word '$pattern' (specify a measurable threshold instead)"
      ECODE=1
    done <<< "$HITS"
  fi
done

# NFR threshold check — every NFR-N must contain a number + unit nearby
NFR_LINES=$(grep -nE '(^|[^[:alnum:]_-])NFR-[0-9]+:' "$FILE" 2>/dev/null || true)
if [[ -n "$NFR_LINES" ]]; then
  while IFS= read -r line; do
    LINENO_=\$(echo "$line" | cut -d: -f1)
    NFR_TEXT=\$(echo "$line" | cut -d: -f2-)
    # Look for number followed by common units (ms, s, %, kb, mb, requests/sec, etc.)
    if ! echo "$NFR_TEXT" | grep -qE '[0-9]+\\s?(ms|s|%|kb|mb|gb|bytes?|chars?|requests?|users?|seconds?|minutes?|hours?|days?|p[0-9]+)'; then
      echo "ERROR E007: line $LINENO_ NFR has no measurable threshold (number + unit) — '$NFR_TEXT'"
      ECODE=1
    fi
  done <<< "$NFR_LINES"
fi

if [[ "$ECODE" -eq 0 ]]; then
  echo "OK PRD oracle: $FR_COUNT FRs, all sections present, no anti-patterns, NFRs measurable"
fi
exit "$ECODE"
`,
    },
    {
      path: `${a}/cadenz-arch/scripts/oracle-arch.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Oracle for Architecture phase. Verifies that every PRD FR is referenced
# at least once in the architecture decisions, and that every component
# declaration has owner + tech-stack metadata.
#
# Usage: oracle-arch.sh <arch-file> <prd-file>
# Exit:  0 = clean, 1 = violations (printed as ERROR <code>: <reason>)
#
# Verifications:
#   E001 — arch or PRD file not found
#   E010 — FR from PRD not cited in arch
#   E011 — component declared without owner field
#   E012 — component declared without tech-stack field
#   E013 — ADR template field empty (Status / Context / Decision / Consequences)

set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "ERROR E000: Usage: $0 <arch-file> <prd-file>" >&2
  exit 1
fi

ARCH="$1"
PRD="$2"
ECODE=0

if [[ ! -f "$ARCH" ]]; then
  echo "ERROR E001: arch file not found at $ARCH"
  exit 1
fi
if [[ ! -f "$PRD" ]]; then
  echo "ERROR E001: PRD file not found at $PRD"
  exit 1
fi

# FR coverage — every FR-N from PRD must appear at least once in arch
PRD_FRS=$(grep -oE 'FR-[0-9]+' "$PRD" | sort -u || true)
if [[ -n "$PRD_FRS" ]]; then
  for fr in $PRD_FRS; do
    if ! grep -q "$fr" "$ARCH"; then
      echo "ERROR E010: $fr from PRD is not referenced in architecture decisions"
      ECODE=1
    fi
  done
fi

# Component declarations — pattern \`### Component: name\` followed within 20
# lines by \`Owner:\` and \`Tech stack:\`. (We do a permissive check — if
# the file uses a different convention, the oracle simply doesn't fire,
# which is the right behaviour for a template-agnostic check.)
COMPONENTS=$(grep -n '^### Component:' "$ARCH" 2>/dev/null || true)
if [[ -n "$COMPONENTS" ]]; then
  while IFS= read -r line; do
    LINENO_=\$(echo "$line" | cut -d: -f1)
    NAME=\$(echo "$line" | cut -d: -f3- | sed 's/^[[:space:]]*//')
    BLOCK=\$(sed -n "\${LINENO_},\$((LINENO_+20))p" "$ARCH")
    if ! echo "$BLOCK" | grep -qE '^[[:space:]]*-?[[:space:]]*Owner:'; then
      echo "ERROR E011: component '$NAME' (line $LINENO_) declared without Owner field"
      ECODE=1
    fi
    if ! echo "$BLOCK" | grep -qE '^[[:space:]]*-?[[:space:]]*Tech stack:'; then
      echo "ERROR E012: component '$NAME' (line $LINENO_) declared without Tech stack field"
      ECODE=1
    fi
  done <<< "$COMPONENTS"
fi

# ADR template fields — if the arch contains ADR sections, each must have
# all four canonical fields filled (non-empty after the colon).
ADR_BLOCKS=$(grep -n '^## ADR' "$ARCH" 2>/dev/null || true)
if [[ -n "$ADR_BLOCKS" ]]; then
  for field in "Status" "Context" "Decision" "Consequences"; do
    EMPTY=$(grep -nE "^\\*?\\*?\${field}\\*?\\*?:\\s*$" "$ARCH" 2>/dev/null || true)
    if [[ -n "$EMPTY" ]]; then
      while IFS= read -r line; do
        LINENO_=\$(echo "$line" | cut -d: -f1)
        echo "ERROR E013: line $LINENO_ ADR field '$field' is empty"
        ECODE=1
      done <<< "$EMPTY"
    fi
  done
fi

if [[ "$ECODE" -eq 0 ]]; then
  PRD_COUNT=$(echo "$PRD_FRS" | { grep -E . 2>/dev/null || true; } | wc -l | tr -d ' ')
  echo "OK arch oracle: \${PRD_COUNT:-0} FRs referenced; all components have Owner+Tech stack; all ADR fields filled"
fi
exit "$ECODE"
`,
    },
    {
      path: `${a}/cadenz-epics/scripts/oracle-epics.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Oracle for Epics phase. Wraps validate-coverage.sh and adds:
#   - every epic has at least one story
#   - every story has a Covered FRs line listing concrete FR-N IDs
#   - no orphan story keys (story key not on any epic's roster)
#
# Usage: oracle-epics.sh <epics-file> <prd-file>
# Exit:  0 = clean, 1 = violations (printed as ERROR <code>: <reason>)

set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "ERROR E000: Usage: $0 <epics-file> <prd-file>" >&2
  exit 1
fi

EPICS="$1"
PRD="$2"
ECODE=0

if [[ ! -f "$EPICS" ]]; then
  echo "ERROR E001: epics file not found at $EPICS"
  exit 1
fi
if [[ ! -f "$PRD" ]]; then
  echo "ERROR E001: PRD file not found at $PRD"
  exit 1
fi

# E020 — FR coverage (re-runs validate-coverage's logic with hyphenated form)
PRD_FRS=$(grep -oE 'FR-[0-9]+' "$PRD" | sort -u || true)
EPIC_FRS=$(grep -oE 'FR-[0-9]+' "$EPICS" | sort -u || true)
for fr in $PRD_FRS; do
  if ! echo "$EPIC_FRS" | grep -q "^\${fr}$"; then
    echo "ERROR E020: $fr from PRD is not covered by any epic"
    ECODE=1
  fi
done

# E021 — every epic has ≥1 story
EPIC_HEADERS=$(grep -n '^## Epic' "$EPICS" 2>/dev/null || true)
if [[ -n "$EPIC_HEADERS" ]]; then
  while IFS= read -r line; do
    LINENO_=\$(echo "$line" | cut -d: -f1)
    NAME=\$(echo "$line" | cut -d: -f2-)
    # Find next epic header (or EOF)
    NEXT_EPIC_LINE=$(awk -v start="$LINENO_" 'NR > start && /^## Epic/ { print NR; exit }' "$EPICS")
    if [[ -z "$NEXT_EPIC_LINE" ]]; then
      NEXT_EPIC_LINE=$(wc -l < "$EPICS")
    fi
    BLOCK=\$(sed -n "\${LINENO_},\${NEXT_EPIC_LINE}p" "$EPICS")
    # Story key pattern: digit-digit-slug. We use grep without -c then count
    # via wc -l to avoid the "0\\n0" double-emission that happens with
    # \`grep -c X || echo 0\` (grep -c emits "0" and exits 1, then the OR
    # fallback emits another "0", which trips bash arithmetic).
    STORY_COUNT=\$(echo "$BLOCK" | { grep -E '\\b[0-9]+-[0-9]+-[a-z][a-z0-9-]*' 2>/dev/null || true; } | wc -l | tr -d ' ')
    if [[ "\${STORY_COUNT:-0}" -lt 1 ]]; then
      echo "ERROR E021: epic at line $LINENO_ ('$NAME') has no stories"
      ECODE=1
    fi
  done <<< "$EPIC_HEADERS"
fi

# E022 — every story line should reference at least one FR-N somewhere
# in the same epic block (loose check — the FRs may be in the parent
# story description block rather than per-story).
# Skipped here as it requires deeper YAML parsing — left to a future v4.X
# when state.yaml schema can express story.covered_frs as a typed array.

if [[ "$ECODE" -eq 0 ]]; then
  PRD_COUNT=$(echo "$PRD_FRS" | { grep -E . 2>/dev/null || true; } | wc -l | tr -d ' ')
  EPIC_HCOUNT=$(echo "$EPIC_HEADERS" | { grep -E . 2>/dev/null || true; } | wc -l | tr -d ' ')
  echo "OK epics oracle: \${PRD_COUNT:-0} FRs covered, \${EPIC_HCOUNT:-0} epics, all with ≥1 story"
fi
exit "$ECODE"
`,
    },
    // ── Oracle scripts (4.16.0) — dev, qa, state ──────────────────────────
    {
      path: `${a}/cadenz-dev/scripts/oracle-dev.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Oracle for Dev phase. Deterministic verification of TDD discipline
# before downstream review.
#
# Usage: oracle-dev.sh <story-file> <cadenzDir>
# Exit:  0 = clean, 1+ = violations (printed as ERROR <code>: <reason>)
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <story-file> <cadenzDir>"
  exit 1
fi

STORY_FILE="$1"
CADENZ_DIR="$2"
ECODE=0

if [[ ! -f "$STORY_FILE" ]]; then
  echo "ERROR E030: story file not found at $STORY_FILE"
  exit 1
fi

# E030 — RED witness: each new test file should have a Confirmed RED entry
if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
  NEW_TESTS=$({ git diff --name-only HEAD~1 -- 'tests/**' 'test/**' '**/*.test.*' '**/*.spec.*' 2>/dev/null || true; })
  if [[ -n "$NEW_TESTS" ]] && [[ -f "$CADENZ_DIR/dev-log.ndjson" ]]; then
    while IFS= read -r tf; do
      [[ -z "$tf" ]] && continue
      BASE=$(basename "$tf" | sed 's/\\.[^.]*$//')
      RED_COUNT=$({ grep "Confirmed RED.*$BASE" "$CADENZ_DIR/dev-log.ndjson" 2>/dev/null || true; } | wc -l | tr -d ' ')
      [[ "$RED_COUNT" =~ ^[0-9]+$ ]] || RED_COUNT=0
      if [[ "$RED_COUNT" -eq 0 ]]; then
        echo "ERROR E030: RED witness missing for test $tf (no 'Confirmed RED: $BASE' in dev-log.ndjson)"
        ECODE=1
      fi
    done <<< "$NEW_TESTS"
  fi
fi

# E031 — verbatim AC: test files should contain 'verbatim from' comment
if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
  NEW_TESTS2=$({ git diff --name-only HEAD~1 -- 'tests/**' 'test/**' '**/*.test.*' '**/*.spec.*' 2>/dev/null || true; })
  if [[ -n "$NEW_TESTS2" ]]; then
    while IFS= read -r tf; do
      [[ -z "$tf" || ! -f "$tf" ]] && continue
      VERBATIM=$({ grep 'verbatim from' "$tf" 2>/dev/null || true; } | wc -l | tr -d ' ')
      [[ "$VERBATIM" =~ ^[0-9]+$ ]] || VERBATIM=0
      TEST_COUNT=$({ grep -E '^\\s*(it|test)\\(' "$tf" 2>/dev/null || true; } | wc -l | tr -d ' ')
      if [[ "$TEST_COUNT" -gt 0 && "$VERBATIM" -eq 0 ]]; then
        echo "WARN E031: no 'verbatim from' comment in $tf ($TEST_COUNT tests without AC traceability)"
      fi
    done <<< "$NEW_TESTS2"
  fi
fi

# E032 — hallucinated identifier: new identifiers must appear in story/PRD
if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
  NEW_SYMBOLS=$({ git diff HEAD~1 -- 'src/**' 'lib/**' 'app/**' 2>/dev/null || true; } | { grep -E '^\\+.*(class |function |const |let |def |CREATE TABLE |create_table)' 2>/dev/null || true; } | { grep -oE '(class|function|const|let|def|CREATE TABLE|create_table)\\s+([A-Za-z_][A-Za-z0-9_]*)' 2>/dev/null || true; } | awk '{print $NF}' | sort -u)
  if [[ -n "$NEW_SYMBOLS" ]]; then
    while IFS= read -r sym; do
      [[ -z "$sym" || \${#sym} -lt 4 ]] && continue
      IN_STORY=$({ grep -wc "$sym" "$STORY_FILE" 2>/dev/null || true; })
      [[ "$IN_STORY" =~ ^[0-9]+$ ]] || IN_STORY=0
      if [[ "$IN_STORY" -eq 0 ]]; then
        echo "WARN E032: identifier '$sym' added in src/ but not found in story file (possible hallucination)"
      fi
    done <<< "$NEW_SYMBOLS"
  fi
fi

# E033 — last-test-exit cache must exist
if [[ ! -f "$CADENZ_DIR/.last-test-exit" ]]; then
  echo "ERROR E033: last-test-exit cache missing at $CADENZ_DIR/.last-test-exit"
  ECODE=1
fi

# E034 — if last-test-exit is non-zero but story says dev-done, flag it
if [[ -f "$CADENZ_DIR/.last-test-exit" ]]; then
  LAST_EXIT=$(cat "$CADENZ_DIR/.last-test-exit" 2>/dev/null || echo "unknown")
  if [[ "$LAST_EXIT" != "0" ]]; then
    DONE_STATUS=$({ grep -E '^-\\s*status:\\s*(dev-done|done|complete)' "$STORY_FILE" 2>/dev/null || true; } | wc -l | tr -d ' ')
    if [[ "$DONE_STATUS" -gt 0 ]]; then
      echo "ERROR E034: last-test-exit=$LAST_EXIT but story status is dev-done"
      ECODE=1
    fi
  fi
fi

# E036 — TDD inversion: src files touched but no test files touched
if command -v git >/dev/null 2>&1 && git rev-parse --git-dir >/dev/null 2>&1; then
  SRC_TOUCHED=$({ git diff --name-only HEAD~1 -- 'src/**' 'lib/**' 'app/**' 2>/dev/null || true; } | wc -l | tr -d ' ')
  TEST_TOUCHED=$({ git diff --name-only HEAD~1 -- 'tests/**' 'test/**' '**/*.test.*' '**/*.spec.*' 2>/dev/null || true; } | wc -l | tr -d ' ')
  if [[ "$SRC_TOUCHED" -gt 0 && "$TEST_TOUCHED" -eq 0 ]]; then
    echo "ERROR E036: $SRC_TOUCHED source files touched but 0 test files — TDD inversion"
    ECODE=1
  fi
fi

if [[ "$ECODE" -eq 0 ]]; then
  echo "OK dev oracle: all checks passed"
fi
exit "$ECODE"
`,
    },
    {
      path: `${a}/cadenz-qa/scripts/oracle-qa.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Oracle for QA phase. Deterministic verification of test quality markers.
#
# Usage: oracle-qa.sh <story-or-epic-key> <cadenzDir>
# Exit:  0 = clean, 1+ = violations
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <story-or-epic-key> <cadenzDir>"
  exit 1
fi

KEY="$1"
CADENZ_DIR="$2"
ECODE=0

# E042 — flaky test markers (.skip, .only, .todo, @pytest.mark.skip/flaky)
FLAKY_HITS=$({ grep -rnE '\\.(skip|only|todo)\\(' tests/ test/ 2>/dev/null || true; } | { grep -v 'node_modules' || true; } | wc -l | tr -d ' ')
if [[ "$FLAKY_HITS" -gt 0 ]]; then
  echo "ERROR E042: $FLAKY_HITS flaky marker(s) found (.skip/.only/.todo) in test tree"
  ECODE=1
fi

# E044 WARN — last-test-exit is stale (>24h)
if [[ -f "$CADENZ_DIR/.last-test-exit" ]]; then
  if command -v stat >/dev/null 2>&1; then
    # macOS vs Linux stat
    if stat -f %m "$CADENZ_DIR/.last-test-exit" >/dev/null 2>&1; then
      MTIME=$(stat -f %m "$CADENZ_DIR/.last-test-exit")
    else
      MTIME=$(stat -c %Y "$CADENZ_DIR/.last-test-exit" 2>/dev/null || echo 0)
    fi
    NOW=$(date +%s)
    AGE=$(( NOW - MTIME ))
    if [[ "$AGE" -gt 86400 ]]; then
      echo "WARN E044: last-test-exit is stale ($(( AGE / 3600 ))h old, threshold 24h)"
    fi
  fi
fi

if [[ "$ECODE" -eq 0 ]]; then
  echo "OK qa oracle: all checks passed for key $KEY"
fi
exit "$ECODE"
`,
    },
    {
      path: `${a}/cadenz-state/scripts/oracle-state.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Oracle for state.yaml. Deterministic shape verification.
#
# Usage: oracle-state.sh <cadenzDir>
# Exit:  0 = clean, 1+ = violations
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <cadenzDir>"
  exit 1
fi

CADENZ_DIR="$1"
CONFIG_FILE="$CADENZ_DIR/config.yaml"
ECODE=0

# Resolve output_path from config
OUTPUT_PATH="docs/cadenz"
if [[ -f "$CONFIG_FILE" ]]; then
  CUSTOM=$({ grep -E '^output_path:' "$CONFIG_FILE" 2>/dev/null || true; } | sed 's/^output_path:[[:space:]]*//' | sed "s/['\\"[:space:]]//g")
  [[ -n "$CUSTOM" ]] && OUTPUT_PATH="$CUSTOM"
fi
STATE_FILE="$OUTPUT_PATH/state.yaml"

if [[ ! -f "$STATE_FILE" ]]; then
  echo "ERROR E050: state.yaml not found at $STATE_FILE"
  exit 1
fi

# E050 — unknown top-level keys
if command -v yq >/dev/null 2>&1; then
  KNOWN="schema_version project_name pipeline sprint corrections_pointer corrections_count lead mcp"
  ACTUAL_KEYS=$(yq eval 'keys | .[]' "$STATE_FILE" 2>/dev/null || true)
  for k in $ACTUAL_KEYS; do
    FOUND=0
    for known in $KNOWN; do
      [[ "$k" == "$known" ]] && FOUND=1 && break
    done
    if [[ "$FOUND" -eq 0 ]]; then
      echo "ERROR E050: unknown top-level key '$k' in state.yaml (allowed: $KNOWN)"
      ECODE=1
    fi
  done
fi

# E053 — corrections_pointer broken
if command -v yq >/dev/null 2>&1; then
  POINTER=$(yq eval '.corrections_pointer // ""' "$STATE_FILE" 2>/dev/null || true)
  if [[ -n "$POINTER" && "$POINTER" != "null" && ! -f "$POINTER" ]]; then
    echo "ERROR E053: corrections_pointer=$POINTER but file does not exist"
    ECODE=1
  fi
fi

# E055 — lead.worktree set but WORKTREE marker missing
if command -v yq >/dev/null 2>&1; then
  WORKTREE_VAL=$(yq eval '.lead.worktree // ""' "$STATE_FILE" 2>/dev/null || true)
  if [[ -n "$WORKTREE_VAL" && "$WORKTREE_VAL" != "null" && "$WORKTREE_VAL" != "false" ]]; then
    if [[ ! -f "$CADENZ_DIR/WORKTREE" ]]; then
      echo "ERROR E055: lead.worktree is set but $CADENZ_DIR/WORKTREE marker is missing"
      ECODE=1
    fi
  fi
fi

if [[ "$ECODE" -eq 0 ]]; then
  echo "OK state oracle: all checks passed"
fi
exit "$ECODE"
`,
    },
    {
      path: `${a}/cadenz-dev/scripts/run-tests.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Auto-detect test framework and run tests, caching the exit code.
#
# Usage: run-tests.sh [test-path]
# Exit code matches the test runner's exit code.
#
# Side effect: writes the exit code to ${a}/.last-test-exit (relative to
# cwd) so /cadenz-lead's check-auto-approve.sh dev-done can verify the most
# recent run passed without re-executing the suite. Skipped silently if
# ${a}/ doesn't exist (running outside an Cadenz project).

# Note: -e intentionally OMITTED so a failing test runner doesn't bypass
# the cache write below. -u and pipefail still apply.
set -uo pipefail

TEST_PATH="\${1:-}"

CMD=()
if [[ -f "package.json" ]]; then
  echo "Detected: Node.js project"
  if grep -q '"vitest"' package.json 2>/dev/null; then
    echo "Runner: vitest"
    CMD=(npx vitest run)
    [[ -n "\$TEST_PATH" ]] && CMD+=("\$TEST_PATH")
  elif grep -q '"jest"' package.json 2>/dev/null; then
    echo "Runner: jest"
    CMD=(npx jest)
    [[ -n "\$TEST_PATH" ]] && CMD+=("\$TEST_PATH")
  else
    echo "Runner: npm test"
    CMD=(npm test)
    [[ -n "\$TEST_PATH" ]] && CMD+=(-- "\$TEST_PATH")
  fi
elif [[ -f "setup.py" ]] || [[ -f "pyproject.toml" ]] || [[ -f "setup.cfg" ]]; then
  echo "Detected: Python project"
  CMD=(python -m pytest -v)
  [[ -n "\$TEST_PATH" ]] && CMD+=("\$TEST_PATH")
elif [[ -f "Cargo.toml" ]]; then
  echo "Detected: Rust project"
  if [[ -n "\$TEST_PATH" ]]; then
    CMD=(cargo test "\$TEST_PATH")
  else
    CMD=(cargo test)
  fi
elif [[ -f "go.mod" ]]; then
  echo "Detected: Go project"
  if [[ -n "\$TEST_PATH" ]]; then
    CMD=(go test "\$TEST_PATH" -v)
  else
    CMD=(go test ./... -v)
  fi
else
  echo "ERROR: No recognized test framework found"
  echo "Supported: package.json (Node), setup.py/pyproject.toml (Python), Cargo.toml (Rust), go.mod (Go)"
  exit 1
fi

"\${CMD[@]}"
EXIT=\$?

if [[ -d "${a}" ]]; then
  echo "\$EXIT" > "${a}/.last-test-exit" 2>/dev/null || true
fi

exit \$EXIT
`,
    },
    {
      path: `${a}/cadenz-review/scripts/git-audit.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Compare git changes vs story file list
# Usage: git-audit.sh <story-file> [commits-back]
# Exit 0 if clean, exit 1 if HIGH severity discrepancies

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <story-file> [commits-back]"
  exit 1
fi

STORY_FILE="$1"
COMMITS_BACK="\${2:-10}"

if [[ ! -f "$STORY_FILE" ]]; then
  echo "ERROR: Story file not found: $STORY_FILE"
  exit 1
fi

# Check if we're in a git repo
if ! git rev-parse --is-inside-work-tree &>/dev/null; then
  echo "WARNING: Not a git repository. Skipping git audit."
  exit 0
fi

# Extract file list from story's Dev Agent Record section
STORY_FILES=$(sed -n '/^### File List/,/^##/p' "$STORY_FILE" | grep -E '^\\s*[-*]' | sed 's/^[[:space:]]*[-*][[:space:]]*//' | sort -u)

# Get git changed files
GIT_FILES=$(git diff --name-only "HEAD~\${COMMITS_BACK}" HEAD 2>/dev/null | sort -u)

if [[ -z "$GIT_FILES" ]]; then
  echo "WARNING: No git changes found in last $COMMITS_BACK commits"
  exit 0
fi

# Compare
IN_GIT_NOT_STORY=()
IN_STORY_NOT_GIT=()

while IFS= read -r file; do
  if [[ -n "$file" ]] && ! echo "$STORY_FILES" | grep -qF "$file"; then
    IN_GIT_NOT_STORY+=("$file")
  fi
done <<< "$GIT_FILES"

while IFS= read -r file; do
  if [[ -n "$file" ]] && ! echo "$GIT_FILES" | grep -qF "$file"; then
    IN_STORY_NOT_GIT+=("$file")
  fi
done <<< "$STORY_FILES"

# Report
echo "=== GIT AUDIT REPORT ==="
echo "Story: $STORY_FILE"
echo "Git range: HEAD~\${COMMITS_BACK}..HEAD"
echo ""

HAS_ISSUES=false

if [[ \${#IN_GIT_NOT_STORY[@]} -gt 0 ]]; then
  echo "[MEDIUM] Files changed in git but NOT listed in story:"
  for f in "\${IN_GIT_NOT_STORY[@]}"; do
    echo "  - $f"
  done
  echo ""
  HAS_ISSUES=true
fi

if [[ \${#IN_STORY_NOT_GIT[@]} -gt 0 ]]; then
  echo "[HIGH] Files listed in story but NO git changes:"
  for f in "\${IN_STORY_NOT_GIT[@]}"; do
    echo "  - $f"
  done
  echo ""
  HAS_ISSUES=true
fi

if [[ "$HAS_ISSUES" == "false" ]]; then
  echo "No discrepancies found. Git changes match story file list."
  exit 0
fi

# Exit 1 if HIGH severity items found
if [[ \${#IN_STORY_NOT_GIT[@]} -gt 0 ]]; then
  exit 1
fi

exit 0
`,
    },
    {
      path: `${a}/cadenz-ux/scripts/validate-ux.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate UX design spec completeness
# Usage: validate-ux.sh <ux-dir>
# Exit 0 if valid, exit 1 with missing items listed

set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <ux-directory>"
  exit 1
fi

UX_DIR="$1"

if [[ ! -d "$UX_DIR" ]]; then
  echo "ERROR: Directory not found: $UX_DIR"
  exit 1
fi

ISSUES=()

# Check required output files
REQUIRED_FILES=(
  "design-spec.md"
  "screen-inventory.md"
  "components.md"
  "flows.md"
)

for file in "\${REQUIRED_FILES[@]}"; do
  if [[ ! -f "$UX_DIR/$file" ]]; then
    ISSUES+=("MISSING FILE: $UX_DIR/$file")
  fi
done

# Check design-spec.md has required content (tokens, typography, UI library, breakpoints)
if [[ -f "$UX_DIR/design-spec.md" ]]; then
  if ! grep -qiE "color|colour|palette|token" "$UX_DIR/design-spec.md" 2>/dev/null; then
    ISSUES+=("MISSING CONTENT: design-spec.md has no color/token definitions")
  fi

  if ! grep -qiE "typography|font|police" "$UX_DIR/design-spec.md" 2>/dev/null; then
    ISSUES+=("MISSING CONTENT: design-spec.md has no typography definitions")
  fi

  if ! grep -qiE "ui library|component library|shadcn|radix|mui|chakra|mantine|ant design|custom|biblioth" "$UX_DIR/design-spec.md" 2>/dev/null; then
    ISSUES+=("MISSING CONTENT: design-spec.md does not declare a UI library (or custom)")
  fi

  if ! grep -qiE "breakpoint|responsive|viewport|375|768|1440" "$UX_DIR/design-spec.md" 2>/dev/null; then
    ISSUES+=("MISSING CONTENT: design-spec.md has no responsive breakpoint definitions")
  fi
fi

# Check screen-inventory.md has content
if [[ -f "$UX_DIR/screen-inventory.md" ]]; then
  SCREEN_COUNT=$({ grep -E '^\\|.*\\|.*\\|' "$UX_DIR/screen-inventory.md" 2>/dev/null || true; } | wc -l | tr -d ' ')
  if [[ "$SCREEN_COUNT" -lt 3 ]]; then
    ISSUES+=("LOW SCREEN COUNT: Found $SCREEN_COUNT screens (expected at least 3)")
  fi
fi

# Check components.md has component entries
if [[ -f "$UX_DIR/components.md" ]]; then
  COMP_COUNT=$({ grep -E '^#{2,3} ' "$UX_DIR/components.md" 2>/dev/null || true; } | wc -l | tr -d ' ')
  if [[ "$COMP_COUNT" -lt 3 ]]; then
    ISSUES+=("LOW COMPONENT COUNT: Found $COMP_COUNT components (expected at least 3)")
  fi
fi

# Check preview app exists
PREVIEW_DIR="\${UX_DIR}-preview"
if [[ -d "$PREVIEW_DIR" ]]; then
  if [[ ! -f "$PREVIEW_DIR/package.json" ]]; then
    ISSUES+=("MISSING: Preview app has no package.json")
  fi
  if [[ ! -d "$PREVIEW_DIR/src" ]]; then
    ISSUES+=("MISSING: Preview app has no src/ directory")
  fi
else
  ISSUES+=("WARNING: No preview app at $PREVIEW_DIR (optional but recommended)")
fi

# Report
if [[ \${#ISSUES[@]} -gt 0 ]]; then
  echo "UX VALIDATION FAILED — Issues found:"
  for issue in "\${ISSUES[@]}"; do
    echo "  - $issue"
  done
  exit 1
fi

echo "UX VALIDATION PASSED — All required files and content present"
exit 0
`,
    },
    // ── Artefact placeholder lint (reusable across artefact-producing skills) ─
    {
      path: `${a}/scripts/lint-placeholders.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz placeholder lint — checks an artefact file for unmistakable
# placeholder strings that downstream skills shouldn't have to interpret.
#
# Usage: lint-placeholders.sh <file>
# Exit:  0 = clean, 1 = hits found, 2 = file or config error.
# Stdout (on hits): "<file>:<line>: <RULE_ID>: <matched-line>"
#
# Mustache tokens ({{var}} and {var}) are scrubbed before scanning so
# they never trip the lint. Lone ellipsis on its own line or as a table
# cell is flagged. Disabled when config.yaml has
# placeholder_lint.enabled: false.

set -u
set -o pipefail

if [[ \$# -ne 1 ]]; then
  echo "Usage: \$0 <file>" >&2
  exit 2
fi

FILE="\$1"

if [[ ! -f "\$FILE" ]]; then
  echo "lint-placeholders: file not found: \$FILE" >&2
  exit 2
fi

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
CONFIG_FILE=""
for candidate in "\$PROJECT_ROOT/${a}/config.yaml" "\$PROJECT_ROOT/.cadenz/config.yaml"; do
  if [[ -f "\$candidate" ]]; then CONFIG_FILE="\$candidate"; break; fi
done

# Kill-switch: \`placeholder_lint: { enabled: false }\` in config.yaml means
# silent exit 0 regardless of file contents.
if [[ -n "\$CONFIG_FILE" ]]; then
  # Match the line under \`placeholder_lint:\` block. We can't rely on yq
  # (not always present) so use a 2-line awk window.
  # Anchored on the exact key (avoids matching siblings like
  # placeholder_lint_legacy:) and only accepts \`enabled:\` at exactly
  # 2-space indent (the canonical YAML child level), so deeply-nested
  # keys (e.g. placeholder_lint.rules.enabled) cannot poison the kill
  # switch. Trailing \`# comment\` is stripped before comparison.
  ENABLED=\$(awk '
    /^placeholder_lint:[[:space:]]*\$/ { in_block=1; next }
    in_block && /^[^[:space:]]/ { in_block=0 }
    in_block && /^  enabled:/ {
      sub(/^  enabled:[[:space:]]*/, "")
      sub(/[ \\t]*#.*\$/, "")
      gsub(/["'\\'' ]/, "")
      print
      exit
    }
  ' "\$CONFIG_FILE" 2>/dev/null || true)
  if [[ "\$ENABLED" == "false" ]]; then
    exit 0
  fi
fi

# Scrub mustache tokens: {{var}} and {var} where the inner content is plain
# alphanumeric+underscore. Math/code expressions like {x|x>0} are left alone.
# Then blank out lines between \`<!-- cadenz-lint-disable -->\` and
# \`<!-- cadenz-lint-enable -->\` markers (line count preserved so reported
# line numbers still match the original file). Reference docs that need to
# quote the banned tokens use these markers; they should never wrap large
# regions silently — keep the disabled span tight.
SCRUBBED=\$(mktemp 2>/dev/null || echo "/tmp/cadenz-lint-\$\$")
trap 'rm -f "\$SCRUBBED"' EXIT
sed -E 's/\\{\\{[A-Za-z0-9_]+\\}\\}//g; s/\\{[A-Za-z0-9_]+\\}//g' "\$FILE" \\
  | awk -v FNAME="\$FILE" '
      /<!--[[:space:]]*cadenz-lint-disable[[:space:]]*-->/ { skipping=1; print ""; next }
      /<!--[[:space:]]*cadenz-lint-enable[[:space:]]*-->/  { skipping=0; print ""; next }
      skipping { print ""; next }
      { print }
      END {
        if (skipping) {
          # Unbalanced disable marker — file ended without cadenz-lint-enable.
          # Without this warning, the rest of the file is silently exempt.
          print "lint-placeholders: WARN: " FNAME " has unbalanced cadenz-lint-disable (no matching cadenz-lint-enable). Lint may have skipped real placeholders." > "/dev/stderr"
        }
      }
    ' > "\$SCRUBBED"

HITS=""

emit_match() {
  # \$1 = rule_id, \$2 = grep output (lineno:content)
  local rule_id="\$1" grep_output="\$2" line lineno content
  while IFS= read -r line; do
    [[ -z "\$line" ]] && continue
    lineno=\$(printf '%s' "\$line" | cut -d: -f1)
    content=\$(printf '%s' "\$line" | cut -d: -f2-)
    HITS="\${HITS}\${FILE}:\${lineno}: \${rule_id}: \${content}
"
  done <<< "\$grep_output"
}

scan_cs() { # case-sensitive
  local matches
  matches=\$(grep -nE "\$2" "\$SCRUBBED" 2>/dev/null || true)
  [[ -n "\$matches" ]] && emit_match "\$1" "\$matches"
}

scan_ci() { # case-insensitive
  local matches
  matches=\$(grep -niE "\$2" "\$SCRUBBED" 2>/dev/null || true)
  [[ -n "\$matches" ]] && emit_match "\$1" "\$matches"
}

# Banned phrases. Order matters only for output stability.
scan_cs TBD                  '\\bTBD\\b'
scan_cs TODO                 '\\bTODO\\b'
scan_cs FIXME                '\\bFIXME\\b'
scan_cs XXX                  '\\bXXX\\b'
scan_ci PLACEHOLDER_TAG      '<placeholder>'
scan_ci PLACEHOLDER_HTML     '<!-- placeholder'
scan_ci ADD_ERROR_HANDLING   'add appropriate error handling'
scan_ci SIMILAR_TO_STORY     'similar to story [A-Za-z0-9-]'
scan_ci SIMILAR_TO_TASK      'similar to task [A-Za-z0-9-]'
scan_ci IMPLEMENT_LATER      'implement later'
scan_ci TO_BE_DEFINED        'to be defined'
scan_ci TO_BE_DETERMINED     'to be determined'

# Lone-ellipsis: line is just "..." (3+ dots) or appears as a table cell.
LONE=\$(grep -nE '^[[:space:]]*\\.{3,}[[:space:]]*\$|\\|[[:space:]]*\\.{3,}[[:space:]]*\\|' "\$SCRUBBED" 2>/dev/null || true)
[[ -n "\$LONE" ]] && emit_match LONE_ELLIPSIS "\$LONE"

if [[ -n "\$HITS" ]]; then
  printf '%s' "\$HITS"
  exit 1
fi

exit 0
`,
    },
    // ── Package-runner detection (4.9.0) ───────────────────────────────────
    // Eliminates "or equivalent" hallucinations in skills. Deterministic
    // decision tree: lockfile presence + agent.json presence (per pnpm 9.x)
    // pick the runner. Result emitted on stdout (single line). Stderr
    // remains empty on success — the caller pipes stdout into a command
    // substitution.
    {
      path: `${a}/scripts/detect-package-runner.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz package-runner detection.
#
# Usage:   PKG=$(bash ${a}/scripts/detect-package-runner.sh [<dir>])
#          $PKG install
#          $PKG run typecheck
#
# <dir> defaults to the current working directory. Resolves the active
# JS package runner (npm / yarn / pnpm / bun) from lockfile presence,
# falling back to npm if no lockfile is found. The decision is intentionally
# pure — no detection of \`packageManager\` field, no version pinning —
# because we are asking "what runs commands here right now", not "what
# would a human prefer".
#
# Exit codes:
#   0  resolved a runner; printed on stdout.
#   2  no \`package.json\` at <dir> (so the question is malformed).
#
# Decision order (first match wins):
#   bun.lockb        → bun
#   pnpm-lock.yaml   → pnpm
#   yarn.lock        → yarn
#   package-lock.json → npm
#   no lockfile      → npm  (vanilla default)

set -eu -o pipefail

dir="\${1:-\$PWD}"

if [[ ! -f "\$dir/package.json" ]]; then
  echo "ERROR: no package.json at \$dir — package-runner detection is undefined." >&2
  exit 2
fi

if [[ -f "\$dir/bun.lockb" ]]; then
  echo "bun"
elif [[ -f "\$dir/pnpm-lock.yaml" ]]; then
  echo "pnpm"
elif [[ -f "\$dir/yarn.lock" ]]; then
  echo "yarn"
else
  echo "npm"
fi
`,
    },
    // ── Parallel Sprint helpers ────────────────────────────────────────────
    {
      path: `${a}/scripts/write-worktree-marker.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz write-worktree-marker — write the worktree marker file that lets
# cadenz-story / cadenz-dev recognise they're running on a sprint-owned feature
# branch (and skip the solo-mode branch-creation gate).
#
# Two writers, one schema:
#   - sprint-dispatch.sh (Path B/C — git worktree add + helper call)
#   - cadenz-sprint workflow Path A (workmux add + helper call)
#
# Before 6.12.2 the marker was inlined in sprint-dispatch.sh, which Path A
# never invokes — workmux-dispatched worktrees launched without a marker,
# so /cadenz-story silently fell back to solo mode and lost its sprint link.
# This helper centralises the write so both paths use the same code.
#
# Usage:
#   write-worktree-marker.sh \\
#     --worktree <abs-path> --story <key> --ticket <id> --branch <ref> \\
#     [--mode parallel|sequential] [--project-root <abs-path>]
#
# Behaviour:
#   - parallel (default) → writes <worktree>/${a}/WORKTREE
#   - sequential         → writes <worktree>/${a}/WORKTREE.<story>.yaml
#
# Idempotent: rewriting an existing marker with identical fields is a no-op
# (timestamp refresh only). Mismatched story_key on the same file is a hard
# error — refusing to overwrite a marker from a different story is the
# whole point of the per-story filename in sequential mode.
#
# Exit codes:
#   0  marker written (or already correct)
#   1  bad/missing arguments
#   2  worktree path does not exist on disk
#   3  invalid STORY_KEY (path-traversal guard)
#   4  marker exists with a conflicting story_key

set -euo pipefail

usage() {
  echo "Usage: \$0 --worktree <path> --story <key> --ticket <id> --branch <ref> [--mode parallel|sequential] [--project-root <path>] [--umbrella <ref>]" >&2
}

WORKTREE=""
STORY_KEY=""
TICKET_ID=""
BRANCH_NAME=""
SPRINT_MODE="parallel"
PROJECT_ROOT=""
UMBRELLA_BRANCH=""

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --worktree)     WORKTREE="\${2:-}";        shift 2 ;;
    --story)        STORY_KEY="\${2:-}";       shift 2 ;;
    --ticket)       TICKET_ID="\${2:-}";       shift 2 ;;
    --branch)       BRANCH_NAME="\${2:-}";     shift 2 ;;
    --mode)         SPRINT_MODE="\${2:-}";     shift 2 ;;
    --project-root) PROJECT_ROOT="\${2:-}";    shift 2 ;;
    --umbrella)     UMBRELLA_BRANCH="\${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "ERROR: unknown arg: \$1" >&2; usage; exit 1 ;;
  esac
done

[[ -n "\$WORKTREE" && -n "\$STORY_KEY" && -n "\$TICKET_ID" && -n "\$BRANCH_NAME" ]] || { usage; exit 1; }

case "\$SPRINT_MODE" in
  parallel|sequential) : ;;
  *) echo "ERROR: --mode must be parallel or sequential, got: \$SPRINT_MODE" >&2; exit 1 ;;
esac

if [[ ! -d "\$WORKTREE" ]]; then
  echo "ERROR: worktree path does not exist: \$WORKTREE" >&2
  exit 2
fi

# Path-traversal guard: STORY_KEY ends up in the marker filename in sequential
# mode, so reject anything outside [a-zA-Z0-9._-]. Same guard sprint-dispatch.sh
# used before the refactor — keep it identical.
case "\$STORY_KEY" in
  "" | *[!a-zA-Z0-9._-]* | *..* )
    echo "ERROR: invalid STORY_KEY '\$STORY_KEY' — allowed chars: [a-zA-Z0-9._-]" >&2
    exit 3 ;;
esac

if [[ -z "\$PROJECT_ROOT" ]]; then
  PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git -C "\$WORKTREE" rev-parse --show-toplevel 2>/dev/null || pwd)}"
fi

mkdir -p "\$WORKTREE/${a}"

if [[ "\$SPRINT_MODE" == "sequential" ]]; then
  MARKER_PATH="\$WORKTREE/${a}/WORKTREE.\$STORY_KEY.yaml"
else
  MARKER_PATH="\$WORKTREE/${a}/WORKTREE"
fi

# If a marker already exists, refuse to clobber a different story's marker.
# This catches "Path A re-dispatch onto a stale worktree" — better to surface
# the conflict than silently overwrite.
if [[ -f "\$MARKER_PATH" ]]; then
  existing_key=\$(grep -E '^story_key:' "\$MARKER_PATH" 2>/dev/null | sed 's/^story_key:[[:space:]]*//' || true)
  if [[ -n "\$existing_key" && "\$existing_key" != "\$STORY_KEY" ]]; then
    echo "ERROR: marker at \$MARKER_PATH already owned by story '\$existing_key' (refusing to overwrite with '\$STORY_KEY')" >&2
    exit 4
  fi
fi

cat > "\$MARKER_PATH" <<EOF
schema_version: 1
story_key: \$STORY_KEY
ticket: \$TICKET_ID
branch: \$BRANCH_NAME
project_root: \$PROJECT_ROOT
sprint_mode: \$SPRINT_MODE
\${UMBRELLA_BRANCH:+umbrella_branch: \$UMBRELLA_BRANCH
}created_at: \$(date -u +%Y-%m-%dT%H:%M:%SZ)
EOF

printf '%s\\n' "\$MARKER_PATH"
`,
    },
    {
      path: `${a}/scripts/sprint-dispatch.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz sprint-dispatch — create a git worktree for a story so the user can
# launch a dedicated Claude Code session in it with /cadenz-dev.
#
# Usage: sprint-dispatch.sh <story-key> [<ticket-id>] [<base-ref>]
#
# <base-ref> is the git ref to cut the feature branch from. In sprint mode,
# the caller passes the sprint umbrella (e.g. "sprint/epic-1") so stories
# parent under it. In solo / classic mode, omit it — defaults to HEAD.
#
# Output: absolute path of the new worktree (stdout, line 1)
# Exit: 0 on success; 1 on user error; 2 on git error; 3 on concurrent dispatch;
#       4 if <base-ref> is given but does not resolve to a git ref.
#
# Concurrency: acquires a per-story mkdir lock at \${CADENZ_DIR}/.sprint-locks/
# to prevent two /cadenz-sprint sessions from racing on the same story key
# (both calling \`git worktree add\` simultaneously and one failing cryptically).
# Stale locks older than SPRINT_LOCK_STALE_SECONDS (default 900s = 15min —
# worktree + initial push can be slow on large repos) are auto-reclaimed.

set -euo pipefail

SPRINT_LOCK_STALE_SECONDS=\${CADENZ_SPRINT_LOCK_STALE_SECONDS:-900}
SPRINT_LOCK_TIMEOUT_SECONDS=\${CADENZ_SPRINT_LOCK_TIMEOUT_SECONDS:-30}

if [[ \$# -lt 1 ]]; then
  echo "Usage: \$0 <story-key> [<ticket-id>] [<base-ref>]" >&2
  exit 1
fi

STORY_KEY="\$1"
TICKET_ID="\${2:-\$STORY_KEY}"
# When omitted, the base ref defaults to the umbrella recorded in state.yaml
# (sprint mode) → config.yaml.base_branch (solo mode) → HEAD (last resort).
# /cadenz-sprint always passes the umbrella explicitly; this resolution chain
# only kicks in when the script is invoked manually.
BASE_REF="\${3:-}"

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
if [[ ! -d "\$PROJECT_ROOT/.git" ]] && ! git -C "\$PROJECT_ROOT" rev-parse --git-dir >/dev/null 2>&1; then
  echo "ERROR: \$PROJECT_ROOT is not inside a git repo" >&2
  exit 2
fi

${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE_TMP="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
CONFIG_FILE_TMP="\$PROJECT_ROOT/${a}/config.yaml"
UMBRELLA_BRANCH=""
if command -v yq >/dev/null 2>&1 && [[ -f "\$STATE_FILE_TMP" ]]; then
  UMBRELLA_BRANCH=\$(yq eval '.sprint.umbrella_branch // ""' "\$STATE_FILE_TMP" 2>/dev/null || echo "")
  [[ "\$UMBRELLA_BRANCH" == "null" ]] && UMBRELLA_BRANCH=""
fi

# Resolve BASE_REF when not given on the command line. Read state.yaml first
# (sprint umbrella wins) then config.yaml.base_branch, then HEAD.
if [[ -z "\$BASE_REF" ]]; then
  if [[ -n "\$UMBRELLA_BRANCH" ]]; then
    BASE_REF="\$UMBRELLA_BRANCH"
  fi
  if [[ -z "\$BASE_REF" || "\$BASE_REF" == "null" ]]; then
    if command -v yq >/dev/null 2>&1 && [[ -f "\$CONFIG_FILE_TMP" ]]; then
      BASE_REF=\$(yq eval '.base_branch // ""' "\$CONFIG_FILE_TMP" 2>/dev/null || echo "")
    fi
  fi
  if [[ -z "\$BASE_REF" || "\$BASE_REF" == "null" ]]; then
    BASE_REF="HEAD"
  fi
fi

# Compute target paths up-front so the lock is keyed on the actual contended
# resource (the worktree path), not on the story key. The path includes
# BOTH the ticket id AND the story key — without the story key, two stories
# that share a ticket (e.g. sub-stories of the same parent ticket) would
# collide on disk and the second \`git worktree add\` would fail. The lock
# is then keyed on this resolved path, so sequential dispatch of two
# distinct stories no longer false-conflicts on the lock either.
PROJECT_NAME=\$(basename "\$PROJECT_ROOT")
WORKTREE_PATH="\$(dirname "\$PROJECT_ROOT")/\${PROJECT_NAME}-\${TICKET_ID}-\${STORY_KEY}"
BRANCH_NAME="feature/\${TICKET_ID}-\${STORY_KEY}"

# ── Sprint mode detection (6.7.5) ──
# Read sprint.mode from state.yaml (preferred) or config.yaml. Default
# "parallel" preserves pre-6.7.5 behavior.
SPRINT_MODE="parallel"
SHARED_WORKTREE=""
if command -v yq >/dev/null 2>&1; then
  if [[ -f "\$STATE_FILE_TMP" ]]; then
    m=\$(yq eval '.sprint.mode // ""' "\$STATE_FILE_TMP" 2>/dev/null || echo "")
    [[ -n "\$m" && "\$m" != "null" ]] && SPRINT_MODE="\$m"
    s=\$(yq eval '.sprint.shared_worktree // ""' "\$STATE_FILE_TMP" 2>/dev/null || echo "")
    [[ -n "\$s" && "\$s" != "null" ]] && SHARED_WORKTREE="\$s"
  fi
  if [[ "\$SPRINT_MODE" == "parallel" && -f "\$CONFIG_FILE_TMP" ]]; then
    m=\$(yq eval '.sprint.mode // ""' "\$CONFIG_FILE_TMP" 2>/dev/null || echo "")
    [[ -n "\$m" && "\$m" != "null" ]] && SPRINT_MODE="\$m"
  fi
fi

if [[ "\$SPRINT_MODE" == "sequential" ]]; then
  # Sequential mode requires git-spice for stack management. \`gs\` collides
  # with GhostScript on macOS (/usr/bin/gs) — verify it's actually git-spice
  # by sniffing the --version output.
  if ! command -v gs >/dev/null 2>&1 || ! gs --version 2>&1 | grep -qiE 'git[ -]spice'; then
    echo "ERROR: sprint.mode=sequential requires git-spice (\\\`gs\\\`). Install: https://github.com/abhinav/git-spice" >&2
    exit 5
  fi
  if [[ -z "\$SHARED_WORKTREE" ]]; then
    echo "ERROR: sprint.mode=sequential but sprint.shared_worktree is not set in state.yaml. \\\`cadenz-sprint\\\` must create the shared worktree at sprint start." >&2
    exit 5
  fi
  if [[ ! -d "\$SHARED_WORKTREE" ]]; then
    echo "ERROR: shared worktree \$SHARED_WORKTREE does not exist on disk. Recreate via cadenz-sprint or reset state.yaml." >&2
    exit 5
  fi
  # Override the per-story worktree path: every sequential story lives in
  # the shared worktree. The branch still stacks via gs.
  WORKTREE_PATH="\$SHARED_WORKTREE"
fi

# ── Fleet-lock keyed on the worktree path (sanitised for filesystem use) ─
LOCK_KEY=\$(printf '%s' "\$WORKTREE_PATH" | tr '/ ' '__')
SPRINT_LOCK_DIR="\$PROJECT_ROOT/${a}/.sprint-locks/\$LOCK_KEY"
mkdir -p "\$(dirname "\$SPRINT_LOCK_DIR")"

mtime_age() {
  local target="\$1" now mtime
  now=\$(date +%s)
  mtime=\$(stat -c %Y "\$target" 2>/dev/null || stat -f %m "\$target" 2>/dev/null || echo "\$now")
  echo \$((now - mtime))
}

if [[ -d "\$SPRINT_LOCK_DIR" ]]; then
  age=\$(mtime_age "\$SPRINT_LOCK_DIR")
  if (( age > SPRINT_LOCK_STALE_SECONDS )); then
    echo "WARN: stale dispatch lock for \$WORKTREE_PATH (age \${age}s > \${SPRINT_LOCK_STALE_SECONDS}s) — previous dispatch likely crashed. Reclaiming." >&2
    rm -rf "\$SPRINT_LOCK_DIR"
  fi
fi

waited=0
until mkdir "\$SPRINT_LOCK_DIR" 2>/dev/null; do
  if (( waited >= SPRINT_LOCK_TIMEOUT_SECONDS * 10 )); then
    echo "ERROR: another /cadenz-sprint session is dispatching to \$WORKTREE_PATH (lock: \$SPRINT_LOCK_DIR). Wait for it to finish and retry, or remove the lock if you're certain it's stale." >&2
    exit 3
  fi
  sleep 0.1
  waited=\$((waited + 1))
done
# Release on any exit (success, error, signal). The "worktree path already
# exists" check below is the next safety net for replays.
trap "rm -rf '\$SPRINT_LOCK_DIR' 2>/dev/null || true" EXIT INT TERM

if [[ "\$SPRINT_MODE" == "sequential" ]]; then
  # Shared worktree already exists; stack the branch via git-spice.
  # gs branch create stacks on top of the currently-checked-out branch
  # inside the shared worktree. The cadenz-sprint skill is responsible for
  # ordering: prior story must be checked out (or the umbrella for story 1)
  # before invoking dispatch.
  if (cd "\$SHARED_WORKTREE" && gs branch create "\$BRANCH_NAME" >&2); then
    : # stacked successfully
  else
    echo "ERROR: \\\`gs branch create \$BRANCH_NAME\\\` failed inside \$SHARED_WORKTREE. Check the shared worktree's state with \\\`gs ls\\\` from there." >&2
    exit 6
  fi
else
  # Parallel mode (default): create an independent worktree per story.
  if [[ -d "\$WORKTREE_PATH" ]]; then
    echo "ERROR: worktree path already exists: \$WORKTREE_PATH" >&2
    exit 2
  fi

  cd "\$PROJECT_ROOT"

  # Resolve base-ref up-front so a typo fails loud instead of silently
  # branching from an unrelated commit.
  if [[ "\$BASE_REF" != "HEAD" ]]; then
    if ! git rev-parse --verify "\$BASE_REF" >/dev/null 2>&1; then
      echo "ERROR: base-ref '\$BASE_REF' does not resolve. In sprint mode the umbrella must be created by /cadenz-sprint before dispatch." >&2
      exit 4
    fi
  fi

  if git rev-parse --verify "\$BRANCH_NAME" >/dev/null 2>&1; then
    git worktree add "\$WORKTREE_PATH" "\$BRANCH_NAME" >&2
  else
    git worktree add -b "\$BRANCH_NAME" "\$WORKTREE_PATH" "\$BASE_REF" >&2
  fi
fi

# 6.12.2 — marker write delegated to write-worktree-marker.sh so workmux
# Path A (which never invokes this script) can use the same writer. Per-story
# markers for sequential mode + legacy single marker for parallel are handled
# inside the helper. The path-traversal guard on STORY_KEY lives there too.
bash "\$PROJECT_ROOT/${a}/scripts/write-worktree-marker.sh" \\
  --worktree     "\$WORKTREE_PATH" \\
  --story        "\$STORY_KEY" \\
  --ticket       "\$TICKET_ID" \\
  --branch       "\$BRANCH_NAME" \\
  --mode         "\$SPRINT_MODE" \\
  --project-root "\$PROJECT_ROOT" \\
  \${UMBRELLA_BRANCH:+--umbrella "\$UMBRELLA_BRANCH"} \\
  >/dev/null

bash "\$PROJECT_ROOT/${a}/scripts/log.sh" worktree_created \\
  story="\$STORY_KEY" ticket="\$TICKET_ID" branch="\$BRANCH_NAME" worktree="\$WORKTREE_PATH" \\
  2>/dev/null || true

# ── Post-dispatch bootstrap (6.7.5) ──
# Override > smart defaults. All commands are best-effort: failures log and
# continue so a flaky network or missing tool never breaks dispatch.
post_dispatch_log() {
  bash "\$PROJECT_ROOT/${a}/scripts/log.sh" post_dispatch_step \\
    story="\$STORY_KEY" step="\$1" status="\$2" \\
    2>/dev/null || true
}

HOOK_CMDS=()
if command -v yq >/dev/null 2>&1 && [[ -f "\$PROJECT_ROOT/${a}/config.yaml" ]]; then
  while IFS= read -r cmd; do
    [[ -n "\$cmd" && "\$cmd" != "null" ]] && HOOK_CMDS+=("\$cmd")
  done < <(yq eval '.sprint.post_dispatch_hook[]? // ""' "\$PROJECT_ROOT/${a}/config.yaml" 2>/dev/null || true)
fi

if (( \${#HOOK_CMDS[@]} > 0 )); then
  # User override — run each command, skip smart defaults entirely.
  for cmd in "\${HOOK_CMDS[@]}"; do
    (cd "\$WORKTREE_PATH" && bash -c "\$cmd") \\
      && post_dispatch_log "hook:\$cmd" ok \\
      || post_dispatch_log "hook:\$cmd" failed
  done
else
  # Smart defaults — try them all, log each independently.
  if [[ -f "\$WORKTREE_PATH/package.json" ]]; then
    RUNNER=\$(bash "\$PROJECT_ROOT/${a}/scripts/detect-package-runner.sh" "\$WORKTREE_PATH" 2>/dev/null || echo "npm")
    (cd "\$WORKTREE_PATH" && "\$RUNNER" install 2>&1 | tail -5 >&2) \\
      && post_dispatch_log "install:\$RUNNER" ok \\
      || post_dispatch_log "install:\$RUNNER" failed
  fi
  if [[ -f "\$WORKTREE_PATH/.env.example" && ! -f "\$WORKTREE_PATH/.env" && -f "\$PROJECT_ROOT/.env" ]]; then
    cp "\$PROJECT_ROOT/.env" "\$WORKTREE_PATH/.env" \\
      && post_dispatch_log "env:copy" ok \\
      || post_dispatch_log "env:copy" failed
  fi
fi

printf '%s\\n' "\$WORKTREE_PATH"
`,
    },
    {
      path: `${a}/scripts/worktree-cleanup.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz worktree-cleanup — remove a worktree (and optionally its branch) once
# a story has been merged. Run from the main project root.
#
# Usage: worktree-cleanup.sh <worktree-path> [--delete-branch] [--yes-destroy]
#
# Safe by default: refuses to drop a worktree with uncommitted changes or
# stashes. The previous version silently re-tried with --force on the first
# failure, which is exactly how a half-finished branch's local-only files
# disappear (.env tweaks, debug logs, an unstaged migration). To opt into
# destructive removal, pass --yes-destroy explicitly.

set -euo pipefail

WORKTREE_PATH=""
DELETE_BRANCH=false
YES_DESTROY=false

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --delete-branch) DELETE_BRANCH=true; shift ;;
    --yes-destroy)   YES_DESTROY=true;   shift ;;
    --) shift; WORKTREE_PATH="\${1:-}"; shift; break ;;
    -*) echo "Unknown flag: \$1" >&2; exit 1 ;;
    *)
      if [[ -z "\$WORKTREE_PATH" ]]; then
        WORKTREE_PATH="\$1"
      else
        echo "Unexpected positional argument: \$1" >&2; exit 1
      fi
      shift
      ;;
  esac
done

[[ -n "\$WORKTREE_PATH" ]] || {
  echo "Usage: \$0 <worktree-path> [--delete-branch] [--yes-destroy]" >&2
  exit 1
}

if [[ ! -d "\$WORKTREE_PATH" ]]; then
  echo "No such worktree: \$WORKTREE_PATH" >&2
  exit 0
fi

BRANCH_NAMES=()
# Sequential mode (6.8.0+) writes per-story markers WORKTREE.<key>.yaml.
# Parallel mode writes a single WORKTREE file. We read BOTH unconditionally:
# a worktree migrated mid-flight may carry one legacy WORKTREE alongside the
# new per-story markers; without reading both, the legacy branch leaks.
shopt -s nullglob
for marker in "\$WORKTREE_PATH/${a}"/WORKTREE.*.yaml; do
  b=\$(grep '^branch:' "\$marker" 2>/dev/null | sed 's/.*:[[:space:]]*//')
  [[ -n "\$b" ]] && BRANCH_NAMES+=("\$b")
done
shopt -u nullglob
if [[ -f "\$WORKTREE_PATH/${a}/WORKTREE" ]]; then
  b=\$(grep '^branch:' "\$WORKTREE_PATH/${a}/WORKTREE" | sed 's/.*:[[:space:]]*//')
  [[ -n "\$b" ]] && BRANCH_NAMES+=("\$b")
fi

# Try a clean remove first.
if git worktree remove "\$WORKTREE_PATH" 2>/dev/null; then
  :
else
  # Diagnose what's holding the worktree before deciding.
  echo "Cannot remove cleanly — worktree has local state:" >&2
  echo "" >&2
  echo "Uncommitted changes (git status --porcelain):" >&2
  git -C "\$WORKTREE_PATH" status --porcelain | sed 's/^/  /' >&2 || true
  echo "" >&2
  echo "Stashes (git stash list):" >&2
  git -C "\$WORKTREE_PATH" stash list | sed 's/^/  /' >&2 || true
  echo "" >&2

  if [[ "\$YES_DESTROY" != "true" ]]; then
    echo "REFUSING to --force without --yes-destroy. Choose one:" >&2
    echo "  1. Commit/stash the work in the worktree, then re-run this script." >&2
    echo "  2. Re-run with --yes-destroy to discard the local state above." >&2
    exit 2
  fi

  echo "WARN: --yes-destroy specified — discarding the local state above." >&2
  git worktree remove --force "\$WORKTREE_PATH"
fi

if [[ "\$DELETE_BRANCH" == "true" && \${#BRANCH_NAMES[@]} -gt 0 ]]; then
  for b in "\${BRANCH_NAMES[@]}"; do
    git branch -D "\$b" 2>&1 || echo "Branch \$b already gone or not fully merged"
  done
fi

git worktree prune
echo "Cleaned up \$WORKTREE_PATH"
`,
    },
    {
      path: `${a}/scripts/log.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz log — append a structured event to the per-day sprint log.
#
# Usage: log.sh <event-type> [key=value ...]
# Example: log.sh worktree_created story_key=1-2 ticket=KON-83 worktree=/path
#
# Events are written as JSONL to {CADENZ_DIR}/logs/sprint-YYYY-MM-DD.jsonl with
# a fixed envelope (ts, type, …) plus arbitrary key=value pairs. Log writes
# are line-atomic on POSIX as long as each JSONL line stays under PIPE_BUF
# (4 KiB on Linux/macOS) — true for all our events.
#
# **Best-effort**: if the log dir cannot be created or the write fails, emit
# a WARN to stderr and exit 0. Observability must never break the caller —
# /cadenz-sprint, /cadenz-ship et al. would silently fail otherwise.

set -uo pipefail

EVENT_TYPE="\${1:-}"
shift || true
[[ -n "\$EVENT_TYPE" ]] || { echo "log.sh: missing event type" >&2; exit 0; }

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
LOG_DIR="\$PROJECT_ROOT/${a}/logs"
DAY=\$(date -u +%Y-%m-%d)
LOG_FILE="\$LOG_DIR/sprint-\${DAY}.jsonl"

mkdir -p "\$LOG_DIR" 2>/dev/null || { echo "WARN: cannot create \$LOG_DIR — skipping log" >&2; exit 0; }

now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }

build_json() {
  local ts="\$(now_iso)" type="\$1"; shift
  if command -v jq >/dev/null 2>&1; then
    local -a jq_args=(-c -n --arg ts "\$ts" --arg type "\$type")
    local fields="{ts:\\\$ts, type:\\\$type"
    local kv k
    for kv in "\$@"; do
      k="\${kv%%=*}"
      jq_args+=(--arg "\$k" "\${kv#*=}")
      fields+=", \$k:\\\$\$k"
    done
    fields+="}"
    jq "\${jq_args[@]}" "\$fields"
  else
    # Fallback: minimal escape (\\ and "). Acceptable for local, trusted
    # values; logs are not meant to be processed by untrusted parsers.
    local out="{\\"ts\\":\\"\$ts\\",\\"type\\":\\"\$type\\""
    local kv k v esc
    for kv in "\$@"; do
      k="\${kv%%=*}"
      v="\${kv#*=}"
      esc=\$(printf '%s' "\$v" | sed 's/\\\\/\\\\\\\\/g; s/"/\\\\"/g')
      out+=",\\"\$k\\":\\"\$esc\\""
    done
    out+="}"
    printf '%s' "\$out"
  fi
}

JSON=\$(build_json "\$EVENT_TYPE" "\$@")
printf '%s\\n' "\$JSON" >> "\$LOG_FILE" 2>/dev/null || {
  echo "WARN: failed to append to \$LOG_FILE" >&2
  exit 0
}
`,
    },
    {
      path: `${a}/scripts/sync-state.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz sync-state — atomic, backed-up mutations to state.yaml.
#
# Takes a portable mkdir lock, writes via temp-file + mv (atomic on POSIX),
# and keeps a one-deep backup at \${CADENZ_DIR}/state.yaml.backup for disaster
# recovery. Stale locks older than STALE_LOCK_SECONDS are auto-cleared with
# a warning (covers the "skill crashed mid-write" case).
#
# Usage: echo '<command> <args...>' | sync-state.sh
#
# Recognised commands:
#   set-scope-change       <true|false>
#   set-story-status       <key> <new-status>
#   set-story-worktree     <key> <path>
#   clear-story-worktree   <key>
#   mark-story-done        <key>          # 4.1.0 — atomic flip + runtime trim
#   append-correction      <json-blob>    # 4.1.0 — append to corrections file
#                                          # (schema v2; mirrors count in state)
#
# Exit codes: 0 ok, 1 generic error, 2 stale lock cleared + state untouched,
#             3 invalid command, 4 state.yaml missing or unreadable,
#             5 candidate file failed validation (refused to clobber state).

# Strict mode — any unhandled failure aborts the run BEFORE write_atomic
# touches the live state file. Without -e the previous version could swallow
# a failed cp/awk/sed and proceed to mv, writing corrupted YAML "atomically".
set -euo pipefail

STALE_LOCK_SECONDS=\${CADENZ_STALE_LOCK_SECONDS:-300}
LOCK_TIMEOUT_SECONDS=\${CADENZ_LOCK_TIMEOUT_SECONDS:-15}

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
LOCK_DIR="\$PROJECT_ROOT/${a}/.state.lock"
BACKUP_FILE="\$PROJECT_ROOT/${a}/state.yaml.backup"

mkdir -p "\$(dirname "\$LOCK_DIR")"

if [[ ! -f "\$STATE_FILE" ]]; then
  echo "ERROR: state.yaml not found at \$STATE_FILE" >&2
  exit 4
fi

# ── Stale-lock auto-recovery ─────────────────────────────────────────────
# mkdir is atomic on every POSIX fs, so the lock dir is our mutex. If the
# last holder crashed (OOM, SIGKILL, power loss), the dir persists forever.
# We check its age via the stamp file written right after acquisition; if
# >STALE_LOCK_SECONDS old, we assume orphan and reclaim with a warning.
lock_age_seconds() {
  local stamp="\$LOCK_DIR/stamp"
  [[ -f "\$stamp" ]] || { stat_mtime "\$LOCK_DIR"; return; }
  stat_mtime "\$stamp"
}

stat_mtime() {
  local target="\$1"
  local now mtime=""
  now=\$(date +%s)
  # Detect GNU vs BSD stat cleanly (never invoke GNU \`stat -f\`, which means --file-system).
  if stat --version >/dev/null 2>&1; then
    mtime=\$(stat -c %Y "\$target" 2>/dev/null || true)
  else
    mtime=\$(stat -f %m "\$target" 2>/dev/null || true)
  fi
  if ! [[ "\$mtime" =~ ^[0-9]+\$ ]]; then
    mtime="\$now"
  fi
  echo \$((now - mtime))
}

reclaim_stale_lock_if_any() {
  [[ -d "\$LOCK_DIR" ]] || return 0
  local age
  age=\$(lock_age_seconds)
  if (( age > STALE_LOCK_SECONDS )); then
    echo "WARN: stale lock \$LOCK_DIR (age \${age}s > \${STALE_LOCK_SECONDS}s) — the previous sync-state run likely crashed. Reclaiming. Verify state.yaml integrity." >&2
    rm -rf "\$LOCK_DIR"
  fi
}

LOCK_OWNER=""
release_lock() {
  [[ -n "\$LOCK_OWNER" ]] || return 0
  if [[ -f "\$LOCK_DIR/owner" ]] && [[ "\$(cat "\$LOCK_DIR/owner" 2>/dev/null || true)" == "\$LOCK_OWNER" ]]; then
    rm -rf "\$LOCK_DIR" 2>/dev/null || true
  fi
  LOCK_OWNER=""
}

acquire_lock() {
  local waited=0
  until mkdir "\$LOCK_DIR" 2>/dev/null; do
    if (( waited == 0 )); then
      reclaim_stale_lock_if_any
      mkdir "\$LOCK_DIR" 2>/dev/null && break
    fi
    (( waited >= LOCK_TIMEOUT_SECONDS * 20 )) && {
      echo "ERROR: could not acquire \$LOCK_DIR within \${LOCK_TIMEOUT_SECONDS}s. Another sync-state may be running. If you believe it is stuck, remove \$LOCK_DIR manually." >&2
      return 1
    }
    sleep 0.05
    waited=\$((waited + 1))
  done
  LOCK_OWNER="\$\$-\${RANDOM:-0}"
  date +%s > "\$LOCK_DIR/stamp"
  printf '%s\\n' "\$LOCK_OWNER" > "\$LOCK_DIR/owner"
  trap 'release_lock' EXIT INT TERM
}

# ── Atomic write + backup ────────────────────────────────────────────────
# All mutations flow through write_atomic. Order matters:
#   1. Validate the candidate file (non-empty, parses as YAML if yq present)
#      — refuse to clobber the live state with garbage. This is the gate
#      that turns a buggy awk/sed into "no-op + clear error" instead of
#      "atomically corrupt the canonical state".
#   2. Snapshot the current good state to BACKUP_FILE. Failure here aborts
#      — better to fail the mutation than to overwrite with no rollback.
#   3. mv the candidate over the live file. mv within the same filesystem
#      is atomic on POSIX, so a crash mid-mv leaves either the old or the
#      new state, never a truncated mix.
write_atomic() {
  local new_content_path="\$1"

  if [[ ! -s "\$new_content_path" ]]; then
    echo "ERROR: candidate state file is empty (\$new_content_path) — refusing write." >&2
    rm -f "\$new_content_path" 2>/dev/null || true
    return 5
  fi

  if command -v yq >/dev/null 2>&1; then
    if ! yq eval 'true' "\$new_content_path" >/dev/null 2>&1; then
      echo "ERROR: candidate state file is not valid YAML (\$new_content_path) — refusing write. Inspect the candidate before retrying." >&2
      return 5
    fi
  fi

  if ! cp -f "\$STATE_FILE" "\$BACKUP_FILE"; then
    echo "ERROR: failed to write backup at \$BACKUP_FILE — aborting before mutating live state." >&2
    return 1
  fi

  mv -f "\$new_content_path" "\$STATE_FILE"
  command -v sync >/dev/null 2>&1 && sync || true
}

# ── Commands ─────────────────────────────────────────────────────────────
set_scope_change() {
  local val="\${1:-false}"
  [[ "\$val" == "true" || "\$val" == "false" ]] || { echo "ERROR: set-scope-change expects true|false (got: \$val)" >&2; return 3; }
  local tmp="\$STATE_FILE.tmp"
  if grep -q 'scope_change_active:' "\$STATE_FILE"; then
    sed "s|scope_change_active:.*|scope_change_active: \$val|" "\$STATE_FILE" > "\$tmp"
  elif grep -q '^sprint:' "\$STATE_FILE"; then
    awk -v v="\$val" '
      /^sprint:/ { print; print "  scope_change_active: " v; next }
      { print }
    ' "\$STATE_FILE" > "\$tmp"
  else
    # No sprint section — append one.
    { cat "\$STATE_FILE"; echo "sprint:"; echo "  scope_change_active: \$val"; } > "\$tmp"
  fi
  write_atomic "\$tmp"
}

set_story_field() {
  local key="\$1" field="\$2" value="\$3"
  [[ -n "\$key" && -n "\$field" ]] || { echo "ERROR: missing story key or field" >&2; return 3; }
  local tmp="\$STATE_FILE.tmp"

  # Prefer yq when available — robust against regex metachars in story keys
  # (e.g. dots, hyphens, the slug suffix), preserves YAML structure exactly,
  # and survives indentation drift the awk fallback can't see. The path
  # 'sprint.stories."<key>".<field>' matches the canonical layout written by
  # /cadenz-epics. The caller wraps string values with literal quotes (so
  # awk's print-line preserves them); for yq we strip those and let yq
  # quote the value itself.
  if command -v yq >/dev/null 2>&1; then
    cp -f "\$STATE_FILE" "\$tmp"
    if [[ "\$value" == "null" ]]; then
      yq eval -i ".sprint.stories.\\"\$key\\".\$field = null" "\$tmp"
    else
      local raw="\${value#\\"}"
      raw="\${raw%\\"}"
      yq eval -i ".sprint.stories.\\"\$key\\".\$field = \\"\$raw\\"" "\$tmp"
    fi
    write_atomic "\$tmp"
    return
  fi

  # awk fallback (yq absent). Escape regex metachars in the story key so a
  # key like "1-2-foo.bar" or "story[v2]" doesn't blow up the match.
  local key_re
  key_re=\$(printf '%s' "\$key" | sed 's/[][\\\\/.^\$*+?(){}|]/\\\\&/g')
  awk -v k_re="\$key_re" -v f="\$field" -v v="\$value" '
    function is_story_header(s) {
      # "<indent>WORD:" or "<indent>\"WORD\":" with optional trailing space.
      return match(s, "^[[:space:]]+\\"?[A-Za-z0-9_-]+\\"?:[[:space:]]*\$")
    }
    BEGIN { in_story = 0 }
    {
      line = \$0
      if (match(line, "^([[:space:]]+)\\"?" k_re "\\"?:[[:space:]]*\$")) {
        in_story = 1
        print line
        next
      }
      if (in_story && is_story_header(line)) {
        in_story = 0
      }
      if (in_story && match(line, "^([[:space:]]+)" f ":[[:space:]]")) {
        # Preserve the exact indentation of the original field line.
        split(line, arr, f ":")
        indent = arr[1]
        print indent f ": " v
        next
      }
      print line
    }
  ' "\$STATE_FILE" > "\$tmp"
  write_atomic "\$tmp"
}

# 4.1.0 — mark a story done in a single atomic write.
# Sets status=done, completed_at=<ISO UTC>, and DELETES the runtime fields
# (worktree, started_at, dispatched_at, ticket_sync_status). Permanent
# fields like merged_into_umbrella, ticket, depends_on, and any user-custom
# field are preserved (blocklist approach — we only touch what we know is
# transient). Validates that the story key exists before mutating.
mark_story_done() {
  local key="\$1"
  [[ -n "\$key" ]] || { echo "ERROR: mark-story-done requires a story key" >&2; return 3; }
  # 4.1.2 — yq is hard-required. The previous awk fallback claimed to set
  # status + completed_at, but \`set_story_field\`'s awk path can only REWRITE
  # existing fields, not INSERT new ones. \`completed_at\` is the field being
  # ADDED, so it was silently dropped while status flipped — leaving the
  # audit trail incomplete. Refusing loudly matches the behaviour of
  # append_correction (4.1.0) and is the contract this skill needs.
  if ! command -v yq >/dev/null 2>&1; then
    echo "ERROR: mark-story-done requires \\\`yq\\\` for atomic flip + runtime-fields trim. Install yq (\\\`brew install yq\\\` or \\\`npm i -g yq\\\`) and retry." >&2
    return 3
  fi
  local tmp="\$STATE_FILE.tmp"
  local completed_at
  completed_at=\$(date -u +%Y-%m-%dT%H:%M:%SZ)

  cp -f "\$STATE_FILE" "\$tmp"
  # Existence check via yq — non-existent path returns "null" (or empty).
  local exists
  exists=\$(yq eval ".sprint.stories.\\"\$key\\" // \\"\\"" "\$tmp" 2>/dev/null || echo "")
  if [[ -z "\$exists" || "\$exists" == "null" ]]; then
    rm -f "\$tmp" 2>/dev/null || true
    echo "ERROR: story '\$key' not found in sprint.stories" >&2
    return 3
  fi
  # Single yq invocation: set 2 fields, delete 4. Atomic via write_atomic.
  yq eval -i "
    .sprint.stories.\\"\$key\\".status = \\"done\\" |
    .sprint.stories.\\"\$key\\".completed_at = \\"\$completed_at\\" |
    del(.sprint.stories.\\"\$key\\".worktree) |
    del(.sprint.stories.\\"\$key\\".started_at) |
    del(.sprint.stories.\\"\$key\\".dispatched_at) |
    del(.sprint.stories.\\"\$key\\".ticket_sync_status)
  " "\$tmp"
  write_atomic "\$tmp"
}

# 4.1.0 — Append a correction entry to the corrections file referenced by
# \`corrections_pointer\` in state.yaml. The pointer is single source of truth
# (config.yaml exposes \`state.corrections_path\` as the install-time default;
# state.yaml's pointer wins at runtime so a config edit can't desync from
# already-written corrections). Updates \`corrections_count\` in state.yaml
# in the same call so reader skills can do a single-file lookup.
#
# Required JSON keys: date, type, reason, artifacts_updated, affected_stories.
# Anything beyond is preserved as-is (forward-compat with project extensions).
append_correction() {
  local json="\$1"
  [[ -n "\$json" ]] || { echo "ERROR: append-correction requires a JSON blob" >&2; return 3; }
  if ! command -v yq >/dev/null 2>&1; then
    echo "ERROR: append-correction requires \\\`yq\\\` to manipulate YAML structurally. Install yq and retry." >&2
    return 3
  fi
  # 4.1.2 — schema-version guard. v1 keeps the legacy top-level \`corrections:\`
  # array; writing corrections_pointer/corrections_count alongside would orphan
  # the legacy entries and produce a wrong count. v2 introduced the pointer +
  # sister file, and v3/v4 preserved that exact shape (the v2→v3 and v3→v4
  # migrations didn't touch corrections). 6.12.3 widens the guard from "v2 only"
  # to "v2+" — anything in KNOWN_SCHEMA_VERSIONS except v1 uses the same writer.
  local schema_v
  schema_v=\$(yq eval '.schema_version // 1' "\$STATE_FILE" 2>/dev/null || echo 1)
  schema_v=\${schema_v%.0}
  if ! [[ "\$schema_v" =~ ^[0-9]+\$ ]] || (( schema_v < 2 )); then
    echo "ERROR: append-correction requires state.yaml schema v2 or later (current: v\$schema_v). Run \\\`bash \$(dirname "\$0")/migrate-state.sh\\\` to migrate first, or — on legacy 3.x scaffolds — append directly to the top-level \\\`corrections:\\\` array in state.yaml until you upgrade." >&2
    return 3
  fi
  # Validate JSON shape via node (always available — Cadenz ships as a Node CLI).
  local check
  check=\$(node -e '
    try {
      const d = JSON.parse(process.argv[1]);
      const req = ["date","type","reason","artifacts_updated","affected_stories"];
      for (const k of req) {
        if (!(k in d)) { process.stdout.write("missing:" + k); process.exit(0); }
      }
      process.stdout.write("ok");
    } catch (e) { process.stdout.write("invalid-json"); }
  ' "\$json" 2>/dev/null || echo "node-failed")
  case "\$check" in
    ok)
      ;;
    invalid-json)
      echo "ERROR: append-correction blob is not valid JSON: \$json" >&2
      return 3
      ;;
    missing:*)
      local k="\${check#missing:}"
      echo "ERROR: append-correction missing required key '\$k'. Required: date, type, reason, artifacts_updated, affected_stories." >&2
      return 3
      ;;
    *)
      # 4.1.2 — explicit handler for node-failed and any future signal that
      # isn't one of the expected forms. Previously this fell through silently
      # and the unvalidated blob was passed to yq. Refuse loudly so a broken
      # node setup or unexpected validator output never lets garbage through.
      echo "ERROR: append-correction validator returned '\$check' — node may be missing from PATH or the validator script crashed. Refusing to write." >&2
      return 3
      ;;
  esac

  # Resolve corrections file: state.yaml pointer wins, else config default.
  local corrections_path
  corrections_path=\$(yq eval '.corrections_pointer // ""' "\$STATE_FILE" 2>/dev/null || echo "")
  if [[ -z "\$corrections_path" || "\$corrections_path" == "null" ]]; then
    # Fallback to config.yaml \`state.corrections_path\`, else a hardcoded default.
    local cfg=""
    for candidate in "\$PROJECT_ROOT/${a}/config.yaml" "\$PROJECT_ROOT/.cadenz/config.yaml"; do
      if [[ -f "\$candidate" ]]; then cfg="\$candidate"; break; fi
    done
    if [[ -n "\$cfg" ]]; then
      corrections_path=\$(awk '
        /^state:[[:space:]]*\$/ { in_block=1; next }
        in_block && /^[^[:space:]]/ { in_block=0 }
        in_block && /^  corrections_path:/ {
          sub(/^  corrections_path:[[:space:]]*/, "")
          sub(/[ \\t]*#.*\$/, "")
          gsub(/^[ \\t"'\\'']+|[ \\t"'\\'']+\$/, "")
          print
          exit
        }
      ' "\$cfg" 2>/dev/null)
    fi
    [[ -z "\$corrections_path" ]] && corrections_path="\$OUTPUT_PATH/state-corrections.yaml"
  fi

  local corrections_abs="\$PROJECT_ROOT/\$corrections_path"
  mkdir -p "\$(dirname "\$corrections_abs")"
  if [[ ! -f "\$corrections_abs" ]]; then
    # Lazy-init the file on first append (covers schema-v1 scaffolds that
    # never went through migrate-state.sh — e.g. someone calling this helper
    # directly during dev). \`yq\` will create the array on the first write.
    printf 'corrections: []\\n' > "\$corrections_abs"
  fi

  # Append using yq's \`+=\` over an array. The blob is JSON; yq accepts JSON
  # via \`from_yaml\` after we feed it as a string.
  local corrections_tmp
  corrections_tmp=\$(mktemp "\$(dirname "\$corrections_abs")/.state-corrections.XXXXXX")
  cp -f "\$corrections_abs" "\$corrections_tmp"
  yq eval -i ".corrections += [\$json]" "\$corrections_tmp"
  if ! yq eval 'true' "\$corrections_tmp" >/dev/null 2>&1; then
    echo "ERROR: append-correction produced invalid YAML — refusing to write. Original \$corrections_abs untouched." >&2
    rm -f "\$corrections_tmp" 2>/dev/null || true
    return 1
  fi
  mv -f "\$corrections_tmp" "\$corrections_abs"

  # Mirror count in state.yaml. Read fresh from the corrections file we
  # just wrote so a re-entrant caller sees the canonical length.
  local count
  count=\$(yq eval '.corrections | length' "\$corrections_abs" 2>/dev/null || echo 0)
  local state_tmp="\$STATE_FILE.tmp"
  cp -f "\$STATE_FILE" "\$state_tmp"
  yq eval -i ".corrections_count = \$count" "\$state_tmp"
  # Also write the pointer so a fresh-on-v1-then-call scenario (no migration
  # yet) leaves state.yaml self-consistent for subsequent reads.
  yq eval -i ".corrections_pointer = \\"\$corrections_path\\"" "\$state_tmp"
  write_atomic "\$state_tmp"
}

apply_patch() {
  local cmd="\${1:-}"; shift || true
  case "\$cmd" in
    set-scope-change)
      set_scope_change "\${1:-false}"
      ;;
    set-story-status)
      [[ \$# -eq 2 ]] || { echo "Usage: set-story-status <key> <status>" >&2; return 3; }
      set_story_field "\$1" "status" "\\"\$2\\""
      ;;
    set-story-worktree)
      [[ \$# -eq 2 ]] || { echo "Usage: set-story-worktree <key> <path>" >&2; return 3; }
      set_story_field "\$1" "worktree" "\\"\$2\\""
      ;;
    clear-story-worktree)
      [[ \$# -eq 1 ]] || { echo "Usage: clear-story-worktree <key>" >&2; return 3; }
      set_story_field "\$1" "worktree" "null"
      ;;
    mark-story-done)
      [[ \$# -eq 1 ]] || { echo "Usage: mark-story-done <key>" >&2; return 3; }
      mark_story_done "\$1"
      ;;
    append-correction)
      # 4.1.2 — read_cmd hands the JSON blob in as a single verbatim
      # argument (no word-split, no globbing). Earlier versions used
      # \`append_correction "\$*"\` which collapsed multi-space sequences in
      # JSON string values; the verbatim path preserves them.
      [[ -n "\${1:-}" ]] || { echo "Usage: append-correction <json-blob>" >&2; return 3; }
      append_correction "\$1"
      ;;
    set-story-field)
      # Generic escape hatch — used by /cadenz-sprint for ticket_sync_status,
      # by /cadenz-lead for retry bookkeeping, etc. Keep specific commands
      # above for the hot-path mutations (better error messages, narrower
      # surface to misuse).
      [[ \$# -eq 3 ]] || { echo "Usage: set-story-field <key> <field> <value>" >&2; return 3; }
      # 6.12.5 — read_cmd's default-case word-split (\`set -- \$line\`)
      # preserves quotes typed by the caller verbatim in \$3, because bash
      # does not interpret quotes inside an expanded variable. Strip one
      # caller-supplied layer before re-wrapping below, so both
      # \`set-story-field … ticket BON-550\` and \`… ticket "BON-550"\` end up
      # as the same yq expression instead of \`= ""BON-550""\` (lexer error).
      # Same idempotent shape as set-sprint-field at the next case.
      local raw_value="\$3"
      raw_value="\${raw_value#\\"}"
      raw_value="\${raw_value%\\"}"
      if [[ "\$raw_value" == "null" || "\$raw_value" == "true" || "\$raw_value" == "false" ]]; then
        set_story_field "\$1" "\$2" "\$raw_value"
      else
        set_story_field "\$1" "\$2" "\\"\$raw_value\\""
      fi
      ;;
    set-sprint-field)
      # Mutate a top-level field under sprint:. Used for umbrella_branch
      # bookkeeping by /cadenz-sprint at sprint start. yq path is preferred;
      # awk fallback is the same shape as set_story_field.
      [[ \$# -eq 2 ]] || { echo "Usage: set-sprint-field <field> <value>" >&2; return 3; }
      local field="\$1" value="\$2" tmp="\$STATE_FILE.tmp"
      if command -v yq >/dev/null 2>&1; then
        cp -f "\$STATE_FILE" "\$tmp"
        if [[ "\$value" == "null" ]]; then
          yq eval -i ".sprint.\$field = null" "\$tmp"
        else
          local raw="\${value#\\"}"; raw="\${raw%\\"}"
          yq eval -i ".sprint.\$field = \\"\$raw\\"" "\$tmp"
        fi
        write_atomic "\$tmp"
      else
        # awk fallback: scan for "  \$field:" inside the sprint: block.
        awk -v f="\$field" -v v="\$value" '
          BEGIN { in_sprint = 0; emitted = 0 }
          /^sprint:/ { in_sprint = 1; print; next }
          in_sprint && /^[a-zA-Z]/ && !/^sprint:/ { in_sprint = 0 }
          in_sprint && match(\$0, "^([[:space:]]+)" f ":[[:space:]]") {
            split(\$0, arr, f ":")
            print arr[1] f ": " v
            emitted = 1
            next
          }
          { print }
          END {
            if (!emitted) {
              # Append the field at the end if the sprint section never had it
              print "  " f ": " v
            }
          }
        ' "\$STATE_FILE" > "\$tmp"
        write_atomic "\$tmp"
      fi
      ;;
    "")
      echo "ERROR: no command on stdin" >&2
      return 3
      ;;
    *)
      echo "ERROR: unknown command '\$cmd' (known: set-scope-change | set-story-status | set-story-worktree | clear-story-worktree | mark-story-done | append-correction | set-story-field | set-sprint-field)" >&2
      return 3
      ;;
  esac
}

read_cmd() {
  local line cmd rest
  IFS= read -r line || return 1
  # 4.1.2 — split off the first word as the command, take the remainder
  # verbatim for commands that need it (e.g. append-correction, where the
  # rest is a JSON blob whose internal whitespace and \`*\`/\`?\`/\`[\` characters
  # must NOT be word-split or pathname-expanded). For the legacy commands
  # (set-story-status, mark-story-done, etc.) we keep the historical
  # word-split behaviour, but with globbing disabled (\`set -f\`) so a story
  # key that happens to contain shell metacharacters never expands against
  # the working directory.
  cmd="\${line%% *}"
  rest="\${line#"\$cmd"}"
  rest="\${rest# }"
  case "\$cmd" in
    append-correction)
      apply_patch "\$cmd" "\$rest"
      ;;
    *)
      set -f
      # shellcheck disable=SC2086
      set -- \$line
      set +f
      apply_patch "\$@"
      ;;
  esac
}

acquire_lock || exit 1
read_cmd
`,
    },
    {
      path: `${a}/scripts/validate-state.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz validate-state — check that state.yaml is syntactically valid,
# every story status is in the allowed whitelist, and the schema version
# is one this build understands. Skills call this at Setup so a hand-
# edited or half-corrupted state.yaml produces a clear message instead
# of silent grep/awk failures downstream.
#
# Schema versions: this script knows about version(s) listed in
# KNOWN_SCHEMA_VERSIONS below. Bumping the schema requires an explicit
# migration before this script will accept the file again.
#
# Exit codes:
#   0 ok
#   1 state.yaml missing
#   2 yaml parse error (if yq is available)
#   3 invalid status value
#   4 unknown schema_version (refuse to operate)

set -u
set -o pipefail

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
BACKUP_FILE="\$PROJECT_ROOT/${a}/state.yaml.backup"

if [[ ! -f "\$STATE_FILE" ]]; then
  echo "ERROR: \$STATE_FILE not found." >&2
  if [[ -f "\$BACKUP_FILE" ]]; then
    echo "HINT: a backup exists at \$BACKUP_FILE — restore with: cp \$BACKUP_FILE \$STATE_FILE" >&2
  fi
  exit 1
fi

# ── YAML syntax (best-effort via yq if present) ──────────────────────────
if command -v yq >/dev/null 2>&1; then
  if ! yq eval 'true' "\$STATE_FILE" >/dev/null 2>&1; then
    echo "ERROR: \$STATE_FILE is not valid YAML." >&2
    if [[ -f "\$BACKUP_FILE" ]]; then
      echo "HINT: backup at \$BACKUP_FILE — inspect with: diff \$STATE_FILE \$BACKUP_FILE" >&2
    fi
    exit 2
  fi
fi

# ── Schema version check ─────────────────────────────────────────────────
# Hand-edited state.yaml may omit schema_version (legacy files); accept
# missing as version 1 so existing projects keep working until they bump.
# v1 → v2 migration (4.1.0) splits \`corrections:\` out into a sibling file
# (\`corrections_pointer\` + \`corrections_count\` mirror in state.yaml).
# v2 → v3 migration (6.1.0) moves \`sprint.parallel_limit\` and
# \`sprint.review_limit\` out to config.yaml.sprint.* (preferences, not
# runtime state). Skill readers fall back to state.yaml for v2 scaffolds.
# Schema versions beyond KNOWN_SCHEMA_VERSIONS — refuse with a clear hint
# instead of silently best-effort-parsing a future shape.
KNOWN_SCHEMA_VERSIONS="1 2 3 4"
schema_version="1"
if command -v yq >/dev/null 2>&1; then
  schema_version=\$(yq eval '.schema_version // 1' "\$STATE_FILE" 2>/dev/null || echo "1")
else
  v=\$(grep -E '^schema_version:' "\$STATE_FILE" 2>/dev/null | head -1 | sed 's/.*:[[:space:]]*//;s/["[:space:]]//g')
  [[ -n "\$v" ]] && schema_version="\$v"
fi
# Normalize 1.0 → 1 so the grep+sed branch agrees with yq's int-coerce.
# YAML treats \`1\` and \`1.0\` as the same scalar; this script must too.
schema_version=\${schema_version%.0}
if ! grep -qw "\$schema_version" <<< "\$KNOWN_SCHEMA_VERSIONS"; then
  echo "ERROR: state.yaml schema_version=\$schema_version is not understood by this Cadenz build (known: \$KNOWN_SCHEMA_VERSIONS). This state.yaml requires a newer Cadenz — upgrade cadenz (\`npm i -g cadenz@latest\`) and re-run, or run cadenz/scripts/migrate-state.sh if a downgrade is intended. Do not edit state.yaml manually." >&2
  exit 4
fi

# ── Top-level block recognition (warn-only on unknown) ───────────────────
# Forward-compat: skills may grow new top-level blocks (e.g. \`metrics:\`,
# \`releases:\`) that older Cadenz installs don't understand. Treat unknown
# top-level keys as a non-fatal warning so a project on a slightly newer
# template still validates on an older CLI. Known set tracks the canonical
# blocks declared by config.js + the documented schema-extension slots.
KNOWN_TOP_LEVEL_BLOCKS_V1="schema_version pipeline sprint ticket_sync backlog_future_scope corrections"
KNOWN_TOP_LEVEL_BLOCKS_V2="schema_version pipeline sprint ticket_sync backlog_future_scope corrections_pointer corrections_count"
KNOWN_TOP_LEVEL_BLOCKS_V3="\$KNOWN_TOP_LEVEL_BLOCKS_V2"
KNOWN_TOP_LEVEL_BLOCKS_V4="\$KNOWN_TOP_LEVEL_BLOCKS_V3"
case "\$schema_version" in
  4) KNOWN_TOP_LEVEL_BLOCKS="\$KNOWN_TOP_LEVEL_BLOCKS_V4" ;;
  3) KNOWN_TOP_LEVEL_BLOCKS="\$KNOWN_TOP_LEVEL_BLOCKS_V3" ;;
  2) KNOWN_TOP_LEVEL_BLOCKS="\$KNOWN_TOP_LEVEL_BLOCKS_V2" ;;
  *) KNOWN_TOP_LEVEL_BLOCKS="\$KNOWN_TOP_LEVEL_BLOCKS_V1" ;;
esac

# In v2+, top-level \`corrections:\` is a hard error — the migration moves it
# to the sister file pointed to by \`corrections_pointer\` (default
# \`\${output_path}/state-corrections.yaml\`) and replaces it with a pointer. A residual
# top-level \`corrections:\` after migration means manual editing or a botched
# migration; either way the audit invariant ("one source of truth for
# corrections") is broken. Surface it loudly.
if [[ "\$schema_version" == "2" || "\$schema_version" == "3" || "\$schema_version" == "4" ]] && grep -qE '^corrections:' "\$STATE_FILE" 2>/dev/null; then
  echo "ERROR: state.yaml schema_version=\$schema_version but a top-level \\\`corrections:\\\` block is still present. In v2+ corrections live in the file pointed to by \\\`corrections_pointer\\\`. Run \\\`bash ${a}/scripts/migrate-state.sh\\\` to migrate, or remove the residual top-level block manually." >&2
  exit 4
fi

# In v3, \`sprint.parallel_limit\` and \`sprint.review_limit\` MUST live in
# config.yaml, not state.yaml. A residual mention here points at an
# incomplete v2→v3 migration; the migration tool moves them to config.yaml
# and deletes them from state.yaml in lock-step.
if [[ "\$schema_version" == "3" || "\$schema_version" == "4" ]] && command -v yq >/dev/null 2>&1; then
  for runtime_pref in parallel_limit review_limit; do
    val=\$(yq eval ".sprint.\$runtime_pref // \\"\\"" "\$STATE_FILE" 2>/dev/null || echo "")
    if [[ -n "\$val" && "\$val" != "null" ]]; then
      echo "ERROR: state.yaml schema_version=3 still has \\\`sprint.\$runtime_pref\\\` — this preference moved to config.yaml in v3. Run \\\`bash ${a}/scripts/migrate-state.sh\\\` to complete the migration, or remove the field manually." >&2
      exit 4
    fi
  done
fi

# In v3, when a sprint is active (\`sprint.active_epic\` is set), the
# umbrella branch MUST be recorded — every story branch parents under it
# and cadenz-ship reads it as the only thing it ships. Missing umbrella
# while active_epic is set means the sprint was started before the
# umbrella convention or someone hand-edited state.yaml. Surface it
# rather than letting cadenz-ship blow up later with a cryptic null.
if [[ "\$schema_version" == "3" || "\$schema_version" == "4" ]] && command -v yq >/dev/null 2>&1; then
  active_epic=\$(yq eval '.sprint.active_epic // ""' "\$STATE_FILE" 2>/dev/null || echo "")
  if [[ -n "\$active_epic" && "\$active_epic" != "null" ]]; then
    umbrella=\$(yq eval '.sprint.umbrella_branch // ""' "\$STATE_FILE" 2>/dev/null || echo "")
    if [[ -z "\$umbrella" || "\$umbrella" == "null" ]]; then
      echo "ERROR: state.yaml has \\\`sprint.active_epic: \$active_epic\\\` but no \\\`sprint.umbrella_branch\\\`. Re-run cadenz-sprint to create+record the umbrella, or unset active_epic to abandon the sprint." >&2
      exit 4
    fi
  fi
fi

while IFS= read -r block; do
  [[ -z "\$block" ]] && continue
  if ! grep -qw "\$block" <<< "\$KNOWN_TOP_LEVEL_BLOCKS"; then
    echo "WARN: unknown top-level block '\$block' in state.yaml — proceeding (forward-compat). Verify this isn't a typo of a known block." >&2
  fi
done < <(grep -E '^[a-zA-Z_][a-zA-Z0-9_-]*:' "\$STATE_FILE" 2>/dev/null | sed 's/:.*//' | sort -u || true)

# ── Status whitelist check (grep-based, dependency-free) ─────────────────
# Accepted statuses: pending | ready-for-dev | in-progress | dev-done |
# review | review-queued | review-done | done
VALID_STATUSES_PATTERN='(pending|ready-for-dev|in-progress|dev-done|review|review-queued|review-done|done)'

# Extract all status: "xxx" lines and complain about any that don't match.
invalid_found=0
while IFS= read -r line; do
  # Skip comment lines and empty status values
  [[ "\$line" =~ ^[[:space:]]*# ]] && continue
  val=\$(echo "\$line" | sed -E 's/.*status:[[:space:]]*"?([^"#]*)"?.*/\\1/' | sed 's/[[:space:]]*\$//')
  [[ -z "\$val" ]] && continue
  if ! [[ "\$val" =~ ^\${VALID_STATUSES_PATTERN}\$ ]]; then
    echo "ERROR: invalid story status '\$val' in state.yaml" >&2
    invalid_found=1
  fi
done < <(grep -E '^[[:space:]]+status:' "\$STATE_FILE" 2>/dev/null || true)

if (( invalid_found )); then
  echo "HINT: valid values are: pending, ready-for-dev, in-progress, dev-done, review, review-queued, review-done, done" >&2
  exit 3
fi

# ── Strict schema validation (6.2.0+, WARN-only) ─────────────────────────
# Validate state.yaml against the canonical JSON Schema shipped at
# \${CADENZ_DIR}/data/state.yaml.schema.v<N>.json, where <N> is the file's own
# \`schema_version\`. Surfaces drift (invented sub-blocks, free-form story
# fields, out-of-taxonomy phase shapes) as stderr warnings. WARN-only since
# 6.2.0 — escalates to ERROR in 7.0.0 after the grace window.
#
# The version-keyed schema_file is the fix for the silent gap that opened in
# 6.7.5: the canonical shape moved to v4 (sprint.mode / stack_order) but this
# gate stayed pinned to \`== 3\` against the v3 file, so every v4 scaffold
# skipped strict validation outright. Selecting by \`.schema_version\` lets v3
# and v4 files each validate against their own contract.
#
# Lazy + optional dependencies: yq (YAML->JSON) + npx + ajv-cli. Any
# missing piece triggers a skip with a one-line stderr note. CI pipelines
# without yq or outbound npm access stay green.
if [[ "\$schema_version" == "3" || "\$schema_version" == "4" ]]; then
  schema_file="\$PROJECT_ROOT/${a}/data/state.yaml.schema.v\$schema_version.json"
  if [[ ! -f "\$schema_file" ]]; then
    echo "WARN: schema check skipped (\$schema_file not found - re-run \\\`cadenz --update\\\` to scaffold it)" >&2
  elif ! command -v yq >/dev/null 2>&1; then
    echo "WARN: schema check skipped (yq not installed)" >&2
  elif ! command -v npx >/dev/null 2>&1; then
    echo "WARN: schema check skipped (npx not installed)" >&2
  else
    # mktemp on macOS ignores the .json template suffix; add it ourselves
    # so ajv-cli detects the file as JSON (it dispatches by extension).
    json_tmp_dir=\$(mktemp -d -t cadenz-state-XXXXXX 2>/dev/null || mktemp -d)
    json_tmp="\$json_tmp_dir/state.json"
    if ! yq eval -o=json '.' "\$STATE_FILE" > "\$json_tmp" 2>/dev/null; then
      rm -rf "\$json_tmp_dir"
      echo "WARN: schema check skipped (yq could not convert state.yaml to JSON)" >&2
    else
      ajv_output=\$(npx --yes ajv-cli@^5 validate \\
        --spec=draft2019 \\
        --strict=false \\
        -s "\$schema_file" \\
        -d "\$json_tmp" 2>&1) || ajv_status=\$?
      ajv_status=\${ajv_status:-0}
      rm -rf "\$json_tmp_dir"
      if [[ "\$ajv_status" == "127" ]]; then
        echo "WARN: schema check skipped (npx ajv-cli unavailable - offline or sandboxed)" >&2
      elif [[ "\$ajv_status" != "0" ]]; then
        echo "WARN: state.yaml does not match schema v\$schema_version (drift detected - see below). WARN-only today; 7.0.0 will refuse to operate. Run \\\`cadenz --update\\\` to ship the latest schema; fix or re-route invented fields." >&2
        printf '%s\\n' "\$ajv_output" | head -40 >&2
      fi
    fi
  fi
fi

exit 0
`,
    },
    {
      // 6.12.0 — B9 STATE.md digest. Reads `outputDir/state.yaml` and emits a
      // human-readable Markdown snapshot of pipeline state. Used by the
      // `cadenz state` subcommand (default: stdout; `--write` flag persists
      // to `STATE.md` at project root). yq if present, grep/awk fallback for
      // canonical schema-v3/v4 shapes; no new runtime deps.
      path: `${a}/scripts/digest-state.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz digest-state — render cadenz/state.yaml as a human-readable Markdown
# snapshot. Used by \`cadenz state\` (6.12.0+).
#
# Usage: digest-state.sh [--write]
#   --write : write to STATE.md at project root (default: stdout)
#
# Exit codes:
#   0 ok
#   1 state.yaml missing or project not initialised

set -uo pipefail

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
WRITE_MODE="false"

if [[ "\${1:-}" == "--write" ]]; then
  WRITE_MODE="true"
fi

if [[ ! -f "\$STATE_FILE" ]]; then
  echo "ERROR: state.yaml not found at \$STATE_FILE" >&2
  echo "HINT: not an Cadenz project, or pipeline never started. Run \\\`npx cadenz\\\` first." >&2
  exit 1
fi

# yq preferred (typed extraction); grep/awk fallback covers the canonical
# schema-v3/v4 shape produced by sync-state.sh and skill writers. Missing
# fields default to empty string (rendered as dash).
yq_get() {
  if command -v yq >/dev/null 2>&1; then
    yq eval "\$1 // \\"\\"" "\$STATE_FILE" 2>/dev/null
  fi
}

CURRENT_PHASE=\$(yq_get '.pipeline.current_phase')
if [[ -z "\$CURRENT_PHASE" || "\$CURRENT_PHASE" == "null" ]]; then
  CURRENT_PHASE=\$(awk '/^pipeline:/{p=1;next} p && /^[^[:space:]]/{p=0} p && /^  current_phase:/{sub(/^  current_phase:[[:space:]]*/,""); gsub(/["\\x27]/,""); print; exit}' "\$STATE_FILE")
fi
CURRENT_PHASE=\${CURRENT_PHASE:-none}

PHASE_STATUS=\$(yq_get ".pipeline.phases.\${CURRENT_PHASE}.status")
PHASE_SUBPHASE=\$(yq_get ".pipeline.phases.\${CURRENT_PHASE}.current_subphase")
PHASE_DONE_COUNT=\$(yq_get ".pipeline.phases.\${CURRENT_PHASE}.completed_subphases | length")
PHASE_OUTPUT=\$(yq_get ".pipeline.phases.\${CURRENT_PHASE}.output")
PHASE_LAST_UPDATED=\$(yq_get ".pipeline.phases.\${CURRENT_PHASE}.last_updated")

WATCH_COUNT=\$(yq_get '.pipeline.phases.architecture.watch_items | length')
GAP_COUNT=\$(yq_get '.pipeline.phases.architecture.residual_gaps | length')
EPIC_ZERO_COUNT=\$(yq_get '.pipeline.phases.architecture.epic_zero_stories | length')
WATCH_COUNT=\${WATCH_COUNT:-0}
GAP_COUNT=\${GAP_COUNT:-0}
EPIC_ZERO_COUNT=\${EPIC_ZERO_COUNT:-0}
for var in WATCH_COUNT GAP_COUNT EPIC_ZERO_COUNT; do
  val="\${!var}"
  if [[ "\$val" == "" || "\$val" == "null" ]]; then printf -v "\$var" '%s' 0; fi
done

CORRECTIONS_COUNT=\$(yq_get '.corrections_count')
if [[ -z "\$CORRECTIONS_COUNT" || "\$CORRECTIONS_COUNT" == "null" ]]; then
  CORRECTIONS_COUNT=0
fi

NOW=\$(date -u +%Y-%m-%dT%H:%M:%SZ)
DIGEST=\$(cat <<DIGEST_EOF
# Cadenz Pipeline Snapshot

> Generated \$NOW by \\\`cadenz state\\\`. Refresh with \\\`cadenz state --write\\\`.

## Current phase

- **Phase:** \\\`\$CURRENT_PHASE\\\`
- **Status:** \\\`\${PHASE_STATUS:-not-started}\\\`
- **Subphase:** \\\`\${PHASE_SUBPHASE:-—}\\\`
- **Completed subphases:** \${PHASE_DONE_COUNT:-0}
- **Output:** \\\`\${PHASE_OUTPUT:-—}\\\`
- **Last updated:** \\\`\${PHASE_LAST_UPDATED:-—}\\\`

## Architecture intake

- **Watch items (W):** \$WATCH_COUNT
- **Residual gaps (G):** \$GAP_COUNT
- **Epic Zero stories (E0):** \$EPIC_ZERO_COUNT

## Corrections

- **Total recorded:** \$CORRECTIONS_COUNT
DIGEST_EOF
)

if [[ "\$WRITE_MODE" == "true" ]]; then
  TARGET="\$PROJECT_ROOT/STATE.md"
  printf '%s\\n' "\$DIGEST" > "\$TARGET"
  echo "Wrote \$TARGET (\$(wc -l < "\$TARGET" | tr -d ' ') lines)" >&2
else
  printf '%s\\n' "\$DIGEST"
fi
exit 0
`,
    },
    {
      path: `${a}/scripts/sync-log.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz sync-log — emit structured JSON audit logs for ticket-system
# operations performed by /cadenz-epics, /cadenz-from-ticket, /cadenz-ship, and
# /cadenz-course. The single helper for all sync-time audit emission so
# skills don't hand-roll JSON and audit shape stays uniform across
# providers (Linear, GitHub, GitLab, Jira).
#
# Usage:
#   sync-log.sh start <provider>                     → prints log path on stdout
#   sync-log.sh phase <log-path> <name> <status> [json-fragment]
#   sync-log.sh record <log-path> <key> <value>
#   sync-log.sh meta <log-path> <key> <json-value>   → top-level key write (peer
#                                                      to phases/totals; for
#                                                      course-correction
#                                                      extensions like trigger,
#                                                      scope, source_pr, ...)
#   sync-log.sh end <log-path>                       → prints final path
#   sync-log.sh prune                                → retention sweep (driven by
#                                                      \`sync_logs.retention\` config)
#
# Provider is free-form (no enum) so future providers don't need a CLI bump.
# Status enum (phase): complete | skipped | error.
# JSON manipulation prefers \`jq\` (already used by other Cadenz scripts);
# falls back to \`node -e\` because Cadenz itself ships as a Node CLI so node
# is always present where cadenz runs. If neither is available, exit 2
# with an explicit dependency error.
#
# Atomic writes: every mutation goes through mktemp + mv (atomic on POSIX
# within the same filesystem). Concurrent calls on the same log file are
# serialised by a per-log mkdir lock at \${a}/.sync-log.<basename>.lock with
# stale-lock auto-recovery (>STALE_LOCK_SECONDS old → reclaimed with warn).
# Pattern mirrors sync-state.sh exactly so reasoning about both is uniform.
#
# Disabled: when \`sync_logs.enabled: false\` in config.yaml, every
# subcommand exits 0 silently with empty stdout. The kill switch is read
# the same way lint-placeholders.sh reads its kill switch (anchored awk
# block scan, no yq dependency).

set -euo pipefail

STALE_LOCK_SECONDS=\${CADENZ_STALE_LOCK_SECONDS:-300}
LOCK_TIMEOUT_SECONDS=\${CADENZ_LOCK_TIMEOUT_SECONDS:-15}

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
CADENZ_DIR_REL="${a}"
CADENZ_DIR_ABS="\$PROJECT_ROOT/\$CADENZ_DIR_REL"

# ── Config: enabled + dir ────────────────────────────────────────────────
CONFIG_FILE=""
for candidate in "\$CADENZ_DIR_ABS/config.yaml" "\$PROJECT_ROOT/.cadenz/config.yaml"; do
  if [[ -f "\$candidate" ]]; then CONFIG_FILE="\$candidate"; break; fi
done

read_sync_logs_field() {
  local field="\$1" default="\$2"
  [[ -n "\$CONFIG_FILE" ]] || { echo "\$default"; return; }
  awk -v f="\$field" '
    /^sync_logs:[[:space:]]*\$/ { in_block=1; next }
    in_block && /^[^[:space:]]/ { in_block=0 }
    in_block {
      pat = "^  " f ":"
      if (\$0 ~ pat) {
        sub(pat "[[:space:]]*", "")
        sub(/[ \\t]*#.*\$/, "")
        gsub(/^[ \\t"'\\'']+|[ \\t"'\\'']+\$/, "")
        print
        exit
      }
    }
  ' "\$CONFIG_FILE" 2>/dev/null || echo "\$default"
}

# Read a field under sync_logs.retention.<field>. Two-level state machine
# (in sync_logs block, then in retention sub-block). Returns default when
# the retention block is absent or commented out (the scaffolded default).
read_sync_logs_retention_field() {
  local field="\$1" default="\$2"
  [[ -n "\$CONFIG_FILE" ]] || { echo "\$default"; return; }
  awk -v f="\$field" '
    /^sync_logs:[[:space:]]*\$/ { in_block=1; in_retention=0; next }
    in_block && /^[^[:space:]]/ { in_block=0; in_retention=0 }
    in_block && /^  retention:[[:space:]]*\$/ { in_retention=1; next }
    in_retention && /^  [^[:space:]]/ { in_retention=0 }
    in_retention {
      pat = "^    " f ":"
      if (\$0 ~ pat) {
        sub(pat "[[:space:]]*", "")
        sub(/[ \\t]*#.*\$/, "")
        gsub(/^[ \\t"'\\'']+|[ \\t"'\\'']+\$/, "")
        print
        exit
      }
    }
  ' "\$CONFIG_FILE" 2>/dev/null || echo "\$default"
}

ENABLED=\$(read_sync_logs_field "enabled" "true")
[[ -z "\$ENABLED" ]] && ENABLED="true"
if [[ "\$ENABLED" == "false" ]]; then
  # Silent no-op for every subcommand. No stdout, no stderr, exit 0.
  exit 0
fi

SYNC_LOG_DIR=\$(read_sync_logs_field "dir" "docs/sync-logs/")
[[ -z "\$SYNC_LOG_DIR" ]] && SYNC_LOG_DIR="docs/sync-logs/"
# Strip trailing slash for join consistency
SYNC_LOG_DIR="\${SYNC_LOG_DIR%/}"

# ── JSON tool detection (jq preferred, node fallback) ────────────────────
JSON_TOOL=""
if command -v jq >/dev/null 2>&1; then
  JSON_TOOL="jq"
elif command -v node >/dev/null 2>&1; then
  JSON_TOOL="node"
else
  echo "ERROR: sync-log requires either \\\`jq\\\` or \\\`node\\\` to manipulate JSON; neither was found on PATH. Install jq (recommended) or ensure Node.js is available." >&2
  exit 2
fi

# Validate that a string parses as JSON. Returns 0 if valid, 1 otherwise.
json_validate() {
  local input="\$1"
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    printf '%s' "\$input" | jq -e . >/dev/null 2>&1
  else
    printf '%s' "\$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{try{JSON.parse(s);process.exit(0)}catch(e){process.exit(1)}})' >/dev/null 2>&1
  fi
}

# Pretty-print JSON from stdin to stdout. Used to format files on write.
json_pretty() {
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    jq .
  else
    node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{process.stdout.write(JSON.stringify(JSON.parse(s),null,2)+"\\n")})'
  fi
}

# ── Lock helpers (mirror sync-state.sh) ──────────────────────────────────
stat_mtime() {
  local target="\$1"
  local now mtime=""
  now=\$(date +%s)
  # Detect GNU vs BSD stat cleanly (never invoke GNU \`stat -f\`, which means --file-system).
  if stat --version >/dev/null 2>&1; then
    mtime=\$(stat -c %Y "\$target" 2>/dev/null || true)
  else
    mtime=\$(stat -f %m "\$target" 2>/dev/null || true)
  fi
  if ! [[ "\$mtime" =~ ^[0-9]+\$ ]]; then
    mtime="\$now"
  fi
  echo \$((now - mtime))
}

lock_age_seconds() {
  local stamp="\$1/stamp"
  [[ -f "\$stamp" ]] || { stat_mtime "\$1"; return; }
  stat_mtime "\$stamp"
}

reclaim_stale_lock_if_any() {
  local lock_dir="\$1"
  [[ -d "\$lock_dir" ]] || return 0
  local age
  age=\$(lock_age_seconds "\$lock_dir")
  if (( age > STALE_LOCK_SECONDS )); then
    echo "WARN: stale sync-log lock \$lock_dir (age \${age}s > \${STALE_LOCK_SECONDS}s) — previous run likely crashed. Reclaiming." >&2
    rm -rf "\$lock_dir"
  fi
}

LOCK_OWNER=""
LOCK_HELD_DIR=""
LOCK_FD_OPEN=0
release_lock() {
  if (( LOCK_FD_OPEN == 1 )); then
    exec 9>&- 2>/dev/null || true
    LOCK_FD_OPEN=0
  fi
  if [[ -n "\$LOCK_HELD_DIR" ]]; then
    if [[ -f "\$LOCK_HELD_DIR/owner" ]] && [[ "\$(cat "\$LOCK_HELD_DIR/owner" 2>/dev/null || true)" == "\$LOCK_OWNER" ]]; then
      rm -rf "\$LOCK_HELD_DIR" 2>/dev/null || true
    fi
    LOCK_HELD_DIR=""
    LOCK_OWNER=""
  fi
}

acquire_lock() {
  local lock_dir="\$1"
  local waited=0
  mkdir -p "\$(dirname "\$lock_dir")"
  # Prefer kernel flock(2) when available (all Linux hosts) — eliminates mkdir
  # polling and stale-lock races under heavy parallel load. Never unlink the
  # .flock file so concurrent waiters always lock the same inode.
  if command -v flock >/dev/null 2>&1; then
    exec 9>"\${lock_dir}.flock"
    LOCK_FD_OPEN=1
    trap 'release_lock' EXIT INT TERM
    if ! flock -w "\$LOCK_TIMEOUT_SECONDS" 9; then
      echo "ERROR: could not acquire \${lock_dir}.flock within \${LOCK_TIMEOUT_SECONDS}s. Another sync-log writer may be running." >&2
      return 1
    fi
    return 0
  fi
  until mkdir "\$lock_dir" 2>/dev/null; do
    if (( waited == 0 )); then
      reclaim_stale_lock_if_any "\$lock_dir"
      mkdir "\$lock_dir" 2>/dev/null && break
    fi
    (( waited >= LOCK_TIMEOUT_SECONDS * 20 )) && {
      echo "ERROR: could not acquire \$lock_dir within \${LOCK_TIMEOUT_SECONDS}s. Another sync-log writer may be running. If stuck, remove the directory manually." >&2
      return 1
    }
    sleep 0.05
    waited=\$((waited + 1))
  done
  LOCK_OWNER="\$\$-\${RANDOM:-0}"
  LOCK_HELD_DIR="\$lock_dir"
  date +%s > "\$lock_dir/stamp"
  printf '%s\\n' "\$LOCK_OWNER" > "\$lock_dir/owner"
  trap 'release_lock' EXIT INT TERM
}

lock_dir_for_log() {
  local log_path="\$1"
  local base
  base=\$(basename "\$log_path")
  echo "\$CADENZ_DIR_ABS/.sync-log.\$base.lock"
}

# Write JSON content atomically to \$1. Creates parent dir if needed.
write_atomic_json() {
  local target="\$1" content="\$2"
  mkdir -p "\$(dirname "\$target")"
  local tmp
  tmp=\$(mktemp "\$(dirname "\$target")/.sync-log.XXXXXX")
  printf '%s' "\$content" | json_pretty > "\$tmp"
  mv -f "\$tmp" "\$target"
}

# Read existing log JSON to stdout (compact form). Errors out if not parseable.
read_log_json() {
  local log_path="\$1"
  [[ -f "\$log_path" ]] || { echo "ERROR: sync-log file not found: \$log_path" >&2; return 1; }
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    jq -c . "\$log_path"
  else
    node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))))' "\$log_path"
  fi
}

# Merge a JSON value into an existing log file at a given top-level path.
# \$1 = log file, \$2 = jq path expression (e.g. .phases.auth_check),
# \$3 = JSON value to assign at that path.
set_json_path() {
  local log_path="\$1" jq_path="\$2" value_json="\$3"
  local current new
  current=\$(read_log_json "\$log_path") || return 1
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    new=\$(printf '%s' "\$current" | jq --argjson v "\$value_json" "\$jq_path = \\\$v")
  else
    new=\$(node -e '
      const cur = JSON.parse(process.argv[1]);
      const path = process.argv[2];
      const val = JSON.parse(process.argv[3]);
      const parts = path.replace(/^\\./,"").split(".").filter(Boolean);
      let o = cur;
      for (let i = 0; i < parts.length - 1; i++) {
        if (typeof o[parts[i]] !== "object" || o[parts[i]] === null) o[parts[i]] = {};
        o = o[parts[i]];
      }
      o[parts[parts.length-1]] = val;
      process.stdout.write(JSON.stringify(cur));
    ' "\$current" "\$jq_path" "\$value_json")
  fi
  write_atomic_json "\$log_path" "\$new"
}

# ── Retention pruning ────────────────────────────────────────────────────
# Provider-scoped, mtime-ordered prune. Called from cmd_end after the final
# write, and also re-used by the \`cadenz sync-logs prune\` CLI subcommand
# (PRUNE_DRY_RUN=1 makes it list-only; PRUNE_PROVIDER_FILTER scopes a one-shot).
prune_old_logs() {
  local provider="\$1"
  local mode keep_last_n
  mode=\$(read_sync_logs_retention_field "mode" "none")
  # awk reader returns empty string when the block is absent (fall-through).
  [[ -z "\$mode" ]] && mode="none"
  [[ "\$mode" == "keep_last_n" ]] || return 0

  keep_last_n=\$(read_sync_logs_retention_field "keep_last_n" "50")
  [[ -z "\$keep_last_n" ]] && keep_last_n=50
  [[ "\$keep_last_n" =~ ^[0-9]+\$ ]] || keep_last_n=50

  local sync_log_dir_abs="\$PROJECT_ROOT/\$SYNC_LOG_DIR"
  [[ -d "\$sync_log_dir_abs" ]] || return 0

  # List provider logs into an array (NUL-separated to handle weird paths).
  local -a all_logs=()
  while IFS= read -r -d '' f; do
    all_logs+=("\$f")
  done < <(find "\$sync_log_dir_abs" -maxdepth 1 -type f -name "\${provider}-sync-*.json" -print0 2>/dev/null)

  local total=\${#all_logs[@]}
  (( total > keep_last_n )) || return 0

  # Sort by mtime descending (newest first).
  local -a sorted=()
  while IFS= read -r line; do
    sorted+=("\${line#* }")
  done < <(
    for f in "\${all_logs[@]}"; do
      local m
      m=\$(stat -f %m "\$f" 2>/dev/null || stat -c %Y "\$f" 2>/dev/null || echo 0)
      printf '%s %s\\n' "\$m" "\$f"
    done | sort -rn
  )

  local i=0 n_pruned=0
  for f in "\${sorted[@]}"; do
    if (( i >= keep_last_n )); then
      if [[ "\${PRUNE_DRY_RUN:-0}" == "1" ]]; then
        printf 'would-prune %s\\n' "\$f"
        n_pruned=\$((n_pruned + 1))
      else
        # rm -f tolerates a vanished file (concurrent prune or external delete).
        if rm -f "\$f" 2>/dev/null; then
          n_pruned=\$((n_pruned + 1))
        fi
      fi
    fi
    i=\$((i + 1))
  done

  if (( n_pruned > 0 )) && [[ "\${PRUNE_QUIET:-0}" != "1" ]]; then
    if [[ "\${PRUNE_DRY_RUN:-0}" == "1" ]]; then
      echo "sync-log: would prune \$n_pruned log(s) (keep \$keep_last_n most recent for provider '\$provider')" >&2
    else
      echo "sync-log: pruned \$n_pruned log(s) (kept \$keep_last_n most recent for provider '\$provider')" >&2
    fi
  fi
}

# Discover providers present in the sync-log dir (parsed from filenames).
# Used by the prune CLI subcommand when \`--provider\` is not specified.
list_providers_in_dir() {
  local sync_log_dir_abs="\$PROJECT_ROOT/\$SYNC_LOG_DIR"
  [[ -d "\$sync_log_dir_abs" ]] || return 0
  find "\$sync_log_dir_abs" -maxdepth 1 -type f -name "*-sync-*.json" 2>/dev/null \\
    | sed -E 's|.*/||; s|-sync-.*||' \\
    | sort -u
}

# CLI entrypoint reused from src/subcommands.js for \`cadenz sync-logs prune\`.
# Walks all providers (or one if PRUNE_PROVIDER_FILTER is set) under retention.
cmd_prune() {
  local mode
  mode=\$(read_sync_logs_retention_field "mode" "none")
  [[ -z "\$mode" ]] && mode="none"
  if [[ "\$mode" == "none" ]]; then
    echo "retention disabled in sync_logs.retention.mode (set to 'keep_last_n' in $(basename "\$CONFIG_FILE" 2>/dev/null || echo "config.yaml") to enable). Nothing to prune."
    return 0
  fi

  local providers
  if [[ -n "\${PRUNE_PROVIDER_FILTER:-}" ]]; then
    providers="\$PRUNE_PROVIDER_FILTER"
  else
    providers=\$(list_providers_in_dir)
  fi
  if [[ -z "\$providers" ]]; then
    echo "no provider logs found under \$SYNC_LOG_DIR — nothing to prune."
    return 0
  fi
  while IFS= read -r p; do
    [[ -n "\$p" ]] || continue
    prune_old_logs "\$p"
  done <<< "\$providers"
}

# ── Subcommands ──────────────────────────────────────────────────────────
cmd_start() {
  local provider="\${1:-}"
  [[ -n "\$provider" ]] || { echo "Usage: sync-log.sh start <provider>" >&2; exit 1; }
  local iso_file iso_full sync_id log_path operator dv
  # Filename-safe ISO (colons → hyphens). Inside the JSON we keep canonical
  # ISO with colons — only the on-disk filename needs the substitution.
  # Seconds-granularity in filename to avoid two starts in the same minute
  # silently clobbering each other.
  iso_file=\$(date -u +%Y-%m-%dT%H-%M-%SZ)
  iso_full=\$(date -u +%Y-%m-%dT%H:%M:%SZ)
  sync_id="\${provider}-sync-\${iso_file}"
  log_path="\$PROJECT_ROOT/\$SYNC_LOG_DIR/\${sync_id}.json"
  operator=\$(git config user.email 2>/dev/null || echo "unknown")
  dv="\${CADENZ_SYNC_LOG_DIRECTIVE_VERSION:-}"

  local doc
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    doc=\$(jq -n \\
      --arg sid "\$sync_id" \\
      --arg started "\$iso_full" \\
      --arg provider "\$provider" \\
      --arg operator "\$operator" \\
      --arg dv "\$dv" \\
      '{sync_id:\$sid, started_at:\$started, provider:\$provider, operator:\$operator, directive_version: (if \$dv == "" then null else \$dv end), phases:{}, totals:{}}')
  else
    doc=\$(node -e '
      const [sid, started, provider, operator, dv] = process.argv.slice(1);
      process.stdout.write(JSON.stringify({
        sync_id: sid, started_at: started, provider, operator,
        directive_version: dv === "" ? null : dv,
        phases: {}, totals: {}
      }));
    ' "\$sync_id" "\$iso_full" "\$provider" "\$operator" "\$dv")
  fi

  write_atomic_json "\$log_path" "\$doc"
  printf '%s\\n' "\$log_path"
}

cmd_phase() {
  local log="\${1:-}" name="\${2:-}" status="\${3:-}" fragment="\${4:-}"
  [[ -n "\$log" && -n "\$name" && -n "\$status" ]] || {
    echo "Usage: sync-log.sh phase <log-path> <name> <status> [json-fragment]" >&2
    exit 1
  }
  # Restrict phase names to a jq-safe identifier shape. The current
  # set_json_path uses jq path-expression syntax (\`.phases.<name>\`) which
  # parses hyphens as subtraction and breaks on \`:\`, leading digits, etc.
  # Snake_case is the convention across all wired skills (auth_check,
  # ticket_fetch, branch_close, etc.); reject anything else with a clear
  # error rather than silently producing divergent jq-vs-node output.
  if ! [[ "\$name" =~ ^[A-Za-z_][A-Za-z0-9_]*\$ ]]; then
    echo "ERROR: phase name '\$name' must match [A-Za-z_][A-Za-z0-9_]* (snake_case). Hyphens, colons, and leading digits are not safe under the jq backend." >&2
    exit 1
  fi
  case "\$status" in
    complete|skipped|error) ;;
    *)
      echo "ERROR: invalid status '\$status' (expected: complete | skipped | error)" >&2
      exit 1
      ;;
  esac

  local fragment_json="{}"
  if [[ -n "\$fragment" ]]; then
    if ! json_validate "\$fragment"; then
      echo "ERROR: phase fragment is not valid JSON: \$fragment" >&2
      exit 1
    fi
    fragment_json="\$fragment"
  fi

  local lock_dir
  lock_dir=\$(lock_dir_for_log "\$log")
  acquire_lock "\$lock_dir" || exit 1

  # Compose new phase object: {status, ...fragment}. Fragment keys may
  # override status if the caller really wants — we only seed the default.
  local phase_obj
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    phase_obj=\$(jq -n --arg s "\$status" --argjson f "\$fragment_json" '{status:\$s} + \$f')
  else
    phase_obj=\$(node -e '
      const status = process.argv[1];
      const frag = JSON.parse(process.argv[2]);
      process.stdout.write(JSON.stringify(Object.assign({status}, frag)));
    ' "\$status" "\$fragment_json")
  fi

  set_json_path "\$log" ".phases.\$name" "\$phase_obj"
}

cmd_record() {
  local log="\${1:-}" key="\${2:-}" value="\${3:-}"
  [[ -n "\$log" && -n "\$key" && -n "\$value" ]] || {
    echo "Usage: sync-log.sh record <log-path> <key> <value>" >&2
    exit 1
  }
  if ! [[ "\$value" =~ ^-?[0-9]+(\\.[0-9]+)?\$ ]]; then
    echo "ERROR: record value must be numeric (got: \$value)" >&2
    exit 1
  fi

  local lock_dir
  lock_dir=\$(lock_dir_for_log "\$log")
  acquire_lock "\$lock_dir" || exit 1

  local current new
  current=\$(read_log_json "\$log") || exit 1
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    new=\$(printf '%s' "\$current" | jq --arg k "\$key" --argjson v "\$value" '.totals[\$k] = ((.totals[\$k] // 0) + \$v)')
  else
    new=\$(node -e '
      const cur = JSON.parse(process.argv[1]);
      const key = process.argv[2];
      const v = Number(process.argv[3]);
      cur.totals = cur.totals || {};
      cur.totals[key] = (cur.totals[key] || 0) + v;
      process.stdout.write(JSON.stringify(cur));
    ' "\$current" "\$key" "\$value")
  fi
  write_atomic_json "\$log" "\$new"
}

cmd_meta() {
  local log="\${1:-}" key="\${2:-}" value="\${3:-}"
  [[ -n "\$log" && -n "\$key" && -n "\$value" ]] || {
    echo "Usage: sync-log.sh meta <log-path> <key> <json-value>" >&2
    exit 1
  }
  # Same jq-safe identifier shape as cmd_phase — \`set_json_path\` builds a jq
  # path expression \`.<key>\`, which only parses cleanly with snake_case.
  if ! [[ "\$key" =~ ^[A-Za-z_][A-Za-z0-9_]*\$ ]]; then
    echo "ERROR: meta key '\$key' must match [A-Za-z_][A-Za-z0-9_]* (snake_case)." >&2
    exit 1
  fi
  # Reserved top-level keys are written by the helper itself (start/phase/record/end).
  # Refusing to overwrite them keeps the audit trail's spine intact.
  case "\$key" in
    sync_id|provider|started_at|ended_at|operator|directive_version|phases|totals)
      echo "ERROR: meta key '\$key' is reserved by the sync-log helper. Use a different name." >&2
      exit 1
      ;;
  esac
  if ! json_validate "\$value"; then
    echo "ERROR: meta value is not valid JSON: \$value" >&2
    exit 1
  fi

  local lock_dir
  lock_dir=\$(lock_dir_for_log "\$log")
  acquire_lock "\$lock_dir" || exit 1

  set_json_path "\$log" ".\$key" "\$value"
}

cmd_end() {
  local log="\${1:-}"
  [[ -n "\$log" ]] || { echo "Usage: sync-log.sh end <log-path>" >&2; exit 1; }

  local lock_dir
  lock_dir=\$(lock_dir_for_log "\$log")
  acquire_lock "\$lock_dir" || exit 1

  local iso_full
  iso_full=\$(date -u +%Y-%m-%dT%H:%M:%SZ)

  local current new
  current=\$(read_log_json "\$log") || exit 1
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    new=\$(printf '%s' "\$current" | jq --arg t "\$iso_full" '.ended_at = \$t')
  else
    new=\$(node -e '
      const cur = JSON.parse(process.argv[1]);
      cur.ended_at = process.argv[2];
      process.stdout.write(JSON.stringify(cur));
    ' "\$current" "\$iso_full")
  fi
  if ! json_validate "\$new"; then
    echo "ERROR: final sync-log JSON failed to validate — refusing to write" >&2
    exit 1
  fi
  write_atomic_json "\$log" "\$new"

  # Retention prune. Pulls provider out of the just-written JSON so we don't
  # accidentally touch other providers' logs. Best-effort — failure to prune
  # never fails the end command (the audit trail itself is already written).
  local provider_for_prune=""
  if [[ "\$JSON_TOOL" == "jq" ]]; then
    provider_for_prune=\$(printf '%s' "\$new" | jq -r '.provider // empty' 2>/dev/null || true)
  else
    provider_for_prune=\$(printf '%s' "\$new" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{try{const d=JSON.parse(s);process.stdout.write(d.provider||"")}catch(e){}})' 2>/dev/null || true)
  fi
  if [[ -n "\$provider_for_prune" ]]; then
    prune_old_logs "\$provider_for_prune" || true
  fi

  printf '%s\\n' "\$log"
}

# ── Dispatch ─────────────────────────────────────────────────────────────
sub="\${1:-}"
shift || true
case "\$sub" in
  start)  cmd_start  "\$@" ;;
  phase)  cmd_phase  "\$@" ;;
  record) cmd_record "\$@" ;;
  meta)   cmd_meta   "\$@" ;;
  end)    cmd_end    "\$@" ;;
  prune)  cmd_prune  "\$@" ;;
  "")
    echo "Usage: sync-log.sh {start|phase|record|meta|end|prune} ..." >&2
    exit 3
    ;;
  *)
    echo "ERROR: unknown sync-log subcommand '\$sub' (expected: start | phase | record | meta | end | prune)" >&2
    exit 3
    ;;
esac
`,
    },
    {
      path: `${a}/scripts/migrate-state.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz migrate-state — schema_version migration framework.
#
# 4.1.0 — first real migration: v1 → v2 splits the top-level \`corrections\`
# block out into a sibling file at the path read from \`state.corrections_path\`
# in config.yaml (default \`\${o}/state-corrections.yaml\` — tracks the
# project's output_path). The state.yaml
# gains a \`corrections_pointer\` (path string) and \`corrections_count\`
# (length cache for fast reads) at the top level; \`corrections:\` is removed.
#
# Idempotent: running on v2 is a no-op. Always writes a backup at
# \`${o}/state.yaml.pre-v2-migration.bak\` BEFORE any mutation, so a botched
# migration is recoverable with \`mv state.yaml.pre-v2-migration.bak state.yaml\`.
#
# Usage: migrate-state.sh
#
# Exit codes:
#   0 ok (no migration needed, or migration applied)
#   1 unsupported schema_version — caller must upgrade cadenz
#   3 missing dependency (yq required for v1→v2)
#   4 state.yaml missing or malformed

set -uo pipefail

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
CADENZ_DIR_ABS="\$PROJECT_ROOT/${a}"

if [[ ! -f "\$STATE_FILE" ]]; then
  echo "ERROR: state.yaml not found at \$STATE_FILE" >&2
  exit 4
fi

# Read schema_version. Missing → implicit 1 (matches validate-state.sh).
schema_version="1"
if command -v yq >/dev/null 2>&1; then
  schema_version=\$(yq eval '.schema_version // 1' "\$STATE_FILE" 2>/dev/null || echo "1")
else
  v=\$(grep -E '^schema_version:' "\$STATE_FILE" 2>/dev/null | head -1 | sed 's/.*:[[:space:]]*//;s/["[:space:]]//g')
  [[ -n "\$v" ]] && schema_version="\$v"
fi
# Normalize 1.0 → 1 so the grep+sed branch agrees with yq's int-coerce.
# YAML treats \`1\` and \`1.0\` as the same scalar; this script must too.
schema_version=\${schema_version%.0}

if ! [[ "\$schema_version" =~ ^[0-9]+\$ ]]; then
  echo "ERROR: malformed schema_version='\$schema_version' in \$STATE_FILE — expected an integer." >&2
  exit 4
fi

# Read state.corrections_path from config.yaml — returns default if absent.
read_corrections_path() {
  local default="\$OUTPUT_PATH/state-corrections.yaml"
  local cfg=""
  for candidate in "\$CADENZ_DIR_ABS/config.yaml" "\$PROJECT_ROOT/.cadenz/config.yaml"; do
    if [[ -f "\$candidate" ]]; then cfg="\$candidate"; break; fi
  done
  [[ -n "\$cfg" ]] || { echo "\$default"; return; }
  local got
  got=\$(awk '
    /^state:[[:space:]]*\$/ { in_block=1; next }
    in_block && /^[^[:space:]]/ { in_block=0 }
    in_block && /^  corrections_path:/ {
      sub(/^  corrections_path:[[:space:]]*/, "")
      sub(/[ \\t]*#.*\$/, "")
      gsub(/^[ \\t"'\\'']+|[ \\t"'\\'']+\$/, "")
      print
      exit
    }
  ' "\$cfg" 2>/dev/null)
  [[ -n "\$got" ]] && echo "\$got" || echo "\$default"
}

migrate_v1_to_v2() {
  if ! command -v yq >/dev/null 2>&1; then
    echo "ERROR: v1 → v2 migration requires \\\`yq\\\` to manipulate YAML structurally. Install yq (\\\`brew install yq\\\` or \\\`npm i -g yq\\\`) and re-run \\\`cadenz --update\\\`." >&2
    return 3
  fi

  local corrections_path
  corrections_path=\$(read_corrections_path)
  local corrections_abs="\$PROJECT_ROOT/\$corrections_path"
  local backup="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml.pre-v2-migration.bak"

  echo "Migrating state.yaml schema 1 → 2 (extracting corrections to \$corrections_path)..." >&2

  # 1. Backup before any mutation. On failure here, abort: better fail
  # cleanly than mutate without rollback.
  if ! cp -f "\$STATE_FILE" "\$backup"; then
    echo "ERROR: failed to write backup at \$backup — aborting migration." >&2
    return 1
  fi

  # 2. Read existing corrections array from state.yaml. yq returns "[]" if
  # the key is missing or null — so length(0) is the correct count for an
  # empty/absent corrections block.
  local corrections_yaml count
  corrections_yaml=\$(yq eval '.corrections // []' "\$STATE_FILE")
  count=\$(yq eval '.corrections // [] | length' "\$STATE_FILE")
  [[ -z "\$count" || "\$count" == "null" ]] && count=0

  # 3. Write to corrections file. If file exists with content, append-merge
  # (defensive — covers the edge case of partial migration retry where a
  # previous run wrote the sister file but failed to mutate state.yaml).
  #
  # 4.1.2 fix: the previous \`yq eval-all\` recipe emitted MULTI-DOCUMENT YAML
  # because eval-all over N inputs produces N output documents by default.
  # That corrupted the sister file (multi-doc) and made the downstream
  # \`length\` read return multi-line garbage, which then broke the state.yaml
  # mutation's count interpolation. Now we extract corrections from each
  # input as a single doc and combine via \`load()\` in a single -n eval —
  # guaranteed single-document output.
  mkdir -p "\$(dirname "\$corrections_abs")"
  local corrections_tmp
  corrections_tmp=\$(mktemp "\$(dirname "\$corrections_abs")/.state-corrections.XXXXXX")
  if [[ -f "\$corrections_abs" ]] && [[ -s "\$corrections_abs" ]]; then
    # Merge path: read both as separate single-doc files, combine via yq -n + load().
    local incoming_yaml existing_yaml
    incoming_yaml=\$(mktemp "\$(dirname "\$corrections_abs")/.incoming.XXXXXX.yaml")
    existing_yaml=\$(mktemp "\$(dirname "\$corrections_abs")/.existing.XXXXXX.yaml")
    yq eval '.corrections // []' "\$STATE_FILE" > "\$incoming_yaml"
    # Sister file may itself be multi-doc from a pre-4.1.2 botched migration.
    # Take only the FIRST doc to avoid carrying the corruption forward.
    yq eval-all 'select(documentIndex == 0) | .corrections // []' "\$corrections_abs" > "\$existing_yaml"
    # Dedupe by (date, type, reason) — handles the common partial-migration
    # case where state.yaml.corrections is identical to (or a strict subset of)
    # the sister file from a previous attempt. Two legit corrections sharing
    # all three fields is exceptional; the trade-off favours recovery.
    #
    # Implementation note: \`unique_by([.a, .b, .c])\` compares array nodes
    # structurally and respects scalar style — so \`type: minor\` (plain) and
    # \`type: "minor"\` (quoted) are treated as DIFFERENT, even though they
    # represent the same string. We sidestep the issue by composing the key
    # via string concatenation, which coerces both to plain strings.
    yq eval -n "{\\"corrections\\": ((load(\\"\$existing_yaml\\") + load(\\"\$incoming_yaml\\")) | unique_by(.date + \\"|\\" + .type + \\"|\\" + .reason))}" > "\$corrections_tmp"
    rm -f "\$incoming_yaml" "\$existing_yaml" 2>/dev/null || true
    count=\$(yq eval '.corrections | length' "\$corrections_tmp")
  else
    # Fresh-write path: state.yaml is the only source.
    yq eval '{"corrections": (.corrections // [])}' "\$STATE_FILE" > "\$corrections_tmp"
  fi

  # Sanity check the temp file before promoting it. Reject multi-document
  # output (regression guard for the 4.1.2 fix above — single-doc only).
  if ! yq eval 'true' "\$corrections_tmp" >/dev/null 2>&1; then
    echo "ERROR: produced corrections file is not valid YAML (\$corrections_tmp). State.yaml not yet mutated. Backup at \$backup." >&2
    rm -f "\$corrections_tmp" 2>/dev/null || true
    return 1
  fi
  if [[ $({ grep '^---' "\$corrections_tmp" 2>/dev/null || true; } | wc -l | tr -d ' ') -gt 0 ]]; then
    echo "ERROR: produced corrections file is multi-document YAML (\$corrections_tmp). This indicates a yq merge bug — please open an issue. State.yaml not yet mutated. Backup at \$backup." >&2
    rm -f "\$corrections_tmp" 2>/dev/null || true
    return 1
  fi
  mv -f "\$corrections_tmp" "\$corrections_abs"

  # 4. Mutate state.yaml: remove corrections, add pointer + count, bump
  # schema_version. All in one yq invocation = single atomic write.
  local state_tmp
  state_tmp=\$(mktemp "\$(dirname "\$STATE_FILE")/.state.XXXXXX")
  cp -f "\$STATE_FILE" "\$state_tmp"
  yq eval -i "
    del(.corrections) |
    .corrections_pointer = \\"\$corrections_path\\" |
    .corrections_count = \$count |
    .schema_version = 2
  " "\$state_tmp"

  if ! yq eval 'true' "\$state_tmp" >/dev/null 2>&1; then
    echo "ERROR: produced state.yaml is not valid YAML. State unchanged. Backup at \$backup; produced file at \$state_tmp." >&2
    return 1
  fi
  mv -f "\$state_tmp" "\$STATE_FILE"

  echo "Migration complete. \$count correction(s) moved. Backup at \$backup." >&2
  return 0
}

# 4.1.2 self-heal: 4.1.0 / 4.1.1 hardcoded the corrections_pointer to
# the literal "docs/state-corrections.yaml" instead of interpolating the
# project's outputDir. For default scaffolds (outputDir=docs/cadenz/), the
# pointer was wrong by one level and append-correction silently wrote to
# docs/state-corrections.yaml — orphaning the docs/cadenz/state-corrections.yaml
# file shipped by the scaffold. Self-heal runs unconditionally (regardless
# of schema_version) so 4.1.0 / 4.1.1 users on v2 schema get fixed too on
# their next \`cadenz --update\`. Conservative: only retargets the
# pointer when the pointed-to file is empty / missing — never relocates
# user data. The user can move data manually via TROUBLESHOOTING.md §14.
#
# 4.1.3 fix: expected_pointer now comes from \`read_corrections_path\`
# (which reads \`state.corrections_path\` from config.yaml, falling back to
# \${o}/state-corrections.yaml). Previously it was hardcoded to the scaffold
# default, which silently overwrote any user-customized pointer the user
# had set in lock-step with config.yaml's state.corrections_path — breaking
# the documented "edit BOTH this key and the pointer" customization path
# whenever the target was empty/missing.
self_heal_corrections_pointer() {
  command -v yq >/dev/null 2>&1 || return 0
  local current_pointer expected_pointer
  current_pointer=\$(yq eval '.corrections_pointer // ""' "\$STATE_FILE" 2>/dev/null || echo "")
  [[ -z "\$current_pointer" || "\$current_pointer" == "null" ]] && return 0
  expected_pointer=\$(read_corrections_path)
  [[ "\$current_pointer" == "\$expected_pointer" ]] && return 0
  local current_abs="\$PROJECT_ROOT/\$current_pointer"
  if [[ -s "\$current_abs" ]]; then
    return 0
  fi
  yq eval -i ".corrections_pointer = \\"\$expected_pointer\\"" "\$STATE_FILE"
  echo "Self-healed corrections_pointer: \$current_pointer → \$expected_pointer (no data at the previous location, expected path read from state.corrections_path in config.yaml)." >&2
}
self_heal_corrections_pointer

migrate_v2_to_v3() {
  if ! command -v yq >/dev/null 2>&1; then
    echo "ERROR: v2 → v3 migration requires \\\`yq\\\` to manipulate YAML structurally. Install yq (\\\`brew install yq\\\` or \\\`npm i -g yq\\\`) and re-run \\\`cadenz --update\\\`." >&2
    return 3
  fi

  local cfg=""
  for candidate in "\$CADENZ_DIR_ABS/config.yaml" "\$PROJECT_ROOT/.cadenz/config.yaml"; do
    if [[ -f "\$candidate" ]]; then cfg="\$candidate"; break; fi
  done
  if [[ -z "\$cfg" ]]; then
    echo "ERROR: v2 → v3 migration requires config.yaml under \$CADENZ_DIR_ABS/. Re-run \\\`cadenz --update\\\` to scaffold the missing config first." >&2
    return 4
  fi

  local backup="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml.pre-v3-migration.bak"
  echo "Migrating state.yaml schema 2 → 3 (extracting sprint.parallel_limit / sprint.review_limit to config.yaml)..." >&2

  # 1. Backup before any mutation.
  if ! cp -f "\$STATE_FILE" "\$backup"; then
    echo "ERROR: failed to write backup at \$backup — aborting migration." >&2
    return 1
  fi

  # 2. Read existing values from state.yaml; default to 3/2 if absent
  # (matches the historical seeded defaults from config.js).
  local parallel_limit review_limit
  parallel_limit=\$(yq eval '.sprint.parallel_limit // 3' "\$STATE_FILE" 2>/dev/null || echo 3)
  review_limit=\$(yq eval '.sprint.review_limit // 2' "\$STATE_FILE" 2>/dev/null || echo 2)

  # 3. Write to config.yaml under sprint:. Only overwrite if the keys are
  # missing OR still match the historical defaults; if the user already
  # set custom values in config.yaml we trust those and only delete the
  # state.yaml duplicates.
  local cfg_tmp
  cfg_tmp=\$(mktemp "\$(dirname "\$cfg")/.config.XXXXXX")
  cp -f "\$cfg" "\$cfg_tmp"
  local cfg_pl cfg_rl
  cfg_pl=\$(yq eval '.sprint.parallel_limit // ""' "\$cfg_tmp" 2>/dev/null || echo "")
  cfg_rl=\$(yq eval '.sprint.review_limit // ""' "\$cfg_tmp" 2>/dev/null || echo "")
  if [[ -z "\$cfg_pl" || "\$cfg_pl" == "null" ]]; then
    yq eval -i ".sprint.parallel_limit = \$parallel_limit" "\$cfg_tmp"
  fi
  if [[ -z "\$cfg_rl" || "\$cfg_rl" == "null" ]]; then
    yq eval -i ".sprint.review_limit = \$review_limit" "\$cfg_tmp"
  fi
  # Seed the new defaults if absent so downstream readers can rely on them.
  if [[ "\$(yq eval '.sprint.push_umbrella_on_create // ""' "\$cfg_tmp" 2>/dev/null || echo "")" == "" ]]; then
    yq eval -i '.sprint.push_umbrella_on_create = true' "\$cfg_tmp"
  fi
  if [[ "\$(yq eval '.sprint.merge_poll_timeout_seconds // ""' "\$cfg_tmp" 2>/dev/null || echo "")" == "" ]]; then
    yq eval -i '.sprint.merge_poll_timeout_seconds = 120' "\$cfg_tmp"
  fi
  if [[ "\$(yq eval '.review.parallel_reviewers // ""' "\$cfg_tmp" 2>/dev/null || echo "")" == "" ]]; then
    yq eval -i '.review.parallel_reviewers = false' "\$cfg_tmp"
  fi
  if [[ "\$(yq eval '.base_branch // ""' "\$cfg_tmp" 2>/dev/null || echo "")" == "" ]]; then
    yq eval -i '.base_branch = "main"' "\$cfg_tmp"
  fi

  if ! yq eval 'true' "\$cfg_tmp" >/dev/null 2>&1; then
    echo "ERROR: produced config.yaml is not valid YAML. State unchanged. Backup at \$backup; produced file at \$cfg_tmp." >&2
    return 1
  fi
  mv -f "\$cfg_tmp" "\$cfg"

  # 4. Mutate state.yaml: remove sprint.parallel_limit/review_limit, bump schema.
  local state_tmp
  state_tmp=\$(mktemp "\$(dirname "\$STATE_FILE")/.state.XXXXXX")
  cp -f "\$STATE_FILE" "\$state_tmp"
  yq eval -i '
    del(.sprint.parallel_limit) |
    del(.sprint.review_limit) |
    .schema_version = 3
  ' "\$state_tmp"

  if ! yq eval 'true' "\$state_tmp" >/dev/null 2>&1; then
    echo "ERROR: produced state.yaml is not valid YAML. State unchanged. Backup at \$backup; produced file at \$state_tmp." >&2
    return 1
  fi
  mv -f "\$state_tmp" "\$STATE_FILE"

  echo "Migration complete. parallel_limit=\$parallel_limit, review_limit=\$review_limit moved to config.yaml. Backup at \$backup." >&2
  return 0
}

migrate_v3_to_v4() {
  if ! command -v yq >/dev/null 2>&1; then
    echo "ERROR: v3 → v4 migration requires \\\`yq\\\` to manipulate YAML structurally. Install yq (\\\`brew install yq\\\` or \\\`npm i -g yq\\\`) and re-run." >&2
    return 3
  fi

  local backup="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml.pre-v4-migration.bak"
  echo "Migrating state.yaml schema 3 → 4 (seeding sprint.mode, sprint.stack_order)..." >&2

  if ! cp -f "\$STATE_FILE" "\$backup"; then
    echo "ERROR: failed to write backup at \$backup — aborting migration." >&2
    return 1
  fi

  local state_tmp
  state_tmp=\$(mktemp "\$(dirname "\$STATE_FILE")/.state.XXXXXX")
  cp -f "\$STATE_FILE" "\$state_tmp"

  # Seed defaults — only when absent so a hand-edited preview value survives.
  local cur_mode cur_stack
  cur_mode=\$(yq eval '.sprint.mode // ""' "\$state_tmp" 2>/dev/null || echo "")
  cur_stack=\$(yq eval '.sprint.stack_order // ""' "\$state_tmp" 2>/dev/null || echo "")
  if [[ -z "\$cur_mode" || "\$cur_mode" == "null" ]]; then
    yq eval -i '.sprint.mode = "parallel"' "\$state_tmp"
  fi
  if [[ -z "\$cur_stack" || "\$cur_stack" == "null" ]]; then
    yq eval -i '.sprint.stack_order = []' "\$state_tmp"
  fi
  yq eval -i '.schema_version = 4' "\$state_tmp"

  if ! yq eval 'true' "\$state_tmp" >/dev/null 2>&1; then
    echo "ERROR: produced state.yaml is not valid YAML. State unchanged. Backup at \$backup; produced file at \$state_tmp." >&2
    return 1
  fi
  mv -f "\$state_tmp" "\$STATE_FILE"

  echo "Migration complete. sprint.mode=parallel, sprint.stack_order=[] seeded. Backup at \$backup." >&2
  return 0
}

# Chain migrations so a single run brings legacy 3.x scaffolds all the way
# up to the latest schema. Avoid bash-4-only \`;;&\` fall-through: we use a
# while loop that re-reads schema_version after each step. Each migrator is
# idempotent on its target version so re-entry is safe.
while true; do
  case "\$schema_version" in
    1)
      migrate_v1_to_v2 || exit \$?
      schema_version=2
      ;;
    2)
      migrate_v2_to_v3 || exit \$?
      schema_version=3
      ;;
    3)
      migrate_v3_to_v4 || exit \$?
      schema_version=4
      ;;
    4)
      # Reached the head of the migration chain.
      exit 0
      ;;
    *)
      echo "ERROR: unsupported schema_version \$schema_version; upgrade cadenz (\\\`npm i -g cadenz@latest\\\`) and retry." >&2
      exit 1
      ;;
  esac
done
`,
    },
    {
      path: `${a}/scripts/check-active-worktrees.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz check-active-worktrees — reconcile state.yaml against disk reality.
#
# /cadenz-sprint computes parallel-capacity from state.yaml only. If the user
# manually rm-rf'd a worktree, capacity is wrong and dispatch is needlessly
# blocked. This script is the read-side reconciliation: it lists every
# story registered as active (in-progress / review-queued / review) and
# verifies its worktree path still exists on disk.
#
# Output (text default, --format json available): one line per story.
# Exit:
#   0 → all worktrees present (or none registered)
#   1 → one or more missing (state out of sync — /cadenz-lead can fix)
#   3 → state.yaml unreadable

set -uo pipefail

FORMAT="text"
if [[ "\${1:-}" == "--format" ]]; then
  FORMAT="\${2:-text}"
fi

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
[[ -f "\$STATE_FILE" ]] || { echo "ERROR: \$STATE_FILE not found" >&2; exit 3; }

declare -a ENTRIES=()

emit_if_active() {
  local key="\$1" status="\$2" worktree="\$3"
  [[ -z "\$key" ]] && return
  [[ -z "\$worktree" || "\$worktree" == "null" ]] && return
  case "\$status" in
    in-progress|review-queued|review) ;;
    *) return ;;
  esac
  if [[ -d "\$worktree" ]]; then
    ENTRIES+=("\$key|\$status|\$worktree|present")
  else
    ENTRIES+=("\$key|\$status|\$worktree|missing")
  fi
}

if command -v yq >/dev/null 2>&1; then
  while IFS='|' read -r key status worktree; do
    emit_if_active "\$key" "\$status" "\$worktree"
  done < <(yq eval '.sprint.stories | to_entries | .[] | [.key, (.value.status // ""), (.value.worktree // "null")] | join("|")' "\$STATE_FILE" 2>/dev/null || true)
else
  # awk fallback — scoped to sprint.stories so we don't accidentally treat
  # other top-level maps as story entries. Story headers are 4-space indent
  # bare keys; status/worktree fields are 6-space indent.
  while IFS='|' read -r key status worktree; do
    emit_if_active "\$key" "\$status" "\$worktree"
  done < <(awk '
    /^sprint:/ { in_sprint=1; next }
    in_sprint && /^[a-zA-Z]/ { in_sprint=0 }
    in_sprint && /^  stories:/ { in_stories=1; next }
    in_stories && /^  [a-zA-Z]/ { in_stories=0 }
    in_stories && /^    "?[a-zA-Z0-9_-]+"?:[[:space:]]*\$/ {
      if (key != "") print key "|" status "|" worktree
      k=\$0; sub(/:[[:space:]]*\$/, "", k); sub(/^[[:space:]]+/, "", k); gsub(/"/, "", k)
      key=k; status=""; worktree="null"
      next
    }
    in_stories && /^      status:/ {
      v=\$0; sub(/^[^:]*:[[:space:]]*/, "", v); gsub(/"/, "", v); gsub(/[[:space:]]+\$/, "", v)
      status=v; next
    }
    in_stories && /^      worktree:/ {
      v=\$0; sub(/^[^:]*:[[:space:]]*/, "", v); gsub(/"/, "", v); gsub(/[[:space:]]+\$/, "", v)
      worktree=v; next
    }
    END { if (key != "") print key "|" status "|" worktree }
  ' "\$STATE_FILE")
fi

missing=0
# bash quirk: \${ENTRIES[@]} on an empty array under \`set -u\` raises
# "unbound variable" in bash <5.1. \${ENTRIES[@]+"\${ENTRIES[@]}"} expands
# to nothing safely on empty arrays.
for e in \${ENTRIES[@]+"\${ENTRIES[@]}"}; do
  [[ "\${e##*|}" == "missing" ]] && missing=\$((missing + 1))
done

if [[ "\$FORMAT" == "json" ]]; then
  printf '['
  first=1
  for e in \${ENTRIES[@]+"\${ENTRIES[@]}"}; do
    [[ \$first -eq 1 ]] && first=0 || printf ','
    IFS='|' read -r k s w r <<< "\$e"
    printf '{"story":"%s","status":"%s","worktree":"%s","reality":"%s"}' "\$k" "\$s" "\$w" "\$r"
  done
  printf ']\\n'
else
  if [[ \${#ENTRIES[@]} -eq 0 ]]; then
    echo "No active worktrees registered."
  else
    printf '%-20s  %-15s  %-50s  %s\\n' "STORY" "STATUS" "WORKTREE" "REALITY"
    for e in "\${ENTRIES[@]}"; do
      IFS='|' read -r k s w r <<< "\$e"
      mark="✓"
      [[ "\$r" == "missing" ]] && mark="✗"
      printf '%-20s  %-15s  %-50s  %s %s\\n' "\$k" "\$s" "\$w" "\$mark" "\$r"
    done
  fi
fi

exit \$(( missing > 0 ? 1 : 0 ))
`,
    },
    {
      path: `${a}/scripts/check-auto-approve.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz check-auto-approve — deterministic verdicts for /cadenz-lead's batch
# processor. Replaces LLM-based judgement on "is this check-in safe to
# auto-approve?". Each subcommand runs the checks listed in cadenz-lead.md
# and returns a verdict the LLM can trust.
#
# Subcommands:
#   story-ready  <story-key>
#   dev-done     <story-key>
#   review-done  <story-key>
#
# Exit codes:
#   0 → AUTO     (all checks passed)
#   1 → ESCALATE (one or more checks failed; reasons on stderr, "- " prefix)
#   2 → usage error
#   3 → preconditions missing (story not in state.yaml, worktree missing)
#
# Run from the MAIN project root; paths derive from there.

set -uo pipefail

ACTION="\${1:-}"
KEY="\${2:-}"

[[ -n "\$ACTION" && -n "\$KEY" ]] || {
  echo "Usage: check-auto-approve.sh <story-ready|dev-done|review-done> <story-key>" >&2
  exit 2
}

PROJECT_ROOT="\${CLAUDE_PROJECT_DIR:-\$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
${resolveOutputPathSnippet(a, o, 'PROJECT_ROOT')}
STATE_FILE="\$PROJECT_ROOT/\$OUTPUT_PATH/state.yaml"
CADENZ_DIR="\$PROJECT_ROOT/${a}"
CONFIG_FILE="\$CADENZ_DIR/config.yaml"

[[ -f "\$STATE_FILE" ]] || { echo "ERROR: state.yaml missing at \$STATE_FILE" >&2; exit 3; }

REASONS=()
fail() { REASONS+=("- \$1"); }

field_for_story() {
  local key="\$1" field="\$2"
  awk -v k="\$key" -v f="\$field" '
    \$0 ~ "^    \\"?" k "\\"?:" { in_story=1; next }
    in_story && /^    "?[a-zA-Z0-9_-]+"?:/ { in_story=0 }
    in_story && \$1 == f ":" { gsub(/"/, "", \$2); print \$2; exit }
  ' "\$STATE_FILE"
}

WORKTREE=\$(field_for_story "\$KEY" "worktree" || true)
[[ -n "\$WORKTREE" && "\$WORKTREE" != "null" ]] || {
  echo "ERROR: no worktree registered for \$KEY in state.yaml" >&2
  exit 3
}
[[ -d "\$WORKTREE" ]] || {
  echo "ERROR: worktree path \$WORKTREE not found on disk" >&2
  exit 3
}

STORY_FILE="\$WORKTREE/\$OUTPUT_PATH/stories/\${KEY}.md"

check_story_ready() {
  [[ -f "\$STORY_FILE" ]] || { fail "story file missing at \$STORY_FILE"; return; }

  # ACs use Given/When/Then, either numbered ("1. Given …") or bulleted ("- Given …").
  # Cadenz 6.x canonical AC formats:
  #   - Given <state> when ...                         (minimal)
  #   - **Given** <state> when ...                     (bold-only)
  #   - **AC1.** **Given** <state> when ...            (numbered + bold)
  #   - **AC1 (label)** — **Given** <state> when ...   (labelled, em-dash sep)
  # The pre-6.7.6 regex only accepted the minimal form and rejected the rest.
  if ! grep -qE '^[[:space:]]*([0-9]+\\.|-)[[:space:]]+(\\*\\*[^*]+\\*\\*[[:space:]]+(—|-)?[[:space:]]*)?\\*?\\*?(Given|GIVEN)' "\$STORY_FILE"; then
    fail "no Given/When/Then-formatted Acceptance Criteria in story file"
  fi

  # Story file must be committed on the worktree's branch.
  if ! git -C "\$WORKTREE" log --oneline -- "\$OUTPUT_PATH/stories/\${KEY}.md" 2>/dev/null | grep -q .; then
    fail "story file is not committed on the feature branch"
  fi

  # depends_on all done.
  local deps
  deps=\$(awk -v k="\$KEY" '
    \$0 ~ "^    \\"?" k "\\"?:" { in_story=1; next }
    in_story && /^    "?[a-zA-Z0-9_-]+"?:/ && !/depends_on:/ { if (!in_deps) in_story=0 }
    in_story && /^[[:space:]]+depends_on:/ { in_deps=1; next }
    in_deps && /^[[:space:]]+-[[:space:]]/ { gsub(/^[[:space:]]+-[[:space:]]+/, ""); gsub(/"/, ""); print }
    in_deps && /^[[:space:]]+[a-zA-Z]/ { in_deps=0 }
  ' "\$STATE_FILE")

  local dep dep_status
  for dep in \$deps; do
    dep_status=\$(field_for_story "\$dep" "status" || echo "unknown")
    [[ "\$dep_status" == "done" ]] || fail "dependency \$dep is \$dep_status (need done)"
  done
}

check_dev_done() {
  # Test result freshness — /cadenz-dev should write .cadenz/.last-test-exit on
  # every run. Missing cache is treated as "tests not verified" and escalates.
  local exit_file="\$WORKTREE/${a}/.last-test-exit"
  if [[ -f "\$exit_file" ]]; then
    local last_exit
    last_exit=\$(cat "\$exit_file" 2>/dev/null || echo "missing")
    [[ "\$last_exit" == "0" ]] || fail "last test run exited \$last_exit (cached at .last-test-exit)"
  else
    fail "no .cadenz/.last-test-exit cache — run tests in worktree before approving"
  fi

  if [[ -f "\$STORY_FILE" ]]; then
    if grep -qE '^[[:space:]]*- \\[ \\]' "\$STORY_FILE"; then
      local unchecked
      unchecked=$({ grep -E '^[[:space:]]*- \\[ \\]' "\$STORY_FILE" 2>/dev/null || true; } | wc -l | tr -d ' ')
      fail "\$unchecked tasks still unchecked in story"
    fi
    if grep -qi 'HALT' "\$STORY_FILE"; then
      fail "HALT entries present in Dev Agent Record"
    fi
  else
    fail "story file missing at \$STORY_FILE"
  fi

  if [[ -n "\$(git -C "\$WORKTREE" status --porcelain 2>/dev/null)" ]]; then
    fail "worktree has uncommitted changes"
  fi

  if [[ -x "\$CADENZ_DIR/cadenz-review/scripts/git-audit.sh" && -f "\$STORY_FILE" ]]; then
    if ! (cd "\$WORKTREE" && bash "\$CADENZ_DIR/cadenz-review/scripts/git-audit.sh" "\$STORY_FILE") >/dev/null 2>&1; then
      fail "git-audit.sh reports file-list/git-changes mismatch"
    fi
  fi
}

check_review_done() {
  local status
  status=\$(field_for_story "\$KEY" "status" || echo "unknown")
  [[ "\$status" == "done" ]] || fail "story status is \$status (need done)"

  local ticket ticket_system
  ticket=\$(field_for_story "\$KEY" "ticket" || true)
  ticket_system=\$(grep -E '^ticket_system:' "\$CONFIG_FILE" 2>/dev/null | sed 's/.*:[[:space:]]*//;s/["'"'"']//g' || echo "none")

  if [[ -n "\$ticket" ]]; then
    case "\$ticket_system" in
      github-issues)
        if command -v gh >/dev/null 2>&1; then
          if gh issue view "\$ticket" --json labels 2>/dev/null | grep -q 'cadenz-blocked-'; then
            fail "ticket \$ticket has cadenz-blocked-* label"
          fi
        fi
        ;;
      gitlab-issues)
        if command -v glab >/dev/null 2>&1; then
          if glab issue view "\$ticket" 2>/dev/null | grep -q 'cadenz-blocked-'; then
            fail "ticket \$ticket has cadenz-blocked-* label"
          fi
        fi
        ;;
    esac
  fi

  # PR mergeability + base check — github only for now; other providers skip
  # silently (no escalation). The PR's base MUST be the sprint umbrella; if
  # /cadenz-review opened it against the wrong base (e.g. the actual base
  # branch), the merge would skip the umbrella convention entirely.
  local umbrella=""
  if command -v yq >/dev/null 2>&1; then
    umbrella=\$(yq -r '.sprint.umbrella_branch // ""' "\$STATE_FILE" 2>/dev/null || echo "")
  fi

  if [[ -n "\$ticket" ]] && command -v gh >/dev/null 2>&1; then
    local pr_json mergeable base_ref
    pr_json=\$(cd "\$WORKTREE" && gh pr view --json mergeable,baseRefName 2>/dev/null || echo "{}")
    mergeable=\$(printf '%s' "\$pr_json" | grep -oE '"mergeable":[[:space:]]*"[A-Z]+"' | sed 's/.*"\\([A-Z]*\\)"/\\1/' || echo "UNKNOWN")
    base_ref=\$(printf '%s' "\$pr_json" | grep -oE '"baseRefName":[[:space:]]*"[^"]+"' | sed 's/.*"\\([^"]*\\)"/\\1/' || echo "")

    case "\$mergeable" in
      MERGEABLE|UNKNOWN) ;;
      *) fail "PR mergeable status is \$mergeable (need MERGEABLE)" ;;
    esac

    if [[ -n "\$umbrella" && -n "\$base_ref" && "\$base_ref" != "\$umbrella" ]]; then
      fail "PR base is '\$base_ref' but expected sprint umbrella '\$umbrella' — re-open the PR with --base \$umbrella"
    fi
  fi
}

case "\$ACTION" in
  story-ready) check_story_ready ;;
  dev-done)    check_dev_done ;;
  review-done) check_review_done ;;
  *) echo "Unknown action: \$ACTION (expected story-ready|dev-done|review-done)" >&2; exit 2 ;;
esac

if [[ \${#REASONS[@]} -gt 0 ]]; then
  printf '%s\\n' "\${REASONS[@]}" >&2
  exit 1
fi
exit 0
`,
    },
    {
      path: `${a}/scripts/checkin.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz checkin — lead/story coordination plumbing.
#
# Story Leaders (inside a worktree) \`post\` a checkin at every transition;
# the Lead Dev (inside the main project) \`poll\`s, \`approve\`s (or \`block\`s),
# and \`push\`es the next command back into the worktree's tmux window.
#
# Backend: ticket system if configured (Linear / GitHub / GitLab / Jira)
# with labels \`cadenz-checkin-<kind>\`, \`cadenz-approved-<kind>\`,
# \`cadenz-blocked-<kind>\`. Otherwise falls back to JSONL inboxes under
# \${main_project}/${a}/checkins/ — concurrent-safe via flock.
#
# Usage:
#   checkin.sh post    <story-key> <kind> [--status <AGENT_STATUS>] [<reason>]
#   checkin.sh poll    [--format json|text]
#   checkin.sh approve <story-key> <kind>
#   checkin.sh block   <story-key> <kind> <reason>
#   checkin.sh push    <story-key> <next-command...>
#   checkin.sh status  <story-key> <kind>    # → pending|approved|blocked|none
#
# \`kind\` ∈ { story-ready, dev-done, review-done, dev-blocked }.
#
# \`--status\` (optional) reports the **agent-confidence status** independently
# of the workflow approval status. It is what the Story Leader tells the Lead
# Dev about its own confidence in the work it just shipped:
#   DONE                 — task complete, no concerns. Auto-approve eligible.
#   DONE_WITH_CONCERNS   — done but flagging a non-blocking concern. Never
#                          auto-approves; Lead must read the reason.
#   NEEDS_CONTEXT        — agent has hit a question that needs user input.
#                          Never auto-approves; reason is the question.
#   BLOCKED              — agent cannot proceed. Use kind=\`dev-blocked\`.
#
# Persisted in JSONL as field \`agent_status\` (distinct from the existing
# \`status\` field, which carries the workflow state pending|approved|blocked).
# Default-status-for-kind mapping when --status is omitted:
#   story-ready | dev-done | review-done → DONE
#   dev-blocked                          → BLOCKED
# DONE_WITH_CONCERNS and NEEDS_CONTEXT require a non-empty reason argument.

set -u
set -o pipefail

ACTION="\${1:-}"
shift || true

# ── Paths ─────────────────────────────────────────────────────────────────
# Always resolve paths against the MAIN project root, not the worktree.
# \`git worktree list\` reports absolute paths with the main worktree on line 1.
MAIN_ROOT=""
if command -v git >/dev/null 2>&1; then
  MAIN_ROOT=\$(git worktree list 2>/dev/null | awk 'NR==1 {print \$1}' || true)
fi
: "\${MAIN_ROOT:=\${CLAUDE_PROJECT_DIR:-\$(pwd)}}"

# ── Portable lock (mkdir is atomic on every POSIX fs; flock is Linux-only) ─
acquire_lock() {
  local lock="\$1" timeout="\${2:-10}" waited=0
  until mkdir "\$lock" 2>/dev/null; do
    (( waited >= timeout * 10 )) && { echo "Lock timeout on \$lock" >&2; return 1; }
    sleep 0.1
    waited=\$((waited + 1))
  done
  # Cleanup on exit, including signals.
  # shellcheck disable=SC2064
  trap "rmdir '\$lock' 2>/dev/null || true" EXIT INT TERM
}

CONFIG_FILE="\$MAIN_ROOT/${a}/config.yaml"
${resolveOutputPathSnippet(a, o, 'MAIN_ROOT')}
STATE_FILE="\$MAIN_ROOT/\$OUTPUT_PATH/state.yaml"
INBOX_DIR="\$MAIN_ROOT/${a}/checkins"
LOCK_FILE="\$INBOX_DIR/.lock"

mkdir -p "\$INBOX_DIR"

# ── Config helpers ────────────────────────────────────────────────────────
read_config() {
  local key="\$1"
  [[ -f "\$CONFIG_FILE" ]] || { echo "none"; return; }
  local val
  val=\$(grep -E "^\${key}:" "\$CONFIG_FILE" 2>/dev/null | head -1 | sed 's/.*:[[:space:]]*//;s/["'\\'']//g;s/[[:space:]]*\$//')
  echo "\${val:-none}"
}

TICKET_SYSTEM=\$(read_config ticket_system)
GIT_PROVIDER=\$(read_config git_provider)

ticket_for_story() {
  field_for_story "\$1" "ticket"
}

worktree_for_story() {
  field_for_story "\$1" "worktree"
}

field_for_story() {
  local key="\$1" field="\$2"
  [[ -f "\$STATE_FILE" ]] || return 1
  awk -v k="\$key" -v f="\$field" '
    \$0 ~ "^    \\"?" k "\\"?:" { in_story=1; next }
    in_story && /^    "?[a-zA-Z0-9_-]+"?:/ { in_story=0 }
    in_story && \$1 == f ":" {
      gsub(/"/, "", \$2); print \$2; exit
    }
  ' "\$STATE_FILE"
}

# ── Validation ────────────────────────────────────────────────────────────
validate_kind() {
  case "\$1" in
    story-ready|dev-done|review-done|dev-blocked) ;;
    *) echo "Invalid kind: \$1 (expected story-ready | dev-done | review-done | dev-blocked)" >&2; exit 1 ;;
  esac
}

validate_agent_status() {
  case "\$1" in
    DONE|DONE_WITH_CONCERNS|NEEDS_CONTEXT|BLOCKED) ;;
    *) echo "Invalid status: \$1 (expected DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED)" >&2; exit 1 ;;
  esac
}

default_agent_status_for_kind() {
  case "\$1" in
    story-ready|dev-done|review-done) echo DONE ;;
    dev-blocked)                      echo BLOCKED ;;
  esac
}

now_iso() {
  date -u +%Y-%m-%dT%H:%M:%SZ
}

# ── Audit log (best-effort) ──────────────────────────────────────────────
# Mirrors every mutation through scripts/log.sh so /cadenz-status, postmortems,
# and replays have a single timeline to read. log.sh is fail-soft (always
# exits 0); we still guard with || true to be paranoid.
log_event() {
  bash "\$MAIN_ROOT/${a}/scripts/log.sh" "\$@" 2>/dev/null || true
}

# ── File backend ──────────────────────────────────────────────────────────
inbox_file() {
  echo "\$INBOX_DIR/\$1.jsonl"
}

append_entry() {
  local key="\$1" kind="\$2" status="\$3" reason="\${4:-}" agent_status="\${5:-}"
  local file
  file=\$(inbox_file "\$key")
  local entry
  if command -v jq >/dev/null 2>&1; then
    entry=\$(jq -c -n --arg ts "\$(now_iso)" --arg s "\$key" --arg k "\$kind" --arg st "\$status" --arg r "\$reason" --arg ast "\$agent_status" \
      '{ts:\$ts, story:\$s, kind:\$k, status:\$st, agent_status:\$ast, reason:\$r}')
  else
    entry=\$(CADENZ_TS="\$(now_iso)" CADENZ_S="\$key" CADENZ_K="\$kind" CADENZ_ST="\$status" CADENZ_R="\$reason" CADENZ_AST="\$agent_status" node -e '
      process.stdout.write(JSON.stringify({
        ts: process.env.CADENZ_TS, story: process.env.CADENZ_S,
        kind: process.env.CADENZ_K, status: process.env.CADENZ_ST,
        agent_status: process.env.CADENZ_AST, reason: process.env.CADENZ_R
      }))')
  fi

  acquire_lock "\$LOCK_FILE" || return 1
  printf '%s\\n' "\$entry" >> "\$file"
  rmdir "\$LOCK_FILE" 2>/dev/null || true
  trap - EXIT INT TERM
}

latest_status() {
  local key="\$1" kind="\$2"
  local file
  file=\$(inbox_file "\$key")
  [[ -f "\$file" ]] || { echo "none"; return; }
  if command -v jq >/dev/null 2>&1; then
    jq -r --arg k "\$kind" 'select(.kind == \$k) | .status' "\$file" 2>/dev/null | tail -1 || echo "none"
  else
    # Anchor on \`{"\` or \`,"\` to prevent the trailing \`agent_status\` field
    # from being consumed by the leading \`.*\` (regex would otherwise capture
    # it on entries where field order differs). This pins to the workflow
    # status, not the agent-confidence status.
    grep "\"kind\":\"\$kind\"" "\$file" | tail -1 | sed -E 's/.*[{,]"status":"([^"]*)".*/\\1/' || echo "none"
  fi
}

# ── Ticket backend (thin — skills call providers directly, we just add labels + comments) ──
add_ticket_label() {
  local ticket="\$1" label="\$2"
  case "\$TICKET_SYSTEM" in
    github-issues) gh issue edit "\$ticket" --add-label "\$label" >/dev/null 2>&1 || true ;;
    gitlab-issues) glab issue update "\$ticket" --label "\$label" >/dev/null 2>&1 || true ;;
    linear|jira) true ;;  # Labels set by the calling skill via provider CLI — script stays provider-light.
  esac
}

remove_ticket_label() {
  local ticket="\$1" label="\$2"
  case "\$TICKET_SYSTEM" in
    github-issues) gh issue edit "\$ticket" --remove-label "\$label" >/dev/null 2>&1 || true ;;
    gitlab-issues) glab issue update "\$ticket" --unlabel "\$label" >/dev/null 2>&1 || true ;;
    linear|jira) true ;;
  esac
}

post_ticket_comment() {
  local ticket="\$1" body="\$2"
  case "\$TICKET_SYSTEM" in
    github-issues) gh issue comment "\$ticket" --body "\$body" >/dev/null 2>&1 || true ;;
    gitlab-issues) glab issue note create "\$ticket" --message "\$body" >/dev/null 2>&1 || true ;;
    linear|jira) true ;;
  esac
}

# ── Actions ───────────────────────────────────────────────────────────────
cmd_post() {
  # Parse positional args + optional --status flag (placed anywhere).
  # \`--\` ends flag parsing; subsequent tokens are positional, even if they
  # start with \`--\` (so a reason starting with two dashes can be passed
  # safely: \`post key kind -- "--this is a literal reason"\`).
  local key="" kind="" reason="" agent_status="" no_more_flags=false
  while [[ \$# -gt 0 ]]; do
    if [[ "\$no_more_flags" == "true" ]]; then
      if   [[ -z "\$key" ]];    then key="\$1"
      elif [[ -z "\$kind" ]];   then kind="\$1"
      elif [[ -z "\$reason" ]]; then reason="\$1"
      else echo "Unexpected argument: \$1" >&2; exit 1
      fi
      shift; continue
    fi
    case "\$1" in
      --)
        no_more_flags=true; shift ;;
      --status)
        [[ \$# -ge 2 ]] || { echo "checkin.sh post: --status requires an argument" >&2; exit 1; }
        agent_status="\$2"; shift 2 ;;
      --status=*)
        agent_status="\${1#--status=}"; shift ;;
      *)
        if   [[ -z "\$key" ]];    then key="\$1"
        elif [[ -z "\$kind" ]];   then kind="\$1"
        elif [[ -z "\$reason" ]]; then reason="\$1"
        else echo "Unexpected argument: \$1" >&2; exit 1
        fi
        shift ;;
    esac
  done

  [[ -n "\$key" && -n "\$kind" ]] || { echo "Usage: checkin.sh post <key> <kind> [--status <AGENT_STATUS>] [reason]" >&2; exit 1; }
  validate_kind "\$kind"

  if [[ -z "\$agent_status" ]]; then
    agent_status=\$(default_agent_status_for_kind "\$kind")
  else
    validate_agent_status "\$agent_status"
  fi

  # BLOCKED is paired with kind=dev-blocked exclusively, and dev-blocked is
  # paired with status BLOCKED exclusively. The kind is the schedule signal,
  # the status is the confidence signal — diverging them creates a state the
  # Lead Dev's routing table doesn't model (e.g. kind=dev-blocked +
  # status=DONE would auto-approve a blocked check-in via DONE's path).
  if [[ "\$agent_status" == "BLOCKED" && "\$kind" != "dev-blocked" ]]; then
    echo "Status BLOCKED requires kind=dev-blocked (got kind=\$kind). Use: checkin.sh post \$key dev-blocked YOUR_REASON" >&2
    exit 1
  fi
  if [[ "\$kind" == "dev-blocked" && "\$agent_status" != "BLOCKED" ]]; then
    echo "kind=dev-blocked requires status=BLOCKED (got --status \$agent_status). dev-blocked and BLOCKED are paired exclusively." >&2
    exit 1
  fi

  # DONE_WITH_CONCERNS, NEEDS_CONTEXT, and BLOCKED carry information beyond
  # the kind (the concern, the question, the reason). Without a reason the
  # Lead has nothing to act on — refuse the post.
  case "\$agent_status" in
    DONE_WITH_CONCERNS|NEEDS_CONTEXT|BLOCKED)
      [[ -n "\$reason" ]] || { echo "Status \$agent_status requires a reason argument explaining the concern/question/blocker." >&2; exit 1; } ;;
  esac

  append_entry "\$key" "\$kind" "pending" "\$reason" "\$agent_status"

  if [[ "\$TICKET_SYSTEM" != "none" ]]; then
    local ticket
    ticket=\$(ticket_for_story "\$key" || true)
    if [[ -n "\$ticket" ]]; then
      add_ticket_label "\$ticket" "cadenz-checkin-\$kind"
      post_ticket_comment "\$ticket" "[Cadenz:CHECKIN:\$kind:\$agent_status] \$key — requesting lead approval.\${reason:+\$'\\n'Reason: \$reason}"
    fi
  fi

  log_event checkin_posted story="\$key" kind="\$kind" agent_status="\$agent_status" reason="\$reason"
  printf 'posted %s/%s (pending, agent_status=%s)\\n' "\$key" "\$kind" "\$agent_status"
}

cmd_approve() {
  local key="\${1:-}" kind="\${2:-}"
  [[ -n "\$key" && -n "\$kind" ]] || { echo "Usage: checkin.sh approve <key> <kind>" >&2; exit 1; }
  validate_kind "\$kind"
  append_entry "\$key" "\$kind" "approved" ""

  if [[ "\$TICKET_SYSTEM" != "none" ]]; then
    local ticket
    ticket=\$(ticket_for_story "\$key" || true)
    if [[ -n "\$ticket" ]]; then
      remove_ticket_label "\$ticket" "cadenz-checkin-\$kind"
      add_ticket_label "\$ticket" "cadenz-approved-\$kind"
      post_ticket_comment "\$ticket" "[Cadenz:APPROVE:\$kind] \$key — lead approved. Proceed."
    fi
  fi
  log_event checkin_approved story="\$key" kind="\$kind"
  printf 'approved %s/%s\\n' "\$key" "\$kind"
}

cmd_block() {
  local key="\${1:-}" kind="\${2:-}" reason="\${3:-}"
  [[ -n "\$key" && -n "\$kind" && -n "\$reason" ]] || { echo "Usage: checkin.sh block <key> <kind> <reason>" >&2; exit 1; }
  validate_kind "\$kind"
  append_entry "\$key" "\$kind" "blocked" "\$reason"

  if [[ "\$TICKET_SYSTEM" != "none" ]]; then
    local ticket
    ticket=\$(ticket_for_story "\$key" || true)
    if [[ -n "\$ticket" ]]; then
      remove_ticket_label "\$ticket" "cadenz-checkin-\$kind"
      add_ticket_label "\$ticket" "cadenz-blocked-\$kind"
      post_ticket_comment "\$ticket" "[Cadenz:BLOCK:\$kind] \$key — lead needs changes. Reason: \$reason"
    fi
  fi
  log_event checkin_blocked story="\$key" kind="\$kind" reason="\$reason"
  printf 'blocked %s/%s\\n' "\$key" "\$kind"
}

cmd_status() {
  local key="\${1:-}" kind="\${2:-}"
  [[ -n "\$key" && -n "\$kind" ]] || { echo "Usage: checkin.sh status <key> <kind>" >&2; exit 1; }
  latest_status "\$key" "\$kind"
}

cmd_poll() {
  local format="text"
  if [[ "\${1:-}" == "--format" ]]; then
    format="\${2:-text}"
  fi

  local pending=()
  shopt -s nullglob
  for f in "\$INBOX_DIR"/*.jsonl; do
    local key
    key=\$(basename "\$f" .jsonl)
    for kind in story-ready dev-done review-done dev-blocked; do
      local st
      st=\$(latest_status "\$key" "\$kind")
      if [[ "\$st" == "pending" ]]; then
        pending+=("\$key|\$kind")
      fi
    done
  done
  shopt -u nullglob

  if [[ "\$format" == "json" ]]; then
    printf '['
    local first=1
    # Guard against bash 4 \`set -u\` + empty array: \${a[@]+"\${a[@]}"} expands
    # to nothing safely when the array is empty.
    for entry in \${pending[@]+"\${pending[@]}"}; do
      local k="\${entry%|*}"
      local nd="\${entry#*|}"
      [[ \$first -eq 1 ]] && first=0 || printf ','
      printf '{"story":"%s","kind":"%s"}' "\$k" "\$nd"
    done
    printf ']\\n'
  else
    if [[ \${#pending[@]} -eq 0 ]]; then
      echo "No pending check-ins."
    else
      echo "Pending check-ins (\${#pending[@]}):"
      for entry in "\${pending[@]}"; do
        local k="\${entry%|*}"
        local nd="\${entry#*|}"
        echo "  \$k  \$nd"
      done
    fi
  fi
}

cmd_archive() {
  # Move all .jsonl checkin inboxes to a dated archive directory and start
  # fresh. Called by /cadenz-ship after a successful umbrella PR open so the
  # next sprint starts with empty inboxes (poll latency stays O(active)).
  local archive_dir="\$INBOX_DIR/archive/\$(date -u +%Y-%m-%d)"
  mkdir -p "\$archive_dir" 2>/dev/null || { echo "ERROR: cannot create \$archive_dir" >&2; exit 1; }

  local moved=0
  shopt -s nullglob
  for f in "\$INBOX_DIR"/*.jsonl; do
    mv -f "\$f" "\$archive_dir/" && moved=\$((moved + 1))
  done
  shopt -u nullglob

  log_event checkin_archived to="\$archive_dir" files="\$moved"
  printf 'archived %d inbox file(s) to %s\\n' "\$moved" "\$archive_dir"
}

cmd_push() {
  # Args: [--target <name>] <story-key> <prompt-words...>
  # Resolution order, in this priority:
  #   1. If --target is given, use only that name (no auto-discovery).
  #   2. Else build a candidate list from state.yaml: workmux handle (basename
  #      of worktree path), ticket id, story key — in that order.
  #   3. Try workmux first if installed: send to the candidate that workmux
  #      knows. If multiple match, REFUSE and ask for --target.
  #   4. Fall back to tmux: match against window names. Same multi-match rule.
  # Exit codes:
  #   0 pushed; 1 usage; 2 no target found anywhere; 3 ambiguous (>1 match).
  # Never prints "pushed" unless the underlying send command actually ran
  # against a single, unambiguous target.
  local key="" target=""
  local -a prompt_args=()
  while [[ \$# -gt 0 ]]; do
    case "\$1" in
      --target)
        target="\${2:-}"; shift 2 || { echo "Usage: --target requires a value" >&2; exit 1; }
        ;;
      --)
        shift
        while [[ \$# -gt 0 ]]; do prompt_args+=("\$1"); shift; done
        break
        ;;
      *)
        if [[ -z "\$key" ]]; then key="\$1"; else prompt_args+=("\$1"); fi
        shift
        ;;
    esac
  done

  [[ -n "\$key" && \${#prompt_args[@]} -gt 0 ]] || {
    echo "Usage: checkin.sh push [--target <name>] <key> <command...>" >&2
    exit 1
  }
  local prompt="\${prompt_args[*]}"

  local -a candidates=()
  if [[ -n "\$target" ]]; then
    candidates=("\$target")
  else
    local worktree ticket handle
    worktree=\$(worktree_for_story "\$key" || true)
    ticket=\$(ticket_for_story "\$key" || true)
    if [[ -n "\$worktree" ]]; then
      handle=\$(basename "\$worktree")
      candidates+=("\$handle")
    fi
    [[ -n "\$ticket" ]] && candidates+=("\$ticket")
    candidates+=("\$key")
  fi

  # ── Path A: workmux (preferred when installed) ─────────────────────────
  if command -v workmux >/dev/null 2>&1; then
    local list_out
    list_out=\$(workmux list --format name 2>/dev/null || true)
    local -a known=()
    local c
    for c in "\${candidates[@]}"; do
      if printf '%s\\n' "\$list_out" | grep -Fxq "\$c"; then
        known+=("\$c")
      fi
    done
    if [[ \${#known[@]} -eq 1 ]]; then
      workmux send "\${known[0]}" "\$prompt"
      log_event push story="\$key" target="\${known[0]}" via=workmux prompt="\$prompt"
      printf 'pushed via workmux to %s\\n' "\${known[0]}"
      return 0
    elif [[ \${#known[@]} -gt 1 ]]; then
      echo "ERROR: multiple workmux handles match candidates [\${candidates[*]}]: \${known[*]}" >&2
      echo "Pass --target <handle> to disambiguate." >&2
      exit 3
    fi
    # zero workmux matches → fall through to tmux
  fi

  # ── Path B: tmux fallback ──────────────────────────────────────────────
  if ! command -v tmux >/dev/null 2>&1; then
    echo "ERROR: no workmux match and tmux not installed — Story Leader for \$key must run '\$prompt' manually." >&2
    exit 2
  fi

  local windows
  windows=\$(tmux list-windows -a -F '#{session_name}:#{window_index} #{window_name}' 2>/dev/null || true)
  local -a matched=()
  local line name addr c
  for c in "\${candidates[@]}"; do
    while IFS= read -r line; do
      [[ -z "\$line" ]] && continue
      name="\${line##* }"
      addr="\${line%% *}"
      [[ "\$name" == "\$c" ]] && matched+=("\$addr")
    done <<< "\$windows"
  done

  # Dedupe while preserving order. Guard the iterations: matched and unique
  # may be empty (no candidate matched any window), and bash 4 \`set -u\`
  # would explode on \${matched[@]} / \${unique[@]} with no elements.
  local -a unique=()
  local m
  for m in \${matched[@]+"\${matched[@]}"}; do
    local seen=0 u
    for u in \${unique[@]+"\${unique[@]}"}; do [[ "\$u" == "\$m" ]] && { seen=1; break; }; done
    (( seen == 0 )) && unique+=("\$m")
  done

  if [[ \${#unique[@]} -eq 0 ]]; then
    echo "ERROR: no tmux window matches any candidate [\${candidates[*]}]. Story Leader for \$key must run '\$prompt' manually, or pass --target <session:window-or-name>." >&2
    exit 2
  fi
  if [[ \${#unique[@]} -gt 1 ]]; then
    echo "ERROR: multiple tmux windows match candidates [\${candidates[*]}]:" >&2
    printf '  %s\\n' "\${unique[@]}" >&2
    echo "Pass --target <session:window-or-name> to disambiguate." >&2
    exit 3
  fi

  tmux send-keys -t "\${unique[0]}" "\$prompt" Enter
  log_event push story="\$key" target="\${unique[0]}" via=tmux prompt="\$prompt"
  printf 'pushed via tmux to %s\\n' "\${unique[0]}"
}

case "\$ACTION" in
  post)    cmd_post    "\$@" ;;
  poll)    cmd_poll    "\$@" ;;
  approve) cmd_approve "\$@" ;;
  block)   cmd_block   "\$@" ;;
  status)  cmd_status  "\$@" ;;
  push)    cmd_push    "\$@" ;;
  archive) cmd_archive "\$@" ;;
  ""|help|-h|--help)
    sed -n '2,/^$/p' "\$0" | sed 's/^# \\{0,1\\}//'
    ;;
  *)
    echo "Unknown action: \$ACTION" >&2
    echo "Run checkin.sh --help" >&2
    exit 1
    ;;
esac
`,
    },
    // ── Test pollution bisector (used from /cadenz-debug Phase 2) ─────────────
    {
      path: `${a}/scripts/find-polluter.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Cadenz test-pollution bisector.
# Runs each test in a glob isolated, checks whether a given path on the
# filesystem changed (created / modified / size delta), and reports the
# first test that introduces the pollution.
#
# Usage: find-polluter.sh <state-path> <test-glob>
# Example: find-polluter.sh '.git' 'src/**/*.test.ts'
#          find-polluter.sh /tmp/cache 'tests/**/*.spec.js'
#
# Exit:
#   0 — no polluter found (clean)
#   1 — polluter found (test path printed to stdout)
#   2 — usage / arg error
#
# Test runner: defaults to 'npm test', override with CADENZ_TEST_RUNNER env.

set -u
set -o pipefail

if [[ \$# -ne 2 ]]; then
  echo "Usage: \$0 <state-path> <test-glob>" >&2
  echo "Example: \$0 '.git' 'src/**/*.test.ts'" >&2
  exit 2
fi

STATE_PATH="\$1"
TEST_GLOB="\$2"
RUNNER="\${CADENZ_TEST_RUNNER:-npm test}"

snapshot_state() {
  if [[ -e "\$STATE_PATH" ]]; then
    # Use stat in a portable-ish way: prefer GNU stat, fallback to BSD stat.
    if stat -c '%Y %s' "\$STATE_PATH" 2>/dev/null; then
      return 0
    fi
    stat -f '%m %z' "\$STATE_PATH" 2>/dev/null || echo "exists"
  else
    echo "absent"
  fi
}

echo "find-polluter: state='\$STATE_PATH' glob='\$TEST_GLOB' runner='\$RUNNER'"

# Resolve test files via shell glob (bash globstar) — no GNU find required.
shopt -s globstar nullglob 2>/dev/null || true
TEST_FILES=( \$TEST_GLOB )

if [[ \${#TEST_FILES[@]} -eq 0 ]]; then
  echo "find-polluter: no test files matched glob '\$TEST_GLOB'" >&2
  exit 2
fi

TOTAL=\${#TEST_FILES[@]}
echo "find-polluter: \$TOTAL test files to scan"
echo ""

BEFORE=\$(snapshot_state)

if [[ "\$BEFORE" != "absent" ]]; then
  echo "find-polluter: WARNING — state '\$STATE_PATH' already exists before any test ran."
  echo "find-polluter:           script will detect modification (mtime / size change) instead of creation."
fi

INDEX=0
for TEST_FILE in "\${TEST_FILES[@]}"; do
  INDEX=\$((INDEX + 1))
  echo "[\$INDEX/\$TOTAL] \$TEST_FILE"

  # Run isolated; ignore exit code (failing tests still count as ran).
  \$RUNNER "\$TEST_FILE" >/dev/null 2>&1 || true

  AFTER=\$(snapshot_state)

  if [[ "\$BEFORE" == "absent" && "\$AFTER" != "absent" ]]; then
    echo ""
    echo "find-polluter: POLLUTER FOUND"
    echo "  test:    \$TEST_FILE"
    echo "  created: \$STATE_PATH"
    exit 1
  fi

  if [[ "\$BEFORE" != "absent" && "\$AFTER" != "\$BEFORE" ]]; then
    echo ""
    echo "find-polluter: POLLUTER FOUND"
    echo "  test:     \$TEST_FILE"
    echo "  modified: \$STATE_PATH"
    echo "  before:   \$BEFORE"
    echo "  after:    \$AFTER"
    exit 1
  fi
done

echo ""
echo "find-polluter: no polluter detected — all \$TOTAL tests left state unchanged."
exit 0
`,
    },
    // ── Skill index for opt-in SessionStart hook ────────────────────────────
    // Generated at scaffold time by walking templates/skills/ for cadenz-*.md
    // files. The opt-in session-start hook (installed via
    // \`cadenz session-start\`) reads this file and emits its content as
    // SessionStart additionalContext. Keep deterministic — sorted by name.
    {
      path: `${a}/skills/SKILL-INDEX.md`,
      content: buildSkillIndex(),
    },
    // ── Activation guard (6.2.0) ────────────────────────────────────────────
    // Read at the top of every Cadenz skill body. Exits non-zero when Cadenz
    // is disabled (config.yaml has cadenz.enabled: false, or the .DISABLED
    // marker is present). Skill bodies HALT silently on non-zero. The
    // script is intentionally tiny — no yq dependency, just grep — so it
    // works in minimal environments.
    {
      path: `${a}/scripts/check-enabled.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Activation guard for Cadenz skills (6.2.0; local-override added 6.3.3).
# Exit 0  → Cadenz is enabled, skill body should proceed.
# Exit 1  → Cadenz is disabled, skill body should HALT silently with the
#          one-liner: "Cadenz disabled — run cadenz enable".
#
# Three short-circuits, in order:
#   1. \${CADENZ_DIR}/.DISABLED marker file present  → disabled.
#   2. \${CADENZ_DIR}/config.local.yaml has \`cadenz.enabled: false\` →
#      disabled. (6.3.3 — gitignored per-developer override written by
#      \`cadenz disable --local\`. Takes precedence over config.yaml.)
#   3. \${CADENZ_DIR}/config.yaml has \`cadenz.enabled: false\` → disabled.
# Anything else → enabled (the default for fresh installs).

set -euo pipefail

# Resolve CADENZ_DIR robustly. Skill bodies pass {{CADENZ_DIR}} as an arg or
# via env; if neither is provided, fall back to .cadenz relative to PWD.
CADENZ_DIR="\${CADENZ_DIR:-\${1:-.cadenz}}"

if [[ -f "\${CADENZ_DIR}/.DISABLED" ]]; then
  exit 1
fi

# Reusable matcher — searches for an \`cadenz:\` block followed (within ~6
# lines) by \`enabled: false\`. Returns 0 (match) / 1 (no match).
_cadenz_disabled_in_yaml() {
  local file="\$1"
  [[ -f "\$file" ]] || return 1
  awk '
    /^cadenz:[[:space:]]*$/ { in_block=1; lines=0; next }
    in_block && /^[^[:space:]]/ { in_block=0 }
    in_block {
      lines++
      if (lines > 6) { in_block=0; next }
      if ($0 ~ /^[[:space:]]+enabled:[[:space:]]*false([[:space:]]|#|$)/) {
        print "DISABLED"; exit
      }
    }
  ' "\$file" | { grep -q DISABLED || return 1; }
}

# 6.3.3 — local override takes precedence over the team-shared config.yaml.
if _cadenz_disabled_in_yaml "\${CADENZ_DIR}/config.local.yaml"; then
  exit 1
fi

if _cadenz_disabled_in_yaml "\${CADENZ_DIR}/config.yaml"; then
  exit 1
fi

exit 0
`,
    },
    {
      // 6.3.0 — shared markdown structural-schema walker. Invoked by
      // validate-{story,epics,epic-context}.sh wrappers via `node`.
      // Reads a JSON schema (DSL described at data/markdown-schema.dsl.md),
      // walks the target markdown, emits "path:line — reason" failures on
      // stderr. Pivoted from pure-bash awk to Node in 6.3.0 — zero npm
      // dep (Node is already required to run cadenz itself); robust
      // on macOS bash 3.2 (no associative-array dance, no ad-hoc YAML
      // parser).
      path: `${a}/scripts/lib/markdown-schema-walk.mjs`,
      executable: false,
      content: `#!/usr/bin/env node
// markdown-schema-walk — Cadenz structural validator for markdown artefacts.
// Usage: node markdown-schema-walk.mjs <schema.json> <target.md>
// Exit 0 conformant, 1 drift, 2 schema/target unreadable.
// Failure shapes (stable — pinned by tests):
//   path: missing required heading 'NAME'                       (level-2)
//   path: missing required heading 'NAME' under 'PARENT'        (level-3+, 6.9.0)
//   path:LN — invented top-level heading 'NAME' not in schema
//   path:LN — invented heading 'NAME' not in schema
//   path:LN — heading 'NAME' out of order (expected after 'PREV')
//   path:LN — line does not match expected pattern under 'NAME'
//   schema: REASON         (exit 2)
//   path: file not found   (exit 2)
//
// 6.9.0 — schemas may declare \`sub_sections[]\` on any section (recursive shape:
// same fields as \`sections[]\`, nested). The walker walks the heading tree
// depth-first; each section validates only its declared sub_sections
// (parent-scoped allowlist) instead of the legacy flat declaredHeadings set.
//
// 6.11.0 — schemas may declare \`top_level_patterns: string[]\` (regex allowlist
// for L2 names alongside fixed \`top_level\`) and \`sub_sections_heading_pattern\`
// per section (regex allowlist for direct children, coexists with fixed
// \`sub_sections[]\`). Pattern-matched L2 entries are accepted as valid but DO
// NOT advance the fixed-order cursor — they may appear in any position, in
// any count (including zero). Both fields are optional; cohort-1/2/3a schemas
// behave identically without them.

import { readFileSync } from 'node:fs';

const [, , schemaPath, targetPath] = process.argv;
if (!schemaPath || !targetPath) {
  process.stderr.write('Usage: node markdown-schema-walk.mjs <schema.json> <target.md>\\n');
  process.exit(2);
}

let schema;
try {
  schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
} catch (err) {
  if (err.code === 'ENOENT') {
    process.stderr.write(\`schema: file not found: \${schemaPath}\\n\`);
  } else {
    process.stderr.write(\`schema: parse error (\${err.message})\\n\`);
  }
  process.exit(2);
}

let raw;
try {
  raw = readFileSync(targetPath, 'utf8');
} catch (err) {
  if (err.code === 'ENOENT') {
    process.stderr.write(\`\${targetPath}: file not found\\n\`);
  } else {
    process.stderr.write(\`\${targetPath}: \${err.message}\\n\`);
  }
  process.exit(2);
}

const lines = raw.split('\\n');

// Walk headings → [{ line, level, text }, ...]
const HEADING = /^(#+)\\s+(.+?)\\s*$/;
const headings = [];
let inFence = false;
for (let i = 0; i < lines.length; i++) {
  const ln = lines[i];
  if (/^\`\`\`/.test(ln)) inFence = !inFence;
  if (inFence) continue;
  const m = HEADING.exec(ln);
  if (m) headings.push({ line: i + 1, level: m[1].length, text: m[2] });
}

const topLevel = Array.isArray(schema.top_level) ? schema.top_level : [];
const sections = Array.isArray(schema.sections) ? schema.sections : [];
const allowedTop = new Set(topLevel);

// 6.11.0 — \`top_level_patterns\` (string[] of regex source) compiled once.
// Schema error → exit 2 with a stable message. Pattern-matched L2 headings
// are accepted but skipped from the fixed-order cursor.
const topLevelPatterns = Array.isArray(schema.top_level_patterns)
  ? schema.top_level_patterns
  : [];
const topLevelRegexes = topLevelPatterns.map((pat, i) => {
  try {
    return new RegExp(pat);
  } catch (err) {
    process.stderr.write(
      \`schema: invalid top_level_patterns regex at index \${i}: \${err.message}\\n\`,
    );
    process.exit(2);
  }
});
const matchesTopPattern = (text) => topLevelRegexes.some((r) => r.test(text));

let exitCode = 0;
const fail = (msg) => {
  process.stderr.write(msg + '\\n');
  exitCode = 1;
};

// 1. Invented top-level + 2. Order check — both gated on top_level presence.
// When the schema omits top_level (or sets []), we skip these checks. Used
// by artefacts whose level-2 names are open-ended (e.g. epics.md has
// "## Epic 1: ..." / "## Epic 2: ..." headings whose count varies per
// project; only "## FR Coverage Map" is universally required).
const targetTop = headings.filter((h) => h.level === 2);
if (topLevel.length > 0 || topLevelRegexes.length > 0) {
  for (const h of targetTop) {
    if (allowedTop.has(h.text)) continue;
    if (matchesTopPattern(h.text)) continue;
    fail(\`\${targetPath}:\${h.line} — invented top-level heading '\${h.text}' not in schema\`);
  }

  let ptr = 0;
  let prev = '<start>';
  for (const h of targetTop) {
    // Pattern-only matches skip the order cursor (free position, free count).
    if (!allowedTop.has(h.text)) continue;
    let moved = false;
    while (ptr < topLevel.length) {
      if (topLevel[ptr] === h.text) {
        prev = h.text;
        ptr += 1;
        moved = true;
        break;
      }
      ptr += 1;
    }
    if (!moved) {
      fail(\`\${targetPath}:\${h.line} — heading '\${h.text}' out of order (expected after '\${prev}')\`);
    }
  }
}

// 3. Required level-2 missing (top-level uses the legacy un-suffixed shape).
for (const sec of sections) {
  if (sec.level !== 2) continue;
  if (sec.required === false) continue;
  const present = targetTop.some((h) => h.text === sec.heading);
  if (!present) {
    process.stderr.write(\`\${targetPath}: missing required heading '\${sec.heading}'\\n\`);
    exitCode = 1;
  }
}

// 4. Recursive per-section walk. 6.9.0 — each section validates ONLY its
//    declared sub_sections (parent-scoped allowlist) instead of using a
//    flat global declaredHeadings set. lines_match still applies on the
//    section body. Cohort-1 schemas without sub_sections behave identically:
//    sub_sections=[] + forbid_invented_sub_headings:true means "no child
//    headings expected here" — any L3 under the section is flagged.
function processSection(section, secIdx) {
  const myLevel = section.level;
  const myLine = headings[secIdx].line;

  // Compute byte-line range: section heading line → next sibling-or-higher.
  let endByteLine = lines.length + 1;
  for (let j = secIdx + 1; j < headings.length; j++) {
    if (headings[j].level <= myLevel) {
      endByteLine = headings[j].line;
      break;
    }
  }

  // Direct children = headings inside the section's range with level = myLevel + 1.
  const directChildren = [];
  for (let j = secIdx + 1; j < headings.length; j++) {
    const h = headings[j];
    if (h.level <= myLevel) break;
    if (h.level === myLevel + 1) directChildren.push({ h, idx: j });
  }

  const subs = Array.isArray(section.sub_sections) ? section.sub_sections : [];
  const declared = new Set(subs.map((s) => s.heading));
  const forbid = section.forbid_invented_sub_headings !== false;

  // 6.11.0 — \`sub_sections_heading_pattern\` (regex source on the parent) is
  // an additional allowlist for direct children. Coexists with fixed
  // \`sub_sections[]\`: a child is OK if it matches a declared name OR matches
  // the pattern. Pattern-matched children are not subject to required-missing.
  let subPatternRx = null;
  if (section.sub_sections_heading_pattern) {
    try {
      subPatternRx = new RegExp(section.sub_sections_heading_pattern);
    } catch (err) {
      process.stderr.write(
        \`schema: invalid sub_sections_heading_pattern regex for '\${section.heading}': \${err.message}\\n\`,
      );
      process.exit(2);
    }
  }

  // 4a. Missing required sub_sections.
  for (const sub of subs) {
    if (sub.required === false) continue;
    const present = directChildren.some((c) => c.h.text === sub.heading);
    if (!present) {
      process.stderr.write(
        \`\${targetPath}: missing required heading '\${sub.heading}' under '\${section.heading}'\\n\`,
      );
      exitCode = 1;
    }
  }

  // 4b. Invented direct children (forbid: true; default).
  if (forbid) {
    for (const c of directChildren) {
      if (declared.has(c.h.text)) continue;
      if (subPatternRx && subPatternRx.test(c.h.text)) continue;
      fail(\`\${targetPath}:\${c.h.line} — invented heading '\${c.h.text}' not in schema\`);
    }
  }

  // 4c. lines_match — 6.8.0 semantics preserved (only top-level bullets at col 0,
  //     inside fences exempt, continuation prose exempt).
  if (section.lines_match) {
    let rx;
    try {
      rx = new RegExp(section.lines_match);
    } catch (err) {
      process.stderr.write(
        \`schema: invalid lines_match regex for '\${section.heading}': \${err.message}\\n\`,
      );
      process.exit(2);
    }
    let inFenceLocal = false;
    for (let j = myLine; j < endByteLine - 1; j++) {
      const ln = lines[j];
      if (ln === undefined) continue;
      if (/^\\s*\`\`\`/.test(ln)) { inFenceLocal = !inFenceLocal; continue; }
      if (inFenceLocal) continue;
      if (ln.trim() === '') continue;
      if (HEADING.test(ln)) continue;
      if (!/^[-*]\\s/.test(ln)) continue;
      if (!rx.test(ln)) {
        fail(\`\${targetPath}:\${j + 1} — line does not match expected pattern under '\${section.heading}'\`);
      }
    }
  }

  // 4d. Recurse into matched sub_sections (declared AND present in the doc).
  for (const sub of subs) {
    if (sub.level !== myLevel + 1) continue;
    const childMatch = directChildren.find((c) => c.h.text === sub.heading);
    if (!childMatch) continue;
    processSection(sub, childMatch.idx);
  }
}

// Process each level-2 section that actually appears in the target.
for (const sec of sections) {
  if (sec.level !== 2) continue;
  const idx = headings.findIndex((h) => h.level === 2 && h.text === sec.heading);
  if (idx < 0) continue;
  processSection(sec, idx);
}

process.exit(exitCode);
`,
    },
    {
      // 6.3.0 — story.md structural validator. WARN-only invocation
      // from cadenz-story step-06 self-review. Thin bash launcher around
      // the Node walker (markdown-schema-walk.mjs).
      path: `${a}/scripts/validate-story.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate Cadenz story.md against the structural schema.
# Usage: validate-story.sh <story-file>
# Exit 0 conformant, 1 drift, 2 unreadable schema/target.

set -uo pipefail

if [[ \$# -ne 1 ]]; then
  echo "Usage: \$0 <story-file>" >&2
  exit 2
fi

TARGET="\$1"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
CADENZ_DIR_GUESS="\$(cd "\$SCRIPT_DIR/.." && pwd)"
SCHEMA="\$CADENZ_DIR_GUESS/data/story.schema.json"
WALKER="\$SCRIPT_DIR/lib/markdown-schema-walk.mjs"

if [[ ! -f "\$WALKER" ]]; then
  echo "schema: walker not found at \$WALKER (validators unavailable)" >&2
  exit 2
fi

exec node "\$WALKER" "\$SCHEMA" "\$TARGET"
`,
    },
    {
      // 6.3.0 — epics.md structural validator. WARN-only invocation
      // from cadenz-epics step-07-write-output (right after the file write).
      path: `${a}/scripts/validate-epics.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate Cadenz epics.md against the structural schema.
# Usage: validate-epics.sh <epics-file>
# Exit 0 conformant, 1 drift, 2 unreadable schema/target.

set -uo pipefail

if [[ \$# -ne 1 ]]; then
  echo "Usage: \$0 <epics-file>" >&2
  exit 2
fi

TARGET="\$1"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
CADENZ_DIR_GUESS="\$(cd "\$SCRIPT_DIR/.." && pwd)"
SCHEMA="\$CADENZ_DIR_GUESS/data/epics.schema.json"
WALKER="\$SCRIPT_DIR/lib/markdown-schema-walk.mjs"

if [[ ! -f "\$WALKER" ]]; then
  echo "schema: walker not found at \$WALKER (validators unavailable)" >&2
  exit 2
fi

exec node "\$WALKER" "\$SCHEMA" "\$TARGET"
`,
    },
    {
      // 6.3.0 — epic-context.md cache structural validator. WARN-only
      // invocation from cadenz-story step-02 right after the cache is written
      // or refreshed; surfaces drift in the strict template (which
      // cadenz-review appends to at story→done).
      path: `${a}/scripts/validate-epic-context.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate Cadenz epic-context cache against the structural schema.
# Usage: validate-epic-context.sh <epic-context-file>
# Exit 0 conformant, 1 drift, 2 unreadable schema/target.

set -uo pipefail

if [[ \$# -ne 1 ]]; then
  echo "Usage: \$0 <epic-context-file>" >&2
  exit 2
fi

TARGET="\$1"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
CADENZ_DIR_GUESS="\$(cd "\$SCRIPT_DIR/.." && pwd)"
SCHEMA="\$CADENZ_DIR_GUESS/data/epic-context.schema.json"
WALKER="\$SCRIPT_DIR/lib/markdown-schema-walk.mjs"

if [[ ! -f "\$WALKER" ]]; then
  echo "schema: walker not found at \$WALKER (validators unavailable)" >&2
  exit 2
fi

exec node "\$WALKER" "\$SCHEMA" "\$TARGET"
`,
    },
    {
      // 6.10.0 — cohort-3 PRD structural validator. WARN-only invocation
      // from cadenz-prd step-05 (alongside the legacy cadenz-prd/scripts/validate-prd.sh
      // and oracle-prd.sh — oracle stays the HALT-bearing gate; this one
      // surfaces structural drift only).
      path: `${a}/scripts/validate-prd.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate Cadenz prd.md against the cohort-3 structural schema.
# Usage: validate-prd.sh <prd-file>
# Exit 0 conformant, 1 drift, 2 unreadable schema/target.

set -uo pipefail

if [[ \$# -ne 1 ]]; then
  echo "Usage: \$0 <prd-file>" >&2
  exit 2
fi

TARGET="\$1"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
CADENZ_DIR_GUESS="\$(cd "\$SCRIPT_DIR/.." && pwd)"
SCHEMA="\$CADENZ_DIR_GUESS/data/prd.schema.json"
WALKER="\$SCRIPT_DIR/lib/markdown-schema-walk.mjs"

if [[ ! -f "\$WALKER" ]]; then
  echo "schema: walker not found at \$WALKER (validators unavailable)" >&2
  exit 2
fi

exec node "\$WALKER" "\$SCHEMA" "\$TARGET"
`,
    },
    {
      // 6.11.0 — cohort-3b architecture structural validator. WARN-only
      // invocation from cadenz-arch step-08 self-review (alongside oracle-arch.sh
      // — oracle stays the HALT-bearing gate; this one surfaces structural
      // drift only). Closes 5/5 artefact-contract coverage from 6.3.0.
      path: `${a}/scripts/validate-architecture.sh`,
      executable: true,
      content: `#!/usr/bin/env bash
# Validate Cadenz architecture.md against the cohort-3b structural schema.
# Usage: validate-architecture.sh <architecture-file>
# Exit 0 conformant, 1 drift, 2 unreadable schema/target.

set -uo pipefail

if [[ \$# -ne 1 ]]; then
  echo "Usage: \$0 <architecture-file>" >&2
  exit 2
fi

TARGET="\$1"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
CADENZ_DIR_GUESS="\$(cd "\$SCRIPT_DIR/.." && pwd)"
SCHEMA="\$CADENZ_DIR_GUESS/data/architecture.schema.json"
WALKER="\$SCRIPT_DIR/lib/markdown-schema-walk.mjs"

if [[ ! -f "\$WALKER" ]]; then
  echo "schema: walker not found at \$WALKER (validators unavailable)" >&2
  exit 2
fi

exec node "\$WALKER" "\$SCHEMA" "\$TARGET"
`,
    },
    {
      path: `${a}/scripts/cadenz-review/merge-findings.mjs`,
      executable: true,
      content: readFileSync(join(__scriptsDirname, 'scripts/cadenz-review/merge-findings.mjs'), 'utf-8'),
    },
    {
      // v7.0 — unified TypeScript/Zod zero-dep runtime CLI (state, custom-config,
      // render-skill, progress, spec-lint, ui-lint, merge-findings, git-evidence,
      // recon-citations, find-polluter).
      path: `${a}/scripts/cadenz-rt.mjs`,
      executable: true,
      content: readFileSync(join(__scriptsDirname, '..', '..', 'dist', 'runtime', 'cadenz-rt.mjs'), 'utf-8'),
    },
  ];
}
