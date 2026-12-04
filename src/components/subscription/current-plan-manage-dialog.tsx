"use client";

import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CurrentSubscription } from "@/types/subscription";
import { formatVnd } from "@/utils/format-currency";
import { formatDate } from "@/utils/format-date";

type CurrentPlanManageDialogProps = {
  subscription: CurrentSubscription | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRenew: () => void;
  onCancelScheduledDowngrade: () => void;
  isCancellingScheduledDowngrade: boolean;
};

export const CurrentPlanManageDialog = ({
  subscription,
  open,
  onOpenChange,
  onRenew,
  onCancelScheduledDowngrade,
  isCancellingScheduledDowngrade,
}: CurrentPlanManageDialogProps) => {
  const { t, i18n } = useTranslation("common");
  if (!subscription) return null;

  const isTrial = subscription.isTrial && subscription.trialEndsAt !== null;
  const isPastDue = subscription.status === "past_due";
  const canRenew = subscription.canRenew;
  const hasScheduledDowngrade = Boolean(subscription.scheduledPlanName && subscription.scheduledPlanEffectiveDate);
  const billingCycle = subscription.billingCycle === "annual" ? "year" : "month";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            {t("subscription.currentPlan")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{subscription.planName}</DialogTitle>
            <Badge variant={isPastDue ? "destructive" : isTrial ? "secondary" : "default"}>
              {isPastDue
                ? t("subscription.paymentDue")
                : isTrial
                  ? t("subscription.freeTrialBadge")
                  : t(`subscription.statuses.${subscription.status}`, { defaultValue: subscription.status })}
            </Badge>
          </div>
          <DialogDescription>
            {isTrial && subscription.trialEndsAt
              ? t("subscription.trialDescription", {
                  planName: subscription.planName,
                  date: formatDate(subscription.trialEndsAt, i18n.language),
                })
              : subscription.shortDescription}
          </DialogDescription>
        </DialogHeader>

        <div className="bg-muted/60 space-y-3 rounded-xl p-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">{t("subscription.renewPlanLabel")}</span>
            <span className="text-right font-semibold">
              {subscription.renewalPlanName ?? subscription.planName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">{t("subscription.renewAmountLabel")}</span>
            <span className="text-right font-semibold">
              {isTrial
                ? t("subscription.freeTrialPrice")
                : `${formatVnd(subscription.renewalPriceVnd ?? subscription.priceVnd, i18n.language)} / ${t(`subscription.${billingCycle}`)}`}
            </span>
          </div>
          <div className="border-border text-muted-foreground border-t pt-3">
            {isTrial && subscription.trialEndsAt
              ? t("subscription.endsOn", { date: formatDate(subscription.trialEndsAt, i18n.language) })
              : isPastDue
                ? t("subscription.wasDueOn", { date: formatDate(subscription.renewalDate, i18n.language) })
                : t("subscription.paidUntil", { date: formatDate(subscription.renewalDate, i18n.language) })}
          </div>
          {isPastDue && subscription.lastGraceDay && (
            <p className="text-destructive text-xs">
              {t("subscription.renewalPastDueBefore", { date: formatDate(subscription.renewalDate, i18n.language) })}
              <strong>{formatDate(subscription.lastGraceDay, i18n.language)}</strong>
              {t("subscription.renewalPastDueAfter", { planName: subscription.planName })}
            </p>
          )}
          {!subscription.planIsOnSale && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              {t("subscription.planNoLongerOnSale")}
            </p>
          )}
          {hasScheduledDowngrade && (
            <p className="border-border border-t pt-3">
              {t("subscription.scheduledMovingBefore")}
              <strong>{subscription.scheduledPlanName}</strong>
              {t("subscription.scheduledMovingAfter", {
                date: formatDate(subscription.scheduledPlanEffectiveDate!, i18n.language),
              })}
            </p>
          )}
        </div>

        <DialogFooter className="flex-col-reverse sm:flex-row">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("subscription.close")}
          </Button>
          {hasScheduledDowngrade && subscription.canCancelScheduledDowngrade && (
            <Button
              variant="outline"
              onClick={onCancelScheduledDowngrade}
              disabled={isCancellingScheduledDowngrade}
            >
              {t("subscription.cancelDowngradeLabel")}
            </Button>
          )}
          {canRenew && (
            <Button onClick={onRenew}>
              {t("subscription.renewNow")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
