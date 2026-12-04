"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  adminPrintifyKeys,
  baseColorsLightFirst,
  createPrintifyTemplate,
  getAdminPrintifyCatalog,
  getAdminPrintifyProviders,
  getPrintifyTemplateJob,
  isJobRunning,
  jobPollInterval,
  listPrintifyColors,
  looksRound,
  makesWhite,
  printableViews,
  type PrintifyCameraCandidate,
  type PrintifySide,
  type PrintifyTemplateJob,
  savedColorsToMeasure,
  searchAdminPrintifyBlueprints,
  startPrintifyTemplateJob,
  startPrintifyTemplateUpdateJob,
  suggestedBaseColor,
} from "@/api/admin-mockup-printify";
import { mockupTemplateKeys } from "@/api/mockup-templates";
import type { PrintifyBlueprint } from "@/api/printify";
import { WrapDiagram } from "@/components/admin/mockup-templates/wrap-diagram";
import { BlueprintPicker, ChipGroup } from "@/components/shop/printify-publish-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getErrorMessage } from "@/helpers/error-message";
import { productTypeLabel, templateView } from "@/helpers/mockup-template";
import { jobStepText } from "@/helpers/printify-job-step";
import { defaultPrintifySizes, madeInShirtSizes } from "@/helpers/printify-sizes";
import { showToast } from "@/helpers/toast";
import { WRAP_PLACES } from "@/helpers/wrap-places";
import { productTypes } from "@/schemas/batches";
import type { MockupTemplate, WrapPlace } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/** Colors most sellers want, ticked for measuring when the provider makes them. */
const SUGGESTED_COLORS = ["Black", "Navy", "Sport Grey", "Athletic Heather", "Dark Grey Heather", "Red", "Royal", "True Royal", "Forest Green", "Maroon", "Natural", "Sand"];
const MAX_COLORS = 20;

const VIEW_KEYS: Record<PrintifySide, string> = {
  front: "admin.mockups.views.front",
  back: "admin.mockups.views.back",
  left: "admin.mockups.views.left",
  right: "admin.mockups.views.right",
};

type PrintifyTemplateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A template already linked to Printify, to add sides or measure more colors of; none makes a new template. */
  template?: MockupTemplate | null;
  /** A job already started, to follow it or make the template from it. */
  jobId?: string;
};

/**
 * Makes a shared template of a Printify product without uploading anything: the server prints a calibration sheet on
 * a throwaway product, finds the print area on Printify's own photos, measures the garment colors and deletes the
 * product. The admin then picks a photo per side.
 */
