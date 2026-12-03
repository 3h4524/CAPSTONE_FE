import type { TFunction } from "i18next";

// The server tells what a measuring job is doing in English; these are the sentences it uses.
const STEPS: [RegExp, string][] = [
  [/^Waiting to start$/, "waiting"],
  [/^Finding the Printify store$/, "store"],
  [/^Uploading the calibration sheets$/, "sheets"],
  [/^Printing a bare (?:garment|product) on a temporary product$/, "bare"],
  [/^Printing the calibration sheet on a temporary product$/, "printing"],
  [/^Printing the calibration sheet on the (left|center|right) of a temporary product$/, "printingPlace"],
  [/^Reading the mock-ups$/, "reading"],
  [/^Reading the mock-ups of the (left|center|right)$/, "readingPlace"],
  [/^Measuring colors$/, "colors"],
];

/** What a measuring job is doing, in the reader's language; a sentence not known here is shown as the server wrote it. */
export const jobStepText = (step: string | null | undefined, t: TFunction): string => {
  if (!step) return t("admin.mockups.createDialog.starting");
  for (const [pattern, key] of STEPS) {
    const match = pattern.exec(step);
    if (match) return t(`admin.mockups.jobSteps.${key}`, { place: match[1] ? t(`mockups.wrap.${match[1]}`).toLowerCase() : "" });
  }
  return step;
};
