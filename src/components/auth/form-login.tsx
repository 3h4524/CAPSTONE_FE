"use client";

import { type FormEvent, useEffect, useState } from "react";
import axios from "axios";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { AuthSocialDivider } from "@/components/auth/auth-social-divider";
import { LoginCaptcha } from "@/components/auth/login-captcha";
import { FormInputField } from "@/components/commons/forms/form-input-field";
import { AppLink as Link } from "@/components/commons/layout/app-link";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/helpers/error-message";
import { showToast } from "@/helpers/toast";
import { useAdminTwoFactor } from "@/hooks/mutations/use-admin-two-factor";
import { useLogin } from "@/hooks/mutations/use-login";
import { useRefreshLoginCaptcha } from "@/hooks/mutations/use-refresh-login-captcha";
import { useResendAdminTwoFactor } from "@/hooks/mutations/use-resend-admin-two-factor";
import { type LoginFormValues, loginSchema } from "@/schemas/auth";
import type { LoginCaptchaChallenge } from "@/types/auth";
import { zodResolver } from "@hookform/resolvers/zod";

const CAPTCHA_REQUIRED = "auth.login_captcha_required";
const CAPTCHA_INVALID = "auth.login_captcha_invalid";
const CAPTCHA_NOT_REQUIRED = "auth.login_captcha_not_required";
const CAPTCHA_ERROR_KEYS: Record<string, string> = {
  [CAPTCHA_REQUIRED]: "auth.login.captchaRequired",
  [CAPTCHA_INVALID]: "auth.login.captchaInvalid",
};

type LoginProblem = {
  code?: string;
  errors?: { captchaId?: string[]; captchaImage?: string[] };
};

