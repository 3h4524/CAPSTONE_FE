# Batch 1: design templates, auth, shop, market insights, public pages

Read `/home/nhat/fpt/plans/app-i18n/BRIEF.md` first and follow it exactly. Batch id: `batch-1`.
Work in `/home/nhat/fpt/CAPSTONE_FE`. The files to translate are every `*.tsx` (excluding `*.test.tsx`) in these folders that does not use `useTranslation` yet:

1. `src/components/design-templates/` (section `designTemplates`)
2. `src/components/auth/` (section `auth`). Leave the zod messages in `src/schemas/auth.ts` as they are.
3. `src/components/shop/` (section `shop`)
4. `src/components/market-insights/` (section `marketInsights`)
5. `src/components/features/` and `src/components/landing/` (sections `featuresPage`, `landing`)

Some keys for these sections may already exist in `src/i18n/locales/en.json` from an earlier attempt. Reuse a key when its English value matches exactly.

## Extra requirements for design templates
- The prompts (`basePrompt`, `negativePrompt`, examples) stay in English as data. In `design-template-detail-dialog.tsx`, add a small note under the "Positive prompt" heading: en "Prompts are sent to the AI in English.", vi "Prompt được gửi cho AI bằng tiếng Anh."
- `nicheCategory` and `artStyle` are fixed values. Show localized labels wherever they are displayed (card, detail dialog, filter dropdowns in `design-template-library.tsx`, and the editor) with `t(\`designTemplates.niches.${value}\`, { defaultValue: <current label> })` and `t(\`designTemplates.artStyles.${value}\`, { defaultValue: <current label> })`. The values sent to the API and kept in the URL must not change.
  - Niche values: "Gifts & Occasions", "Nature & Botanical", "Quotes & Motivation", "Outdoors", "Food & Drink", "Humor & Lifestyle", "Sports & Fitness", "Pets & Animals", "Vehicles". Also check `/home/nhat/fpt/CAPSTONE_BE/Application/Features/DesignTemplates/Common/DesignTemplateConstants.cs` for the full list.
  - Art style values: vintage, minimalist, watercolor, bold_typography, dark_academia, funny_quote, floral.
  - Niche values contain spaces and `&`. Put them under the `niches` sub-object with keys derived by a small helper (e.g. `giftsOccasions`) and look them up through a map in the component. Do not use the raw value as a key.
- Replace the hard-coded `"en"` in `formatDate` with the current language.

When done, run every check in the brief and write the report.
