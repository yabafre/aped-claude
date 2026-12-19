import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { issueTrackerSection } from './providers/issue-tracker.js';
import { gitProviderSection } from './providers/git-provider.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadCSV(name) {
  try {
    return readFileSync(join(__dirname, 'data', name), 'utf-8');
  } catch {
    // Fallback: return minimal CSV if data files not bundled
    if (name === 'domain-complexity.csv') return DOMAIN_COMPLEXITY_CSV;
    if (name === 'project-types.csv') return PROJECT_TYPES_CSV;
    return '';
  }
}

function loadDataFile(name) {
  // Used for non-CSV bundled data files (JSON schema, etc). Returns empty
  // string when the file isn't packed — validate-state.sh skips schema
  // checks gracefully on missing schema, so an empty payload is the safe
  // fallback for offline or stripped installs.
  try {
    return readFileSync(join(__dirname, 'data', name), 'utf-8');
  } catch {
    return '';
  }
}

export function references(c) {
  const a = c.cadenzDir;
  const ts = c.ticketSystem ?? 'none';
  const gp = c.gitProvider ?? 'github';
  return [
    {
      path: `${a}/cadenz-analyze/references/research-prompts.md`,
      content: RESEARCH_PROMPTS,
    },
    {
      path: `${a}/cadenz-prd/references/fr-rules.md`,
      content: FR_RULES,
    },
    {
      path: `${a}/cadenz-prd/references/domain-complexity.csv`,
      content: loadCSV('domain-complexity.csv'),
    },
    {
      path: `${a}/cadenz-prd/references/project-types.csv`,
      content: loadCSV('project-types.csv'),
    },
    {
      path: `${a}/cadenz-epics/references/epic-rules.md`,
      content: EPIC_RULES,
    },
    {
      path: `${a}/cadenz-dev/references/tdd-engine.md`,
      content: TDD_ENGINE,
    },
    {
      path: `${a}/cadenz-review/references/review-criteria.md`,
      content: REVIEW_CRITERIA,
    },
    {
      path: `${a}/cadenz-ux/references/ux-patterns.md`,
      content: UX_PATTERNS,
    },
    {
      path: `${a}/cadenz-status/references/status-format.md`,
      content: STATUS_FORMAT,
    },
    {
      path: `${a}/cadenz-course/references/scope-change-guide.md`,
      content: SCOPE_CHANGE_GUIDE,
    },
    {
      path: `${a}/cadenz-context/references/analysis-checklist.md`,
      content: ANALYSIS_CHECKLIST,
    },
    {
      path: `${a}/cadenz-qa/references/test-patterns.md`,
      content: TEST_PATTERNS,
    },
    {
      path: `${a}/cadenz-dev/references/ticket-git-workflow.md`,
      content: buildTicketGitWorkflow(ts, gp),
    },
    // 6.2.0 — JSON Schema for state.yaml (draft 2019-09). Read by
    // validate-state.sh via `npx -y ajv-cli@^5`; WARN-only on any mismatch.
    // Shipping the schema in-tree (not via npm dependency) keeps
    // `cadenz` itself dependency-free. Both v3 and v4 ship: a scaffold
    // mid-migration (or a hand-pinned project) may still carry either
    // schema_version, and validate-state.sh selects the matching file by
    // `.schema_version`. The v4 schema was authored in 6.7.5 (alongside the
    // sprint.mode/stack_order migration) but never wired into the manifest;
    // until then every v4 file silently skipped strict validation.
    {
      path: `${a}/data/state.yaml.schema.v3.json`,
      content: loadDataFile('state.yaml.schema.v3.json'),
    },
    {
      path: `${a}/data/state.yaml.schema.v4.json`,
      content: loadDataFile('state.yaml.schema.v4.json'),
    },
    // 6.3.0 — markdown structural-schema DSL spec + per-artefact schemas.
    // Read by validate-{artefact}.sh wrappers via the shared Node walker
    // (lib/markdown-schema-walk.mjs). Schemas live in JSON for parity
    // with state.yaml.schema.v3.json (chantier S, 6.2.0). WARN-only at
    // producer-side gates in 6.3.0; ERROR escalation in 7.0.0.
    {
      path: `${a}/data/markdown-schema.dsl.md`,
      content: loadDataFile('markdown-schema.dsl.md'),
    },
    {
      path: `${a}/data/story.schema.json`,
      content: loadDataFile('story.schema.json'),
    },
    {
      path: `${a}/data/epics.schema.json`,
      content: loadDataFile('epics.schema.json'),
    },
    {
      path: `${a}/data/epic-context.schema.json`,
      content: loadDataFile('epic-context.schema.json'),
    },
    // 6.10.0 — cohort-3 PRD schema. Same walker, level-2 sections only
    // (no sub_sections in this iteration). lines_match on FR / NFR bullets
    // accepts legacy `FR1:` + canonical `FR-1:` + bold-wrapped forms.
    {
      path: `${a}/data/prd.schema.json`,
      content: loadDataFile('prd.schema.json'),
    },
    // 6.11.0 — cohort-3b architecture schema. Closes 5/5 artefact-contract
    // coverage. Uses the new DSL fields top_level_patterns (ADR pattern at
    // L2) and sub_sections_heading_pattern (Component pattern at L3 under
    // Phase 4). Phase 6/7/8 sections added to the skill skeleton align with
    // step-09-finalize.md's state.yaml counters.
    {
      path: `${a}/data/architecture.schema.json`,
      content: loadDataFile('architecture.schema.json'),
    },
  ];
}

