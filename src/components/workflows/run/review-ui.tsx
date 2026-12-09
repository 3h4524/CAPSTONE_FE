"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { ArrowRight, CheckCheck, Loader2 } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";

export const REVIEW_CARD_CLASSNAME = "bg-card flex h-full min-w-0 flex-col overflow-hidden rounded-lg border transition-colors";
export const REVIEW_PRODUCT_CLASSNAME = "bg-card min-w-0 rounded-xl border";
export const REVIEW_CARD_FOOTER_CLASSNAME = "mt-auto flex flex-col items-start gap-2 p-2";

export const ReviewFilters = <T extends string,>({ options, value, onChange, label }: {
  options: { value: T; label: string; count: number }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) => (
  <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
    {options.map((option) => (
      <button key={option.value} type="button" aria-pressed={value === option.value}
        onClick={() => onChange(option.value)}
        className={cn(
          "h-7 rounded-full px-2.5 text-xs font-medium transition-colors motion-reduce:transition-none",
          "focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none",
          value === option.value ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}>
        {option.label}<span className="ml-1 tabular-nums opacity-70">{option.count}</span>
      </button>
    ))}
  </div>
);

export type ReviewCounts = { approved: number; rejected: number; pending: number };

const ReviewDockContext = createContext<HTMLDivElement | null>(null);

/** Keep the actions outside the panel's scroll viewport, regardless of which review owns them. */
export const ReviewActionDock = ({ children }: { children: ReactNode }) => {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <ReviewDockContext.Provider value={host}>
      <div ref={setHost} className="relative z-20 shrink-0 empty:hidden" data-review-dock />
      {children}
    </ReviewDockContext.Provider>
  );
};

/** Shared by all three review steps. Its opaque surface keeps controls legible over scrolling cards. */
export const ReviewActionBar = ({
  counts,
  onApproveRemaining,
  approving = false,
  approveDisabled = false,
  onContinue,
  continueDisabled = false,
  continuing = false,
  status,
  hint,
  children,
}: {
  counts: ReviewCounts;
  onApproveRemaining: () => void;
  approving?: boolean;
  approveDisabled?: boolean;
  onContinue?: () => void;
  continueDisabled?: boolean;
  continuing?: boolean;
  status?: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) => {
  const { t } = useTranslation("common");
  const dock = useContext(ReviewDockContext);
  const total = counts.approved + counts.rejected + counts.pending;
  const bar = (
    <div className="bg-card sticky top-0 z-20 space-y-2 border-b px-3 py-2.5 shadow-xs" data-review-actions>
      {status && <div className="border-b pb-2">{status}</div>}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums" role="status" aria-live="polite">
          {([
            ["approved", "bg-emerald-500", "workflowEditor.approvalReview.approvedCount"],
            ["rejected", "bg-rose-500", "workflowEditor.approvalReview.rejectedCount"],
            ["pending", "bg-ink-400", "workflowEditor.runGroup.toReviewCount"],
          ] as const).map(([key, color, label]) => (
            <span key={key} className="text-muted-foreground flex items-center gap-1.5">
              <span className={cn("size-1.5 rounded-full", color)} aria-hidden="true" />
              {t(label, { count: counts[key] })}
            </span>
          ))}
        </div>
        <div className="bg-muted flex h-0.5 gap-px overflow-hidden rounded-full" aria-hidden="true">
          <span className="bg-emerald-500" style={{ width: `${total ? counts.approved / total * 100 : 0}%` }} />
          <span className="bg-rose-500" style={{ width: `${total ? counts.rejected / total * 100 : 0}%` }} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant={counts.pending > 0 ? "default" : "outline"} size="sm" className="min-h-9 flex-1 gap-1.5 px-3 shadow-sm hover:translate-y-0"
          disabled={counts.pending === 0 || approveDisabled || approving || continuing} onClick={onApproveRemaining}>
          {approving ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CheckCheck className="size-3.5" aria-hidden="true" />}
          {t("workflowEditor.approvalReview.approveRemaining", { count: counts.pending })}
        </Button>
        {onContinue && (
          <Button type="button" variant={counts.pending > 0 ? "outline" : "default"} size="sm" className="min-h-9 gap-1.5 px-3 hover:translate-y-0" disabled={continueDisabled || continuing || approving} onClick={onContinue}>
            {continuing ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ArrowRight className="size-3.5" aria-hidden="true" />}
            {t("workflowEditor.runGroup.continue")}
          </Button>
        )}
        {children}
      </div>
      {hint && <p className="text-muted-foreground text-[11px] leading-snug">{hint}</p>}
    </div>
  );
  return dock ? createPortal(bar, dock) : bar;
};
