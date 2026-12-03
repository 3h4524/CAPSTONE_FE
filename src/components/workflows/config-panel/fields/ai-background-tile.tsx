"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";

import type { AiVideoBackgroundItem } from "@/types/video-workflow";
import { cn } from "@/utils/cn";

type AiBackgroundTileProps = {
  background: AiVideoBackgroundItem;
  name: string;
  isDefault: boolean;
};

export const AiBackgroundTile = ({ background, name, isDefault }: AiBackgroundTileProps) => {
  const { t } = useTranslation("common");
  return (
    <RadioGroupPrimitive.Item
      value={background.code}
      aria-label={name}
      className={cn(
        "group bg-ink-100 relative isolate block aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-[14px] text-left outline-none",
        "shadow-[0_1px_2px_rgba(39,55,80,0.06)] transition-[box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:shadow-[0_12px_28px_rgba(39,55,80,0.16)] motion-safe:hover:-translate-y-0.5",
        "ring-offset-background focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2",
        "data-[state=checked]:ring-primary data-[state=checked]:ring-2 data-[state=checked]:ring-offset-2",
        "motion-reduce:transition-none"
      )}
    >
      <Image
        src={background.thumbnailUrl}
        alt=""
        fill
        sizes="(max-width: 640px) 30vw, 150px"
        className="transform-gpu object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05] motion-reduce:transform-none motion-reduce:transition-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/75 via-black/30 to-transparent"
      />
      {isDefault && (
        <span className="text-foreground bg-card/85 absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide shadow-sm backdrop-blur-sm">
          {t("workflowConfig.aiBackground.default")}
        </span>
      )}
      <RadioGroupPrimitive.Indicator className="bg-primary text-primary-foreground motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:fade-in-0 absolute top-2 right-2 grid size-6 place-items-center rounded-full shadow-md ring-2 ring-white/90">
        <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
      </RadioGroupPrimitive.Indicator>
      <span className="absolute inset-x-0 bottom-0 px-2.5 pb-2.5 text-[12px] leading-tight font-semibold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.35)]">
        {name}
      </span>
    </RadioGroupPrimitive.Item>
  );
};
