import type { ReactNode } from "react";

import { AppLink } from "@/components/commons/layout/app-link";
import { SITE_CONFIG } from "@/constants/site";
import { TEST_REPORTS_PATH } from "@/constants/test-reports";

export const TestReportsShell = ({ children }: { children: ReactNode }) => (
  <div className="bg-ink-50 text-ink-900 dark:bg-background min-h-dvh">
    <header className="border-border bg-card border-b">
      <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-8">
        <AppLink href={TEST_REPORTS_PATH} className="font-semibold">
          {SITE_CONFIG.name} E2E
        </AppLink>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
  </div>
);
