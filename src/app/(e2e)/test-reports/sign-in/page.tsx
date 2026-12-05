import type { Metadata } from "next";

import { TestReportsSignIn } from "@/components/test-reports/sign-in";
import { TEST_REPORTS_ORIGIN, TEST_REPORTS_SIGN_IN_PATH } from "@/constants/test-reports";
import { getPageMetadata } from "@/data/metadata";
import { getTestReportsReturnUrl } from "@/helpers/auth-return-url";

export const metadata: Metadata = getPageMetadata({
  title: "Sign in to Test Reports",
  pathname: TEST_REPORTS_SIGN_IN_PATH,
  origin: TEST_REPORTS_ORIGIN,
  robots: { index: false, follow: false },
});

export default async function TestReportsSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ returnUrl?: string | string[] }>;
}) {
  const { returnUrl } = await searchParams;
  const destination = getTestReportsReturnUrl(typeof returnUrl === "string" ? returnUrl : undefined);
  return <TestReportsSignIn returnUrl={destination} />;
}
