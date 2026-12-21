# Batch claude-a: workflows config-panel + media

## Files changed (37)
- `src/components/workflows/config-panel/`: 31 files (top level, `fields/`, `layout/`), including `ai-shot-options.tsx`
- `src/components/workflows/media/`: 6 files, including `video-timeline-editor.tsx`
- Ten files with no user-visible strings were left as they were: `review-video-results`, `fields/choice-cards`, `fields/choice-buttons`, `fields/option-thumbnail`, `fields/source-preview`, `layout/panel-empty-state`, `layout/panel-section`, `layout/panel-notice`, `media/video-preview-frame`, `media/standard-video-composition`.

## Keys
- Fragments: `fragments/claude-a.en.json` and `fragments/claude-a.vi.json`, merged with `add-keys.py`.
- `workflowConfig`: 290 new keys (`panel`, `fields`, `form`, `previousRuns`, `sceneVideo`, `cropDialog`, `mockupSelection`, `planLock`, `validation`, `promptRecipe`, `approvalFlow`, `designPreview`, `ownPrompt`, `mockupApproval`, `multiSelect`, `productScope`, `designScope`, `listing`, `publish`).
- `workflowMedia`: 413 new keys (`storyboard`, `videoReview`, `quality`, `modelPhotoForm`, `lifestyle`, `timeline`).
- Existing keys reused:
  - `workflowConfig.aiShot.*`: about 190 keys from the earlier attempt, now all used by `ai-shot-options.tsx`.
  - `workflowConfig.motion.*`: frames, anchors, corners, zoom, transform and presets.
  - `workflowMedia.assetRoles.*`, `workflowMedia.approvalStatuses.*`, `workflowMedia.runStatus.statuses.*`, `workflowMedia.runStatus.checkVideoSettings`.
  - Read-only reuse of committed keys in other sections, each with a `defaultValue`:
    - `workflowEditor.nodeTypes.<type>.label/description`, `workflowEditor.categories.*`, `workflowEditor.nodeStatuses.*`.
    - `workflowEditor.fields.<nodeType>.<field>.*` and `workflowEditor.panelSections.<type>.<i>.*`. `NodeConfigField` now gets a `nodeType` prop so it can translate the field labels, descriptions, placeholders and option labels from `constants/workflow.ts`.
    - `batches.productTypes.*` and `batches.statuses.*`.
- Orphan key: `workflowConfig.cropDialog.previewAlt` is no longer used. It was replaced by `cropDialog.startFramePreviewAlt` to fix the Vietnamese wording, because `add-keys.py` cannot change a value it already merged.

## Intentionally left untranslated
- AI prompts:
  - The character-reference instructions in `ai-shot-options.tsx` (~L986, ~L1208).
  - The two "E.g. …" prompt-example placeholders (shared direction and custom direction). These are also hidden behind `AI_ADVANCED_CONTROLS_ENABLED = false`.
- The default overlay text "Your headline" / "Shop now" in `video-timeline-editor.tsx` (~L1324, ~L1338). It is user-editable content that is rendered into the exported video.
- Backend data: pack, template, track, genre and mood names; check details; `issue.message`; `errorMessage`.
- Enum codes shown as humanized text: `board.template`, the VBench/OCR status values that go through `display()`, and `video.qa` values.
- "Pro" plan badges, "CTA", "VBench", "OCR", "RAG", "MiniMax-H3", the "Etsy" section title, size codes ("S–2XL") and "2020–2026".
- `standard-video-composition.tsx` L115 `new Error("Missing storyboard preview source")`. This is internal and not shown in the UI.
- The English date format in `video-review-panel` stays `en-GB`. Other languages now use `i18n.language`. `previous-runs-select` now formats with `i18n.language`.
- One small English-visible change: the run status in `previous-runs-select` now comes from `batches.statuses` instead of a CSS-`capitalize`d code. "partially completed" therefore shows as "Partially completed" (before: "Partially Completed").

## Strings found outside my scope
- `src/helpers/workflow-panel.ts:76-78` and onward: the `buildNodeOverview` stat labels ("Products", "Pending", "Runs", …). They are shown by `layout/panel-stats.tsx`.
- `src/helpers/workflow-panel.ts:17`: the `toProductOptions` hint (status humanized in English).
- `src/helpers/workflow-graph.ts:198`, `:209` and others: `validateWorkflow` issue messages. They are shown by `validation-issues.tsx` and `layout/panel-footer.tsx`.
- `src/helpers/plan-features.ts:38`, `:45` and others: `planIssues` messages and fix labels. They are shown by `plan-lock-notice.tsx`.
- `src/helpers/model-attributes.ts:37`: `modelAttributesLabel`. It is shown in the model photo pickers.
- `src/schemas/video-workflow.ts:11`, `:14`: lifestyle form validation messages.
- `src/schemas/workflow.ts`: `generateVideoConfigSchema` issue messages. They are shown in toasts by `ai-shot-options`, `storyboard-panel` and `video-review-panel`.
- `src/helpers/video-output-formats.ts:2-4`: format labels. My component translates them with a `defaultValue`.
- `src/helpers/confirm-ai-shot.ts`: the confirm dialog text. It is used by `ai-shot-options` and `video-review-panel`.

## Checks
- eslint on all 37 changed files, `--max-warnings=0`: pass. I applied one import-sort autofix to `video-review-panel.tsx` only.
- `pnpm exec tsc --noEmit`: pass. A run in the middle of the work showed a transient error in `src/components/shop/printify-card.tsx`, which belongs to the other agent. It was gone on the final run.
- `check-keys.py`: `files with missing keys: 0`.
- `vitest run src/components/workflows/config-panel src/components/workflows/media`: 11 files, 65 tests passed. One failure during the work was fixed: `video-scene-quality-review` expected the Title-cased `display()` text "Prompt Template", so the suggestion and badges now use `targetNames` / `categoryNames` keys that keep the exact English.
- Grep for leftover hard-coded English: only the intentional items listed above remain.