export const FormLogin = () => {
  const { t } = useTranslation("common");
  const { mutate: login, isPending, isError, error, variables, reset: resetLogin } = useLogin();
  const { mutate: refreshCaptcha, isPending: isRefreshingCaptcha } = useRefreshLoginCaptcha();
  const { mutate: verifyTwoFactor, isPending: isVerifying } = useAdminTwoFactor();
  const { mutate: resendTwoFactor, isPending: isResending } = useResendAdminTwoFactor();
  const [captchaChallenge, setCaptchaChallenge] = useState<(LoginCaptchaChallenge & { email: string }) | null>(null);
  const [challenge, setChallenge] = useState<{
    tempToken: string;
    expiresAtUtc: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  const {
    register,
    control,
    getValues,
    handleSubmit,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      captchaAnswer: "",
    },
  });
  const email = useWatch({ control, name: "email" }).trim().toLowerCase();
  const activeCaptcha = captchaChallenge?.email === email ? captchaChallenge : null;

  useEffect(() => {
    if (!challenge) {
      return;
    }

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((Date.parse(challenge.expiresAtUtc) - Date.now()) / 1000)
      );
      setSecondsRemaining(remaining);
    };

    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(intervalId);
  }, [challenge]);

  const onSubmit = ({ email: submittedEmail, password, captchaAnswer }: LoginFormValues) => {
    const normalizedEmail = submittedEmail.trim().toLowerCase();
    const captchaId = captchaChallenge?.email === normalizedEmail ? captchaChallenge.id : undefined;
    if (captchaId && !captchaAnswer) {
      setError("captchaAnswer", { type: "required", message: t("auth.login.captchaRequired") }, { shouldFocus: true });
      return;
    }

    login({
      email: submittedEmail,
      password,
      ...(captchaId && captchaAnswer ? { captchaId, captchaAnswer } : {}),
    }, {
      onSuccess: (result) => {
        if (result.requiresTwoFactor && result.tempToken && result.twoFactorExpiresAtUtc) {
          setChallenge({
            tempToken: result.tempToken,
            expiresAtUtc: result.twoFactorExpiresAtUtc,
          });
          setOtpCode("");
        }
      },
      onError: (loginError) => {
        const isCurrentEmail = getValues("email").trim().toLowerCase() === normalizedEmail;
        if (captchaId && isCurrentEmail) resetField("captchaAnswer");
        if (!axios.isAxiosError<LoginProblem>(loginError)) return;

        const problem = loginError.response?.data;
        const details = problem?.errors;
        const id = details?.captchaId?.[0];
        const image = details?.captchaImage?.[0];
        if (id && image) {
          setCaptchaChallenge({ email: normalizedEmail, id, image });
          if (isCurrentEmail && problem?.code === CAPTCHA_INVALID) {
            setError("captchaAnswer", { type: "server", message: t("auth.login.captchaInvalid") });
          }
        }
      },
    });
  };

  const onRefreshCaptcha = () => {
    refreshCaptcha(email, {
      onSuccess: (result) => {
        setCaptchaChallenge({ ...result, email });
        resetField("captchaAnswer");
        resetLogin();
      },
      onError: (refreshError) => {
        if (
          axios.isAxiosError<LoginProblem>(refreshError) &&
          refreshError.response?.data?.code === CAPTCHA_NOT_REQUIRED
        ) {
          setCaptchaChallenge(null);
          resetField("captchaAnswer");
          resetLogin();
          return;
        }
        showToast("error", t("auth.login.captchaRefreshFailed"));
      },
    });
  };

  const onVerifyOtp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challenge || otpCode.length !== 6 || secondsRemaining === 0) {
      return;
    }

    verifyTwoFactor({ tempToken: challenge.tempToken, otpCode });
  };

  const onResendOtp = () => {
    if (!challenge) {
      return;
    }

    resendTwoFactor(challenge.tempToken, {
      onSuccess: (result) => {
        setChallenge(result);
        setOtpCode("");
      },
    });
  };

  const problem = axios.isAxiosError<LoginProblem>(error) ? error.response?.data : null;
  const captchaErrorKey = CAPTCHA_ERROR_KEYS[problem?.code ?? ""];
  const showLoginError = isError && variables?.email.trim().toLowerCase() === email
    && !(activeCaptcha && (captchaErrorKey || errors.captchaAnswer));
  const loginErrorMessage = axios.isAxiosError(error)
    ? error.response?.status === 401 || error.response?.status === 404
      ? t("auth.login.invalidCredentials")
      : getErrorMessage(error, t("auth.login.failed"))
    : getErrorMessage(error, t("auth.login.failed"));

  if (challenge) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">{t("auth.twoFactor.title")}</h2>
          <p className="text-muted-foreground text-sm">
            {t("auth.twoFactor.description")}
          </p>
        </div>

        <form onSubmit={onVerifyOtp} className="space-y-4">
          <label htmlFor="admin-otp" className="text-sm font-medium">
            {t("auth.twoFactor.codeLabel")}
          </label>
          <input
            id="admin-otp"
            value={otpCode}
            onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            className="border-input bg-background w-full rounded-md border px-3 py-2 text-center text-lg tracking-[0.35em]"
            disabled={isVerifying || secondsRemaining === 0}
            autoFocus
          />
          <Button
            type="submit"
            className="w-full"
            disabled={isVerifying || otpCode.length !== 6 || secondsRemaining === 0}
          >
            {isVerifying ? t("auth.twoFactor.verifying") : t("auth.twoFactor.submit")}
          </Button>
        </form>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {secondsRemaining > 0
              ? t("auth.twoFactor.expiresIn", {
                  time: `${Math.floor(secondsRemaining / 60)}:${String(secondsRemaining % 60).padStart(2, "0")}`,
                })
              : t("auth.twoFactor.expired")}
          </span>
          <button
            type="button"
            className="text-primary font-medium hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onResendOtp}
            disabled={isResending}
          >
            {isResending ? t("auth.sending") : t("auth.twoFactor.resend")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <FormInputField
          id="email"
          label={t("auth.email")}
          type="email"
          placeholder="you@example.com"
          registration={register("email", {
            onChange: () => {
              if (getValues("email").trim().toLowerCase() !== email) resetField("captchaAnswer");
            },
          })}
          error={errors.email}
          autoComplete="email"
          required
        />

        <FormInputField
          id="password"
          label={t("auth.password")}
          type="password"
          placeholder="••••••••"
          registration={register("password")}
          error={errors.password}
          autoComplete="current-password"
          required
        />

        {activeCaptcha && (
          <LoginCaptcha
            image={activeCaptcha.image}
            registration={register("captchaAnswer")}
            error={errors.captchaAnswer}
            onRefresh={onRefreshCaptcha}
            isSubmitting={isPending}
            isRefreshing={isRefreshingCaptcha}
          />
        )}

        {showLoginError && (
          <p role="alert" className="text-destructive text-sm" aria-live="polite">
            {captchaErrorKey ? t(captchaErrorKey) : loginErrorMessage}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={isSubmitting || isPending || isRefreshingCaptcha}>
          {t("auth.login.submit")}
        </Button>
      </form>

      <AuthSocialDivider
        mode="signin"
        onTwoFactorRequired={(tempToken, expiresAtUtc) => {
          setChallenge({ tempToken, expiresAtUtc });
          setOtpCode("");
        }}
      />

      <p className="text-muted-foreground text-center text-sm">
        {t("auth.login.noAccount")}{" "}
        <Link href="/register" className="text-primary font-medium hover:underline">
          {t("auth.login.signUp")}
        </Link>
      </p>
    </div>
  );
};
