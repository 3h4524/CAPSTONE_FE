import type { ReactNode } from "react";

import { AuthGuard } from "@/components/auth/auth-guard";
import { TestReportsShell } from "@/components/test-reports/reports-shell";
import { TEST_REPORTS_SIGN_IN_PATH } from "@/constants/test-reports";

export default function TestReportRunsLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard
      requireAdmin
      signInPath={TEST_REPORTS_SIGN_IN_PATH}
      unauthorizedPath={TEST_REPORTS_SIGN_IN_PATH}
    >
      <TestReportsShell>{children}</TestReportsShell>
    </AuthGuard>
  );
}
