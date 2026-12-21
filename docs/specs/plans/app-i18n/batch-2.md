# Batch 2: dashboard and batches

Read `/home/nhat/fpt/plans/app-i18n/BRIEF.md` first and follow it exactly. Batch id: `batch-2`.
Work in `/home/nhat/fpt/CAPSTONE_FE`. The files to translate are every `*.tsx` (excluding `*.test.tsx`) in these folders that does not use `useTranslation` yet:

1. `src/components/dashboard/` (section `dashboard`)
2. `src/components/batches/` (section `batches`). `batch-form-dialog.tsx`, `batch-import-dialog.tsx` and `batch-product-dialog.tsx` are already done; reuse their keys where the English matches.
3. `src/components/batch-jobs/` (section `batchJobs`)
4. `src/components/batch-setup/` (section `batchSetup`)
5. `src/components/batch-config/` (section `batchConfig`)

`src/constants/batches.ts` has `productTypeLabels` and `statusLabel`. If you translate them, keep the existing exports working for every caller: run `grep -rn "productTypeLabels\|statusLabel" src` and update all callers in the same step. Leaving it as it is is also acceptable.

Another batch (design templates, auth, shop, market insights, landing) runs AT THE SAME TIME in other folders. Never touch their folders. If `tsc` or `check-keys.py` reports problems only in their files, ignore them and mention them in your report. Your own files must be clean.

When done, run every check in the brief and write the report.
