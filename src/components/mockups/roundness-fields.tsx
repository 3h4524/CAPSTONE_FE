"use client";

import { useTranslation } from "react-i18next";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DEFAULT_ROUNDNESS, MAX_CURVE_ANGLE, MAX_CURVE_BOW, MIN_CURVE_ANGLE, type Roundness } from "@/helpers/mockup-curve";

type RoundnessFieldsProps = {
  /** Null for a flat product. */
  value: Roundness | null;
  onChange: (value: Roundness | null) => void;
  disabled?: boolean;
};

/** How round the product on the photo is, so the design bends around it; the outline on the photo follows it live. */
export const RoundnessFields = ({ value, onChange, disabled = false }: RoundnessFieldsProps) => {
  const { t } = useTranslation("common");
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-start gap-3">
        <Checkbox
          id="mockup-round"
          checked={value !== null}
          disabled={disabled}
          className="mt-0.5"
          onCheckedChange={(checked) => onChange(checked === true ? DEFAULT_ROUNDNESS : null)}
        />
        <div className="space-y-0.5">
          <Label htmlFor="mockup-round">{t("mockups.roundness.round")}</Label>
          <p className="text-muted-foreground text-xs">{t("mockups.roundness.roundDescription")}</p>
        </div>
      </div>
      {value && (
        <>
          <div className="space-y-1">
            <Label htmlFor="mockup-curve-angle" className="text-xs">
              {t("mockups.roundness.angle", { degrees: Math.round(value.angle) })}
            </Label>
            <input
              id="mockup-curve-angle"
              type="range"
              min={MIN_CURVE_ANGLE}
              max={MAX_CURVE_ANGLE}
              step={1}
              value={value.angle}
              disabled={disabled}
              className="accent-primary w-full"
              onChange={(event) => onChange({ ...value, angle: Number(event.target.value) })}
            />
            <p className="text-muted-foreground text-xs">{t("mockups.roundness.angleHint")}</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="mockup-curve-bow" className="text-xs">
              {t("mockups.roundness.bow", { percent: Math.round(value.bow * 100) })}
            </Label>
            <input
              id="mockup-curve-bow"
              type="range"
              min={-MAX_CURVE_BOW}
              max={MAX_CURVE_BOW}
              step={0.005}
              value={value.bow}
              disabled={disabled}
              className="accent-primary w-full"
              onChange={(event) => onChange({ ...value, bow: Number(event.target.value) })}
            />
            <p className="text-muted-foreground text-xs">{t("mockups.roundness.bowHint")}</p>
          </div>
        </>
      )}
    </div>
  );
};
