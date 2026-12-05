import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AppLink as Link } from "@/components/commons/layout/app-link";
import {
  AI_FAILURE_CRITICAL,
  AI_FAILURE_WARNING,
  aiSummary,
} from "@/helpers/admin-dashboard";
import { i18n } from "@/i18n/client";
import type { AdminOperationsDto } from "@/types/admin";
import type { FinancialAlertDto } from "@/types/revenue";
import type { IntegrationStatusDto, SystemErrorLogDto } from "@/types/system-statistics";
import { formatVnd } from "@/utils/format-currency";

type AdminAttentionPanelProps = {
  financialAlerts?: FinancialAlertDto[];
  integrationStatus?: IntegrationStatusDto;
  recentErrors?: SystemErrorLogDto[];
  aiUsage?: AdminOperationsDto["aiUsage"];
  pendingTickets: number;
  /** When "now" is, for counting recent errors. */
  now?: Date;
};

export type CheckStatus = "critical" | "warning" | "ok";

export type HealthCheck = {
  key: string;
  label: string;
  status: CheckStatus;
  summary: string;
  /** What is behind the summary, e.g. each revenue alert and the money it puts at risk. */
  details: { key: string; text: string; figure?: string }[];
  href: string;
  action: string;
};

const ORDER: Record<CheckStatus, number> = { critical: 0, warning: 1, ok: 2 };

const STATUS_STYLES: Record<CheckStatus, { dot: string; badgeKey: string }> = {
  critical: { dot: "bg-rose-500", badgeKey: "admin.dashboard.attention.badgeCritical" },
  warning: { dot: "bg-amber-400", badgeKey: "admin.dashboard.attention.badgeWarning" },
  ok: { dot: "bg-emerald-500", badgeKey: "admin.dashboard.attention.badgeOk" },
};

const AI_FEATURE_LABEL_KEYS: Record<string, string> = {
  image_generation: "admin.dashboard.operations.aiFeatures.imageGeneration",
  mockup: "admin.dashboard.operations.aiFeatures.mockup",
  listing: "admin.dashboard.operations.aiFeatures.listing",
  video: "admin.dashboard.operations.aiFeatures.video",
};

