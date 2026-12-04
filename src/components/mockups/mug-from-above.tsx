import type { WrapPlace } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";

const HANDLES: Record<WrapPlace, { x: number; y: number; width: number; height: number }> = {
  left: { x: 2, y: 23, width: 9, height: 6 },
  center: { x: 21, y: 4, width: 6, height: 9 },
  right: { x: 37, y: 23, width: 9, height: 6 },
};

/** A mug seen from above, its handle on the side the place is named after; the dot is where the buyer looks. */
export const MugFromAbove = ({ place, active }: { place: WrapPlace; active: boolean }) => (
  <svg viewBox="0 0 48 48" className={cn("size-9", active ? "text-emerald-600" : "text-ink-400")} aria-hidden="true">
    <circle cx="24" cy="26" r="13" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect {...HANDLES[place]} rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
    <circle cx="24" cy="39" r="3" fill="currentColor" />
  </svg>
);
