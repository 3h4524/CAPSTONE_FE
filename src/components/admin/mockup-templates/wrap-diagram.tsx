"use client";

import { useTranslation } from "react-i18next";

import type { PrintifyCameraCandidate } from "@/api/admin-mockup-printify";
import { MugFromAbove } from "@/components/mockups/mug-from-above";
import { WRAP_PLACES, wrapPlaceLabel } from "@/helpers/wrap-places";
import { cn } from "@/utils/cn";

/** The print laid flat, with the parts the chosen photos show: the design can be printed on each. */
export const WrapDiagram = ({ candidates }: { candidates: PrintifyCameraCandidate[] }) => {
  const { t } = useTranslation("common");
  const shown = candidates.flatMap(({ place, printBox, curve }) => (place && printBox && curve?.aspect ? [{ place, box: printBox, aspect: curve.aspect }] : []));
  if (shown.length === 0) return null;
  return (
    <figure className="space-y-1.5">
      <div className="bg-card relative w-full max-w-md rounded border-2 border-dashed" style={{ aspectRatio: shown[0].aspect / shown[0].box.width }}>
        {shown.map(({ place, box }) => (
          <div
            key={place}
            data-testid={`wrap-box-${place}`}
            className="absolute inset-y-0 border-2 border-emerald-600 bg-emerald-500/15"
            style={{ left: `${box.x * 100}%`, width: `${box.width * 100}%` }}
          />
        ))}
      </div>
      <div className="grid w-full max-w-md grid-cols-3 text-center">
        {WRAP_PLACES.map((place) => {
          const on = shown.some((item) => item.place === place);
          return (
            <span key={place} className={cn("flex flex-col items-center text-xs", on ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
              <MugFromAbove place={place} active={on} />
              {wrapPlaceLabel(place)}
            </span>
          );
        })}
      </div>
      <figcaption className="text-muted-foreground text-xs">{t("mockups.wrap.printedHere")}</figcaption>
    </figure>
  );
};