const aiFeatureLabel = (feature: string) => {
  const labelKey = AI_FEATURE_LABEL_KEYS[feature];
  if (labelKey) return i18n.t(labelKey);
  const label = feature.replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const DAY_MS = 86_400_000;

/** Every area the platform should be watched on, worst first. */
export const healthChecks = ({
  financialAlerts = [],
  integrationStatus,
  recentErrors = [],
  aiUsage = [],
  pendingTickets,
  now = new Date(),
}: AdminAttentionPanelProps): HealthCheck[] => {
  const t = i18n.t.bind(i18n);
  const risks = financialAlerts
    .filter((alert) => alert.type === "danger" || alert.type === "warning")
    .sort((a, b) => (a.type === b.type ? 0 : a.type === "danger" ? -1 : 1));
  const atRisk = risks.reduce((sum, alert) => sum + (alert.amount ?? 0), 0);
  const revenue: HealthCheck = {
    key: "revenue",
    label: t("admin.dashboard.attention.revenueLabel"),
    status: risks.some((alert) => alert.type === "danger")
      ? "critical"
      : risks.length > 0
        ? "warning"
        : "ok",
    summary:
      risks.length === 0
        ? t("admin.dashboard.attention.noRevenueAtRisk")
        : atRisk > 0
          ? t("admin.dashboard.attention.risksWithAmount", {
              risks: t("admin.dashboard.attention.risksCount", { count: risks.length }),
              amount: formatVnd(atRisk, i18n.language),
            })
          : t("admin.dashboard.attention.risksCount", { count: risks.length }),
    details: risks.map((alert) => ({
      key: alert.id,
      text:
        alert.count != null
          ? t("admin.dashboard.attention.riskDetailCount", {
              title: alert.title,
              total: alert.count.toLocaleString(),
            })
          : alert.title,
      figure:
        alert.amount != null
          ? `${formatVnd(alert.amount, i18n.language)}${alert.amountLabel ? ` ${alert.amountLabel}` : ""}`
          : undefined,
    })),
    href: "/admin/revenue",
    action: t("admin.dashboard.attention.openRevenue"),
  };

  const support: HealthCheck = {
    key: "support",
    label: t("admin.dashboard.attention.supportLabel"),
    status: pendingTickets > 0 ? "warning" : "ok",
    summary:
      pendingTickets > 0
        ? t("admin.dashboard.attention.ticketsAwaiting", { count: pendingTickets })
        : t("admin.dashboard.attention.noTicketWaiting"),
    details: [],
    href: "/admin/support-tickets",
    action: t("admin.dashboard.activity.reply"),
  };

  const ai = aiSummary(aiUsage, 0);
  // One feature failing often is as serious as the whole being unreliable.
  const aiRate = Math.max(ai.failureRate, ai.worst?.failureRate ?? 0);
  const aiCheck: HealthCheck = {
    key: "ai",
    label: t("admin.dashboard.attention.aiLabel"),
    status:
      aiRate >= AI_FAILURE_CRITICAL ? "critical" : aiRate >= AI_FAILURE_WARNING ? "warning" : "ok",
    summary:
      ai.calls === 0
        ? t("admin.dashboard.attention.aiNoCalls")
        : t("admin.dashboard.attention.aiCallsFailed", {
            rate: ai.failureRate.toFixed(1),
            calls: ai.calls.toLocaleString(),
          }),
    details: ai.worst
      ? [
          {
            key: ai.worst.feature,
            text: t("admin.dashboard.attention.aiFailsMost", {
              feature: aiFeatureLabel(ai.worst.feature),
            }),
            figure: t("admin.dashboard.attention.aiWorstFigure", {
              rate: ai.worst.failureRate.toFixed(1),
              count: ai.worst.failed,
            }),
          },
        ]
      : [],
    href: "/admin/analytics",
    action: t("admin.dashboard.attention.investigate"),
  };

  const failedUploads = integrationStatus?.failedIntegrationsCount ?? 0;
  const uploads =
    (integrationStatus?.etsyTotal ?? 0) +
    (integrationStatus?.printifyTotal ?? 0) +
    (integrationStatus?.socialMediaTotal ?? 0);
  const uploadCheck: HealthCheck = {
    key: "uploads",
    label: t("admin.dashboard.attention.uploadsLabel"),
    status: failedUploads === 0 ? "ok" : failedUploads / uploads >= 0.2 ? "critical" : "warning",
    summary:
      uploads === 0
        ? t("admin.dashboard.attention.uploadsNone")
        : failedUploads > 0
          ? t("admin.dashboard.attention.uploadsFailed", {
              count: failedUploads,
              total: uploads.toLocaleString(),
            })
          : t("admin.dashboard.attention.uploadsAll", { total: uploads.toLocaleString() }),
    details: [],
    href: "/admin/analytics",
    action: t("admin.dashboard.attention.review"),
  };

  const lastDay = recentErrors.filter(
    (error) => now.getTime() - new Date(error.timestamp).getTime() < DAY_MS
  );
  const pipeline: HealthCheck = {
    key: "pipeline",
    label: t("admin.dashboard.attention.pipelineLabel"),
    status: lastDay.length > 0 ? "warning" : "ok",
    summary:
      lastDay.length > 0
        ? t("admin.dashboard.attention.errorsLastDay", { count: lastDay.length })
        : t("admin.dashboard.attention.noErrorsLastDay"),
    details: lastDay.slice(0, 2).map((error) => ({
      key: error.id,
      text: `${error.errorType}: ${error.message}`,
      figure: new Date(error.timestamp).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      }),
    })),
    href: "/admin/analytics",
    action: t("admin.dashboard.attention.investigate"),
  };

  return [revenue, support, aiCheck, uploadCheck, pipeline].sort(
    (a, b) => ORDER[a.status] - ORDER[b.status]
  );
};

const AdminAttentionPanel = (props: AdminAttentionPanelProps) => {
  const { t } = useTranslation("common");
  const checks = healthChecks(props);
  const issues = checks.filter((check) => check.status !== "ok").length;

  return (
    <section className="border-ink-200 bg-card flex flex-col rounded-xl border p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-ink-900 text-sm font-semibold">{t("admin.dashboard.attention.title")}</h3>
        <p className="text-ink-400 text-xs">
          {issues > 0
            ? t("admin.dashboard.attention.issuesNeedAttention", { issues, total: checks.length })
            : t("admin.dashboard.attention.allAreasHealthy")}
        </p>
      </div>

      <ul className="divide-ink-100 mt-3 flex-1 divide-y">
        {checks.map((check) => (
          <li key={check.key} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-start gap-3">
              <span
                className={`mt-1.5 size-2 shrink-0 rounded-full ${STATUS_STYLES[check.status].dot}`}
                title={t(STATUS_STYLES[check.status].badgeKey)}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-ink-500 text-xs font-medium">{check.label}</p>
                  {check.status !== "ok" && (
                    <Link
                      href={check.href}
                      className="text-ink-700 hover:text-ink-900 flex shrink-0 items-center gap-0.5 text-xs font-medium"
                    >
                      {check.action} <ArrowRight className="size-3" />
                    </Link>
                  )}
                </div>
                <p
                  className={`mt-0.5 text-sm ${check.status === "ok" ? "text-ink-500" : "text-ink-900 font-medium"}`}
                >
                  <span className="sr-only">{t(STATUS_STYLES[check.status].badgeKey)}: </span>
                  {check.summary}
                </p>
                {check.details.length > 0 && (
                  <ul className="mt-1.5 space-y-1">
                    {check.details.map((detail) => (
                      <li
                        key={detail.key}
                        className="flex items-baseline justify-between gap-3 text-xs"
                      >
                        <span className="text-ink-500 min-w-0 truncate">{detail.text}</span>
                        {detail.figure && (
                          <span className="text-ink-700 shrink-0 tabular-nums">
                            {detail.figure}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

export { AdminAttentionPanel };