const RESEARCH_PROMPTS = `# Research Agent Prompts

Use these prompts when launching the 3 parallel research agents in the Analyze phase.

## Agent 1: Market Research

You are a market research analyst. Investigate the following for the project idea provided:

### Questions to Answer
1. **Customer Behavior**: How do target users currently solve this problem? What tools/workarounds do they use?
2. **Pain Points**: What are the top 3-5 frustrations with existing solutions? Where do users drop off or give up?
3. **Competitive Landscape**: Who are the direct competitors? Indirect competitors? What are their strengths and weaknesses?
4. **Market Size**: What is the TAM/SAM/SOM? Is the market growing, stable, or declining?
5. **Pricing Models**: How do competitors price? Freemium, subscription, usage-based, one-time?
6. **Distribution**: How do competitors acquire users? What channels work in this space?

### Output Format
\`\`\`markdown
## Market Research Findings

### Customer Behavior & Pain Points
- [findings with sources]

### Competitive Landscape
| Competitor | Strengths | Weaknesses | Pricing |
|------------|-----------|------------|---------|

### Market Size & Trends
- [TAM/SAM/SOM estimates with sources]

### Key Insights
- [3-5 actionable insights]
\`\`\`

### WebSearch Usage
Search for: \`{product_domain} market size {current_year}\`, \`{competitor_names} review\`, \`{target_user} pain points {product_domain}\`

---

## Agent 2: Domain Research

You are a domain analyst. Investigate the industry and regulatory landscape:

### Questions to Answer
1. **Industry Trends**: What are the top 3 trends shaping this domain? What's emerging?
2. **Regulations**: What compliance requirements exist? (GDPR, HIPAA, PCI-DSS, SOC2, etc.)
3. **Standards**: What industry standards or certifications are relevant?
4. **Barriers to Entry**: What are the technical, legal, or financial barriers?
5. **Ecosystem**: What platforms, APIs, or integrations are essential in this space?

### Output Format
\`\`\`markdown
## Domain Research Findings

### Industry Trends
- [trend with evidence]

### Regulatory & Compliance
- [regulation: requirement and impact]

### Standards & Certifications
- [standard: relevance]

### Barriers & Ecosystem
- [barrier/integration: details]
\`\`\`

### WebSearch Usage
Search for: \`{domain} regulations {current_year}\`, \`{domain} industry trends\`, \`{domain} compliance requirements software\`

---

## Agent 3: Technical Research

You are a technical architect. Investigate technology options and patterns:

### Questions to Answer
1. **Tech Stack Options**: What frameworks, languages, and tools are best suited? Why?
2. **Architecture Patterns**: What architecture patterns do successful products in this space use?
3. **Integration Points**: What third-party APIs, services, or platforms need integration?
4. **Open Source**: What open-source tools and libraries are available and mature?
5. **Scalability Considerations**: What technical decisions will impact scaling?
6. **Developer Experience**: What SDKs, docs, and tooling exist in this ecosystem?

### Output Format
\`\`\`markdown
## Technical Research Findings

### Recommended Tech Stack
- [technology: rationale]

### Architecture Patterns
- [pattern: when to use, trade-offs]

### Integration Points
| Service/API | Purpose | Maturity | Notes |
|-------------|---------|----------|-------|

### Open Source Tools
- [tool: purpose, stars/activity, license]

### Scalability Notes
- [consideration: impact]
\`\`\`

### WebSearch Usage
Search for: \`{tech_stack} best practices {current_year}\`, \`{product_type} architecture patterns\`, \`{integration_name} API documentation\`
`;

const FR_RULES = `# Functional Requirements Quality Rules

## FR Format

Every FR MUST follow this format:
\`\`\`
FR#: [Actor] can [capability] [context/constraint]
\`\`\`

### Examples
- \`FR1: User can create an account using email and password\`
- \`FR12: Admin can export user data as CSV filtered by date range\`
- \`FR25: System can process payment transactions within 3 seconds\`

### Actors
Use specific actors, not generic ones:
- **Good**: User, Admin, Manager, System, API Consumer
- **Bad**: Someone, People, Anyone, They

## Anti-Patterns (MUST NOT appear in FRs)

### Subjective Adjectives
These words are unmeasurable and untestable:
- ~~easy~~ — specify the number of steps or clicks
- ~~intuitive~~ — specify the interaction pattern
- ~~fast~~ — specify the time threshold (e.g., "within 2 seconds")
- ~~responsive~~ — specify the breakpoints or time limits
- ~~simple~~ — specify the complexity constraints

### Vague Quantifiers
These words hide undefined scope:
- ~~multiple~~ — specify the exact number or range (e.g., "up to 10")
- ~~several~~ — specify the count
- ~~various~~ — list the specific items

### Implementation Leakage
FRs describe WHAT, not HOW:
- **Bad**: \`FR5: User can login using React form with JWT tokens\`
- **Good**: \`FR5: User can authenticate with email and password\`
- No technology names (React, PostgreSQL, Redis)
- No implementation details (JWT, REST, WebSocket)
- No specific libraries or frameworks

## NFR Format

\`\`\`
The system shall [metric] [condition] [measurement method]
\`\`\`

### Examples
- \`The system shall respond to API requests within 200ms at the 95th percentile under normal load\`
- \`The system shall support 10,000 concurrent users without degradation\`
- \`The system shall achieve WCAG 2.1 AA compliance on all public pages\`

### NFR Categories (include only when relevant)
- **Performance**: response times, throughput, resource usage
- **Security**: authentication, authorization, encryption, compliance
- **Scalability**: concurrent users, data volume, geographic distribution
- **Accessibility**: WCAG level, assistive technology support
- **Integration**: API compatibility, data format standards, protocol support

## Information Density Rules

- Every sentence carries weight — zero fluff
- No preambles ("In order to provide...", "The system should aim to...")
- No redundant context (if it's in the Product Scope, don't repeat in FRs)
- One FR = one capability (no compound FRs with "and" joining unrelated actions)
`;