export const PrintifyTemplateDialog = ({ open, onOpenChange, template = null, jobId }: PrintifyTemplateDialogProps) => {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {/* Keyed, so every opening starts over. */}
        {open && <PrintifyTemplateFlow key={jobId ?? template?.id ?? "new"} template={template} startedJobId={jobId ?? null} onBusy={setBusy} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
};

const PrintifyTemplateFlow = ({ template, startedJobId, onBusy, onClose }: { template: MockupTemplate | null; startedJobId: string | null; onBusy: (busy: boolean) => void; onClose: () => void }) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const linked = template?.printify ?? null;
  const [blueprint, setBlueprint] = useState<Pick<PrintifyBlueprint, "id" | "title"> | null>(() =>
    linked ? { id: linked.blueprintId, title: linked.blueprintTitle } : null
  );
  const [providerId, setProviderId] = useState<number | null>(() => linked?.printProviderId ?? null);
  const [views, setViews] = useState<PrintifySide[]>(() => (linked ? [] : ["front"]));
  const [colors, setColors] = useState<string[]>([]);
  // The color photographed when the provider makes no White; null until the admin changes the suggested one.
  const [chosenBase, setChosenBase] = useState<string | null>(null);
  // A round product (a mug); null until the admin changes what its sizes suggest.
  const [chosenCurved, setChosenCurved] = useState<boolean | null>(null);
  const [jobId, setJobId] = useState<string | null>(startedJobId);

  const blueprintId = blueprint?.id ?? null;
  const providers = useQuery({
    queryKey: adminPrintifyKeys.providers(blueprintId ?? 0),
    queryFn: () => getAdminPrintifyProviders(blueprintId as number),
    enabled: blueprintId !== null && !linked,
    staleTime: 60 * 60_000,
  });
  const catalog = useQuery({
    queryKey: adminPrintifyKeys.catalog(blueprintId ?? 0, providerId ?? 0),
    queryFn: () => getAdminPrintifyCatalog(blueprintId as number, providerId as number),
    enabled: blueprintId !== null && providerId !== null,
    staleTime: 60 * 60_000,
  });
  // The colors the blueprint already has, ticked again when a linked template is measured.
  const savedColors = useQuery({
    queryKey: adminPrintifyKeys.colors(blueprintId ?? 0),
    queryFn: () => listPrintifyColors(blueprintId as number),
    enabled: blueprintId !== null && linked !== null,
  });
  const [savedColorsTicked, setSavedColorsTicked] = useState(false);
  const job = useQuery({
    queryKey: adminPrintifyKeys.job(jobId ?? ""),
    queryFn: ({ signal }) => getPrintifyTemplateJob(jobId as string, signal),
    enabled: jobId !== null,
    refetchInterval: (query) => jobPollInterval(query.state.data),
  });

  const curved = !linked && catalog.data !== undefined && (chosenCurved ?? looksRound(catalog.data.sizes));
  // A round product may come in no color to choose: there is only one to photograph then.
  const noColors = catalog.data?.colors.length === 0;
  const needsBase = catalog.data !== undefined && !makesWhite(catalog.data.colors) && !(curved && noColors);
  const baseColor = needsBase
    ? (chosenBase ?? suggestedBaseColor(catalog.data.colors, template?.garmentColor, savedColors.data))
    : null;

  // The sides the provider prints on; a linked template already has its front.
  const offeredViews = useMemo(() => {
    const printable = catalog.data ? printableViews(catalog.data.positions) : [];
    return linked ? printable.filter((view) => view !== "front") : printable;
  }, [catalog.data, linked]);
  // The blueprint's own colors come first, so the ones ticked for it are in sight.
  const offeredColors = useMemo(() => {
    const made = (catalog.data?.colors ?? []).filter((color) => color.toLowerCase() !== "white" && color !== baseColor);
    const saved = new Set((savedColors.data ?? []).map((row) => row.name.toLowerCase()));
    return [...made.filter((color) => saved.has(color.toLowerCase())), ...made.filter((color) => !saved.has(color.toLowerCase()))];
  }, [catalog.data, savedColors.data, baseColor]);
  // The base color is always measured, so it is not also one of the colors ticked.
  const measured = colors.filter((color) => color !== baseColor);
  const existingViews = new Set<string>(template?.views?.map((side) => templateView(side)) ?? []);

  // Another provider makes other colors.
  useEffect(() => {
    setChosenBase(null);
    setChosenCurved(null);
  }, [catalog.data]);

  // A new catalog suggests the usual colors.
  useEffect(() => {
    if (!catalog.data || linked) return;
    const made = new Set(catalog.data.colors.map((color) => color.toLowerCase()));
    setColors(SUGGESTED_COLORS.filter((color) => made.has(color.toLowerCase())).slice(0, 8));
    // The front is the template itself and can't be unticked, so a provider that prints it always has it ticked again.
    const printable = printableViews(catalog.data.positions);
    setViews((current) => printable.filter((view) => view === "front" || current.includes(view)));
  }, [catalog.data, linked]);

  // Once both are read, a linked template starts with the colors its blueprint has; the admin unticks what to leave.
  useEffect(() => {
    if (!linked || savedColorsTicked || !catalog.data || !savedColors.data) return;
    setSavedColorsTicked(true);
    setColors(savedColorsToMeasure(catalog.data.colors, savedColors.data, MAX_COLORS));
  }, [linked, savedColorsTicked, catalog.data, savedColors.data]);

  const start = useMutation({
    mutationFn: () => {
      const input = curved
        ? { views: ["front" as const], colors: [], ...(baseColor ? { baseColor } : {}), curved: true }
        : { views, colors: measured, ...(baseColor ? { baseColor } : {}) };
      return template && linked
        ? startPrintifyTemplateUpdateJob(template.id, { views: input.views, colors: input.colors, baseColor: input.baseColor })
        : startPrintifyTemplateJob({ blueprintId: blueprintId as number, printProviderId: providerId as number, ...input });
    },
    onSuccess: async (started) => {
      setJobId(started.jobId);
      // The library lists it from now on, so closing the window loses nothing.
      await queryClient.invalidateQueries({ queryKey: adminPrintifyKeys.jobs });
    },
  });
  useEffect(() => onBusy(start.isPending), [start.isPending, onBusy]);

  const toggle = <T extends string>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  const canStart =
    blueprintId !== null &&
    providerId !== null &&
    catalog.data !== undefined &&
    (views.length > 0 || measured.length > 0) &&
    (linked !== null || views.includes("front")) &&
    (!needsBase || baseColor !== null);

  const result = job.data;
  const title = linked ? t("admin.mockups.createDialog.titleMeasure", { name: template?.name }) : t("admin.mockups.createDialog.titleCreate");

  return (
    <>
        <DialogHeader className="border-b px-5 py-3.5 pr-12 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("admin.mockups.createDialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {!jobId ? (
            <SetupStep
              linked={linked !== null}
              blueprint={blueprint}
              onBlueprint={(value) => {
                setBlueprint(value);
                setProviderId(null);
              }}
              providers={providers.data ?? []}
              providersLoading={providers.isFetching}
              providerId={providerId}
              onProvider={setProviderId}
              catalogLoading={catalog.isFetching}
              catalogError={catalog.isError ? getErrorMessage(catalog.error) : providers.isError ? getErrorMessage(providers.error) : null}
              offeredViews={offeredViews}
              existingViews={existingViews}
              views={views}
              onToggleView={(view) => setViews((current) => toggle(current, view))}
              canBeCurved={!linked && catalog.data !== undefined}
              curved={curved}
              onCurved={setChosenCurved}
              noColors={noColors && !curved}
              baseColors={needsBase ? catalog.data.colors : []}
              baseColor={baseColor}
              onBaseColor={setChosenBase}
              offeredColors={offeredColors}
              colors={measured}
              savedColorsTicked={linked !== null && (savedColors.data?.length ?? 0) > 0}
              onToggleColor={(color) => setColors((current) => (current.includes(color) || current.length < MAX_COLORS ? toggle(current, color) : current))}
            />
          ) : !result || isJobRunning(result) ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center" role="status">
              <Loader2 className="text-ink-400 size-8 animate-spin" aria-hidden="true" />
              <p className="text-ink-900 font-medium">{jobStepText(result?.step, t)}…</p>
              <p className="text-muted-foreground max-w-md text-sm">{t("admin.mockups.createDialog.runningNote")}</p>
            </div>
          ) : result.status === "failed" ? (
            <div className="space-y-3 py-6 text-center" role="alert">
              <p className="text-ink-900 font-medium">{t("admin.mockups.createDialog.failedTitle")}</p>
              <p className="text-sm text-red-600">{result.error}</p>
              <Button type="button" variant="outline" onClick={() => setJobId(null)}>
                {t("admin.mockups.createDialog.changeAndStartAgain")}
              </Button>
            </div>
          ) : (
            <ReviewStep job={result} template={template} onDone={onClose} />
          )}
          {start.isError && !jobId && (
            <p role="alert" className="text-sm text-red-600">
              {getErrorMessage(start.error)}
            </p>
          )}
          {job.isError && (
            <p role="alert" className="text-sm text-red-600">
              {getErrorMessage(job.error)}
            </p>
          )}
        </div>
        {!jobId && (
          <DialogFooter className="border-t px-5 py-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("mockups.cancel")}
            </Button>
            <Button type="button" disabled={!canStart || start.isPending} onClick={() => start.mutate()}>
              {start.isPending ? t("admin.mockups.createDialog.startPending") : t("admin.mockups.createDialog.start")}
            </Button>
          </DialogFooter>
        )}
    </>
  );
};

