import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import {
  TEST_REPORTS_HOST,
  TEST_REPORTS_ORIGIN,
  TEST_REPORTS_PATH,
  TEST_REPORTS_SIGN_IN_PATH,
} from "@/constants/test-reports";
import { proxy } from "@/proxy";

const WITH_REFRESH_COOKIE = { cookie: "__Host-apcs_refresh=token" };

const visit = (path: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(new URL(path, "http://localhost:3000"), { headers }));

const passesThrough = (response: ReturnType<typeof proxy>) =>
  response.headers.get("x-middleware-next") === "1";

describe("proxy", () => {
  it.each(["/dashboard", "/batches", "/design-templates/new"])(
    "sends a guest on the private route %s to login",
    (path) => {
      const response = visit(path);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        `http://localhost:3000/login?returnUrl=${encodeURIComponent(path)}`
      );
    }
  );

  it.each(["/admin/test-reports", "/admin/test-reports/run-1"])(
    "retired admin report route %s returns 404",
    (path) => {
      expect(visit(path).status).toBe(404);
      expect(visit(path, WITH_REFRESH_COOKIE).status).toBe(404);
    }
  );

  it("opens the reports at the root of the reports host", () => {
    const response = visit("/", { host: TEST_REPORTS_HOST });

    expect(response.headers.get("location")).toBe(`${TEST_REPORTS_ORIGIN}${TEST_REPORTS_PATH}`);
  });

  it("keeps the report and its query string when sending a guest to sign in", () => {
    const path = `${TEST_REPORTS_PATH}/run-1?tab=failures`;
    const response = visit(path, { host: TEST_REPORTS_HOST });
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.pathname).toBe(TEST_REPORTS_SIGN_IN_PATH);
    expect(location.searchParams.get("returnUrl")).toBe(path);
  });

  it("serves report pages on the reports host with a refresh cookie", () => {
    const response = visit(TEST_REPORTS_PATH, { ...WITH_REFRESH_COOKIE, host: TEST_REPORTS_HOST });

    expect(passesThrough(response)).toBe(true);
    expect(passesThrough(visit(TEST_REPORTS_SIGN_IN_PATH, { host: TEST_REPORTS_HOST }))).toBe(true);
  });

  it("returns 404 for reports on another host", () => {
    expect(visit(TEST_REPORTS_PATH, { ...WITH_REFRESH_COOKIE, host: "main.example.test" }).status)
      .toBe(404);
  });

  it("keeps the query string in the return url", () => {
    const response = visit("/workflows?tab=runs");

    expect(response.headers.get("location")).toBe(
      `http://localhost:3000/login?returnUrl=${encodeURIComponent("/workflows?tab=runs")}`
    );
  });

  it.each(["/this-route-does-not-exist", "/dashboards", "/admin-panel"])(
    "lets a guest reach the not-found page for the unknown route %s",
    (path) => {
      expect(passesThrough(visit(path))).toBe(true);
    }
  );

  it.each(["/", "/verify-email", "/etsy/callback"])("lets a guest open the public route %s", (path) => {
    expect(passesThrough(visit(path))).toBe(true);
  });

  it("lets the client check the session on a private route when a refresh cookie exists", () => {
    expect(passesThrough(visit("/dashboard", WITH_REFRESH_COOKIE))).toBe(true);
  });

  it.each([
    "/login?returnUrl=%2Fworkflows",
    "/register",
    "/features",
    "/forgot-password",
    "/reset-password?token=reset-token",
  ])("lets the client check the session on %s when a refresh cookie exists", (path) => {
    expect(passesThrough(visit(path, WITH_REFRESH_COOKIE))).toBe(true);
  });
});
