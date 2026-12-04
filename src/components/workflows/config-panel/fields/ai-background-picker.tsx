"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronRight, ImageIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup } from "@/components/ui/radio-group";
import { AiBackgroundPreview } from "@/components/workflows/config-panel/fields/ai-background-preview";
import { AiBackgroundTile } from "@/components/workflows/config-panel/fields/ai-background-tile";
import { PanelNotice } from "@/components/workflows/config-panel/layout/panel-notice";
import {
  countBackgroundScenes,
  groupAiBackgrounds,
  isUnknownAiBackground,
  resolveAiBackground,
} from "@/helpers/ai-video-backgrounds";
import { useAiVideoBackgrounds } from "@/hooks/queries/use-ai-video-backgrounds";
import type { AiVideoBackgroundItem, AiVideoSceneOptions } from "@/types/video-workflow";

type AiBackgroundPickerProps = {
  value: string | null | undefined;
  scenes: readonly AiVideoSceneOptions[];
  disabled: boolean;
  onChange: (code: string) => void;
};

export const AiBackgroundPicker = ({ value, scenes, disabled, onChange }: AiBackgroundPickerProps) => {
  const { t } = useTranslation("common");
  const { data: catalog } = useAiVideoBackgrounds();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const selected = resolveAiBackground(catalog, value);
  const preview = resolveAiBackground(catalog, pending ?? value);
  const sceneCount = countBackgroundScenes(scenes, catalog?.templateCodes);
  const nameOf = (item: AiVideoBackgroundItem) =>
    t(`workflowConfig.aiBackground.names.${item.code}`, { defaultValue: item.name });
  const descriptionOf = (item: AiVideoBackgroundItem) =>
    t(`workflowConfig.aiBackground.descriptions.${item.code}`, { defaultValue: item.description });

  const openPicker = () => {
    setPending(selected?.code ?? catalog?.defaultCode ?? null);
    setOpen(true);
  };
  const apply = () => {
    if (pending) onChange(pending);
    setOpen(false);
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{t("workflowConfig.aiBackground.title")}</span>
        <span className="text-muted-foreground text-[11px]">
          {sceneCount > 0
            ? t("workflowConfig.aiBackground.usedBy", { count: sceneCount })
            : t("workflowConfig.aiBackground.unused")}
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={openPicker}
        disabled={disabled || !catalog}
        aria-label={t("workflowConfig.aiBackground.change")}
        className="group hover:bg-muted/40 h-auto w-full justify-start gap-3 rounded-xl p-2 pr-3 text-left whitespace-normal"
      >
        <span className="bg-muted relative grid h-16 w-12 shrink-0 place-items-center overflow-hidden rounded-lg ring-1 ring-black/5">
          {selected ? (
            <Image src={selected.thumbnailUrl} alt="" fill sizes="48px" className="object-cover" />
          ) : (
            <ImageIcon className="text-muted-foreground size-4" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {selected ? nameOf(selected) : t("workflowConfig.aiBackground.loading")}
          </span>
          {selected && (
            <span className="text-muted-foreground line-clamp-2 text-xs leading-snug font-normal">
              {descriptionOf(selected)}
            </span>
          )}
        </span>
        <span className="text-primary inline-flex shrink-0 items-center gap-0.5 text-xs font-medium">
          {t("workflowConfig.aiBackground.change")}
          <ChevronRight
            className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </span>
      </Button>
      {isUnknownAiBackground(catalog, value) && (
        <PanelNotice tone="warning">{t("workflowConfig.aiBackground.unavailable")}</PanelNotice>
      )}
      <p className="text-muted-foreground text-xs leading-relaxed">{t("workflowConfig.aiBackground.description")}</p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-ink-200 gap-0 overflow-hidden rounded-[22px] p-0 motion-reduce:animate-none sm:max-w-5xl">
          <div className="grid h-[min(760px,90dvh)] md:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
            <aside className="border-ink-200 bg-ink-100 hidden overflow-y-auto border-r p-6 md:block">
              {preview && (
                <AiBackgroundPreview
                  background={preview}
                  name={nameOf(preview)}
                  description={descriptionOf(preview)}
                  isDefault={preview.code === catalog?.defaultCode}
                />
              )}
            </aside>
            <div className="flex min-h-0 flex-col">
              <DialogHeader className="border-ink-200 border-b px-6 pt-6 pr-14 pb-4 text-left">
                <DialogTitle>{t("workflowConfig.aiBackground.chooseTitle")}</DialogTitle>
                <DialogDescription>{t("workflowConfig.aiBackground.chooseDescription")}</DialogDescription>
              </DialogHeader>
              <RadioGroup
                value={pending ?? ""}
                onValueChange={setPending}
                aria-label={t("workflowConfig.aiBackground.listLabel")}
                className="min-h-0 flex-1 content-start gap-6 overflow-y-auto px-6 py-5"
              >
                {groupAiBackgrounds(catalog?.backgrounds).map((group) => (
                  <section key={group.category} className="space-y-3">
                    <h3 className="text-ink-500 flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] uppercase">
                      {t(`workflowConfig.aiBackground.categories.${group.category}`)}
                      <span className="text-ink-400 font-medium tracking-normal">{group.backgrounds.length}</span>
                    </h3>
                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                      {group.backgrounds.map((item) => (
                        <AiBackgroundTile
                          key={item.code}
                          background={item}
                          name={nameOf(item)}
                          isDefault={item.code === catalog?.defaultCode}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </RadioGroup>
              <DialogFooter className="border-ink-200 bg-card items-center border-t px-6 py-4 sm:justify-between">
                <p className="text-ink-500 hidden min-w-0 truncate text-xs sm:block">
                  {preview && t("workflowConfig.aiBackground.selectedName", { name: nameOf(preview) })}
                </p>
                <div className="flex w-full gap-2 sm:w-auto">
                  <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={() => setOpen(false)}>
                    {t("workflowConfig.aiBackground.cancel")}
                  </Button>
                  <Button type="button" className="flex-1 sm:flex-none" onClick={apply} disabled={!pending}>
                    {t("workflowConfig.aiBackground.apply")}
                  </Button>
                </div>
              </DialogFooter>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
