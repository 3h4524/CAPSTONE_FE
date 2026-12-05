import type { Metadata } from "next";

import { TestReportsDashboard } from "@/components/test-reports/dashboard";
import { TEST_REPORTS_ORIGIN, TEST_REPORTS_PATH } from "@/constants/test-reports";
import { getPageMetadata } from "@/data/metadata";

export const metadata: Metadata = getPageMetadata({
  title: "Test Reports",
  description: "Review results from local and CI end-to-end test runs.",
  pathname: TEST_REPORTS_PATH,
  origin: TEST_REPORTS_ORIGIN,
  robots: { index: false, follow: false },
});

export default function TestReportsPage() {
  return <TestReportsDashboard />;
}
