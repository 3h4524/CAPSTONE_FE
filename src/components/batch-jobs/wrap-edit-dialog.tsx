"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";

import { saveDesignWrap } from "@/api/mockup-templates";
import { WrapEditor } from "@/components/mockups/wrap-editor";
import { WrapPreview } from "@/components/mockups/wrap-preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getErrorMessage } from "@/helpers/error-message";
import { defaultWrap, sameWrap } from "@/helpers/wrap-layout";
import { wrapPhotos } from "@/helpers/wrap-places";
import type { GenerateAllMockupsResult, MockupTemplate, WrapItem } from "@/types/mockup-templates";
import { useMutation } from "@tanstack/react-query";

type WrapEditDialogProps = {
  batchJobId: string;
  /** The round product's template. */
  template: MockupTemplate;
  designImageId: string;
  designUrl: string | null;
  productName: string;
  result: GenerateAllMockupsResult;
  onClose: () => void;
  /** The job's mock-ups, made again with the design where it is now. */
  onSaved: (result: GenerateAllMockupsResult) => void;
  /** Opens the form with the rest of the mock-up's setup (its template and background). */
  onOtherSettings: () => void;
};

/** Arranges one design on the print of a round product; every photo of the product is made again with it. */
export const WrapEditDialog = ({ batchJobId, template, designImageId, designUrl, productName, result, onClose, onSaved, onOtherSettings }: WrapEditDialogProps) => {
  const { t } = useTranslation("common");
  const jobWrap = result.templateWraps?.[template.id] ?? defaultWrap(wrapPhotos(template));
  const own = result.designWraps?.[designImageId]?.[template.id];
  const [items, setItems] = useState<WrapItem[]>(own ?? jobWrap);
  const save = useMutation({
    // Back where the job has it, the design follows the job again.
    mutationFn: () => saveDesignWrap(batchJobId, { designImageId, mockupTemplateId: template.id, items: sameWrap(items, jobWrap) ? null : items }),
    onSuccess: onSaved,
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="border-b px-5 py-3.5 pr-12 text-left">
          <DialogTitle>{t("mockups.wrap.editTitle", { name: productName })}</DialogTitle>
          <DialogDescription>{t("mockups.wrap.editDescription")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <WrapEditor template={template} items={items} onChange={setItems} designUrl={designUrl} resetTo={jobWrap} disabled={save.isPending} />
            <WrapPreview template={template} items={items} designUrl={designUrl} />
          </div>
          {save.isError && (
            <p role="alert" className="text-sm text-red-600">
              {getErrorMessage(save.error)}
            </p>
          )}
        </div>
        <DialogFooter className="flex-wrap gap-2 border-t px-5 py-3">
          <Button type="button" variant="ghost" className="mr-auto" disabled={save.isPending} onClick={onOtherSettings}>
            {t("mockups.wrap.otherSettings")}
          </Button>
          <Button type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
            {t("mockups.cancel")}
          </Button>
          <Button type="button" disabled={save.isPending || sameWrap(items, own ?? jobWrap)} onClick={() => save.mutate()}>
            {save.isPending ? t("mockups.wrap.saving") : t("mockups.saveChanges")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
