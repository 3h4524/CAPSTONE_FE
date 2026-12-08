import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FormLogin } from "@/components/auth/form-login";
import { useAuthStore } from "@/stores/auth";
import { routerPush } from "@/test/__mocks__/next/navigation";
import { buildAuthenticatedUser } from "@/test/factories";
import { server } from "@/test/mocks/server";
import { createTestQueryClient } from "@/test/render-query-hook";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/helpers/toast");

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

  it("reveals the CAPTCHA image and clears the answer when the API sends a replacement", async () => {
    const requests: unknown[] = [];
    const refresh = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(
      http.post(new URL("/api/auth/refresh", LOGIN_URL).toString(), refresh),
      http.post(LOGIN_URL, async ({ request }) => {
        requests.push(await request.json());
        if (requests.length <= 3) {
          return HttpResponse.json({ code: "auth.invalid_credentials" }, { status: 401 });
        }
        if (requests.length === 5) {
          return HttpResponse.json({
            code: "auth.invalid_credentials",
            errors: { captchaId: ["next-id"], captchaImage: ["TkVX"] },
          }, { status: 401 });
        }
        if (requests.length === 6) {
          return HttpResponse.json({
            code: "auth.login_captcha_invalid",
            errors: { captchaId: ["retry-id"], captchaImage: ["UkVUUlkg"] },
          }, { status: 403 });
        }
        return HttpResponse.json({
          code: "auth.login_captcha_required",
          errors: { captchaId: ["initial-id"], captchaImage: ["SU1BR0U="] },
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
      expect(screen.queryByRole("textbox", { name: "CAPTCHA code" })).not.toBeInTheDocument();
    }
    await user.click(signInButton());
    const answer = await screen.findByRole("textbox", { name: "CAPTCHA code" });
    expect(screen.getByRole("img", { name: /captcha image/i })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.type(answer, "Abc234");
    await user.click(signInButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(requests[4]).toMatchObject({ captchaId: "initial-id", captchaAnswer: "Abc234" });
    expect(answer).toHaveValue("");

    await user.click(signInButton());
    await waitFor(() => expect(answer).toHaveAccessibleDescription("Enter the code shown in the image to continue signing in."));
    expect(answer).toHaveFocus();
    expect(requests).toHaveLength(5);

    await user.type(answer, "Fake24");
    await user.click(signInButton());
    await waitFor(() => expect(answer).toHaveAccessibleDescription("The CAPTCHA code is incorrect or expired. Enter the new code."));
    expect(answer).toHaveValue("");
    expect(requests[5]).toMatchObject({ captchaId: "next-id", captchaAnswer: "Fake24" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("requests a new CAPTCHA image without submitting the password", async () => {
    const login = vi.fn(() => HttpResponse.json({
      code: "auth.login_captcha_required",
      errors: { captchaId: ["initial-id"], captchaImage: ["SU1BR0U="] },
    }, { status: 403 }));
    const refreshCaptcha = vi.fn(() => HttpResponse.json({ id: "replacement-id", image: "TkVX" }));
    server.use(
      http.post(LOGIN_URL, login),
      http.post(`${LOGIN_URL}/captcha`, refreshCaptcha)
    );
    const user = userEvent.setup();
    renderFormLogin();
    await user.type(emailInput(), "seller@apcs.test");
    await user.type(passwordInput(), "Wrong1234");
    await user.click(signInButton());
    const answer = await screen.findByRole("textbox", { name: "CAPTCHA code" });
    await user.type(answer, "Abc234");

    await user.click(screen.getByRole("button", { name: "New image" }));

    await waitFor(() =>
      expect(screen.getByRole("img", { name: /captcha image/i })).toHaveAttribute("src", "data:image/png;base64,TkVX")
    );
    expect(answer).toHaveValue("");
    expect(login).toHaveBeenCalledTimes(1);
    expect(refreshCaptcha).toHaveBeenCalledTimes(1);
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
