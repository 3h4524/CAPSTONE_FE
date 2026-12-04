import type { Metadata } from "next";

import { TestReportsDashboard } from "@/components/admin/test-reports/dashboard";
import { getPageMetadata } from "@/data/metadata";

export const metadata: Metadata = getPageMetadata({
  title: "Test Reports",
  description: "Review results from local and CI end-to-end test runs.",
  pathname: "/admin/test-reports",
  robots: { index: false, follow: false },
});

export default function TestReportsPage() {
  return <TestReportsDashboard />;
}
