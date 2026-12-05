import type { ReactNode } from "react";

import { TestReportsShell } from "@/components/test-reports/reports-shell";

export default function TestReportsLayout({ children }: { children: ReactNode }) {
  return <TestReportsShell>{children}</TestReportsShell>;
}
