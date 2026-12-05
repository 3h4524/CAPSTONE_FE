import { type NextRequest, NextResponse } from "next/server";

import {
  isLocalTestReportsHost,
  isTestReportsPath,
  TEST_REPORTS_HOST,
  TEST_REPORTS_ORIGIN,
  TEST_REPORTS_PATH,
  TEST_REPORTS_SIGN_IN_PATH,
} from "@/constants/test-reports";

const REFRESH_COOKIE = "__Host-apcs_refresh";
const OLD_TEST_REPORTS_PATH = "/admin/test-reports";

const PRIVATE_SECTIONS = [
  "/admin",
  "/api-keys",
  "/batch-jobs",
  "/batches",
  "/change-password",
  "/dashboard",
  "/design-templates",
  "/market-insights",
  "/market-opportunities",
  "/mockups",
  "/profile",
  "/prompt-editor",
  "/settings",
  "/shop",
  "/styles",
  "/subscription",
  "/support",
  "/unauthorized",
  "/usage",
  "/workflows",
];

const isPrivatePath = (pathname: string) =>
  PRIVATE_SECTIONS.some((section) => pathname === section || pathname.startsWith(`${section}/`));

export const proxy = (request: NextRequest) => {
  const { pathname, search } = request.nextUrl;
  const host = request.headers.get("host")?.replace(/:\d+$/, "") ?? request.nextUrl.hostname;
  const isTestReportsHost = host === TEST_REPORTS_HOST;
  const isReport = isTestReportsPath(pathname);
  const hasRefreshCookie = request.cookies.has(REFRESH_COOKIE);

  if (pathname === OLD_TEST_REPORTS_PATH || pathname.startsWith(`${OLD_TEST_REPORTS_PATH}/`)) {
    return new NextResponse(null, { status: 404 });
  }

  if (isTestReportsHost && pathname === "/") {
    return NextResponse.redirect(new URL(`${TEST_REPORTS_PATH}${search}`, TEST_REPORTS_ORIGIN));
  }

  if (isReport) {
    if (!isTestReportsHost && !isLocalTestReportsHost(host)) {
      return new NextResponse(null, { status: 404 });
    }

    if (!hasRefreshCookie && pathname !== TEST_REPORTS_SIGN_IN_PATH) {
      const url = new URL(
        TEST_REPORTS_SIGN_IN_PATH,
        isTestReportsHost ? TEST_REPORTS_ORIGIN : request.nextUrl.origin
      );
      url.searchParams.set("returnUrl", `${pathname}${search}`);
      return NextResponse.redirect(url);
    }
  }

  if (isPrivatePath(pathname) && !hasRefreshCookie) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?returnUrl=${encodeURIComponent(`${pathname}${search}`)}`;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
};

export const config = {
  matcher: ["/((?!_next/|.*\\..*).*)", "/test-reports/:path*", "/admin/test-reports/:path*"],
};
