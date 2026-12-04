"use client";

import { type ReactNode, useState } from "react";
import { ImageIcon, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { MockupTemplateScope } from "@/api/mockup-templates";
import { SectionLoading } from "@/components/commons/loading/section-loading";
import { MockupCardGrid } from "@/components/mockups/mockup-card-grid";
import { MockupTemplateFilterBar, MockupTemplateSearch } from "@/components/mockups/mockup-template-filter-bar";
import { MockupTemplateFormDialog } from "@/components/mockups/mockup-template-form-dialog";
import { MockupTemplateListItem } from "@/components/mockups/mockup-template-list-item";
import { Button } from "@/components/ui/button";
import { filterMockupTemplates, NO_TEMPLATE_FILTER, templateProductTypes } from "@/helpers/mockup-template-filter";
import { useDeleteMockupTemplate } from "@/hooks/mutations/use-delete-mockup-template";
import { useMockupTemplates } from "@/hooks/queries/use-mockup-templates";
import { usePopupStore } from "@/stores/popup";
import type { MockupTemplate } from "@/types/mockup-templates";

type MockupTemplatesPanelProps = {
  /** A seller's own templates (beside the shared ones, which they only use), or the shared ones for an admin. */
  scope: MockupTemplateScope;
  /** More buttons beside "New template". */
  actions?: ReactNode;
  /** More buttons on a template's card. */
  cardActions?: (template: MockupTemplate) => ReactNode;
};

/** The product-photo templates one can manage, with a form to make and change them. */
export const MockupTemplatesPanel = ({ scope, actions, cardActions }: MockupTemplatesPanelProps) => {
  const { t } = useTranslation("common");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MockupTemplate | null>(null);
  const { data: templates, isPending: isLoadingTemplates, isError: isTemplatesError, refetch: refetchTemplates } = useMockupTemplates(undefined, true, scope);
  const { mutate: deleteTemplate, isPending: isDeleting } = useDeleteMockupTemplate(scope);
  const openPopup = usePopupStore((state) => state.openPopup);
  const [filter, setFilter] = useState(NO_TEMPLATE_FILTER);
  const shown = templates ? filterMockupTemplates(templates, filter) : [];
  const canChange = (template: MockupTemplate) => (scope === "admin" ? template.isSystemTemplate : template.isMine);

  const openCreate = () => {
    setEditingTemplate(null);
    setDialogOpen(true);
  };

  const openEdit = (template: MockupTemplate) => {
    setEditingTemplate(template);
    setDialogOpen(true);
  };

  const askDelete = (template: MockupTemplate) => {
    openPopup({
      title: t("mockups.templatesPage.deleteTitle", { name: template.name }),
      description:
        scope === "admin"
          ? t("mockups.templatesPage.deleteDescriptionAdmin")
          : t("mockups.templatesPage.deleteDescription"),
      positiveLabel: t("mockups.delete"),
      onPositive: () => deleteTemplate(template.id),
    });
  };

  return (
    <div className="flex flex-col gap-4 max-md:gap-3">
      <div className="flex flex-wrap items-center gap-3 max-md:flex-col-reverse max-md:items-stretch">
        {templates && templates.length > 0 && <MockupTemplateSearch value={filter} onChange={setFilter} />}
        <div className="ml-auto flex flex-wrap gap-2 max-md:ml-0 max-md:grid max-md:grid-cols-1">
          {actions}
          <Button type="button" className="max-md:w-full" onClick={openCreate} disabled={isDeleting}>
            <Plus aria-hidden="true" />
            {t("mockups.templatesPage.newTemplate")}
          </Button>
        </div>
      </div>
      {isLoadingTemplates ? (
        <SectionLoading label={t("mockups.templatesPage.loadingTemplates")} />
      ) : isTemplatesError || !templates ? (
        <div className="border-ink-200 bg-card flex flex-col items-center justify-center gap-4 rounded-xl border p-8 text-center" role="alert">
          <ImageIcon className="text-ink-400 size-8" aria-hidden="true" />
          <div>
            <p className="text-ink-900 font-semibold">{t("mockups.templatesPage.unavailableTitle")}</p>
            <p className="text-muted-foreground mt-1 text-sm">{t("mockups.templatesPage.unavailableDescription")}</p>
          </div>
          <Button type="button" onClick={() => refetchTemplates()}>
            {t("mockups.templatesPage.tryAgain")}
          </Button>
        </div>
      ) : templates.length === 0 ? (
        <div className="border-ink-300 bg-card flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed p-8 text-center">
          <p className="text-ink-900 font-semibold">{t("mockups.templatesPage.noTemplatesTitle")}</p>
          <p className="text-muted-foreground text-sm">{t("mockups.templatesPage.noTemplatesDescription")}</p>
          <Button type="button" onClick={openCreate}>
            {t("mockups.templatesPage.newTemplate")}
          </Button>
        </div>
      ) : (
        <>
          <MockupTemplateFilterBar
            value={filter}
            onChange={setFilter}
            productTypes={templateProductTypes(templates)}
            withSource={scope === "seller"}
          />
          <p className="text-muted-foreground text-xs" aria-live="polite">
            {t("mockups.templateFilter.count", { count: shown.length, total: templates.length })}
          </p>
          {shown.length === 0 ? (
            <div className="border-ink-300 bg-card flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed p-8 text-center">
              <p className="text-ink-900 font-semibold">{t("mockups.templateFilter.noneTitle")}</p>
              <Button type="button" variant="outline" onClick={() => setFilter(NO_TEMPLATE_FILTER)}>
                {t("mockups.templateFilter.clear")}
              </Button>
            </div>
          ) : (
            <MockupCardGrid
              // Other templates are listed from their first page.
              key={JSON.stringify(filter)}
              items={shown}
              pagerLabel={t("mockups.cardGrid.pageLabel")}
              className="xl:grid-cols-4"
              renderItem={(template) => (
                <MockupTemplateListItem
                  key={template.id}
                  template={template}
                  busy={isDeleting}
                  editable={canChange(template)}
                  onEdit={openEdit}
                  onDelete={askDelete}
                  extraActions={cardActions?.(template)}
                />
              )}
            />
          )}
        </>
      )}
      <MockupTemplateFormDialog open={dialogOpen} template={editingTemplate} onClose={() => setDialogOpen(false)} scope={scope} />
    </div>
  );
};
