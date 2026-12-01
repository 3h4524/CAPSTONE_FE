"use client";

import Image from "next/image";
import { useTranslation } from "react-i18next";

import type { AiVideoBackgroundItem } from "@/types/video-workflow";

type AiBackgroundPreviewProps = {
  background: AiVideoBackgroundItem;
  name: string;
  description: string;
  isDefault: boolean;
};

export const AiBackgroundPreview = ({ background, name, description, isDefault }: AiBackgroundPreviewProps) => {
  const { t } = useTranslation("common");
  return (
    <figure className="space-y-4">
      <div className="bg-card relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/80 shadow-[0_14px_35px_rgba(39,55,80,0.12)] md:aspect-[3/4]">
        <Image
          key={background.code}
          src={background.previewUrl}
          alt={t("workflowConfig.aiBackground.previewAlt", { name })}
          fill
          sizes="(max-width: 767px) calc(100vw - 4rem), 320px"
          className="motion-safe:animate-in motion-safe:fade-in-0 object-cover motion-safe:duration-300"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-black/70 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="text-[10px] font-bold tracking-[0.14em] text-white/75 uppercase">
            {t(`workflowConfig.aiBackground.categories.${background.category}`)}
          </p>
          <p className="mt-1 text-lg leading-tight font-semibold text-white">{name}</p>
        </div>
        {isDefault && (
          <span className="text-foreground bg-card/85 absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-sm">
            {t("workflowConfig.aiBackground.default")}
          </span>
        )}
      </div>
      <figcaption className="text-ink-600 text-sm leading-6">{description}</figcaption>
    </figure>
  );
};
