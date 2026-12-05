"use client";

import { useEffect, useState } from "react";
import { Gauge, KeyRound, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { DIALOG_CLASS, DialogHead, Field } from "@/components/admin/content-safety/blocklist/form-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAddSystemApiKey, useDeleteSystemApiKey, useUpdateSystemApiKeyProvider } from "@/hooks/mutations/use-admin-system-api-key-mutations";
import {
  type AddSystemApiKeyFormValues,
  addSystemApiKeySchema,
  type SystemApiKeyProviderFormValues,
  systemApiKeyProviderSchema,
  toLimit,
} from "@/schemas/admin-system-api-keys";
import type {
  AdminSystemApiKey,
  AdminSystemApiKeyProvider,
  SystemApiKeyProviderName,
  SystemApiKeyStrategy,
} from "@/types/admin-system-api-keys";

const empty = (provider: SystemApiKeyProviderName): AddSystemApiKeyFormValues => ({ provider, label: "", key: "" });

type AddKeyDialogProps = {
  open: boolean;
  providers: AdminSystemApiKeyProvider[];
  onClose: () => void;
};

export const AddKeyDialog = ({ open, providers, onClose }: AddKeyDialogProps) => {
  const { t } = useTranslation("common");
  const first = providers[0]?.provider ?? "ideogram";
  const [values, setValues] = useState(() => empty(first));
  const [errors, setErrors] = useState<Partial<Record<keyof AddSystemApiKeyFormValues, string>>>({});
  const add = useAddSystemApiKey(onClose);

  // Each opening starts empty: the key typed last time is never kept around.
  useEffect(() => {
    if (open) {
      setValues(empty(first));
      setErrors({});
    }
  }, [open, first]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = addSystemApiKeySchema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message])));
      return;
    }
    setErrors({});
    add.mutate(parsed.data);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !add.isPending && onClose()}>
      <DialogContent showCloseButton={false} className={DIALOG_CLASS}>
        <DialogHead
          icon={KeyRound}
          eyebrow={t("admin.systemApiKeys.addKeyDialog.eyebrow")}
          title={t("admin.systemApiKeys.addKeyDialog.title")}
          description={t("admin.systemApiKeys.addKeyDialog.description")}
          onClose={onClose}
        />
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <Field label={t("admin.systemApiKeys.addKeyDialog.providerLabel")} htmlFor="system-key-provider">
              <Select
                value={values.provider}
                onValueChange={(provider) => setValues({ ...values, provider: provider as SystemApiKeyProviderName })}
              >
                <SelectTrigger id="system-key-provider" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {providers.map((provider) => (
                    <SelectItem key={provider.provider} value={provider.provider}>
                      {provider.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t("admin.systemApiKeys.addKeyDialog.nameLabel")}
              htmlFor="system-key-label"
              hint={t("admin.systemApiKeys.addKeyDialog.nameHint")}
              error={errors.label}
            >
              <Input
                id="system-key-label"
                value={values.label}
                maxLength={100}
                placeholder={t("admin.systemApiKeys.addKeyDialog.namePlaceholder")}
                aria-invalid={errors.label ? true : undefined}
                onChange={(event) => setValues({ ...values, label: event.target.value })}
              />
            </Field>
            <Field label={t("admin.systemApiKeys.addKeyDialog.apiKeyLabel")} htmlFor="system-key-value" error={errors.key}>
              <Input
                id="system-key-value"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={values.key}
                aria-invalid={errors.key ? true : undefined}
                onChange={(event) => setValues({ ...values, key: event.target.value })}
              />
            </Field>
          </div>
          <DialogFooter className="border-t px-5 py-4 sm:px-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={add.isPending}>
              {t("admin.systemApiKeys.cancel")}
            </Button>
            <Button type="submit" disabled={add.isPending}>
              {add.isPending ? t("admin.systemApiKeys.addKeyDialog.checking") : t("admin.systemApiKeys.addKeyDialog.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

type DeleteKeyDialogProps = {
  apiKey: AdminSystemApiKey | null;
  onClose: () => void;
};

export const DeleteKeyDialog = ({ apiKey, onClose }: DeleteKeyDialogProps) => {
  const { t } = useTranslation("common");
  const remove = useDeleteSystemApiKey(onClose);

  return (
    <Dialog open={apiKey !== null} onOpenChange={(next) => !next && !remove.isPending && onClose()}>
      <DialogContent showCloseButton={false} className={`${DIALOG_CLASS} max-w-[460px]`}>
        <DialogHead
          icon={Trash2}
          eyebrow={t("admin.systemApiKeys.deleteKeyDialog.eyebrow")}
          title={
            apiKey ? t("admin.systemApiKeys.deleteKeyDialog.title", { label: apiKey.label }) : t("admin.systemApiKeys.deleteKeyDialog.titleFallback")
          }
          description={t("admin.systemApiKeys.deleteKeyDialog.description")}
          onClose={onClose}
        />
        <DialogFooter className="border-t px-5 py-4 sm:px-6">
          <Button type="button" variant="outline" onClick={onClose} disabled={remove.isPending}>
            {t("admin.systemApiKeys.cancel")}
          </Button>
          <Button type="button" variant="destructive" disabled={!apiKey || remove.isPending} onClick={() => apiKey && remove.mutate(apiKey.id)}>
            {remove.isPending ? t("admin.systemApiKeys.deleteKeyDialog.deleting") : t("admin.systemApiKeys.deleteKeyDialog.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const STRATEGY_TEXT_KEYS: Record<SystemApiKeyStrategy, string> = {
  fill: "admin.systemApiKeys.strategy.fill",
  rotate: "admin.systemApiKeys.strategy.rotate",
};

const toDraft = (provider: AdminSystemApiKeyProvider): SystemApiKeyProviderFormValues => ({
  dailyLimitPerKey: provider.dailyLimitPerKey?.toString() ?? "",
  maxConcurrentPerKey: provider.maxConcurrentPerKey?.toString() ?? "",
  strategy: provider.strategy,
});

type ProviderLimitsDialogProps = {
  provider: AdminSystemApiKeyProvider | null;
  onClose: () => void;
};

/** One provider's limits, which every one of its keys follows. Sent with the time they were read. */
export const ProviderLimitsDialog = ({ provider, onClose }: ProviderLimitsDialogProps) => {
  const { t } = useTranslation("common");
  const save = useUpdateSystemApiKeyProvider(onClose);
  const [draft, setDraft] = useState<SystemApiKeyProviderFormValues>({ dailyLimitPerKey: "", maxConcurrentPerKey: "", strategy: "fill" });
  const [errors, setErrors] = useState<Partial<Record<keyof SystemApiKeyProviderFormValues, string>>>({});

  // Each opening starts from the limits as they are saved now.
  useEffect(() => {
    if (provider) {
      setDraft(toDraft(provider));
      setErrors({});
    }
  }, [provider]);

  const saved = provider ? toDraft(provider) : draft;
  const dirty =
    draft.dailyLimitPerKey !== saved.dailyLimitPerKey ||
    draft.maxConcurrentPerKey !== saved.maxConcurrentPerKey ||
    draft.strategy !== saved.strategy;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!provider) return;
    const parsed = systemApiKeyProviderSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message])));
      return;
    }
    setErrors({});
    save.mutate({
      provider: provider.provider,
      input: {
        dailyLimitPerKey: toLimit(parsed.data.dailyLimitPerKey),
        maxConcurrentPerKey: toLimit(parsed.data.maxConcurrentPerKey),
        strategy: parsed.data.strategy,
        updatedAt: provider.updatedAt,
      },
    });
  };

  const name = provider?.name ?? "";
  return (
    <Dialog open={provider !== null} onOpenChange={(next) => !next && !save.isPending && onClose()}>
      <DialogContent showCloseButton={false} className={DIALOG_CLASS}>
        <DialogHead
          icon={Gauge}
          eyebrow={t("admin.systemApiKeys.limits.dialogEyebrow")}
          title={t("admin.systemApiKeys.limits.dialogTitle", { provider: name })}
          description={t("admin.systemApiKeys.limits.dialogDescription", { provider: name })}
          onClose={onClose}
        />
        <form onSubmit={submit} className="flex min-h-0 flex-col" aria-label={t("admin.systemApiKeys.limits.formAria", { provider: name })}>
          <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <Field
              label={t("admin.systemApiKeys.limits.dailyLabel")}
              htmlFor="provider-limit-daily"
              hint={t("admin.systemApiKeys.limits.dailyHint")}
              error={errors.dailyLimitPerKey}
            >
              <Input
                id="provider-limit-daily"
                inputMode="numeric"
                placeholder={t("admin.systemApiKeys.limits.noLimitPlaceholder")}
                value={draft.dailyLimitPerKey}
                aria-invalid={errors.dailyLimitPerKey ? true : undefined}
                onChange={(event) => setDraft({ ...draft, dailyLimitPerKey: event.target.value })}
              />
            </Field>
            <Field
              label={t("admin.systemApiKeys.limits.concurrentLabel")}
              htmlFor="provider-limit-concurrent"
              hint={t("admin.systemApiKeys.limits.concurrentHint")}
              error={errors.maxConcurrentPerKey}
            >
              <Input
                id="provider-limit-concurrent"
                inputMode="numeric"
                placeholder={t("admin.systemApiKeys.limits.noLimitPlaceholder")}
                value={draft.maxConcurrentPerKey}
                aria-invalid={errors.maxConcurrentPerKey ? true : undefined}
                onChange={(event) => setDraft({ ...draft, maxConcurrentPerKey: event.target.value })}
              />
            </Field>
            <Field
              label={t("admin.systemApiKeys.limits.orderLabel")}
              htmlFor="provider-limit-strategy"
              hint={t(STRATEGY_TEXT_KEYS[draft.strategy])}
            >
              <Select value={draft.strategy} onValueChange={(value) => setDraft({ ...draft, strategy: value as SystemApiKeyStrategy })}>
                <SelectTrigger id="provider-limit-strategy" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fill">{t("admin.systemApiKeys.strategy.fillOption")}</SelectItem>
                  <SelectItem value="rotate">{t("admin.systemApiKeys.strategy.rotateOption")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DialogFooter className="border-t px-5 py-4 sm:px-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              {t("admin.systemApiKeys.cancel")}
            </Button>
            <Button type="submit" disabled={!dirty || save.isPending}>
              {save.isPending ? t("admin.systemApiKeys.limits.saving") : t("admin.systemApiKeys.limits.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
