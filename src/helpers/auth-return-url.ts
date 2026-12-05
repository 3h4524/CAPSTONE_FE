import {
  isTestReportsPath,
  TEST_REPORTS_ORIGIN,
  TEST_REPORTS_PATH,
  TEST_REPORTS_SIGN_IN_PATH,
} from "@/constants/test-reports";
import type { AuthenticatedUser } from "@/types/auth";

const ADMIN_ROLE = "admin";

export const isSafeInternalPath = (value?: string | null): value is string =>
  Boolean(value) &&
  (value as string).startsWith("/") &&
  !(value as string).startsWith("//") &&
  !(value as string).includes("\\");

export const getReturnUrlParam = (): string | null => {
  if (typeof window === "undefined") {
    return null;
  }

  const value = new URLSearchParams(window.location.search).get("returnUrl");
  return window.location.pathname === TEST_REPORTS_SIGN_IN_PATH
    ? getTestReportsReturnUrl(value)
    : value;
};

export const getTestReportsReturnUrl = (value?: string | null) => {
  if (!isSafeInternalPath(value)) return TEST_REPORTS_PATH;

  const { pathname, search, hash } = new URL(value, TEST_REPORTS_ORIGIN);
  return isTestReportsPath(pathname) && pathname.replace(/\/$/, "") !== TEST_REPORTS_SIGN_IN_PATH
    ? `${pathname}${search}${hash}`
    : TEST_REPORTS_PATH;
};

export const getSafeReturnUrl = (): string => {
  const value = getReturnUrlParam();
  return isSafeInternalPath(value) ? value : "/dashboard";
};

export const resolveSignedInLanding = (
  user: AuthenticatedUser,
  returnUrl?: string | null
): string => {
  if (isSafeInternalPath(returnUrl)) {
    return returnUrl;
  }

  const isAdmin = user.roles.some((role) => role.trim().toLowerCase() === ADMIN_ROLE);
  return isAdmin ? "/admin/dashboard" : "/dashboard";
};