const EPIC_RULES = `# Epic & Story Design Rules

## Epic Design Principles

### 1. User Value First
Each epic delivers COMPLETE functionality for its domain. Epics are organized by what users can DO, not by technical layers.

**Correct patterns:**
- "User Authentication and Profiles" — complete auth system end-to-end
- "Content Management" — full CRUD for content with publishing
- "Payment Processing" — billing, subscriptions, invoicing

**Wrong patterns:**
- "Database Setup" — no user value, technical layer
- "API Development" — no user value, technical layer
- "Frontend Components" — no user value, technical layer
- "Infrastructure" — exception: acceptable as Epic 1 if project needs scaffolding

### 2. Independence
- Each epic stands alone — no forward dependencies between epics
- Epic N should NOT require Epic N+1 to be useful
- If epics are interdependent, merge them or restructure

### 3. User-Outcome Naming
Epic names describe outcomes:
- "Users can manage their accounts" not "Account Module"
- "Team collaboration and sharing" not "Sharing Feature"

## Story Design Rules

### Format
\`\`\`
As a [role], I want [capability], so that [benefit].
\`\`\`

### Acceptance Criteria
Use Given/When/Then format:
\`\`\`
Given [context/precondition],
When [action/trigger],
Then [expected outcome].
\`\`\`

Minimum 1 AC per story. Each AC must be independently testable.

### Sizing
- Each story completable in **1 dev session** (single agent invocation)
- If a story has more than 8 tasks, split it
- If a story touches more than 5 files, consider splitting

### Dependency Rules
- No forward dependencies between stories within an epic
- Stories should be implementable in listed order but not REQUIRE that order
- Exception: Epic 1 Story 1 (setup) must come first if it scaffolds the project

### Database Rule
- DB tables/schemas created ONLY when the story that needs them is implemented
- Do NOT create all tables upfront in a "database story"
- Each story creates its own tables as part of implementation

### Starter Template Rule
If the project needs initial scaffolding:
- Epic 1, Story 1 = "Project Setup"
- Covers: project init, dependency install, config files, basic structure
- All subsequent stories build on this foundation

## Validation Gates

### Gate 1: FR Coverage
- Every FR from PRD mapped to exactly one epic
- No orphan FRs, no phantom FRs

### Gate 2: Architecture Compliance
- Stories respect project architecture (from project-context or PRD)
- No stories that violate stated technical decisions

### Gate 3: Story Quality
- Every story has: user story format, ACs in Given/When/Then, tasks with checkboxes
- No story exceeds single-session size

### Gate 4: Epic Structure
- Epics organized by user value
- No technical-layer epics (except setup)
- No forward dependencies
`;

const TDD_ENGINE = `# TDD Engine — Red-Green-Refactor Rules

## Core Cycle

### RED — Write Failing Test First
1. Read the task and its AC reference
2. Write test(s) that verify the expected behavior
3. Run tests — they MUST fail (if they pass, the test is wrong or the feature already exists)
4. If test doesn't fail: re-examine the test, ensure it actually tests new behavior

### GREEN — Minimal Implementation
1. Write the MINIMUM code to make the failing test pass
2. No extra features, no premature optimization
3. Run tests — they MUST pass
4. If tests fail: fix the implementation, not the test (unless the test was wrong)

### REFACTOR — Improve While Green
1. Improve code structure, naming, duplication
2. Run tests after each refactor step — they MUST stay green
3. No new behavior in refactor phase

## Gate Checklist (5 conditions — ALL required before marking \`[x]\`)

- [ ] **Tests exist** — at least one test covers this task's behavior
- [ ] **Tests pass 100%** — all tests for this task pass
- [ ] **Implementation matches** — code does exactly what the task describes, no more
- [ ] **ACs satisfied** — all linked ACs have code evidence
- [ ] **No regressions** — full test suite passes, not just this task's tests

## HALT Conditions

### Immediate HALT (ask user):
- **New dependency needed** — library, service, or API not in Dev Notes
- **3 consecutive failures** — same test failing after 3 fix attempts
- **Missing config** — environment variable, API key, or service not available
- **Ambiguity** — task or AC interpretation unclear

### Do NOT halt:
- Minor warnings that don't affect functionality
- Style preferences (follow existing patterns)
- Optional improvements not in task scope

## Sprint Status Update Rules

### Story Status Transitions
\`\`\`
backlog -> ready-for-dev -> in-progress -> review -> done
                                    ^              |
                                    +--------------+
                                   (if review finds issues)
\`\`\`

### Epic Status Rules
- Epic -> \`in-progress\` when its first story moves to \`in-progress\`
- Epic -> \`done\` when ALL its stories are \`done\`

## Review Continuation Protocol

When a story returns from review with \`[AI-Review]\` items:

1. Story status will be \`in-progress\` (set by cadenz-review)
2. Look for items formatted as: \`[AI-Review][Severity] Description [file:line]\`
3. Address ALL \`[AI-Review]\` items BEFORE continuing with regular tasks
4. For each item:
   - Read the cited file:line
   - Apply the fix following TDD (write test for the issue, fix, verify)
   - Remove the \`[AI-Review]\` tag once resolved

## Writable Sections in Story File

Only modify these sections during development:
- **Tasks**: Mark checkboxes \`[x]\` as tasks complete
- **Dev Agent Record**: Fill in model, timestamps, debug log, completion notes, file list

Do NOT modify: User Story, Acceptance Criteria, Dev Notes (these are the spec).

## Definition of Done (25-item checklist)

### Code Quality (5)
- [ ] No commented-out code
- [ ] No TODO/FIXME without linked issue
- [ ] Functions < 50 lines
- [ ] No duplicate logic
- [ ] Consistent naming conventions

### Testing (5)
- [ ] All new code has tests
- [ ] Tests are deterministic (no flaky tests)
- [ ] Edge cases covered
- [ ] Error paths tested
- [ ] Full suite passes

### Security (5)
- [ ] Input validation on all user inputs
- [ ] No hardcoded secrets
- [ ] Authentication checks where needed
- [ ] Authorization checks where needed
- [ ] No SQL/command injection vectors

### Documentation (5)
- [ ] Complex logic has comments
- [ ] Public APIs documented
- [ ] Config changes documented
- [ ] Migration steps documented (if applicable)
- [ ] Dev Agent Record filled

### Integration (5)
- [ ] No breaking changes to existing APIs
- [ ] Database migrations are reversible
- [ ] Environment variables documented
- [ ] Dependencies are pinned
- [ ] CI/CD pipeline passes (if applicable)
`;

