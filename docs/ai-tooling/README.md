# AI-Assisted Development Tooling (FE)

Shared AI tooling used by the team during development, committed to this repo so
any member (and reviewer) can reproduce the same setup. Nothing in this bundle
contains secrets: the Jira token is injected from the environment
(`{env:JIRA_API_TOKEN}` in `opencode.json` at the repo root).

## 1. Skills — `.claude/skills/` (11 project skills)

| Skill | Purpose |
|---|---|
| `fetch-jira-ticket` | Fetch a SCRUM ticket (summary, acceptance criteria) via the Jira MCP server |
| `analyze-task` | Size a ticket (small/large, FE/BE/full-stack) before planning |
| `orchestrator`, `implement-frontend` | End-to-end implementation workflows delegating to specialist agents |
| `comprehensive-code-review`, `finalize-and-pr` | Multi-agent review (bugs, security, types, silent failures, tests) then lint/build/PR |
| `security-owasp` | OWASP Top 10 (2021) security review mapped to this stack; mandatory for auth/data/API/upload/webhook changes, Critical findings block the PR (see §6) |
| `shadcn` | Mandatory shadcn/ui primitives for all UI work |
| `nextjs-best-practices`, `nextjs-seo-ssr` | Next.js 16 App Router + metadata/SSR conventions |
| `playwright-browser-testing` | Browser verification via Playwright MCP (snapshot, screenshot, interactions) |

Skills are split by repo: the backend-only `implement-backend` skill lives in
the sibling repo `CAPSTONE_BE`; shared workflow skills (`fetch-jira-ticket`,
`analyze-task`, `orchestrator`,
`comprehensive-code-review`, `finalize-and-pr`, `security-owasp`) live in both
repos because they cover ticket/review flows across FE+BE.

Design skills (FE-only) from upstream `Leonxlnx/taste-skill` are vendored in
`.agents/skills/` (7 skills: `brandkit`, `design-taste-frontend`, `gpt-taste`,
`high-end-visual-design`, `minimalist-ui`, `redesign-existing-projects`,
`full-output-enforcement`), with provenance and content hashes pinned in
`skills-lock.json` at the repo root.

## 2. Agents — `.opencode/agent/` (18) + `.opencode/command/review-pr.md`

- Planning/design: `analyzer`, `planner`, `debater`, `system-design`, `code-explorer`
- Execution: `orchestrator`, `fullstack-orchestrator`, `github-flow`
- Review: `code-reviewer`, `convention-reviewer`, `security-review`,
  `silent-failure-hunter`, `type-design-analyzer`, `pr-test-analyzer`,
  `comment-analyzer`, `testing`
- Specialists: `jira-fetcher`, `chrome-testing`

## 3. MCP servers — `opencode.json` (repo root)

| Server | Package | Used for |
|---|---|---|
| `jira-cloud` | `mcp-server-jira-cloud` | Read SCRUM tickets from `fpt-team-se17.atlassian.net` (acceptance criteria → implementation) |
| `playwright` | `@playwright/mcp` (Chromium) | Live browser automation: snapshots, screenshots, E2E verification |
| `chrome-devtools` | `chrome-devtools-mcp` (headless, isolated) | Console logs, network, performance tracing, Lighthouse |
| `codegraph` | `codegraph serve --mcp` | Indexed knowledge graph of the workspace; `codegraph_explore` returns verbatim source + call paths in one call |

Setup per developer (never commit the token):

```sh
export JIRA_EMAIL="<you@example.com>"
export JIRA_API_TOKEN="<Atlassian API token>"
opencode   # run from repo root; MCP servers start from opencode.json
```

If the bundled Chromium is unavailable locally, add a local
`--executable-path` (Playwright) / `--executablePath` (Chrome DevTools) pointing
at a local Chrome binary.

## 4. Memory layers (how the assistant "remembers" this project)