type SetupStepProps = {
  linked: boolean;
  blueprint: Pick<PrintifyBlueprint, "id" | "title"> | null;
  onBlueprint: (value: PrintifyBlueprint) => void;
  providers: { id: number; title: string; country: string | null }[];
  providersLoading: boolean;
  providerId: number | null;
  onProvider: (id: number) => void;
  catalogLoading: boolean;
  catalogError: string | null;
  offeredViews: PrintifySide[];
  existingViews: Set<string>;
  views: PrintifySide[];
  onToggleView: (view: PrintifySide) => void;
  /** A new template may be of a round product, whose print wraps around it. */
  canBeCurved: boolean;
  curved: boolean;
  onCurved: (curved: boolean) => void;
  /** The provider makes it in no color to choose, which only a round product can be measured in. */
  noColors: boolean;
  /** The colors to choose the photographed one from; none when the provider makes White. */
  baseColors: string[];
  baseColor: string | null;
  onBaseColor: (color: string) => void;
  offeredColors: string[];
  colors: string[];
  /** The blueprint already has colors, ticked for measuring again. */
  savedColorsTicked?: boolean;
  onToggleColor: (color: string) => void;
};

const SetupStep = (props: SetupStepProps) => {
  const { t } = useTranslation("common");
  return (
  <div className="space-y-5">
    {props.linked ? (
      <p className="text-ink-700 text-sm">
        {t("admin.mockups.createDialog.linkedIntro", { title: props.blueprint?.title })}
      </p>
    ) : (
      <div className="grid gap-4 sm:grid-cols-2">
        <BlueprintPicker value={props.blueprint} onChange={props.onBlueprint} search={searchAdminPrintifyBlueprints} queryKey="admin-printify-blueprints" />
        {props.blueprint && (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="printify-provider">{t("admin.mockups.shared.printProvider")}</Label>
            <Select value={props.providerId ? String(props.providerId) : ""} onValueChange={(value) => value && props.onProvider(Number(value))}>
              <SelectTrigger id="printify-provider" className="w-full">
                <SelectValue placeholder={props.providersLoading ? t("admin.mockups.shared.loadingProviders") : t("admin.mockups.shared.chooseProvider")} />
              </SelectTrigger>
              <SelectContent>
                {props.providers.map((provider) => (
                  <SelectItem key={provider.id} value={String(provider.id)}>
                    {provider.title}
                    {provider.country ? ` · ${provider.country}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.providersHint")}</p>
          </div>
        )}
      </div>
    )}
    {props.catalogError && (
      <p role="alert" className="text-sm text-red-600">
        {props.catalogError}
      </p>
    )}
    {props.catalogLoading && <p className="text-muted-foreground text-sm">{t("admin.mockups.createDialog.readingCatalog")}</p>}
    {props.canBeCurved && (
      <label className="flex items-start gap-2 text-sm">
        <Checkbox className="mt-0.5" checked={props.curved} onCheckedChange={(checked) => props.onCurved(checked === true)} />
        <span>
          <span className="text-ink-900 font-medium">{t("admin.mockups.createDialog.curved")}</span>
          <span className="text-muted-foreground block text-xs">{t("admin.mockups.createDialog.curvedHint")}</span>
        </span>
      </label>
    )}
    {props.noColors && <p className="text-destructive text-xs">{t("admin.mockups.createDialog.noColorsHint")}</p>}
    {props.baseColors.length > 0 && (
      <div className="space-y-1.5">
        <Label htmlFor="printify-base-color">{t("admin.mockups.createDialog.baseColor")}</Label>
        <Select value={props.baseColor ?? ""} onValueChange={(value) => value && props.onBaseColor(value)}>
          <SelectTrigger id="printify-base-color" className="w-full">
            <SelectValue placeholder={t("admin.mockups.createDialog.chooseBaseColor")} />
          </SelectTrigger>
          <SelectContent>
            {baseColorsLightFirst(props.baseColors).map((color) => (
              <SelectItem key={color.name} value={color.name}>
                <span
                  aria-hidden="true"
                  className="border-ink-300 size-3.5 shrink-0 rounded-full border"
                  style={color.hex ? { backgroundColor: color.hex } : undefined}
                />
                {color.name}
                {color.light !== null && (
                  <span className="text-muted-foreground text-xs">
                    {t(color.light ? "admin.mockups.createDialog.baseColorLight" : "admin.mockups.createDialog.baseColorDark")}
                  </span>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.baseColorHint")}</p>
      </div>
    )}
    {!props.curved && (props.offeredViews.length > 0 || props.offeredColors.length > 0) ? (
      <>
        <fieldset className="space-y-2">
          <legend className="text-ink-900 text-sm font-medium">{t("admin.mockups.createDialog.sidesTitle")}</legend>
          {props.offeredViews.length === 0 ? (
            <p className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.noOtherSide")}</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {props.offeredViews.map((view) => (
                <label key={view} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={props.views.includes(view)}
                    disabled={!props.linked && view === "front"}
                    onCheckedChange={() => props.onToggleView(view)}
                  />
                  {t(VIEW_KEYS[view])}
                  {props.existingViews.has(view) && <span className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.replacesTheOneItHas")}</span>}
                </label>
              ))}
            </div>
          )}
          {!props.linked && <p className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.sidesHint")}</p>}
          {!props.linked && !props.offeredViews.includes("front") && (
            <p className="text-destructive text-xs">{t("admin.mockups.createDialog.noFrontProvider")}</p>
          )}
        </fieldset>
        <div className="space-y-1">
          <ChipGroup label={t("admin.mockups.shared.colorsToMeasure")} options={props.offeredColors} selected={props.colors} onToggle={props.onToggleColor} />
          <p className="text-muted-foreground text-xs">
            {props.baseColors.length > 0
              ? t("admin.mockups.createDialog.baseAlwaysNote", { color: props.baseColor ?? "", max: MAX_COLORS })
              : t("admin.mockups.createDialog.whiteAlwaysNote", { max: MAX_COLORS })}
          </p>
          {props.savedColorsTicked && (
            <p className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.savedColorsNote")}</p>
          )}
        </div>
      </>
    ) : null}
  </div>
  );
};

/** A measured photo with its print area framed, as a button to pick it. */
const CandidatePhoto = ({ candidate, selected, onSelect }: { candidate: PrintifyCameraCandidate; selected: boolean; onSelect: () => void }) => {
  const { t } = useTranslation("common");
  return (
  <button
    type="button"
    onClick={onSelect}
    aria-pressed={selected}
    aria-label={t("admin.mockups.createDialog.useCameraAria", { camera: candidate.camera })}
    className={cn("bg-ink-100 relative w-40 shrink-0 overflow-hidden rounded-lg border-2 text-left", selected ? "border-emerald-600" : "border-transparent")}
  >
    {/* eslint-disable-next-line @next/next/no-img-element -- a measured photo on the image CDN, shown as is */}
    <img src={candidate.photoUrl} alt="" className="block h-auto w-full" />
    <span
      aria-hidden="true"
      className="absolute border-2 border-emerald-500"
      style={{
        left: `${(candidate.x / candidate.photoWidth) * 100}%`,
        top: `${(candidate.y / candidate.photoHeight) * 100}%`,
        width: `${(candidate.width / candidate.photoWidth) * 100}%`,
        height: `${(candidate.height / candidate.photoHeight) * 100}%`,
      }}
    />
    <span className="bg-card/90 text-ink-800 absolute bottom-1 left-1 flex items-center gap-1 rounded px-1.5 py-0.5 text-xs">
      {selected && <Check className="size-3" aria-hidden="true" />}
      {candidate.camera}
    </span>
  </button>
  );
};

const ReviewStep = ({ job, template, onDone }: { job: PrintifyTemplateJob; template: MockupTemplate | null; onDone: () => void }) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  // Of a round product, a photo of each place it was measured on; of any other, one of each side.
  const photos = job.sides.flatMap((side) => side.candidates);
  const [cameras, setCameras] = useState<Partial<Record<PrintifySide | WrapPlace, string>>>(() =>
    Object.fromEntries(
      job.curved
        ? WRAP_PLACES.flatMap((place) => photos.filter((photo) => photo.place === place).slice(0, 1).map((photo) => [place, photo.camera]))
        : job.sides.filter((side) => side.candidates.length > 0).map((side) => [side.view, side.candidates[0].camera])
    )
  );
  const togglePlace = (place: WrapPlace, camera: string) =>
    setCameras(({ [place]: current, ...others }) => (current === camera ? others : { ...others, [place]: camera }));
  // A template that has its color keeps it, so its base color is not offered to be measured again.
  const keepsOwnColor = Boolean(template?.garmentColor) && job.baseColor?.toLowerCase() !== "white";
  const offeredColors = job.measuredColors.filter((color) => !keepsOwnColor || color.name !== job.baseColor);
  const [kept, setKept] = useState<string[]>(() => offeredColors.map((color) => color.name));
  const [name, setName] = useState(`${job.blueprintTitle} (${job.printProviderTitle})`.slice(0, 100));
  // Not a shirt by its sizes: the admin says what it is, rather than a bag being saved as a t-shirt by default.
  const [productType, setProductType] = useState<string>(() => {
    if (job.curved) return "mug";
    return madeInShirtSizes(job.sizes) ? "tshirt" : "";
  });
  const [sizes, setSizes] = useState<string[]>(() => defaultPrintifySizes(job.sizes));
  // Whether its products are embroidered: asked only when the provider does the front both ways (a cap's printed and
  // embroidered front); printed by default, or as a linked template already is.
  const canPrint = job.canPrint ?? true;
  const canEmbroider = job.canEmbroider ?? false;
  const [embroidered, setEmbroidered] = useState<boolean>(() => (canPrint ? (canEmbroider && template?.printify?.embroidered) === true : canEmbroider));
  // The color of the photos is a new template's own when they are not white, so it is always kept.
  const baseColor = template === null && job.baseColor && job.baseColor.toLowerCase() !== "white" ? job.baseColor : null;
  const creating = template === null;

  const save = useMutation({
    mutationFn: () =>
      createPrintifyTemplate(job.jobId, { cameras, colors: kept, ...(canEmbroider ? { embroidered } : {}), ...(creating ? { name, productType, defaultSizes: sizes } : {}) }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: mockupTemplateKeys.all });
      await queryClient.invalidateQueries({ queryKey: adminPrintifyKeys.colors(job.blueprintId) });
      await queryClient.invalidateQueries({ queryKey: adminPrintifyKeys.jobs });
      showToast("success", t(creating ? "admin.mockups.createDialog.createdToast" : "admin.mockups.createDialog.updatedToast", { name: saved.name }));
      onDone();
    },
  });

  const photoMissing = creating && (job.curved ? !WRAP_PLACES.some((place) => cameras[place]) : !cameras.front);

  return (
    <div className="space-y-5">
      {job.warnings.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-md border border-amber-200 bg-amber-50 py-2 pr-3 pl-7 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {job.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      {job.sides.map((side) => (
        <section key={side.view} className="space-y-2">
          <h3 className="text-ink-900 text-sm font-medium">{job.curved ? t("mockups.wrap.title") : t(VIEW_KEYS[side.view])}</h3>
          {side.candidates.length === 0 ? (
            <p className="text-sm text-red-600">{side.problem}</p>
          ) : job.curved ? (
            <>
              <p className="text-muted-foreground text-xs">{t("mockups.wrap.choosePhotos")}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {WRAP_PLACES.map((place) => {
                  const ofPlace = side.candidates.filter((candidate) => candidate.place === place);
                  return ofPlace.length === 0 ? null : (
                    <div key={place} className="min-w-0 space-y-1">
                      <p className="text-ink-700 text-xs font-medium">{t(`mockups.wrap.${place}Handle`)}</p>
                      <div className="flex gap-3 overflow-x-auto pb-1">
                        {ofPlace.map((candidate) => (
                          <CandidatePhoto
                            key={candidate.camera}
                            candidate={candidate}
                            selected={cameras[place] === candidate.camera}
                            onSelect={() => togglePlace(place, candidate.camera)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <WrapDiagram candidates={side.candidates.filter((candidate) => candidate.place && cameras[candidate.place] === candidate.camera)} />
            </>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {side.candidates.map((candidate) => (
                <CandidatePhoto
                  key={candidate.camera}
                  candidate={candidate}
                  selected={cameras[side.view] === candidate.camera}
                  onSelect={() => setCameras((current) => ({ ...current, [side.view]: candidate.camera }))}
                />
              ))}
            </div>
          )}
          {side.rejected && side.rejected.length > 0 && (
            <details className="text-muted-foreground text-xs">
              <summary className="cursor-pointer">{t("admin.mockups.createDialog.rejected", { count: side.rejected.length })}</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {side.rejected.map((item) => (
                  <li key={item.camera}>
                    {item.camera}: {item.problem}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      ))}
      {offeredColors.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-ink-900 text-sm font-medium">{t("admin.mockups.shared.colors")}</h3>
          <p className="text-muted-foreground text-xs">{t("admin.mockups.createDialog.colorsDescription")}</p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {offeredColors.map((color) => (
              <li key={color.name}>
                <label className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm">
                  <Checkbox
                    checked={kept.includes(color.name)}
                    disabled={color.name === baseColor}
                    onCheckedChange={() => setKept((current) => (current.includes(color.name) ? current.filter((item) => item !== color.name) : [...current, color.name]))}
                  />
                  <span className="size-4 shrink-0 rounded-full border" style={{ backgroundColor: color.photoHex }} title={t("admin.mockups.createDialog.printifyPhotoTitle", { hex: color.photoHex })} />
                  <span className="text-ink-900 min-w-0 flex-1 truncate">{color.name}</span>
                  <span className="text-muted-foreground font-mono text-xs">{color.recolorHex}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
      {creating && (
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="printify-template-name">{t("admin.mockups.createDialog.templateName")}</Label>
            <Input id="printify-template-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="printify-template-type">{t("admin.mockups.createDialog.productType")}</Label>
            <Select value={productType} onValueChange={(value) => value && setProductType(value)}>
              <SelectTrigger id="printify-template-type" className="w-full">
                <SelectValue placeholder={t("admin.mockups.createDialog.chooseProductType")} />
              </SelectTrigger>
              <SelectContent>
                {productTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {t(`mockups.productTypes.${type}`, { defaultValue: productTypeLabel(type) })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <ChipGroup label={t("admin.mockups.shared.defaultSizes")} options={job.sizes} selected={sizes} onToggle={(size) => setSizes((current) => (current.includes(size) ? current.filter((item) => item !== size) : [...current, size]))} />
          </div>
        </section>
      )}
      {canEmbroider && (
        <section className="space-y-1.5">
          <Label htmlFor="printify-template-decoration">{t("admin.mockups.createDialog.decoration")}</Label>
          {canPrint ? (
            <Select value={embroidered ? "embroidery" : "print"} onValueChange={(value) => setEmbroidered(value === "embroidery")}>
              <SelectTrigger id="printify-template-decoration" className="w-full sm:w-1/2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="print">{t("admin.mockups.createDialog.decorationPrint")}</SelectItem>
                <SelectItem value="embroidery">{t("admin.mockups.createDialog.decorationEmbroidery")}</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <p id="printify-template-decoration" className="text-ink-900 text-sm">
              {t("admin.mockups.createDialog.decorationEmbroidery")}
            </p>
          )}
          <p className="text-muted-foreground text-xs">
            {t(canPrint ? "admin.mockups.createDialog.decorationBothHint" : "admin.mockups.createDialog.decorationEmbroideryOnlyHint", { provider: job.printProviderTitle })}
          </p>
        </section>
      )}
      {save.isError && (
        <p role="alert" className="text-sm text-red-600">
          {getErrorMessage(save.error)}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone} disabled={save.isPending}>
          {t("admin.mockups.createDialog.close")}
        </Button>
        <Button type="button" disabled={save.isPending || photoMissing || (creating && (name.trim().length === 0 || productType === ""))} onClick={() => save.mutate()}>
          {save.isPending ? t("admin.mockups.shared.saving") : creating ? t("admin.mockups.createDialog.createTemplate") : t("admin.mockups.shared.save")}
        </Button>
      </div>
    </div>
  );
};
