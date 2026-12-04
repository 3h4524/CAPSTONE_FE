import { HardDrive, ImageIcon, Zap } from "lucide-react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";

import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { UsageQuota } from "@/types/subscription";

const QUOTA_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  image_generation: ImageIcon,
  api_calls: Zap,
  storage: HardDrive,
};

const SELLER_HIDDEN_QUOTAS = new Set(["image_generation", "storage"]);

type UsageQuotaCardsProps = {
  quotas: UsageQuota[];
};

export const UsageQuotaCards = ({ quotas }: UsageQuotaCardsProps) => {
  const { t } = useTranslation("common");
  const visibleQuotas = quotas.filter((quota) => !SELLER_HIDDEN_QUOTAS.has(quota.quotaCode));
  if (visibleQuotas.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {visibleQuotas.map((quota) => {
        const Icon = QUOTA_ICONS[quota.quotaCode] ?? ImageIcon;
        return (
          <Card key={quota.quotaCode} className="max-md:py-3">
            <CardContent className="space-y-3 max-md:px-4">
              <div className="flex items-center gap-3">
                <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <Icon className="size-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    {quota.used.toLocaleString()}
                    {quota.limit > 0 && ` / ${quota.limit.toLocaleString()}`} {quota.unit}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t("subscription.quotaThisPeriod", { label: quota.label })}{quota.limit > 0 ? "" : t("subscription.noMonthlyLimit")}
                  </p>
                </div>
              </div>
              {/* A limit of 0 means none: plans differ by feature, not by monthly quota. */}
              {quota.limit > 0 && (
                <Progress
                  value={quota.percentUsed}
                  indicatorClassName={quota.isWarning ? "bg-destructive" : undefined}
                />
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
