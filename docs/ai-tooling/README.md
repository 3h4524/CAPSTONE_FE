# AI-Assisted Development Tooling (FE)

Shared AI tooling used by the team during development, committed to this repo so
any member (and reviewer) can reproduce the same setup. Nothing in this bundle
contains secrets: the Jira token is injected from the environment
(`{env:JIRA_API_TOKEN}` in `opencode.json` at the repo root).

## 1. Skills — `.claude/skills/` (12 project skills)

| Skill | Purpose |
|---|---|
| `jira` / `fetch-jira-ticket` | Fetch a SCRUM ticket (summary, acceptance criteria) and orchestrate ticket → PR |
| `analyze-task` | Size a ticket (small/large, FE/BE/full-stack) before planning |
| `orchestrator`, `implement-frontend`, `implement-backend` | End-to-end implementation workflows delegating to specialist agents |
| `comprehensive-code-review`, `finalize-and-pr` | Multi-agent review (bugs, security, types, silent failures, tests) then lint/build/PR |
| `shadcn` | Mandatory shadcn/ui primitives for all UI work |
| `nextjs-best-practices`, `nextjs-seo-ssr` | Next.js 16 App Router + metadata/SSR conventions |
| `playwright-browser-testing` | Browser verification via Playwright MCP (snapshot, screenshot, interactions) |

Design skills from upstream `Leonxlnx/taste-skill` are vendored in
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
| Working plans | Workspace `plans/` (e.g. phased B0–B8/F0–F7 plan for the assistant chatbot) | No (working docs) | Long-horizon task decomposition with per-phase checkpoints |

## 5. Architecture Decision Records

- Backend (sibling repo `CAPSTONE_BE`): `docs/adr/0001-rag-query-caching.md`
  (Accepted 2026-10-29). Context: repeated FAQ/feedback questions kept hitting
  the Gemini embeddings quota (HTTP 429) during assistant testing. Decision:
  two Redis decorator caches — `MemoizedEmbeddingProvider` (per normalized
  query, 24 h) and `CachedRagSearchService` (faq/policy only, 10 min,
  generation-token invalidation) — leaving `RagService` unchanged. Alternatives
  (embeddings-only cache, cache inside `RagService`, prefix-delete invalidation)
  are recorded with rejection reasons in the ADR.
- Frontend: decisions are codified as `rules/01`–`09` (see §4) and
  `docs/MARKET_RADAR_SCORING.md`; no `docs/adr/` folder yet.

## 6. Evidence in this repo

- `e2e/` + `playwright.config.ts` — Playwright E2E suites run after UI changes.
- Quality gates enforced by the `finalize-and-pr` skill: `pnpm lint`
  (eslint + `tsc --noEmit`) → `pnpm build` → tests, before any PR.