const REVIEW_CRITERIA = `# Adversarial Review Criteria

## Severity Definitions

| Severity | Definition | Action |
|----------|-----------|--------|
| **CRITICAL** | Task marked done with no code evidence, security vulnerability, data loss risk | Must fix immediately |
| **HIGH** | AC not implemented, files in story but no changes, broken functionality | Must fix before done |
| **MEDIUM** | Files changed but not in story list, code quality issues, missing error handling | Fix or document |
| **LOW** | Minor improvements, style inconsistencies, optional optimizations | Note for future |

## Review Protocols

### 1. AC Validation Protocol

For EACH acceptance criteria in the story:

1. Read the AC (Given/When/Then)
2. Search codebase for implementation evidence
3. Find the specific file:line that satisfies each part:
   - **Given**: setup/precondition code
   - **When**: trigger/action code
   - **Then**: outcome/assertion code
4. Rate:
   - **IMPLEMENTED**: clear code evidence for all three parts
   - **PARTIAL**: some parts implemented, others missing
   - **MISSING**: no code evidence found

### 2. Task Audit Protocol

For EACH task marked \`[x]\` in the story:

1. Read the task description
2. Search for code that fulfills the task
3. Verify tests exist for the task
4. Check:
   - Task done + code exists + tests pass = OK
   - Task done + code exists + no tests = MEDIUM
   - Task done + no code evidence = **CRITICAL**

### 3. Code Quality Checklist

#### Security
- [ ] All user inputs validated and sanitized
- [ ] No SQL injection vectors (parameterized queries)
- [ ] No command injection (no \`eval\`, no unescaped shell commands)
- [ ] No XSS vectors (output encoding)
- [ ] Authentication on protected routes
- [ ] Authorization checks (user can only access own data)
- [ ] No hardcoded secrets or API keys
- [ ] HTTPS enforced for sensitive data

#### Performance
- [ ] No N+1 query patterns
- [ ] Appropriate database indexes
- [ ] No unnecessary data fetching (select only needed fields)
- [ ] Caching where appropriate
- [ ] No blocking operations in hot paths
- [ ] Pagination for list endpoints

#### Reliability
- [ ] Error handling on all external calls (DB, API, filesystem)
- [ ] Graceful degradation on failure
- [ ] No swallowed exceptions (catch without logging/handling)
- [ ] Null/undefined checks on external data
- [ ] Timeout handling on network requests
- [ ] Retry logic where appropriate

#### Test Quality
- [ ] Real assertions (not \`expect(true).toBe(true)\`)
- [ ] Edge cases tested (empty, null, boundary values)
- [ ] Error paths tested (not just happy path)
- [ ] Tests are independent (no shared mutable state)
- [ ] Test descriptions match what they test
- [ ] No hardcoded test data that masks bugs

## Minimum Findings Floor

**3 findings minimum.** If after thorough review you have fewer than 3:

Re-examine these areas:
1. **Edge cases**: What happens with empty inputs? Maximum values? Concurrent access?
2. **Architecture violations**: Does the code follow the patterns established in project-context?
3. **Test gaps**: Are there untested code paths? Missing error scenario tests?
4. **Error handling**: What happens when external services fail? Network timeout? Invalid data?
5. **Security surface**: Any input that reaches the database without validation?

## Fix vs Defer Decision

### Fix Immediately (this review cycle)
- CRITICAL findings — always
- HIGH findings where fix is straightforward (< 30 min)
- Security vulnerabilities

### Defer to Dev (add [AI-Review] items)
- HIGH findings requiring significant refactoring
- Findings that need user input or architectural decisions
- Issues that might break other stories if fixed now

### Format for Deferred Items
\`\`\`
[AI-Review][HIGH] Missing input validation on email field [src/auth/register.ts:42]
[AI-Review][CRITICAL] Task 3 marked done but no test exists [src/api/users.test.ts]
\`\`\`
`;

// Fallback CSV data (used when data/ directory not available)
const DOMAIN_COMPLEXITY_CSV = `domain,signals,complexity,key_concerns,required_knowledge,suggested_workflow,web_searches,special_sections
healthcare,"medical,diagnostic,clinical,FDA,patient,treatment,HIPAA,therapy,pharma,drug",high,"FDA approval;Clinical validation;HIPAA compliance;Patient safety;Medical device classification;Liability","Regulatory pathways;Clinical trial design;Medical standards;Data privacy;Integration requirements","domain-research","FDA software medical device guidance {date};HIPAA compliance software requirements;Medical software standards {date};Clinical validation software","clinical_requirements;regulatory_pathway;validation_methodology;safety_measures"
fintech,"payment,banking,trading,investment,crypto,wallet,transaction,KYC,AML,funds,fintech",high,"Regional compliance;Security standards;Audit requirements;Fraud prevention;Data protection","KYC/AML requirements;PCI DSS;Open banking;Regional laws (US/EU/APAC);Crypto regulations","domain-research","fintech regulations {date};payment processing compliance {date};open banking API standards;cryptocurrency regulations {date}","compliance_matrix;security_architecture;audit_requirements;fraud_prevention"
govtech,"government,federal,civic,public sector,citizen,municipal,voting",high,"Procurement rules;Security clearance;Accessibility (508);FedRAMP;Privacy;Transparency","Government procurement;Security frameworks;Accessibility standards;Privacy laws;Open data requirements","domain-research","government software procurement {date};FedRAMP compliance requirements;section 508 accessibility;government security standards","procurement_compliance;security_clearance;accessibility_standards;transparency_requirements"
edtech,"education,learning,student,teacher,curriculum,assessment,K-12,university,LMS",medium,"Student privacy (COPPA/FERPA);Accessibility;Content moderation;Age verification;Curriculum standards","Educational privacy laws;Learning standards;Accessibility requirements;Content guidelines;Assessment validity","domain-research","educational software privacy {date};COPPA FERPA compliance;WCAG education requirements;learning management standards","privacy_compliance;content_guidelines;accessibility_features;curriculum_alignment"
general,"",low,"Standard requirements;Basic security;User experience;Performance","General software practices","continue","software development best practices {date}","standard_requirements"`;

