"use client";

import { Sparkles, UserMinus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AppLink as Link } from "@/components/commons/layout/app-link";
import { churnInsightsFor, type PlanChurnInsight } from "@/helpers/plan-ai-review";
import type { PlanAiReviewResponse } from "@/types/plan-ai-review";

const CONFIDENCE_STYLE = {
  high: "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900",
  medium: "bg-ink-200 text-ink-700 dark:bg-slate-700 dark:text-slate-200",
  low: "bg-ink-100 text-ink-500 dark:bg-slate-800 dark:text-slate-400",
} as const;

const CONFIDENCE_KEYS: Record<string, string> = {
  high: "admin.revenue.whyCustomersLeave.confidence.high",
  medium: "admin.revenue.whyCustomersLeave.confidence.medium",
  low: "admin.revenue.whyCustomersLeave.confidence.low",
};

interface WhyCustomersLeaveProps {
  /** The plan the MRR movement shows; null for all plans. */
  planName: string | null;
  aiReview?: PlanAiReviewResponse;
}

/**
 * Under the MRR movement: the AI review's reading of why each plan's customers leave. It is an
 * insight over the review's own recent days (the same as Plan Insights), not a breakdown of the
 * days selected above, so it says which days it covers.
 */
export function WhyCustomersLeave({ planName, aiReview }: WhyCustomersLeaveProps) {
  const { t } = useTranslation("common");
  const insights = churnInsightsFor(aiReview, planName);
  if (!insights) return null;
  const focus = planName ? insights.plans[0]?.planKey : undefined;

  return (
    <div className="border-ink-100 bg-ink-50/80 rounded-xl border p-4 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="text-ink-900 flex items-center gap-1.5 text-xs font-bold dark:text-slate-100">
            <UserMinus className="size-3.5 text-rose-500" /> {t("admin.revenue.whyCustomersLeave.title")}
          </h4>
          <p className="text-ink-500 mt-0.5 flex items-center gap-1 text-[11px] dark:text-slate-400">
            <Sparkles className="size-3 text-[#5b7aa6] dark:text-[#a2b4cd]" /> {t("admin.revenue.whyCustomersLeave.aiReviewOf", { period: insights.period })}
            {t("admin.revenue.whyCustomersLeave.linksNotCauses")}
          </p>
        </div>
        <Link
          href={`/admin/subscription-plans?view=insights${focus ? `&plan=${focus}` : ""}`}
          className="text-xs font-semibold text-[#3f5f8a] hover:underline dark:text-[#9db4d2] dark:text-slate-200"
        >
          {t("admin.revenue.whyCustomersLeave.seePlanInsights")}
        </Link>
      </div>

      <div className={`mt-3 grid gap-3 ${insights.plans.length > 1 ? "md:grid-cols-2 xl:grid-cols-3" : ""}`}>
        {insights.plans.map((plan) => (
          <PlanColumn key={plan.planKey} plan={plan} showName={planName === null} reasons={planName === null ? 1 : 2} />
        ))}
      </div>
    </div>
  );
}

function PlanColumn({ plan, showName, reasons }: { plan: PlanChurnInsight; showName: boolean; reasons: number }) {
  const { t } = useTranslation("common");
  return (
    <div className="bg-card flex flex-col gap-1.5 rounded-lg p-3 text-xs leading-relaxed dark:bg-slate-900">
      {showName && <p className="text-ink-900 font-semibold dark:text-slate-100">{plan.planName}</p>}
      {plan.reasons.length === 0 ? (
        <p className="text-ink-500 dark:text-slate-400">{plan.note}</p>
      ) : (
        // All plans: the strongest reason of each; one plan: its two strongest.
        plan.reasons.slice(0, reasons).map((reason) => (
          <div key={reason.pattern} className="flex gap-2">
            <span className={`mt-0.5 h-fit shrink-0 rounded px-1 py-px text-[9px] font-bold uppercase ${CONFIDENCE_STYLE[reason.confidence]}`}>
              {CONFIDENCE_KEYS[reason.confidence] ? t(CONFIDENCE_KEYS[reason.confidence]) : reason.confidence}
            </span>
            <span>
              <span className="text-ink-800 font-medium dark:text-slate-200">{reason.pattern}</span>{" "}
              <span className="text-ink-500 dark:text-slate-400">{reason.evidence}</span>
            </span>
          </div>
        ))
      )}
    </div>
  );
}
