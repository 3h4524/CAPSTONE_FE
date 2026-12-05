"use client";

import { Clapperboard, ImageIcon, KeyRound, Pencil, Send } from "lucide-react";
import { useTranslation } from "react-i18next";

import { KeyActions, KeyName, KeyStatus, KeyUsage, lastChecked } from "@/components/admin/system-api-keys/key-parts";
import { Button } from "@/components/ui/button";
import {
  useCheckSystemApiKey,
  useClearSystemApiKeyRefusal,
  useReorderSystemApiKeys,
  useUpdateSystemApiKey,
} from "@/hooks/mutations/use-admin-system-api-key-mutations";
import { useIsPhone } from "@/hooks/use-is-phone";
import type { AdminSystemApiKey, AdminSystemApiKeyProvider } from "@/types/admin-system-api-keys";
import { cn } from "@/utils/cn";

const PROVIDER_USE: Record<string, { icon: typeof ImageIcon; textKey: string }> = {
  ideogram: { icon: ImageIcon, textKey: "admin.systemApiKeys.providerUse.ideogram" },
  minimax: { icon: Clapperboard, textKey: "admin.systemApiKeys.providerUse.minimax" },
  instagram: { icon: Send, textKey: "admin.systemApiKeys.providerUse.instagram" },
};

const iconOf = (provider: string) => PROVIDER_USE[provider]?.icon ?? KeyRound;

const COLUMNS = 6;

type KeysTableProps = {
  providers: AdminSystemApiKeyProvider[];
  onEditLimits: (provider: AdminSystemApiKeyProvider) => void;
  onDelete: (key: AdminSystemApiKey) => void;
};

