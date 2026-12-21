# Batch claude-a2: shared workflow helpers and schemas

## Files changed (7)
- `src/schemas/workflow.ts`
- `src/schemas/video-workflow.ts`
- `src/helpers/workflow-panel.ts`
- `src/helpers/workflow-graph.ts`
- `src/helpers/plan-features.ts`
- `src/helpers/model-attributes.ts`
- `src/helpers/confirm-ai-shot.ts`

No function signature changed, so no caller had to be edited. Agent B's files were not touched.

`src/helpers/video-output-formats.ts` was not changed. Its labels are shown only in `video-output-format-cards.tsx`, which already translates them at render (`workflowConfig.fields.videoFormats.*`, with `defaultValue`).

## Keys
Fragments: `fragments/claude-a2.{en,vi}.json`, merged with `add-keys.py`. 163 keys in total:

| Key group | Keys | Used by |
|---|---|---|
| `workflowConfig.schema.*` | 63 | Zod messages, number labels, `wholeNumber` templates |
| `workflowMedia.schema.*` | 7 | Upload and lifestyle form messages |
| `workflowConfig.overview.*` | 35 | Node panel stats, product status hints |
| `workflowConfig.checks.*` | 27 | Connection and workflow check messages |
| `workflowConfig.planLock.*` | 11 | Plan issues and fix labels |
| `workflowMedia.modelAttributes.*` | 12 | Model photo attribute labels |
| `workflowConfig.aiConfirm.*` | 8 | AI clip cost confirmation |

## How the Zod messages are translated
- The codebase had no working pattern for this. `auth.validation.*` keys exist, but no code uses them.
- I chose the least invasive option that works: a Zod v4 lazy message, `{ error: () => i18n.t(key) }`.
- Messages built inside `superRefine` / `addIssue` call `message: i18n.t(key)` directly, because that code already runs only when the schema validates.
- Every message is therefore computed when the schema validates, in the current language. No call site changed: `FormMessage`, the toasts and `validateWorkflow` show `issue.message` as before.
- The English text is identical, so all existing tests pass.
- The suggested `t(message, { defaultValue: message })` approach would not work. The messages contain `.` and `:`, which i18next treats as key and namespace separators.
- `wholeNumber(label, …)` now takes a label key (`"sceneDuration"`, …) instead of an English noun. Its four messages interpolate the translated label. It is used only inside `schemas/workflow.ts`.

## Helpers
- `workflow-panel.ts`, `workflow-graph.ts`, `plan-features.ts`, `confirm-ai-shot.ts`:
  - They call `i18n.t(...)` at call time. Nothing runs at module load.
  - The old module constants `PRINTIFY_*_MESSAGE` became small functions.
  - Default node names in connection messages use `workflowEditor.nodeTypes.<type>.label`, with `defaultValue`.
  - Panel stats are built on every render: `useNodeOverview` has no memo, so they follow a language change.
- `model-attributes.ts`:
  - `PEOPLE_OPTIONS`, `AGE_GROUP_OPTIONS`, `GENDER_OPTIONS` and `GROUP_TYPE_OPTIONS` keep their type `{ value; label: string }[]`.
  - Each `label` is now a getter that calls `i18n.t` when it is read.
  - This translates the mockups pickers that use them without editing those files. One comment explains why the label is a getter.

## Left untranslated
- `PLAN_FEATURES` labels and descriptions in `plan-features.ts`. They are the admin catalog fallback; the backend catalog supplies the shown labels.
- `formatPlanLimit("No limit")` in `plan-features.ts`. It is used by admin screens and is outside this ask.

## Strings outside my files
- `src/helpers/workflow-run.ts`: the message of `findMissingMockupTemplates`. It is shown by `validation-issues` and `panel-footer`.
- `src/helpers/assistant-canvas-patch.ts:92,101,103,107`: hard-coded `reason` strings ("Step not found", …). The connection reasons it gets from `getConnectionIssue` are now translated.

## Checks
- eslint on the 7 files with `--max-warnings=0`: pass.
- `tsc --noEmit`: pass.
- `check-keys.py`: `files with missing keys: 0`.
- `vitest run src/helpers src/schemas src/stores src/hooks src/components/workflows src/components/mockups src/components/commons src/components/admin`: 169 files, 2158 tests passed.
