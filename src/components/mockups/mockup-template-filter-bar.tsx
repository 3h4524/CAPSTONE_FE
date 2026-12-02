"use client";

import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ChoiceChips, PhotoSourceFilter } from "@/components/mockups/model-attributes-fields";
import { Input } from "@/components/ui/input";
import type { MockupTemplateFilter, MockupTemplateOrigin } from "@/helpers/mockup-template-filter";

const ORIGINS: readonly MockupTemplateOrigin[] = ["printify", "uploaded"];

type MockupTemplateFilterBarProps = {
  value: MockupTemplateFilter;
  onChange: (value: MockupTemplateFilter) => void;
  /** The product types there are templates of. */
  productTypes: string[];
  /** Both the shared templates and the person's own are listed. */
  withSource: boolean;
};

/** Narrows the templates by name. */
export const MockupTemplateSearch = ({ value, onChange }: Pick<MockupTemplateFilterBarProps, "value" | "onChange">) => {
  const { t } = useTranslation("common");
  return (
    <div className="relative w-full md:max-w-sm" role="search">
      <Search className="text-ink-500 pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2" aria-hidden="true" />
      <Input
        type="search"
        value={value.search}
        onChange={(event) => onChange({ ...value, search: event.target.value })}
        placeholder={t("mockups.templateFilter.search")}
        aria-label={t("mockups.templateFilter.search")}
        className="border-ink-300 bg-card min-h-10 pl-10"
      />
    </div>
  );
};

/** Narrows the templates by product, where their photo comes from and whose they are. */
export const MockupTemplateFilterBar = ({ value, onChange, productTypes, withSource }: MockupTemplateFilterBarProps) => {
  const { t } = useTranslation("common");
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-3" role="group" aria-label={t("mockups.templateFilter.label")}>
      {withSource && <PhotoSourceFilter value={value.source} onChange={(source) => onChange({ ...value, source })} />}
      <ChoiceChips
        label={t("mockups.templateFilter.productType")}
        options={productTypes.map((type) => ({ value: type, label: t(`mockups.productTypes.${type}`, { defaultValue: type }) }))}
        value={value.productType}
        anyLabel={t("mockups.modelAttributes.all")}
        onChange={(productType) => onChange({ ...value, productType })}
      />
      <ChoiceChips
        label={t("mockups.templateFilter.origin")}
        options={ORIGINS.map((origin) => ({ value: origin, label: t(`mockups.templateFilter.${origin}`) }))}
        value={value.origin}
        anyLabel={t("mockups.modelAttributes.all")}
        onChange={(origin) => onChange({ ...value, origin })}
      />
    </div>
  );
};