/** Every provider's keys in one table: each provider is a group, headed by its limits and a button to change them. */
export const KeysTable = ({ providers, onEditLimits, onDelete }: KeysTableProps) => {
  const { t } = useTranslation("common");
  const isPhone = useIsPhone();

  if (isPhone)
    return (
      <div className="bg-card divide-ink-100 divide-y-8 overflow-hidden rounded-xl border shadow-sm">
        {providers.map((provider) => (
          <section key={provider.provider} aria-labelledby={`provider-${provider.provider}`}>
            <ProviderHeading provider={provider} onEdit={() => onEditLimits(provider)} />
            {provider.keys.length === 0 ? (
              <EmptyKeys provider={provider} />
            ) : (
              <ul className="divide-y border-t">
                {provider.keys.map((key, index) => (
                  <li key={key.id} className="flex flex-col gap-3 px-4 py-4">
                    <div className="flex flex-col gap-2">
                      <KeyName apiKey={key} />
                      <KeyStatus apiKey={key} />
                    </div>
                    <div className="flex items-end justify-between gap-3">
                      <KeyUsage apiKey={key} dailyLimit={provider.dailyLimitPerKey} />
                      <span className="text-muted-foreground text-xs">{lastChecked(key.lastCheckedAt)}</span>
                    </div>
                    <KeyRowActions provider={provider} apiKey={key} index={index} onDelete={onDelete} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    );

  return (
    <div className="bg-card overflow-x-auto rounded-xl border shadow-sm">
      <table className="w-full min-w-[860px] text-sm">
        <thead className="bg-muted/50 text-muted-foreground text-left text-xs font-semibold tracking-wide uppercase">
          <tr>
            <th scope="col" className="w-16 px-5 py-2.5">
              #
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t("admin.systemApiKeys.table.key")}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t("admin.systemApiKeys.table.status")}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t("admin.systemApiKeys.table.today")}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t("admin.systemApiKeys.table.lastCheck")}
            </th>
            <th scope="col" className="px-5 py-2.5 text-right">
              {t("admin.systemApiKeys.table.actions")}
            </th>
          </tr>
        </thead>
        {providers.map((provider, groupIndex) => (
          <tbody
            key={provider.provider}
            aria-labelledby={`provider-${provider.provider}`}
            className={cn("divide-y", groupIndex === 0 ? "border-t" : "border-t-ink-100 border-t-8")}
          >
            <tr>
              {/* A cell rather than a header cell: a heading may not sit inside a <th>. */}
              <td colSpan={COLUMNS} className="p-0">
                <ProviderHeading provider={provider} onEdit={() => onEditLimits(provider)} />
              </td>
            </tr>
            {provider.keys.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <EmptyKeys provider={provider} />
                </td>
              </tr>
            ) : (
              provider.keys.map((key, index) => (
                <tr key={key.id} className={key.isActive ? undefined : "bg-muted/30"}>
                  <td className="text-muted-foreground px-5 py-3 align-top tabular-nums">
                    <ProviderRowMark provider={provider.provider} index={index} />
                  </td>
                  <td className="max-w-64 px-3 py-3 align-top">
                    <KeyName apiKey={key} />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <KeyStatus apiKey={key} />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <KeyUsage apiKey={key} dailyLimit={provider.dailyLimitPerKey} />
                  </td>
                  <td className="text-muted-foreground px-3 py-3 align-top text-xs whitespace-nowrap">{lastChecked(key.lastCheckedAt)}</td>
                  <td className="px-5 py-2 align-top">
                    <KeyRowActions provider={provider} apiKey={key} index={index} onDelete={onDelete} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        ))}
      </table>
    </div>
  );
};

/** The provider's name, what its keys are for, its limits at a glance and the button that changes them. */
const ProviderHeading = ({ provider, onEdit }: { provider: AdminSystemApiKeyProvider; onEdit: () => void }) => {
  const { t } = useTranslation("common");
  const use = PROVIDER_USE[provider.provider];
  const Icon = iconOf(provider.provider);
  const inUse = provider.keys.filter((key) => key.isActive && key.readable).length;
  const limits = [
    provider.dailyLimitPerKey === null
      ? t("admin.systemApiKeys.limits.summaryDailyNone")
      : t("admin.systemApiKeys.limits.summaryDaily", { count: provider.dailyLimitPerKey }),
    provider.maxConcurrentPerKey === null
      ? t("admin.systemApiKeys.limits.summaryConcurrentNone")
      : t("admin.systemApiKeys.limits.summaryConcurrent", { count: provider.maxConcurrentPerKey }),
    t(`admin.systemApiKeys.strategy.${provider.strategy}Short`),
  ];

  return (
    <div className="bg-ink-50 flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 max-md:px-4">
      <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
        <div className="bg-card text-ink-700 flex size-9 shrink-0 items-center justify-center rounded-lg border shadow-xs">
          <Icon className="size-[18px]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 id={`provider-${provider.provider}`} className="text-ink-900 truncate text-base font-semibold">
              {provider.name}
            </h2>
            <span className="bg-ink-100 text-ink-700 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums">
              {t("admin.systemApiKeys.inUseBadge", { inUse, total: provider.keys.length })}
            </span>
          </div>
          <p className="text-muted-foreground text-xs md:truncate">{use ? t(use.textKey) : ""}</p>
        </div>
      </div>
      <ul className="flex flex-wrap items-center gap-1.5 max-md:order-last max-md:w-full" aria-label={t("admin.systemApiKeys.limits.formAria", { provider: provider.name })}>
        {limits.map((limit) => (
          <li key={limit} className="bg-card text-ink-700 rounded-md border px-2 py-0.5 text-xs tabular-nums">
            {limit}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="bg-card"
        onClick={onEdit}
        aria-label={t("admin.systemApiKeys.limits.editAria", { provider: provider.name })}
      >
        <Pencil className="size-3.5" aria-hidden="true" />
        {t("admin.systemApiKeys.limits.edit")}
      </Button>
    </div>
  );
};

/** The row number with its provider's icon, so a row still shows which kind of key it is when its heading has scrolled away. */
const ProviderRowMark = ({ provider, index }: { provider: string; index: number }) => {
  const Icon = iconOf(provider);
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="text-ink-400 size-3.5" aria-hidden="true" />
      {index + 1}
    </span>
  );
};

const EmptyKeys = ({ provider }: { provider: AdminSystemApiKeyProvider }) => {
  const { t } = useTranslation("common");
  return (
    <div className="text-ink-600 flex items-center justify-center gap-2 px-5 py-5 text-center text-sm">
      <KeyRound className="text-ink-400 size-4 shrink-0" aria-hidden="true" />
      {t("admin.systemApiKeys.emptyState", { provider: provider.name })}
    </div>
  );
};

const KeyRowActions = ({
  provider,
  apiKey,
  index,
  onDelete,
}: {
  provider: AdminSystemApiKeyProvider;
  apiKey: AdminSystemApiKey;
  index: number;
  onDelete: (key: AdminSystemApiKey) => void;
}) => {
  const update = useUpdateSystemApiKey();
  const check = useCheckSystemApiKey();
  const clear = useClearSystemApiKeyRefusal();
  const reorder = useReorderSystemApiKeys();
  const busy = update.isPending || check.isPending || clear.isPending || reorder.isPending;

  const move = (step: -1 | 1) => {
    const ids = provider.keys.map((key) => key.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    reorder.mutate({ provider: provider.provider, keyIds: ids });
  };

  return (
    <KeyActions
      apiKey={apiKey}
      isFirst={index === 0}
      isLast={index === provider.keys.length - 1}
      busy={busy}
      onToggle={(active) =>
        update.mutate({ id: apiKey.id, input: { label: apiKey.label, isActive: active, updatedAt: apiKey.updatedAt } })
      }
      onCheck={() => check.mutate(apiKey.id)}
      onClearRefusal={() => clear.mutate(apiKey.id)}
      onMove={move}
      onDelete={() => onDelete(apiKey)}
    />
  );
};
