import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { PlanAiAction, PlanAiFeatureKind, PlanAiStatus } from "@/types/plan-ai-review";
import { cn } from "@/utils/cn";
import { formatVnd } from "@/utils/format-currency";

// The same palette as the rest of Plan Insights: teal goes well, amber needs a look, coral goes badly.
export const STATUS_STYLE: Record<PlanAiStatus, { chip: string; selected: string; ring: string; score: string; stroke: string }> = {
  healthy: { chip: "bg-[#2a9d8f]/12 text-[#21796e] dark:text-[#8fe0d6]", selected: "border-[#2a9d8f] bg-[#2a9d8f]/5", ring: "ring-[#2a9d8f]/25", score: "text-[#21796e] dark:text-[#8fe0d6]", stroke: "#2a9d8f" },
  watch: { chip: "bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300", selected: "border-amber-400 bg-amber-50/60 dark:bg-amber-500/10", ring: "ring-amber-300/40 dark:ring-amber-500/40", score: "text-amber-700 dark:text-amber-300", stroke: "#f59e0b" },
  at_risk: { chip: "bg-[#e76e50]/12 text-[#c4553a] dark:text-[#dea091]", selected: "border-[#e76e50] bg-[#e76e50]/5", ring: "ring-[#e76e50]/25", score: "text-[#c4553a] dark:text-[#dea091]", stroke: "#e76e50" },
  not_enough_data: { chip: "bg-ink-100 text-ink-600", selected: "border-ink-400 bg-ink-50", ring: "ring-ink-300/40", score: "text-ink-400", stroke: "var(--ink-300)" },
};

export const STATUS_LABEL_KEY: Record<PlanAiStatus, string> = {
  healthy: "admin.plans.status.healthy",
  watch: "admin.plans.status.watch",
  at_risk: "admin.plans.status.atRisk",
  not_enough_data: "admin.plans.status.notEnoughData",
};

export const OUTLOOK_LABEL_KEY = {
  improving: "admin.plans.outlook.improving",
  stable: "admin.plans.outlook.stable",
  declining: "admin.plans.outlook.declining",
} as const;

export const FEATURE_KIND_LABEL_KEY: Record<PlanAiFeatureKind, string> = {
  needs_improvement: "admin.plans.featureKind.needsImprovement",
  underused: "admin.plans.featureKind.underused",
  keeps_customers: "admin.plans.featureKind.keepsCustomers",
};

export const ACTION_KIND_LABEL_KEY: Record<PlanAiAction["kind"], string> = {
  change: "admin.plans.actionKind.change",
  experiment: "admin.plans.actionKind.experiment",
  investigate: "admin.plans.actionKind.investigate",
};

export const KIND_STYLE: Record<PlanAiFeatureKind, string> = {
  needs_improvement: "bg-[#e76e50]/12 text-[#c4553a] dark:text-[#dea091]",
  underused: "bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
  keeps_customers: "bg-[#2a9d8f]/12 text-[#21796e] dark:text-[#8fe0d6]",
};

// One pill style for every level on the page: how sure a churn reason is, how urgent an action is.
const LEVEL_STYLE = {
  high: "bg-[#e76e50]/12 text-[#c4553a] dark:text-[#dea091]",
  medium: "bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
  low: "bg-ink-100 text-ink-500",
} as const;

const LEVEL_LABEL_KEY = { high: "admin.plans.level.high", medium: "admin.plans.level.medium", low: "admin.plans.level.low" } as const;

export const OUTLOOK_ICON = { improving: ArrowUpRight, stable: ArrowRight, declining: ArrowDownRight } as const;

/** The outlook as a coloured chip: green when it is getting better, red when worse. */
export const OUTLOOK_CHIP = {
  improving: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  stable: "bg-ink-100 text-ink-600",
  declining: "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300",
} as const;

export function FindingList({ title, tone, items, className }: { title: string; tone: string; items: string[]; className?: string }) {
  const { t } = useTranslation("common");
  return (
    <div className={className}>
      <p className="text-ink-900 mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className={cn("size-2 rounded-full", tone)} />
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-ink-400 text-sm">{t("admin.plans.healthParts.noneNoted")}</p>
      ) : (
        <ul className="text-ink-600 space-y-1.5 text-sm">
          {items.map((item) => (
            <li key={item} className="border-ink-200 bg-card rounded-xl border p-3">
              <Figures text={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Pill({ level }: { level: keyof typeof LEVEL_STYLE }) {
  const { t } = useTranslation("common");
  return (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", LEVEL_STYLE[level])}>{t(LEVEL_LABEL_KEY[level])}</span>
  );
}

export function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="bg-ink-100 h-1.5 overflow-hidden rounded-full">
      <div className={cn("h-full rounded-full", color)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

export function Section({
  icon: Icon,
  title,
  className,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <h3 className="text-ink-900 mb-3 flex items-center gap-2 text-sm font-semibold">
        <Icon className="text-ink-400 size-4" />
        {title}
      </h3>
      {children}
    </div>
  );
}

// Figures in the AI's sentences: counts, percentages and amounts.
const FIGURE = /(\d[\d.,]*\d%?|\d%?)/g;

function isAmountCharacter(character: string): boolean {
  return (character >= "0" && character <= "9") || character === "," || character === ".";
}

function isWhitespace(character: string): boolean {
  return character.trim() === "";
}

function normalizeAmount(raw: string): string {
  if (raw.includes(",")) return raw.replaceAll(",", "");

  const dotParts = raw.split(".");
  if (dotParts.length === 1) return raw;

  const decimalPart = dotParts[dotParts.length - 1];
  if (decimalPart.length <= 2) {
    return `${dotParts.slice(0, -1).join("")}.${decimalPart}`;
  }

  return dotParts.join("");
}

/** AI review text stores monetary figures in VND; render those figures in the selected locale. */
function localizeAiCurrency(text: string, language: string): string {
  const marker = /VND\b/gi;
  let result = "";
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = marker.exec(text)) !== null) {
    const markerStart = match.index;
    let numberEnd = markerStart;
    while (numberEnd > 0 && isWhitespace(text[numberEnd - 1])) numberEnd -= 1;

    let numberStart = numberEnd;
    while (numberStart > 0 && isAmountCharacter(text[numberStart - 1])) numberStart -= 1;

    const raw = text.slice(numberStart, numberEnd);
    const amount = Number(normalizeAmount(raw));

    if (raw && Number.isFinite(amount)) {
      result += text.slice(cursor, numberStart) + formatVnd(amount, language);
      cursor = markerStart + match[0].length;
    }
  }

  return result + text.slice(cursor);
}

/** A sentence with its figures in bold, so it can be skimmed for the numbers. */
export function Figures({ text, className = "font-semibold text-ink-900" }: { text: string; className?: string }) {
  const { i18n } = useTranslation("common");
  const localizedText = localizeAiCurrency(text, i18n.language);
  return (
    <>
      {localizedText.split(FIGURE).map((part, index) =>
        index % 2 === 1 ? (
          <strong key={index} className={cn("tabular-nums", className)}>
            {part}
          </strong>
        ) : (
          part
        )
      )}
    </>
  );
}
