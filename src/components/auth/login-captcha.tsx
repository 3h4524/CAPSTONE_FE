"use client";

import { RotateCw } from "lucide-react";
import Image from "next/image";
import type { FieldError, UseFormRegisterReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormErrorText } from "@/components/commons/forms/form-error-text";
import { Button } from "@/components/ui/button";
import { FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/utils/cn";

type LoginCaptchaProps = {
  image: string;
  registration: UseFormRegisterReturn;
  error?: FieldError;
  onRefresh: () => void;
  isSubmitting: boolean;
  isRefreshing: boolean;
};

export const LoginCaptcha = ({ image, registration, error, onRefresh, isSubmitting, isRefreshing }: LoginCaptchaProps) => {
  const { t } = useTranslation("common");
  const refreshLabel = t("auth.login.captchaRefresh");

  return (
    <div className="bg-muted/25 border-border space-y-2 rounded-lg border p-3">
      <FormLabel htmlFor="captcha-answer" required>
        {t("auth.login.captchaAnswer")}
      </FormLabel>
      <div className="flex flex-wrap gap-2.5">
        <div className="border-input flex h-12 w-full max-w-56 items-center rounded-md border bg-[#f4f6fa]">
          <Image
            src={`data:image/png;base64,${image}`}
            alt={t("auth.login.captchaImage")}
            width={226}
            height={72}
            unoptimized
            className="h-full min-w-0 flex-1 rounded-l-md object-contain"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={refreshLabel}
            aria-label={refreshLabel}
            aria-busy={isRefreshing}
            disabled={isSubmitting || isRefreshing}
            onClick={onRefresh}
            className="border-input bg-background text-muted-foreground hover:text-foreground h-full w-11 shrink-0 rounded-l-none border-l hover:translate-y-0"
          >
            <RotateCw aria-hidden="true" className={cn(isRefreshing && "motion-safe:animate-spin")} />
          </Button>
        </div>
        <Input
          id="captcha-answer"
          type="text"
          placeholder={t("auth.login.captchaPlaceholder")}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={6}
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "captcha-answer-error" : undefined}
          className="bg-background h-12 flex-1 basis-40 font-mono tracking-widest shadow-none placeholder:font-sans placeholder:tracking-normal"
          {...registration}
        />
      </div>
      <FormErrorText id="captcha-answer-error" message={error?.message} />
    </div>
  );
};