const PROJECT_TYPES_CSV = `project_type,detection_signals,key_questions,required_sections,skip_sections,web_search_triggers,innovation_signals
api_backend,"API,REST,GraphQL,backend,service,endpoints","Endpoints needed?;Authentication method?;Data formats?;Rate limits?;Versioning?;SDK needed?","endpoint_specs;auth_model;data_schemas;error_codes;rate_limits;api_docs","ux_ui;visual_design;user_journeys","framework best practices;OpenAPI standards","API composition;New protocol"
web_app,"website,webapp,browser,SPA,PWA","SPA or MPA?;Browser support?;SEO needed?;Real-time?;Accessibility?","browser_matrix;responsive_design;performance_targets;seo_strategy;accessibility_level","native_features;cli_commands","web standards;WCAG guidelines","New interaction;WebAssembly use"
mobile_app,"iOS,Android,app,mobile,iPhone,iPad","Native or cross-platform?;Offline needed?;Push notifications?;Device features?;Store compliance?","platform_reqs;device_permissions;offline_mode;push_strategy;store_compliance","desktop_features;cli_commands","app store guidelines;platform requirements","Gesture innovation;AR/VR features"
saas_b2b,"SaaS,B2B,platform,dashboard,teams,enterprise","Multi-tenant?;Permission model?;Subscription tiers?;Integrations?;Compliance?","tenant_model;rbac_matrix;subscription_tiers;integration_list;compliance_reqs","cli_interface;mobile_first","compliance requirements;integration guides","Workflow automation;AI agents"
cli_tool,"CLI,command,terminal,bash,script","Interactive or scriptable?;Output formats?;Config method?;Shell completion?","command_structure;output_formats;config_schema;scripting_support","visual_design;ux_principles;touch_interactions","CLI design patterns;shell integration","Natural language CLI;AI commands"`;

