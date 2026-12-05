import type { Metadata } from "next";

import { TestReportDetail } from "@/components/test-reports/detail";
import { TEST_REPORTS_ORIGIN, TEST_REPORTS_PATH } from "@/constants/test-reports";
import { getPageMetadata } from "@/data/metadata";

export const metadata: Metadata = getPageMetadata({
  title: "Test Report",
  description: "Every test of one run, with what went wrong when a test did not pass.",
  pathname: TEST_REPORTS_PATH,
  origin: TEST_REPORTS_ORIGIN,
  robots: { index: false, follow: false },
});

export default async function TestReportDetailPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;

  return <TestReportDetail runId={runId} />;
}
