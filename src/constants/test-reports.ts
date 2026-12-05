import { SITE_CONFIG } from "@/constants/site";

const siteUrl = new URL(SITE_CONFIG.baseUrl);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const IS_LOCAL_SITE = LOCAL_HOSTS.has(siteUrl.hostname);
siteUrl.hostname = IS_LOCAL_SITE ? "e2e.localhost" : `e2e.${siteUrl.hostname}`;

export const TEST_REPORTS_ORIGIN = siteUrl.origin;
export const TEST_REPORTS_HOST = siteUrl.hostname;
export const TEST_REPORTS_PATH = "/test-reports";
export const TEST_REPORTS_SIGN_IN_PATH = `${TEST_REPORTS_PATH}/sign-in`;

export const isTestReportsPath = (pathname: string) =>
  pathname === TEST_REPORTS_PATH || pathname.startsWith(`${TEST_REPORTS_PATH}/`);

export const isLocalTestReportsHost = (host: string) => IS_LOCAL_SITE && LOCAL_HOSTS.has(host);