const UX_PATTERNS = `# UX Design Rules — Priority-Ranked

Rules ranked by impact. Apply in order — never skip a higher-priority rule for a lower one.

---

## P1: Accessibility (CRITICAL)

- Contrast ≥ 4.5:1 normal text, ≥ 3:1 large text (WCAG AA)
- Visible focus rings (2-4px) on ALL interactive elements
- Alt text on meaningful images; decorative images use alt=""
- aria-label on icon-only buttons
- Tab order matches visual order; full keyboard support
- Form inputs have visible labels (not placeholder-only)
- Skip-to-main-content link for keyboard users
- Heading hierarchy: sequential h1→h6, no level skipping
- Information never relies on color alone (add icon/text)
- Support dynamic text scaling (no truncation on resize)
- Respect prefers-reduced-motion — disable animations when set
- Screen reader: meaningful labels, logical reading order
- Escape routes: cancel/back in modals and multi-step flows
- Preserve system keyboard shortcuts

## P2: Touch & Interaction (CRITICAL)

- Touch targets ≥ 44x44pt (iOS) / 48x48dp (Android)
- Minimum 8px gap between touch targets
- Primary interactions via tap, never hover-only
- Loading buttons: disable during async + show spinner
- Error feedback: clear message near the problem field
- cursor:pointer on clickable web elements
- No horizontal swipe conflicts on main content
- touch-action:manipulation to kill 300ms tap delay
- Use platform-standard gestures consistently
- Don't block system gestures (back swipe, control center)
- Visual press feedback (ripple/opacity) within 80-150ms
- Haptic feedback for confirmations only — no overuse
- Always provide visible controls alongside gestures
- Keep targets away from notch, Dynamic Island, edges
- No precision-required taps on tiny icons

## P3: Performance (HIGH)

- Images: WebP/AVIF, responsive srcset, lazy load below fold
- Declare width/height or aspect-ratio to prevent CLS
- font-display:swap, preload only critical fonts
- Critical CSS above the fold; lazy load the rest
- Code split by route/feature
- Third-party scripts: async/defer, audit necessity
- Batch DOM reads then writes to reduce reflows
- Reserve space for async content (no content jumping)
- Virtualize lists with 50+ items
- Keep per-frame work under 16ms for 60fps
- Skeleton/shimmer for operations >300ms
- Input latency under 100ms for taps/scrolls
- Debounce/throttle high-frequency events (scroll, resize, input)
- Provide offline state messaging
- Degraded mode for slow networks

## P4: Style & Consistency (HIGH)

- Match visual style to product type and audience
- Same style across all screens — no mixed aesthetics
- SVG icons only (Lucide, Heroicons) — never emoji as structural icons
- Color palette derived from product domain/industry
- Effects (shadows, blur, radius) aligned with chosen style
- Respect platform idioms (iOS HIG vs Material Design)
- Hover/pressed/disabled states visually distinct
- Consistent elevation/shadow scale across components
- Design light and dark variants together from day 1
- One icon set, one visual language throughout
- Prefer native controls over custom when possible
- One primary CTA per screen — secondary actions subordinate

## P5: Layout & Responsive (HIGH)

- viewport meta: width=device-width, initial-scale=1
- Mobile-first: design small, scale up
- Systematic breakpoints: 375 / 768 / 1024 / 1440
- Minimum 16px body text on mobile
- Line length: 35-60 chars mobile, 60-75 chars desktop
- No horizontal scroll on any breakpoint
- 4pt/8dp spacing scale consistently applied
- Consistent max-width container on desktop (1200-1440px)
- Layered z-index scale (avoid arbitrary values)
- Safe padding for fixed/sticky elements
- Avoid nested scroll regions
- Prefer min-h-dvh over 100vh (mobile address bar)
- Content priority: core content first on mobile
- Visual hierarchy via size, spacing, and contrast

## P6: Typography & Color (MEDIUM)

- Body line-height: 1.5-1.75
- Font pairing: match heading/body personalities
- Consistent type scale: 12/14/16/18/24/32
- Weight hierarchy: bold headings (600-700), regular body (400)
- Semantic color tokens: primary, secondary, error, warning, success, surface
- Dark mode: desaturated/lighter variants, NOT inverted colors
- Foreground/background pairs meet 4.5:1 (AA) or 7:1 (AAA)
- Prefer text wrapping over truncation; ellipsis only with tooltip
- Tabular figures for data columns, prices, timers
- Intentional whitespace to group and separate

## P7: Animation (MEDIUM)

- Duration: 150-300ms micro-interactions, ≤400ms complex, never >500ms
- Animate transform and opacity ONLY (GPU composited)
- ease-out entering, ease-in exiting
- Every animation must express cause-effect (meaningful motion)
- Max 1-2 animated elements per view transition
- Exit animations ~60-70% of enter duration
- Stagger list items by 30-50ms
- Animations must be interruptible by user
- Never block user input during animation
- Subtle scale feedback on press (0.95-1.05)
- Real-time response to drag/swipe/pinch gestures
- Animations must not cause CLS (no layout shift)
- Modal: animate from trigger source
- Navigation: forward = left/up, backward = right/down

## P8: Forms & Feedback (MEDIUM)

- Visible label per input — never placeholder-only
- Error shown below the field, near the problem
- Submit: show loading → then success/error state
- Mark required fields (asterisk + sr-only text)
- Empty states: helpful message + CTA action
- Toast: auto-dismiss 3-5s, use aria-live="polite"
- Confirm before destructive actions
- Persistent helper text below complex inputs
- Disabled: opacity 0.38-0.5 + cursor change + no tap
- Progressive disclosure: reveal options step by step
- Validate on blur, show error after user finishes typing
- Semantic input types (email, tel, number, url)
- Password show/hide toggle
- Support autocomplete/textContentType for autofill
- Allow undo for destructive actions
- Auto-focus first invalid field after submit
- Error summary at top with anchor links for long forms
- Mobile input height ≥ 44px
- Unsaved changes: confirm before dismissing

## P9: Navigation (HIGH)

- Bottom nav ≤ 5 items, each with icon + label
- Drawer for secondary nav only, not primary
- Predictable back behavior; preserve scroll/state
- All key screens reachable via deep link/URL
- Current location visually highlighted (active state)
- Primary vs secondary navigation clearly separated
- Modal: clear close affordance, swipe-down on mobile
- Search: accessible from top bar or dedicated tab
- Breadcrumb for 3+ level deep hierarchies
- Restore scroll, filters, input on back navigation
- Adaptive: sidebar ≥1024px, bottom/top nav for small screens
- Never silently reset navigation stack
- Same navigation placement across all pages
- Don't mix Tab + Sidebar + Bottom Nav simultaneously
- Focus moves to main content on route change

## P10: Charts & Data (LOW)

- Match chart type to data: trend→line, comparison→bar, proportion→pie
- Accessible color palettes — supplement with patterns/textures
- Always show legend near chart
- Tooltip on hover (web) or tap (mobile)
- Label axes with units; never truncate/rotate axis labels
- Responsive: reflow charts on small screens
- Empty data: show "No data yet" with action
- Skeleton placeholder while loading
- Respect prefers-reduced-motion for chart animations
- Virtualize/aggregate datasets >1000 points
- Interactive elements ≥ 44pt tap area
- No pie chart for >5 categories
- Direct-label values for small datasets
- Offer CSV/image export for data tables
- Screen reader: aria-label describing key insight

---

## Screen Types

### Form Screens
- **Login/Register**: email + password, social auth buttons, forgot link
- **Settings**: grouped sections, save/cancel, inline validation
- **Wizard/Multi-step**: progress indicator, back/next, step validation
- **Search + Filters**: search bar, filter sidebar/chips, results list

### List Screens
- **Data Table**: sortable headers, row actions, pagination, bulk select
- **Card Grid**: image + title + meta, responsive columns, load more
- **Feed/Timeline**: chronological, infinite scroll, activity items

### Detail Screens
- **Profile/Entity**: header (avatar, name, stats), tabbed content, actions
- **Article/Content**: title, meta, body, sidebar, related items

### Dashboard Screens
- **Analytics**: stat cards, charts, date range picker, export
- **Admin**: sidebar nav, content area, notification badge

### Utility Screens
- **Empty State**: illustration, message, CTA button
- **Error Page**: error code, message, back/home links
- **Loading**: skeleton screens, progress bar, spinner

---

## Pre-Delivery Checklist

### Visual Quality
- [ ] SVG icons only — no emoji as structural elements
- [ ] Consistent icon family and stroke width
- [ ] Press states don't shift layout or cause jitter
- [ ] Semantic theme tokens used consistently
- [ ] Official brand assets with correct proportions

### Interaction
- [ ] All tappable elements provide press feedback
- [ ] Touch targets ≥ 44x44pt / 48x48dp
- [ ] Micro-interactions 150-300ms with native easing
- [ ] Disabled states visually clear and non-interactive
- [ ] Screen reader focus order matches visual layout
- [ ] No gesture conflicts between app and system

### Light/Dark Mode
- [ ] Primary text ≥ 4.5:1 contrast in both modes
- [ ] Secondary text ≥ 3:1 contrast in both modes
- [ ] Borders/dividers distinguishable in both modes
- [ ] Modal scrim preserves foreground legibility
- [ ] Both themes tested independently

### Layout
- [ ] Safe areas respected for fixed elements
- [ ] Scroll content not hidden behind fixed bars
- [ ] Tested: small phone, large phone, tablet (portrait + landscape)
- [ ] 4/8dp spacing maintained throughout
- [ ] Long-form text readable on larger screens

### Accessibility
- [ ] Meaningful images/icons have labels
- [ ] Form fields have labels, hints, clear errors
- [ ] Color not sole indicator of state
- [ ] Reduced motion and dynamic text size supported
- [ ] ARIA roles/states announced correctly
`;

