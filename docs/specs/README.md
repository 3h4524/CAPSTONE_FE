# Feature specs (FE)

A spec is the contract for one feature, written before or alongside
implementation: problem, scope, requirements, design constraints, and
acceptance criteria a reviewer can test. Specs live next to the code they
describe; architecture-level decisions that outlive a feature go to
[`docs/adr/`](../adr/) instead.

## Naming and required sections

File name: `spec-<feature>.md`. Every spec contains:

1. **Status** — `Draft` / `Implemented` / `Superseded by ...`, plus source
   ticket/PR when known.
2. **Context** — the problem and who it affects.
3. **Scope** — in scope / out of scope.
4. **Requirements** — functional behaviour first, then non-functional
   (loading, accessibility, security) constraints from `rules/01`–`09`.
5. **Design** — components, hooks, stores, API contracts touched.
6. **Acceptance criteria** — checklist form, each item verifiable by a
   reviewer or a test.

## Index

| Spec | Status | Summary |
|---|---|---|
| [`spec-market-radar-scoring.md`](spec-market-radar-scoring.md) | Implemented (example) | Display contract for BE-computed Market/Seller-Fit scores: formulas, missing-data rules, proxy disclaimer |
| [`spec-assistant-chatbot.md`](spec-assistant-chatbot.md) | Implemented (example) | Podi assistant panel: SSE streaming, reattach, chips, confirm-before-apply, admin FAQ-only |

## Templates (starting point for every new feature)

- [`_template-spec.md`](_template-spec.md) — copy to `spec-<feature>.md`.
- [`../adr/_template-adr.md`](../adr/_template-adr.md) — copy to
  `docs/adr/NNNN-<slug>.md` for durable architecture decisions.

## Feature plan docs — `plans/`

Per-feature working documents (phased plans, test cases, reports,
screenshots) brought in from the team workspace `plans/`:

| Folder | Contents |
|---|---|
| `plans/assistant-chatbot/` | Phased plan (B0–B8/F0–F7 + later rounds), E2E & guardrail reports, FAQ corpus docs, UI screenshots |
| `plans/app-i18n/` | EN/VI i18n brief, key batches/fragments, merge reports (FE only) |
| `plans/devops-deploy/` | Azure VM + Docker deploy plan, decisions, runbooks (the prod-secrets JSON is intentionally not committed) |
| `plans/security-gate/` | Security audit baseline for both repos + CI gate proposal |
| `plans/workflow-guideline/` | Workflow system report (both engines) + onboarding handoff |
| `plans/workflow-run-effects/` | Run-effects test cases, manual test script, screenshots |

Once a feature ships, its durable behaviour is distilled into a spec above
and/or an ADR in `docs/adr/`; the plan folder stays as the audit trail.
