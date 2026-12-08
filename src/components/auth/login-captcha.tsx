"use client";

import { type Ref, useImperativeHandle, useRef, useState } from "react";
import Script from "next/script";
import { useTranslation } from "react-i18next";

import { FormErrorText } from "@/components/commons/forms/form-error-text";

const RECAPTCHA_SCRIPT = "https://www.google.com/recaptcha/enterprise.js?render=explicit";

type RecaptchaApi = {
  ready: (callback: () => void) => void;
  render: (container: HTMLElement, options: {
    sitekey: string;
    action: string;
    size: "normal" | "compact";
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }) => number;
  reset: (widgetId: number) => void;
};

type CaptchaError = "captchaLoadFailed" | "captchaExpired";

export type LoginCaptchaHandle = { reset: () => void };

type LoginCaptchaProps = {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
  ref: Ref<LoginCaptchaHandle>;
};

const getRecaptcha = () =>
  (window as Window & { grecaptcha?: { enterprise?: RecaptchaApi } }).grecaptcha?.enterprise;

export const LoginCaptcha = ({ siteKey, onTokenChange, ref }: LoginCaptchaProps) => {
  const { t } = useTranslation("common");
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);
  const [error, setError] = useState<CaptchaError | null>(null);

  useImperativeHandle(ref, () => ({
    reset() {
      if (widget.current !== null) getRecaptcha()?.reset(widget.current);
      onTokenChange(null);
      setError(null);
    },
  }), [onTokenChange]);

  const showError = (message: CaptchaError) => {
    onTokenChange(null);
    setError(message);
  };

  const renderWidget = () => {
    const api = getRecaptcha();
    const element = container.current;
    if (!api) {
      showError("captchaLoadFailed");
      return;
    }

    api.ready(() => {
      if (!element || container.current !== element || widget.current !== null) return;

      try {
        widget.current = api.render(element, {
          sitekey: siteKey,
          action: "LOGIN",
          size: (element.parentElement?.clientWidth ?? 0) < 304 ? "compact" : "normal",
          callback: (token) => {
            if (container.current !== element) return;
            setError(null);
            onTokenChange(token);
          },
          "expired-callback": () => {
            if (container.current === element) showError("captchaExpired");
          },
          "error-callback": () => {
            if (container.current === element) showError("captchaLoadFailed");
          },
        });
      } catch {
        showError("captchaLoadFailed");
      }
    });
  };

  return (
    <div className="space-y-2">
      <Script
        src={RECAPTCHA_SCRIPT}
        onReady={renderWidget}
        onError={() => showError("captchaLoadFailed")}
      />
      <div className="flex justify-center">
        <div ref={container} />
      </div>
      <FormErrorText message={error ? t(`auth.login.${error}`) : undefined} />
    </div>
  );
};