const STATUS_FORMAT = `# Sprint Status Dashboard Format

## Pipeline Progress Bar

Display format:
\`\`\`
Pipeline: A[✓] → P[✓] → UX[✓] → E[✓] → D[▶] → R[ ]
\`\`\`

Symbols:
- \`✓\` = phase done
- \`▶\` = phase in-progress
- \` \` = phase not started
- \`—\` = phase skipped

## Epic Progress Bar

\`\`\`
Epic 1: {{title}}  [████████░░] 80% (4/5 stories)
\`\`\`

- Bar: 10 chars wide, \`█\` for done, \`░\` for remaining
- Show fraction and percentage

## Story Status Icons

| Status | Icon | Meaning |
|--------|------|---------|
| done | ✓ | Story completed and reviewed |
| review | ⟳ | Waiting for adversarial review |
| in-progress | ▶ | Currently being implemented |
| ready-for-dev | ○ | Ready to start |
| backlog | · | Not yet planned |
| blocked | ✗ | Blocked by issue |

## Blocker Categories

- **[AI-Review]** items — review findings not yet addressed
- **HALT** — dev stopped due to missing config/dependency/ambiguity
- **Stuck** — in-progress for multiple sessions without progress
- **Dependency** — blocked by another story

## Next Action Logic

| Current State | Suggestion |
|---------------|------------|
| Stories ready-for-dev | "Run cadenz-dev to implement next story" |
| Stories in review | "Run cadenz-review to review completed story" |
| All stories done | "Pipeline complete! Run cadenz-qa for E2E tests" |
| Blockers found | Describe each blocker and resolution path |
| No state file | "Run cadenz-analyze to start the pipeline" |
`;

const SCOPE_CHANGE_GUIDE = `# Scope Change Management Guide

## Impact Assessment Matrix

| Change Type | PRD | UX | Epics | Stories | Code | Severity |
|-------------|-----|-----|-------|---------|------|----------|
| New feature added | Add FRs | Add screens | New stories | Create | None | Minor |
| Feature removed | Remove FRs | Remove screens | Archive stories | Archive | May delete | Minor |
| FR modified | Update FR | May update | Update story ACs | Update | May refactor | Medium |
| Architecture change | Update NFRs | May rebuild | Update all Dev Notes | Reset | May rewrite | Major |
| Priority reorder | No change | No change | Reorder | Reset status | None | Minor |
| Complete pivot | Restart | Restart | Restart | Restart | Archive | Critical |

## Change Process

### Step 1: Document the Change
- What changed and why
- Who requested it (user, stakeholder, technical discovery)
- Date of change

### Step 2: Impact Analysis
- List all affected artifacts (PRD sections, stories, code files)
- Classify severity (minor/medium/major/critical)
- Estimate effort to apply change

### Step 3: User Confirmation
- Present impact summary to user
- Get explicit "proceed" before making changes
- For major/critical: warn about in-progress work loss

### Step 4: Execute Change
- Archive affected artifacts to \`{output}/archive/{date}/\`
- Apply changes top-down (PRD → UX → Epics → Stories)
- Re-validate at each level (scripts)
- Update state.yaml

### Step 5: Verify Consistency
- FR coverage still 100%
- No orphan stories
- No broken dependencies
- State reflects new reality

## Scope Creep Detection

Warning signs:
- Total FRs grew >20% from original PRD
- Epic count increased
- Stories consistently exceed single-session size
- "Just one more thing" pattern repeating

Response:
- Flag to user with metrics
- Suggest moving additions to Growth phase
- Enforce MVP discipline
`;

const ANALYSIS_CHECKLIST = `# Brownfield Project Analysis Checklist

## Phase 1: Structure Discovery

- [ ] Identify primary language(s) from config files
- [ ] Map directory structure (max 3 levels)
- [ ] Find entry points (main, index, app, server)
- [ ] Count: files, LOC, languages
- [ ] Identify package manager (npm, yarn, pnpm, cargo, pip, go mod)
- [ ] Check for monorepo structure (workspaces, packages/)

## Phase 2: Architecture Mapping

- [ ] Identify pattern (MVC, hexagonal, microservices, monolith, serverless)
- [ ] Map data flow: entry → processing → storage → response
- [ ] List databases and data stores
- [ ] List external API integrations
- [ ] List message queues/event systems
- [ ] Identify caching layer
- [ ] Map authentication/authorization flow

## Phase 3: Convention Extraction

- [ ] File naming convention (camelCase, kebab-case, PascalCase)
- [ ] Function/method naming convention
- [ ] Code organization (feature-based, layer-based, domain-based)
- [ ] Error handling pattern (try/catch, Result type, error codes)
- [ ] Logging approach (structured, unstructured, library used)
- [ ] Config management (env vars, .env files, config files, vault)
- [ ] Linting/formatting (ESLint, Prettier, Biome, rustfmt)

## Phase 4: Dependency Audit

- [ ] List production dependencies with versions
- [ ] Flag outdated packages (major versions behind)
- [ ] Check for known security advisories
- [ ] Identify lock file type
- [ ] Note any vendored/bundled dependencies
- [ ] Check for deprecated packages

## Phase 5: Testing

- [ ] Identify test framework(s)
- [ ] Estimate test coverage (file count, coverage reports)
- [ ] Check for CI/CD pipeline config
- [ ] Identify test types present (unit, integration, E2E)
- [ ] Check for test fixtures/factories/mocks

## Output Format

\`\`\`markdown
# Project Context: {name}

## Tech Stack
- Language: {lang} {version}
- Framework: {framework} {version}
- Database: {db}
- Test Framework: {test_fw}

## Architecture
- Pattern: {pattern}
- Entry: {entry_point}
- Modules: {key_modules}

## Conventions
- Files: {naming}
- Code style: {linter}
- Error handling: {pattern}

## Dependencies ({count} total)
| Package | Version | Purpose | Status |
|---------|---------|---------|--------|

## Integration Points
| Service | Purpose | Protocol |
|---------|---------|----------|

## Notes
- {important_context_for_dev}
\`\`\`
`;

