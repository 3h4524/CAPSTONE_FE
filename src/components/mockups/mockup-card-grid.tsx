"use client";

import { type ReactNode, useState } from "react";

import { PhonePager } from "@/components/commons/data-display/phone-pager";
import { useIsPhone } from "@/hooks/use-is-phone";
import { cn } from "@/utils/cn";

// Three rows of two fit a phone's screen; a longer list continues on the next page.
const PHONE_PAGE_SIZE = 6;
// Full rows whether a screen fits two, three or four cards beside each other.
const PAGE_SIZE = 12;

type MockupCardGridProps<T> = {
  items: T[];
  renderItem: (item: T) => ReactNode;
  pagerLabel: string;
  className?: string;
};

/** The photo cards of the mock-ups page, a page at a time. */
export const MockupCardGrid = <T,>({ items, renderItem, pagerLabel, className }: MockupCardGridProps<T>) => {
  const isPhone = useIsPhone();
  const [page, setPage] = useState(1);
  const pageSize = isPhone ? PHONE_PAGE_SIZE : PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  // Deleting the last card of the last page leaves that page empty.
  const currentPage = Math.min(page, pageCount);
  const shownItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="flex flex-col gap-4 max-md:gap-3">
      <div className={cn("grid gap-4 max-md:grid-cols-2 max-md:gap-2 sm:grid-cols-2 lg:grid-cols-3", className)}>
        {shownItems.map(renderItem)}
      </div>
      <div className="md:mx-auto md:w-full md:max-w-sm">
        <PhonePager page={currentPage} pageCount={pageCount} onPageChange={setPage} label={pagerLabel} always />
      </div>
    </div>
  );
};
