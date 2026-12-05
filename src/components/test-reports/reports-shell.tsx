"use client";

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { AppLink } from "@/components/commons/layout/app-link";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/constants/site";
import { TEST_REPORTS_PATH } from "@/constants/test-reports";
import { useLogout } from "@/hooks/mutations/use-logout";

export const TestReportsShell = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation("common");
  const { mutate: logout, isPending } = useLogout();

  return (
    <div className="bg-ink-50 text-ink-900 dark:bg-background min-h-dvh">
      <header className="border-border bg-card border-b">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
          <AppLink href={TEST_REPORTS_PATH} className="font-semibold">
            {SITE_CONFIG.name} E2E
          </AppLink>
          <Button variant="outline" size="sm" disabled={isPending} onClick={() => logout()}>
            {t("account.logout")}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
};
