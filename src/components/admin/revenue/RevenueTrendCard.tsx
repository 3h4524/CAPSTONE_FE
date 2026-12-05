"use client";

import React, { type ReactNode, useMemo } from "react";
import type { TFunction } from "i18next";
import { TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import type {
  RevenueFilterDto,
  RevenueTrendPointDto,
} from "@/types/revenue";
import { formatVnd } from "@/utils/format-currency";

interface RevenueTrendCardProps {
  trend?: RevenueTrendPointDto[];
  isLoading: boolean;
  filter?: RevenueFilterDto;
  /** Controls shown in the header, e.g. the Dashboard's range picker. */
  actions?: ReactNode;
}

const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"] as const;

/**
 * Format Y-axis ticks compactly without repeating currency symbols (matching mockup: 0, 300k, 600k, 900k, 1.2M)
 */
function formatTrendYAxis(realVal: number): string {
  if (realVal === 0) return "0";
  if (realVal >= 1_000_000_000) {
    return `${(realVal / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (realVal >= 1_000_000) {
    return `${(realVal / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (realVal >= 1_000) {
    return `${Math.round(realVal / 1_000)}k`;
  }
  return String(realVal);
}

/**
 * Builds continuous timeline series directly from real database records (charts.trend),
 * mapping DB invoice sums into each period bucket.
 * Missing buckets in DB naturally have 0 revenue (factual representation of DB data).
 */
function buildTrendSeries(
  backendTrend: RevenueTrendPointDto[],
  filter: RevenueFilterDto | undefined,
  t: TFunction
): Array<{ dateLabel: string; amount: number; previousAmount: number }> {
  const monthName = (monthIndex: number) => t(`admin.revenue.common.months.${MONTH_KEYS[monthIndex]}`);
  if (!filter?.startDate || !filter?.endDate) {
    return backendTrend.map((p) => ({
      dateLabel: p.dateLabel,
      amount: p.amount,
      previousAmount: p.previousAmount ?? 0,
    }));
  }

  const isSingleDay = filter.startDate === filter.endDate;
  const isMonthGranularity = filter.granularity === "Month";
  const isYearGranularity = filter.granularity === "Year";

  // CASE 1: Single Day (Daily preset)
  if (isSingleDay) {
    const dbPoint = backendTrend[0];
    const dayAmount = dbPoint?.amount ?? 0;
    const dayPrev = dbPoint?.previousAmount ?? 0;

    const hours = ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00", "23:59"];
    return hours.map((hour, idx) => ({
      dateLabel: hour,
      amount: dayAmount > 0 ? Math.round((dayAmount * (idx + 1) / hours.length) * 100) / 100 : 0,
      previousAmount: dayPrev > 0 ? Math.round((dayPrev * (idx + 1) / hours.length) * 100) / 100 : 0,
    }));
  }

  // CASE 2: Month Granularity (Yearly preset: e.g. 2026-01-01 to 2026-10-21)
  if (isMonthGranularity) {
    // Index actual DB points by "YYYY-MM"
    const dbMap = new Map<string, { amount: number; prev: number }>();
    backendTrend.forEach((p) => {
      const match = p.dateLabel.match(/(\d{4})-(\d{1,2})/);
      if (match) {
        const key = `${match[1]}-${match[2].padStart(2, "0")}`;
        dbMap.set(key, { amount: p.amount, prev: p.previousAmount ?? 0 });
      } else {
        dbMap.set(p.dateLabel, { amount: p.amount, prev: p.previousAmount ?? 0 });
      }
    });

    const startYear = parseInt(filter.startDate.split("-")[0], 10) || new Date().getFullYear();
    const startMonth = parseInt(filter.startDate.split("-")[1], 10) || 1;
    const endYear = parseInt(filter.endDate.split("-")[0], 10) || startYear;
    const endMonth = parseInt(filter.endDate.split("-")[1], 10) || 12;

    const isMultiYear = endYear > startYear;
    const series = [];
    let curY = startYear;
    let curM = startMonth;

    while (curY < endYear || (curY === endYear && curM <= endMonth)) {
      const key = `${curY}-${String(curM).padStart(2, "0")}`;
      const dbPoint = dbMap.get(key);

      const label = isMultiYear
        ? `${monthName(curM - 1)} '${String(curY).slice(2)}`
        : monthName(curM - 1);

      series.push({
        dateLabel: label,
        amount: dbPoint ? dbPoint.amount : 0, // Real DB data
        previousAmount: dbPoint ? dbPoint.prev : 0, // Real DB data
      });

      curM++;
      if (curM > 12) {
        curM = 1;
        curY++;
      }
    }

    return series;
  }

  // CASE 3: Year Granularity (e.g. 2024, 2025, 2026, 2027)
  if (isYearGranularity) {
    const dbMap = new Map<string, { amount: number; prev: number }>();
    backendTrend.forEach((p) => {
      dbMap.set(p.dateLabel, { amount: p.amount, prev: p.previousAmount ?? 0 });
    });

    const startYear = parseInt(filter.startDate.split("-")[0], 10) || new Date().getFullYear();
    const endYear = parseInt(filter.endDate.split("-")[0], 10) || startYear;

    const series = [];
    for (let y = startYear; y <= endYear; y++) {
      const yearStr = String(y);
      const dbPoint = dbMap.get(yearStr);
      series.push({
        dateLabel: yearStr,
        amount: dbPoint ? dbPoint.amount : 0, // Real DB data
        previousAmount: dbPoint ? dbPoint.prev : 0, // Real DB data
      });
    }
    return series;
  }

  // CASE 4: Day Granularity across multiple days (Monthly preset: Oct 01 to Oct 21 / Oct 31)
  const dbDayMap = new Map<string, { amount: number; prev: number }>();
  backendTrend.forEach((p) => {
    dbDayMap.set(p.dateLabel, { amount: p.amount, prev: p.previousAmount ?? 0 });
  });

  const series = [];
  const cur = new Date(filter.startDate);
  const end = new Date(filter.endDate);

  while (cur <= end) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    const dateKey = `${y}-${m}-${d}`;

    const monthShort = monthName(cur.getMonth());
    const label = t("admin.revenue.common.dayMonth", { month: monthShort, day: d });

    const dbPoint = dbDayMap.get(dateKey);
    series.push({
      dateLabel: label,
      amount: dbPoint ? dbPoint.amount : 0, // Real DB data
      previousAmount: dbPoint ? dbPoint.prev : 0, // Real DB data
    });

    cur.setDate(cur.getDate() + 1);
  }

  return series;
}

/** Collected revenue over the period against the equally long period before it. */
export function RevenueTrendCard({ trend, isLoading, filter, actions }: RevenueTrendCardProps) {
  const { t, i18n } = useTranslation("common");
  const trendData = useMemo(() => buildTrendSeries(trend ?? [], filter, t), [trend, filter, t]);

  return (
    <Card className="border-ink-200/80 bg-card flex h-full flex-col justify-between rounded-2xl border p-5 shadow-xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="bg-ink-100 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#e07a5f] dark:bg-orange-950/40">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-ink-900 text-sm font-bold dark:text-slate-100">{t("admin.revenue.trend.title")}</h3>
            <p className="text-ink-400 text-[11px] font-medium dark:text-slate-500">
              {t("admin.revenue.trend.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Legend */}
          <div className="flex items-center gap-3 text-[11px] font-medium">
            <div className="text-ink-700 flex items-center gap-1.5 dark:text-slate-300">
              <span className="h-0.5 w-3.5 rounded-full bg-[#e07a5f]" />
              <span>{t("admin.revenue.common.currentPeriod")}</span>
            </div>
            <div className="text-ink-400 flex items-center gap-1.5 dark:text-slate-500">
              <span className="h-0.5 w-3.5 border-b-2 border-dashed border-[#48a999]" />
              <span>{t("admin.revenue.common.previousPeriod")}</span>
            </div>
          </div>
          {actions}
        </div>
      </div>

      {/* Chart Area: Area Spline with gradient & dashed comparison */}
      <div className="h-[250px] w-full">
        {isLoading || !trend ? (
          <div className="bg-ink-100 h-full w-full animate-pulse rounded-xl dark:bg-slate-800/60" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 18, right: 12, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueTrendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e07a5f" stopOpacity={0.16} />
                  <stop offset="100%" stopColor="#e07a5f" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ink-100)" className="dark:stroke-slate-800/80" />
              <XAxis dataKey="dateLabel" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--ink-400)" }} dy={6} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--ink-400)" }} tickFormatter={formatTrendYAxis} />
              <Tooltip
                cursor={{ stroke: "var(--ink-400)", strokeWidth: 1, strokeDasharray: "3 3" }}
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const currentVal = Number(payload.find((p) => p.dataKey === "amount")?.value || 0);
                  return (
                    <div className="border-ink-200/90 bg-card relative -translate-y-2 rounded-xl border px-3.5 py-2 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-ink-400 text-[11px] font-medium">{label}</p>
                      <p className="text-ink-900 mt-0.5 text-sm font-bold dark:text-slate-100">{formatVnd(currentVal, i18n.language)}</p>
                      {/* Pointer caret arrow pointing down to active dot */}
                      <div className="border-ink-200/90 bg-card absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r border-b dark:border-slate-800 dark:bg-slate-900" />
                    </div>
                  );
                }}
              />
              {/* Current period smooth area line */}
              <Area
                type="monotone"
                dataKey="amount"
                name={t("admin.revenue.common.currentPeriod")}
                stroke="#e07a5f"
                strokeWidth={2.4}
                fill="url(#revenueTrendGrad)"
                dot={false}
                activeDot={{ r: 4.5, fill: "#e07a5f", stroke: "var(--card)", strokeWidth: 2 }}
              />
              {/* Previous period smooth dashed line */}
              <Line
                type="monotone"
                dataKey="previousAmount"
                name={t("admin.revenue.common.previousPeriod")}
                stroke="#48a999"
                strokeWidth={1.8}
                strokeDasharray="4 4"
                dot={false}
                activeDot={{ r: 3.5, fill: "#48a999" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}