const TEST_PATTERNS = `# E2E & Integration Test Patterns

## Framework Selection

| Project Type | E2E Framework | Integration Framework |
|-------------|---------------|----------------------|
| Node.js + React | Playwright or Cypress | Supertest + Vitest |
| Node.js + API only | - | Supertest + Jest/Vitest |
| Next.js | Playwright | Next.js test utils |
| Python + Django/Flask | Playwright | pytest + httpx |
| Python + FastAPI | Playwright | pytest + httpx |
| Go | - | go test + httptest |
| Rust | - | reqwest + tokio::test |

## E2E Test Structure

\`\`\`
tests/e2e/
  {journey-name}.test.{ext}     # One file per user journey
  fixtures/                      # Test data
  helpers/                       # Page objects, utilities
\`\`\`

### User Journey Test Template

\`\`\`
describe("{Journey Name}", () => {
  test("happy path: {description}", async () => {
    // Given: {precondition from AC}
    // When: {action from AC}
    // Then: {outcome from AC}
  });

  test("error: {error scenario}", async () => {
    // Given: {invalid state}
    // When: {action}
    // Then: {error handling}
  });

  test("edge: {edge case}", async () => {
    // Given: {boundary condition}
    // When: {action}
    // Then: {expected behavior}
  });
});
\`\`\`

## Integration Test Structure

\`\`\`
tests/integration/
  {endpoint-or-service}.test.{ext}
  fixtures/
  helpers/
\`\`\`

### API Test Template

\`\`\`
describe("{Endpoint/Service}", () => {
  test("POST /api/resource - creates resource", async () => {
    // Arrange: valid payload
    // Act: POST request
    // Assert: 201, response body, DB state
  });

  test("POST /api/resource - 400 on invalid input", async () => {
    // Arrange: invalid payload
    // Act: POST request
    // Assert: 400, error message
  });

  test("GET /api/resource/:id - 404 on missing", async () => {
    // Arrange: non-existent ID
    // Act: GET request
    // Assert: 404
  });

  test("auth: rejects unauthenticated requests", async () => {
    // Arrange: no auth header
    // Act: request
    // Assert: 401
  });
});
\`\`\`

## Test Coverage Goals

| Category | Target | How to verify |
|----------|--------|---------------|
| AC coverage | 100% of ACs have tests | Map each AC → test |
| Happy paths | Every user journey | 1 E2E test per journey |
| Error paths | All error states | 1 test per error scenario |
| Auth boundaries | All protected routes | Unauthorized + forbidden |
| Edge cases | Empty, null, max values | Boundary value analysis |

## Anti-Patterns

- **Flaky tests**: Don't depend on timing. Use waitFor, retries, explicit waits.
- **Shared state**: Each test must be independent. Reset DB/state before each.
- **Hardcoded selectors**: Use data-testid or accessible roles, not CSS classes.
- **Testing implementation**: Test behavior, not internal structure.
- **No assertions**: Every test must assert something. \`expect(true).toBe(true)\` is not a test.
`;

// Ticket-git-workflow assembly. Header + footer are config-agnostic; only
// the configured provider's section is concatenated in. Adding a new
// ticket_system or git_provider = drop a block in providers/*.js, no
// changes here.
const TICKET_GIT_HEADER = `# Ticket System & Git Provider Integration

Read \`ticket_system\` and \`git_provider\` from config.yaml to adapt all instructions below.

---

## Ticket System Sync Rules`;

const TICKET_GIT_FOOTER = `## Commit Message Format

\`\`\`
type({ticket-id}): short description

[Optional body — only when WHY is non-obvious]

{Magic word} {ticket-id}
\`\`\`

| Prefix | Usage |
|--------|-------|
| feat | New feature / story implementation |
| fix | Bug fix |
| refactor | Code restructuring (no behavior change) |
| test | Adding or updating tests |
| docs | Documentation changes |
| chore | Build, config, tooling changes |

**Writing discipline.** Read \`{{CADENZ_DIR}}/cadenz-skills/writing-discipline.md\` before drafting commits, PR titles/bodies, code comments, review reports, or ticket comments. Iron Law: short, sharp, slightly human; the diff proves the work, prose adds the *why*. No file lists, no test counts, no boundary checkboxes, no "you're absolutely right" preambles.

---

## State Sync

Local state.yaml and ticket system MUST agree:

| state.yaml | Linear | Jira | GitHub/GitLab Issues |
|------------|--------|------|---------------------|
| backlog | Backlog | Backlog | No label |
| ready-for-dev | Todo | To Do | "ready" label |
| in-progress | In Progress | In Progress | "in progress" label |
| review | In Review | In Review | PR linked |
| done | Done | Done | Closed |

**If they diverge, the ticket system is the authority.** Update state.yaml to match.

---

## Epic/Milestone Tracking

- When first story of an epic moves to In Progress → update epic/milestone status
- When ALL stories in an epic are Done → mark milestone complete
- Keep milestone descriptions updated if scope changes

---

## Critical Rules

1. NEVER commit directly to main
2. ALWAYS create feature branch before starting
3. ALWAYS include ticket ID in every commit message
4. ALWAYS update ticket status: In Progress → In Review → Done
5. ALWAYS stage specific files — never \`git add .\` or \`git add -A\`
6. ALWAYS use ticket system's suggested branch name when available
7. NEVER commit secrets (.env, API keys, settings.local.json)`;

export function buildTicketGitWorkflow(ts, gp) {
  return (
    [
      TICKET_GIT_HEADER,
      issueTrackerSection(ts),
      '---',
      '## Git Provider Workflow',
      gitProviderSection(gp),
      '---',
      TICKET_GIT_FOOTER,
    ].join('\n\n') + '\n'
  );
}
