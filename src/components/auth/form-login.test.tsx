import { type ComponentProps, type ReactNode, useImperativeHandle } from "react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FormLogin } from "@/components/auth/form-login";
import type { LoginCaptcha } from "@/components/auth/login-captcha";
import { useAuthStore } from "@/stores/auth";
import { routerPush } from "@/test/__mocks__/next/navigation";
import { buildAuthenticatedUser } from "@/test/factories";
import { server } from "@/test/mocks/server";
import { createTestQueryClient } from "@/test/render-query-hook";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/helpers/toast");
vi.mock("@/components/auth/login-captcha", () => ({
  LoginCaptcha: ({ onTokenChange, ref }: ComponentProps<typeof LoginCaptcha>) => {
    useImperativeHandle(ref, () => ({ reset: () => onTokenChange(null) }), [onTokenChange]);
    return (
      <button type="button" onClick={() => onTokenChange("captcha-token")}>
        Verify CAPTCHA
      </button>
    );
  },
}));

const LOGIN_URL = new URL("/api/auth/login", process.env.NEXT_PUBLIC_API_BASE_URL).toString();

const initialAuthState = useAuthStore.getState();

const renderFormLogin = () => {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { ...render(<FormLogin />, { wrapper }), queryClient };
};

const emailInput = () => screen.getByPlaceholderText("you@example.com");
const passwordInput = () => screen.getByPlaceholderText("••••••••");
const signInButton = () => screen.getByRole("button", { name: "Sign in" });

describe("FormLogin", () => {
  beforeEach(() => {
    useAuthStore.setState(initialAuthState, true);
    server.use(
      http.post(LOGIN_URL, () => HttpResponse.json({ user: buildAuthenticatedUser() }))
    );
  });

  it("renders the email, password and submit controls", () => {
    renderFormLogin();

    expect(emailInput()).toBeInTheDocument();
    expect(passwordInput()).toBeInTheDocument();
    expect(signInButton()).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sign up/i })).toBeInTheDocument();
  });

  it("shows zod validation errors on empty submit", async () => {
    const user = userEvent.setup();
    renderFormLogin();

    await user.click(signInButton());

    expect(
      await screen.findByText("Please enter a valid email address")
    ).toBeInTheDocument();
    expect(await screen.findByText("Password is required")).toBeInTheDocument();
  });

  it("signs in with valid credentials and navigates", async () => {
    const user = userEvent.setup();
    renderFormLogin();

    await user.type(emailInput(), "seller@apcs.test");
    await user.type(passwordInput(), "Valid1234");
    await user.click(signInButton());

    await waitFor(() =>
      expect(useAuthStore.getState().user).toMatchObject({ email: "seller@apcs.test" })
    );
    expect(routerPush).toHaveBeenCalledWith("/dashboard");
  });

  it("shows the inline message on invalid credentials", async () => {
    server.use(
      http.post(LOGIN_URL, () =>
        HttpResponse.json({ message: "Invalid credentials." }, { status: 401 })
      )
    );
    const user = userEvent.setup();
    renderFormLogin();

    await user.type(emailInput(), "seller@apcs.test");
    await user.type(passwordInput(), "Wrong1234");
    await user.click(signInButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email or password is incorrect."
    );
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("reveals CAPTCHA when the API requires it and only submits each token once", async () => {
    const requests: unknown[] = [];
    const refresh = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(
      http.post(new URL("/api/auth/refresh", LOGIN_URL).toString(), refresh),
      http.post(LOGIN_URL, async ({ request }) => {
        requests.push(await request.json());
        if (requests.length <= 3 || requests.length === 5) {
          return HttpResponse.json({ code: "auth.invalid_credentials" }, { status: 401 });
        }
        return HttpResponse.json({
          code: "auth.login_captcha_required",
          errors: { captchaSiteKey: ["site-key"] },
        }, { status: 403 });
      })
    );
    const user = userEvent.setup();
    renderFormLogin();
    await user.type(emailInput(), "seller@apcs.test");
    await user.type(passwordInput(), "Wrong1234");

    for (let attempt = 1; attempt <= 3; attempt++) {
      await user.click(signInButton());
      await waitFor(() => {
        expect(requests).toHaveLength(attempt);
        expect(signInButton()).toBeEnabled();
      });
      expect(screen.queryByRole("button", { name: "Verify CAPTCHA" })).not.toBeInTheDocument();
    }
    await user.click(signInButton());
    const verifyCaptcha = await screen.findByRole("button", { name: "Verify CAPTCHA" });
    expect(screen.getByRole("alert")).toHaveTextContent("Complete the CAPTCHA");

    await user.click(verifyCaptcha);
    await user.click(signInButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(requests[4]).toMatchObject({ captchaToken: "captcha-token" });

    await user.click(signInButton());
    await waitFor(() => expect(requests).toHaveLength(6));
    expect(requests[5]).not.toHaveProperty("captchaToken");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("switches to the two-factor challenge when required", async () => {
    server.use(
      http.post(LOGIN_URL, () =>
        HttpResponse.json({
          requiresTwoFactor: true,
          tempToken: "temp-1",
          twoFactorExpiresAtUtc: new Date(Date.now() + 300000).toISOString(),
        })
      )
    );
    const user = userEvent.setup();
    renderFormLogin();

    await user.type(emailInput(), "admin@apcs.test");
    await user.type(passwordInput(), "Valid1234");
    await user.click(signInButton());

    expect(await screen.findByText("Verify your administrator account")).toBeInTheDocument();
    expect(screen.getByLabelText("Email verification code")).toBeInTheDocument();
    expect(useAuthStore.getState().user).toBeNull();
  });
});
