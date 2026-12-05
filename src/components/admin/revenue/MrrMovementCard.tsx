"use client";

import React, { useMemo, useState } from "react";
import { BarChart3,ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import { bridgeRows, bridgeSummary, MRR_MOVEMENT_COLORS as COLORS, signedVnd } from "@/helpers/revenue-mrr-movement";
import { useIsPhone } from "@/hooks/use-is-phone";
import type { PlanAiReviewResponse } from "@/types/plan-ai-review";
import type { MrrMovementDto } from "@/types/revenue";
import { formatCompactVndAmount, formatVnd } from "@/utils/format-currency";

import { WhyCustomersLeave } from "./WhyCustomersLeave";

interface MrrMovementCardProps {
  data?: MrrMovementDto;
  isLoading: boolean;
  /** The selected period (YYYY-MM-DD), for the labels. */
  startDate: string;
  endDate: string;
  /** The latest AI review, for why the selected plan's customers leave; the detail is in Plan Insights. */
  aiReview?: PlanAiReviewResponse;
}

const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"] as const;

const CAUSE_KEYS = ["new", "expansion", "contraction", "churn"] as const;

const BRIDGE_ROW_LABEL_KEYS: Record<string, string> = {
  New: "admin.revenue.mrrMovement.causes.new",
  "Moved in": "admin.revenue.mrrMovement.causes.movedIn",
  Expansion: "admin.revenue.mrrMovement.causes.expansion",
  Contraction: "admin.revenue.mrrMovement.causes.contraction",
  "Moved out": "admin.revenue.mrrMovement.causes.movedOut",
  Churn: "admin.revenue.mrrMovement.causes.churn",
};

export function MrrMovementCard({ data, isLoading, startDate, endDate, aiReview }: MrrMovementCardProps) {
  const { t, i18n } = useTranslation("common");
  const isPhone = useIsPhone();
  const shortDate = (iso: string) => {
    const [, month, day] = iso.split("-").map(Number);
    return t("admin.revenue.common.dayMonth", { month: t(`admin.revenue.common.months.${MONTH_KEYS[month - 1]}`), day });
  };
  // A phone shows the chart first and keeps the per-plan breakdown folded.
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
  const showsBreakdown = !isPhone || isBreakdownOpen;
  const [selected, setSelected] = useState<string | null>(null);

  const months = useMemo(
    () =>
      (data?.months ?? []).map((month) => ({
        label: t(`admin.revenue.common.months.${MONTH_KEYS[Number(month.monthStart.slice(5, 7)) - 1]}`),
        new: month.new,
        expansion: month.expansion,
        contraction: -month.contraction,
        churn: -month.churn,
        net: month.net,
      })),
    [data?.months, t]
  );

  if (isLoading || !data) {
    return (
      <Card className="border-ink-200/80 bg-card h-[380px] animate-pulse rounded-2xl border p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="bg-ink-200 h-6 w-40 rounded dark:bg-slate-800" />
        <div className="bg-ink-100 mt-4 h-[280px] rounded-xl dark:bg-slate-800/60" />
      </Card>
    );
  }

  const bridges = data.period;
  const bridge = bridges.find((b) => b.planName === selected) ?? bridges[0];
  const rows = bridge ? bridgeRows(bridge) : [];
  const largest = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  const net = bridge ? bridge.end - bridge.start : 0;
  const lastMonth = data.months[data.months.length - 1];
  const chartEnd = lastMonth ? shortDate(endDate) : "";

  return (
    <Card className="border-ink-200/80 bg-card flex flex-col gap-4 rounded-2xl border p-5 shadow-xs transition-shadow hover:shadow-md max-md:p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-400">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-ink-900 text-sm font-bold dark:text-slate-100">{t("admin.revenue.mrrMovement.title")}</h3>
            <p className="text-ink-400 text-[11px] font-medium dark:text-slate-500">
              {t("admin.revenue.mrrMovement.subtitle")}
            </p>
          </div>
        </div>
        <div className="text-ink-600 flex flex-wrap items-center gap-3 text-[11px] font-medium dark:text-slate-300">
          {CAUSE_KEYS.map((key) => (
            <span key={key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: COLORS[key] }} />
              {t(`admin.revenue.mrrMovement.causes.${key}`)}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Six months of movement */}
        <div className="flex min-w-0 flex-3 flex-col gap-2">
          <span className="text-ink-500 text-[11px] font-semibold dark:text-slate-400">
            {t("admin.revenue.mrrMovement.sixMonthsEnding", { date: chartEnd })}
          </span>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} stackOffset="sign" margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ink-100)" className="dark:stroke-slate-800/80" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--ink-500)" }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  tick={{ fontSize: 10, fill: "var(--ink-400)" }}
                  tickFormatter={(value: number) => formatCompactVndAmount(value, i18n.language)}
                />
                <ReferenceLine y={0} stroke="var(--ink-400)" />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const point = payload[0].payload as (typeof months)[number];
                    return (
                      <div className="border-ink-200/90 bg-card rounded-xl border px-3 py-2 text-xs shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-ink-900 mb-1 font-bold dark:text-slate-100">{label}</p>
                        {CAUSE_KEYS.map((key) => (
                          <p key={key} className="text-ink-600 flex justify-between gap-4 dark:text-slate-300">
                            <span>{t(`admin.revenue.mrrMovement.causes.${key}`)}</span>
                            <span className="tabular-nums">{signedVnd(point[key], i18n.language)}</span>
                          </p>
                        ))}
                        <p className="border-ink-100 mt-1 flex justify-between gap-4 border-t pt-1 font-bold dark:border-slate-800">
                          <span>{t("admin.revenue.mrrMovement.net")}</span>
                          <span className={`tabular-nums ${point.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                            {signedVnd(point.net, i18n.language)}
                          </span>
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="new" stackId="mrr" fill={COLORS.new} maxBarSize={44} />
                <Bar dataKey="expansion" stackId="mrr" fill={COLORS.expansion} maxBarSize={44} radius={[4, 4, 0, 0]} />
                <Bar dataKey="contraction" stackId="mrr" fill={COLORS.contraction} maxBarSize={44} />
                <Bar dataKey="churn" stackId="mrr" fill={COLORS.churn} maxBarSize={44} radius={[0, 0, 4, 4]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-6 gap-2 pl-[72px] text-center text-[11px] font-semibold tabular-nums">
            {months.map((month) => (
              <span key={month.label} className={month.net >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
                {month.net >= 0 ? "+" : ""}
                {formatCompactVndAmount(month.net, i18n.language)}
              </span>
            ))}
          </div>
          <p className="text-ink-400 text-[11px] dark:text-slate-500">
            {t("admin.revenue.mrrMovement.netChangeCaption")}
          </p>
        </div>

        {/* The selected period, per plan */}
        {bridge && showsBreakdown && (
          <div className="border-ink-100 bg-ink-50/80 flex min-w-0 flex-2 flex-col gap-3 rounded-xl border p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-ink-900 text-xs font-bold dark:text-slate-100">
                {t("admin.revenue.mrrMovement.byPlan", { start: shortDate(startDate), end: shortDate(endDate) })}
              </span>
              <div role="tablist" aria-label={t("admin.revenue.mrrMovement.planTablistAria")} className="bg-ink-200/70 flex flex-wrap gap-1 rounded-lg p-0.5 dark:bg-slate-800">
                {bridges.map((b) => {
                  const isSelected = b.planName === bridge.planName;
                  return (
                    <button
                      key={b.planName ?? "all"}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelected(b.planName)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        isSelected
                          ? "bg-card text-ink-900 shadow-xs dark:bg-slate-700 dark:text-slate-100"
                          : "text-ink-500 hover:text-ink-800 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      {b.planName ?? t("admin.revenue.mrrMovement.allPlans")}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 text-xs tabular-nums">
              <BridgeLine label={t("admin.revenue.mrrMovement.mrrOn", { date: shortDate(previousDay(startDate)) })} value={formatVnd(bridge.start, i18n.language)} strong />
              {rows.map((row) => (
                <div key={row.label} className="grid grid-cols-[104px_minmax(0,1fr)_128px] items-center gap-2 max-md:grid-cols-[84px_minmax(0,1fr)_auto]">
                  <span className="text-ink-600 dark:text-slate-300">{BRIDGE_ROW_LABEL_KEYS[row.label] ? t(BRIDGE_ROW_LABEL_KEYS[row.label]) : row.label}</span>
                  <span className="bg-ink-200/70 h-3 overflow-hidden rounded dark:bg-slate-700/60">
                    <span
                      className="block h-3"
                      style={{ width: `${(Math.abs(row.value) / largest) * 100}%`, backgroundColor: row.color }}
                    />
                  </span>
                  <span className={`text-right font-medium ${row.value >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                    {signedVnd(row.value, i18n.language)}
                  </span>
                </div>
              ))}
              <BridgeLine label={t("admin.revenue.mrrMovement.mrrOn", { date: shortDate(endDate) })} value={formatVnd(bridge.end, i18n.language)} strong />
              <BridgeLine
                label={t("admin.revenue.mrrMovement.netChange")}
                value={`${signedVnd(net, i18n.language)}${bridge.start > 0 ? ` (${net >= 0 ? "+" : "−"}${Math.abs((net / bridge.start) * 100).toFixed(1)}%)` : ""}`}
                strong
                tone={net > 0 ? "good" : net < 0 ? "bad" : undefined}
              />
            </div>

            <p
              className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                net < 0
                  ? "bg-rose-50 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
                  : "bg-card text-ink-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {bridgeSummary(bridge, i18n.language)}
            </p>

          </div>
        )}
      </div>

      {/* Full width under both, so the chart and the bridge keep the same height. */}
      {bridge && showsBreakdown && <WhyCustomersLeave planName={bridge.planName} aiReview={aiReview} />}
      {bridge && isPhone && (
        <button
          type="button"
          aria-expanded={isBreakdownOpen}
          className="text-ink-600 flex min-h-11 items-center justify-center gap-1 text-xs font-semibold dark:text-slate-300"
          onClick={() => setIsBreakdownOpen((open) => !open)}
        >
          {isBreakdownOpen ? t("admin.revenue.mrrMovement.hideBreakdown") : t("admin.revenue.mrrMovement.showBreakdown")}
          <ChevronDown className={`size-3.5 transition-transform ${isBreakdownOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      )}
    </Card>
  );
}

function BridgeLine({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "good" | "bad" }) {
  const toneClass =
    tone === "good" ? "text-emerald-600 dark:text-emerald-400" : tone === "bad" ? "text-rose-600 dark:text-rose-400" : "text-ink-900 dark:text-slate-100";
  return (
    <div className="border-ink-200/70 flex items-center justify-between gap-2 border-t pt-1.5 first:border-0 first:pt-0 dark:border-slate-700/60">
      <span className={`text-ink-600 dark:text-slate-300 ${strong ? "font-semibold" : ""}`}>{label}</span>
      <span className={`${strong ? "font-bold" : ""} ${toneClass}`}>{value}</span>
    </div>
  );
}

/** The day before a YYYY-MM-DD date: the start of a period is MRR at the end of that day. */
function previousDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
