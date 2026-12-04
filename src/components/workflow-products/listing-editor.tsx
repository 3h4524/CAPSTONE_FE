"use client";

import { type KeyboardEvent, useState } from "react";
import { Info, Plus, Save, Send, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { showToast } from "@/helpers/toast";
import { usePushProductListing, useUpdateProductListing } from "@/hooks/mutations/use-workflow-product-listing";
import { usePopupStore } from "@/stores/popup";
import type { ListingContentResult } from "@/types/listing-content";
import type { WorkflowProductPublish } from "@/types/workflow-products";
import { cn } from "@/utils/cn";

/** Etsy's own limits, the ones the backend checks too. */
const MAX_TITLE = 140;
const MAX_TAGS = 13;
const MAX_TAG = 20;
const MAX_DESCRIPTION = 10000;

type ListingEditorProps = {
  /** The run whose Printify product the listing is pushed to; null for a design never run. */
  runId: string | null;
  productId: string;
  listing: ListingContentResult | null;
  /** Other designs of the product a workflow made: they show the same listing. */
  designsSharingListing: number;
  printify: WorkflowProductPublish | null;
};

const sameTags = (a: string[], b: string[]) => a.length === b.length && a.every((tag, index) => tag === b[index]);

/**
 * The product's listing, to change and save; a product already on Printify can then have it sent there (and on to
 * its Etsy listing). Keyed on the listing's version by its parent, so a saved or rewritten listing starts it afresh.
 */
export const ListingEditor = ({ runId, productId, listing, designsSharingListing, printify }: ListingEditorProps) => {
  const { t } = useTranslation("common");
  const openPopup = usePopupStore((state) => state.openPopup);
  const savedTags = listing?.tags.toSorted((a, b) => a.position - b.position).map((tag) => tag.value) ?? [];
  const [title, setTitle] = useState(listing?.title ?? "");
  const [description, setDescription] = useState(listing?.description ?? "");
  const [tags, setTags] = useState<string[]>(savedTags);
  const [tagDraft, setTagDraft] = useState("");
  const { mutate: save, isPending: isSaving } = useUpdateProductListing();
  const { mutate: push, isPending: isPushing } = usePushProductListing();

  const isDirty = title !== (listing?.title ?? "") || description !== (listing?.description ?? "") || !sameTags(tags, savedTags);
  const draftTag = tagDraft.trim();
  const tagProblem = !draftTag
    ? null
    : draftTag.length > MAX_TAG
      ? t("workflowProducts.listing.tagTooLong", { max: MAX_TAG })
      : tags.some((tag) => tag.toLowerCase() === draftTag.toLowerCase())
        ? t("workflowProducts.listing.tagTwice")
        : tags.length >= MAX_TAGS
          ? t("workflowProducts.listing.tooManyTags", { max: MAX_TAGS })
          : null;
  const titleProblem = !title.trim()
    ? t("workflowProducts.listing.titleRequired")
    : title.trim().length > MAX_TITLE ? t("workflowProducts.listing.titleTooLong", { max: MAX_TITLE }) : null;
  const descriptionProblem = !description.trim()
    ? t("workflowProducts.listing.descriptionRequired")
    : description.trim().length > MAX_DESCRIPTION ? t("workflowProducts.listing.descriptionTooLong", { max: MAX_DESCRIPTION }) : null;
  const canSave = isDirty && !titleProblem && !descriptionProblem && !isSaving;
  const printifyProductId = printify?.printifyProductId ?? null;
  const canPush = Boolean(runId && listing && printifyProductId) && !isDirty && !isPushing && !isSaving;

  const addTag = () => {
    if (!draftTag || tagProblem) return;
    setTags((current) => [...current, draftTag]);
    setTagDraft("");
  };
  const onTagKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag();
    } else if (event.key === "Backspace" && !tagDraft && tags.length > 0) {
      setTags((current) => current.slice(0, -1));
    }
  };

  const submit = () => {
    if (!canSave) return;
    save(
      { productId, title: title.trim(), description: description.trim(), tags, expectedVersion: listing?.versionNumber ?? 0 },
      { onSuccess: () => showToast("success", t("workflowProducts.listing.saved")) }
    );
  };

  const confirmPush = () =>
    openPopup({
      title: t("workflowProducts.listing.pushConfirmTitle"),
      description: printify?.etsyUrl ? t("workflowProducts.listing.pushConfirmEtsy") : t("workflowProducts.listing.pushConfirmPrintify"),
      positiveLabel: t("workflowProducts.listing.pushConfirm"),
      negativeLabel: t("workflowProducts.listing.cancel"),
      onPositive: () =>
        push(runId ?? "", {
          onSuccess: (result) => showToast("success", result.warnings.at(-1) ?? t("workflowProducts.listing.pushed")),
        }),
    });

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {!listing && (
        <p className="bg-muted/60 text-muted-foreground flex gap-2 rounded-lg p-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("workflowProducts.listing.none")}
        </p>
      )}
      {designsSharingListing > 0 && (
        <p className="bg-muted/60 text-muted-foreground flex gap-2 rounded-lg p-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("workflowProducts.listing.shared", { count: designsSharingListing })}
        </p>
      )}

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="listing-title">{t("workflowProducts.listing.title")}</Label>
          <span className={cn("text-xs tabular-nums", title.trim().length > MAX_TITLE ? "text-destructive" : "text-muted-foreground")}>
            {title.trim().length}/{MAX_TITLE}
          </span>
        </div>
        <Input id="listing-title" value={title} onChange={(event) => setTitle(event.target.value)} aria-invalid={isDirty && Boolean(titleProblem)} />
        {isDirty && titleProblem && <p className="text-destructive text-xs">{titleProblem}</p>}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="listing-description">{t("workflowProducts.listing.description")}</Label>
          <span className="text-muted-foreground text-xs tabular-nums">{description.trim().length}</span>
        </div>
        <Textarea
          id="listing-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={9}
          className="min-h-44 text-sm"
          aria-invalid={isDirty && Boolean(descriptionProblem)}
        />
        {isDirty && descriptionProblem && <p className="text-destructive text-xs">{descriptionProblem}</p>}
        <p className="text-muted-foreground text-xs">{t("workflowProducts.listing.aiDisclosure")}</p>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="listing-tag">{t("workflowProducts.listing.tags")}</Label>
          <span className="text-muted-foreground text-xs tabular-nums">{tags.length}/{MAX_TAGS}</span>
        </div>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("workflowProducts.listing.tags")}>
            {tags.map((tag) => (
              <li key={tag}>
                <Badge variant="secondary" className="gap-1 rounded-full py-1 pr-1 pl-2.5 text-xs font-medium">
                  {tag}
                  <button
                    type="button"
                    className="hover:bg-ink-200 rounded-full p-0.5"
                    aria-label={t("workflowProducts.listing.removeTag", { tag })}
                    onClick={() => setTags((current) => current.filter((value) => value !== tag))}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            id="listing-tag"
            value={tagDraft}
            onChange={(event) => setTagDraft(event.target.value)}
            onKeyDown={onTagKey}
            placeholder={t("workflowProducts.listing.tagPlaceholder")}
            disabled={tags.length >= MAX_TAGS}
            aria-invalid={Boolean(tagProblem)}
          />
          <Button type="button" variant="outline" onClick={addTag} disabled={!draftTag || Boolean(tagProblem)}>
            <Plus aria-hidden="true" />
            {t("workflowProducts.listing.addTag")}
          </Button>
        </div>
        {tagProblem && <p className="text-destructive text-xs">{tagProblem}</p>}
      </div>

      <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground text-xs">
          {isDirty
            ? t("workflowProducts.listing.unsaved")
            : listing?.isUserEdited ? t("workflowProducts.listing.editedNote") : t("workflowProducts.listing.keptNote")}
        </p>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {printifyProductId && (
            <Button type="button" variant="outline" onClick={confirmPush} disabled={!canPush} title={isDirty ? t("workflowProducts.listing.saveFirst") : undefined}>
              <Send aria-hidden="true" />
              {isPushing ? t("workflowProducts.listing.pushing") : printify?.etsyUrl ? t("workflowProducts.listing.pushEtsy") : t("workflowProducts.listing.pushPrintify")}
            </Button>
          )}
          <Button type="submit" disabled={!canSave}>
            <Save aria-hidden="true" />
            {isSaving ? t("workflowProducts.listing.saving") : t("workflowProducts.listing.save")}
          </Button>
        </div>
      </div>
    </form>
  );
};