| Layer | Where | Committed? | Role |
|---|---|---|---|
| Team conventions | `rules/01`–`09` + `rules/README.md` in this repo | Yes | Naming, forms (RHF+Zod), types (no `any`), TanStack Query wrappers, quality gates — loaded via `instructions` in `opencode.json` |
| Repo instructions | `AGENTS.md`, `CLAUDE.md` | Local (gitignored in this repo) | AI operating protocol: read rules before coding, lint only touched files, gates before declaring done |
| Skills & agents | `.claude/skills/`, `.opencode/agent/` (this change) | Yes | Reusable workflows so every member gets the same behaviour |
| Global/personal | `~/.config/opencode/AGENTS.md` | No (per developer) | Cross-repo defaults (e.g. always use CodeGraph first) |
| Session history | `~/.local/share/opencode/opencode.db` | No (per developer) | Episodic memory of past sessions on that machine |
| Code index | `.codegraph/codegraph.db` (workspace root, ~800 MB generated) | No — regenerate with `codegraph init` | Precomputed AST/call graph so code questions cost one query, not dozens of greps |
| Working plans | `docs/specs/plans/` in this repo (brought in from workspace `plans/`) | Yes | Per-feature plan docs: phased tasks, test cases, E2E/guardrail reports, screenshots — the raw material specs are distilled from |

## 5. Architecture Decision Records

- Backend (sibling repo `CAPSTONE_BE`): `docs/adr/0001-rag-query-caching.md`
  (Accepted 2026-10-29). Context: repeated FAQ/feedback questions kept hitting
  the Gemini embeddings quota (HTTP 429) during assistant testing. Decision:
  two Redis decorator caches — `MemoizedEmbeddingProvider` (per normalized
  query, 24 h) and `CachedRagSearchService` (faq/policy only, 10 min,
  generation-token invalidation) — leaving `RagService` unchanged. Alternatives
  (embeddings-only cache, cache inside `RagService`, prefix-delete invalidation)
  are recorded with rejection reasons in the ADR.
- Frontend: `docs/adr/0001-client-first-architecture.md` (client-first pages,
  TanStack Query + single axios client, HttpOnly-cookie auth) and
  `0002-screen-based-components-and-shadcn.md` (screen-based structure,
  shadcn-only UI). Day-to-day conventions remain codified in `rules/01`–`09`;
  per-feature behaviour lives in `docs/specs/` — templates
  (`_template-spec.md`, `docs/adr/_template-adr.md`) for new features, example
  specs, and the brought-in plan docs under `docs/specs/plans/`.

## 6. Security review — OWASP Top 10 (2021)

Every change touching authentication, authorization, user data, uploads,
webhooks, or external calls must pass the `security-owasp` skill
(`.claude/skills/security-owasp/SKILL.md`), executed by the `security-review`
agent. Findings are reported as `file:line` · OWASP/CWE · exploit scenario ·
impact · fix; a Critical finding blocks the PR.

| OWASP | Control / evidence in this system |
|---|---|
| A01 Broken Access Control | Auth + ownership enforced server-side (BE Application services); FE UI hiding is never access control; internal BE endpoints must not be anonymous |
| A02 Cryptographic Failures | Passwords via `IPasswordHasher<User>`; reset tokens stored hashed; secrets env-only, gitignored, `{env:...}` in `opencode.json` |
| A03 Injection | EF Core parameterized queries; FE zod validation; no raw/interpolated SQL or shell string-building |
| A04 Insecure Design | Per-endpoint rate limiting (`ApiRateLimiting`); dual FE(zod)+BE(DTO) validation; no stack traces to clients |
| A05 Security Misconfiguration | Explicit CORS allowlist (Development: `localhost:3000` only). Known gap: FE security headers/CSP not set in `next.config.ts` yet |
| A06 Vulnerable Components | Pinned lockfiles in both repos + Dependabot; `pnpm audit` / `dotnet list package --vulnerable` before release |
| A07 Auth Failures | HttpOnly-cookie tokens only — `src/api/client.ts` (`withCredentials`) never reads/stores tokens, one refresh-retry on 401 |
| A08 Integrity Failures | Upload type/size validation (RAG ingest); webhook signature checks (PayOs/MiniMax/Ideogram); CI gates merge-block |
| A09 Logging & Monitoring | FE logs via `helpers/log.ts` only; no tokens/PII in logs; E2E reports persist in `test_report_runs` |
| A10 SSRF | Server-side external fetches (media, callbacks, RAG sources) allowlist scheme/host, block private ranges, timeout |

XSS audit result for the current FE: `dangerouslySetInnerHTML` appears only
twice, both static/internal (theme boot script in `src/app/layout.tsx`,
JSON-LD in `src/components/seo/json-ld-scripts.tsx`) — no user input. Any new
use with user data is Critical until sanitized.

## 7. Evidence in this repo

- `e2e/` + `playwright.config.ts` — Playwright E2E suites run after UI changes.
- Quality gates enforced by the `finalize-and-pr` skill: `pnpm lint`
  (eslint + `tsc --noEmit`) → `pnpm build` → tests, before any PR.
