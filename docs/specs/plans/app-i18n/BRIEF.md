# Brief: i18n the CAPSTONE_FE app (English + Vietnamese)

You work ALONE in the working tree: `/home/nhat/fpt/CAPSTONE_FE`, branch `feat/app-i18n`.
Goal: every user-visible UI string in your assigned scope is translatable, and its Vietnamese translation exists. English text must stay exactly as it is today.

## Hard rules
- Do NOT create branches, commit, push, stash, reset, or checkout. The lead commits.
- Only edit the files listed in your task (and their colocated `*.test.tsx`). If a string lives in another file, list it (`path:line`) in your report instead.
- Finish one file completely (code + keys merged) before starting the next, so an interruption never leaves a file half-done.
- NEVER edit `src/i18n/locales/en.json` or `vi.json` by hand. Put your keys in fragment files and merge them with the helper (see "Keys").
- No comments in code (repo rule). Follow existing patterns. No `any`, no `console.log`.
- Do not run `pnpm lint` (it runs `eslint --fix` on the whole repo) or `pnpm build`.

## Pattern (copy it; see `src/components/styles/*` and `src/components/subscription/*` for real examples)
```tsx
import { useTranslation } from "react-i18next";
const { t } = useTranslation("common");
<span>{t("designTemplates.clearFilters")}</span>
t("designTemplates.pageOf", { page, total })      // en: "Page {{page}} of {{total}}"
t("designTemplates.templateCount", { count })     // keys templateCount_one / templateCount_other (i18next v4 plurals)
```
- Module-level constant arrays with labels (e.g. tab definitions): keep the structure, but store a key (e.g. `labelKey`) and call `t(...)` at render time. Never call `i18n.t` at module top level (the language changes at runtime).
- In non-React code that runs at call time (helpers that build messages), you may use `i18n.t(...)` from `@/i18n/client`.
- Values from a fixed enum shown to users (statuses, art styles, niches, kinds): map with `t(\`section.statuses.${value}\`, { defaultValue: humanizedFallback })` so unknown values still render.
- Dates and numbers: format with the current language (`i18n.language` from `useTranslation`), not a hard-coded `"en"`. An existing pattern is `formatDate(value, i18n.language)` in `src/components/subscription`.
- Translate `aria-label`, `placeholder`, `title`, `alt`, toast messages (`showToast(type, message)`), empty and error states, and button labels.

## What NOT to translate
- Data returned by the backend: template, style, plan, feature, character, music names and descriptions, etc. The backend already localizes those with `Accept-Language`.
- AI prompts (`basePrompt`, `negativePrompt`, prompt examples), user-entered content, codes, IDs, and enum values sent to the API.
- Brand and product names: Etsy, Printify, Ideogram, Gemini, Google, Veo, Cloudinary, PayOS, Podivo, Podi, ZIP, SEO, API.
- Log or debug text not shown in the UI.

## Vietnamese style
- Natural, short, product-UI tone. Address the user without pronouns, or with "bạn" when needed.
- Read `src/i18n/locales/vi.json` first (sections `navigation`, `mockups`, `subscription`, `styles`, `marketRadar`, `settings`) and stay consistent with it.
- Glossary already used in the app. Keep these words in English: "mock-up" (written with a hyphen in Vietnamese text), "listing", "garment", "prompt", "niche", "workflow" only when it is a technical name.
- Navigation names: workflows → "Quy trình", batches → "Lô sản phẩm", design templates → "Mẫu thiết kế", mock-up templates → "Mẫu mock-up", styles → "Phong cách", seller → "người bán", dashboard → "Bảng điều khiển".

## Keys
- Use ONLY the section names assigned to you (top-level keys under `common`). Name keys in camelCase.
- Write your keys into `/home/nhat/fpt/plans/app-i18n/fragments/<batch>.en.json` and `.../fragments/<batch>.vi.json`. Each file has the shape `{ "<section>": { ... } }`, with identical key sets in both files.
- Merge with `python3 /home/nhat/fpt/plans/app-i18n/add-keys.py /home/nhat/fpt/plans/app-i18n/fragments/<batch>.en.json /home/nhat/fpt/plans/app-i18n/fragments/<batch>.vi.json`. It takes a lock, deep-merges into both locale files, and refuses to change an existing key's value. To change a value, use a new key name. Re-run it whenever you add keys (it is idempotent).
- Tests run with the English resources, so English values must equal today's text exactly. Otherwise existing tests break.

## Verify (run from `/home/nhat/fpt/CAPSTONE_FE`, with `export PATH=/home/nhat/.nvm/versions/node/v22.20.0/bin:$PATH`)
1. `pnpm exec eslint <every file you changed> --max-warnings=0`
2. `pnpm exec tsc --noEmit` must pass.
2b. `python3 /home/nhat/fpt/plans/app-i18n/check-keys.py` must print `files with missing keys: 0`.
3. `pnpm exec vitest run <your folders>`. Fix failures caused by your change.
4. `grep` your scope for leftover hard-coded English in JSX text, `aria-label`, `placeholder`, `title`, and `showToast`.

## Report back (concise) — write it to `/home/nhat/fpt/plans/app-i18n/reports/<batch>.md`
- Files changed (count) and the sections and number of keys added.
- Anything intentionally left untranslated, and why.
- Strings found in files outside your scope (`path:line`).
- Results of eslint, tsc, and vitest (pass or fail, with failing test names).
