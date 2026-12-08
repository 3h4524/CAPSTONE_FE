"use client";

import Image from "next/image";
import type { UseFormRegisterReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormInputField } from "@/components/commons/forms/form-input-field";
import { Button } from "@/components/ui/button";

type LoginCaptchaProps = {
  image: string;
  registration: UseFormRegisterReturn;
  onRefresh: () => void;
  isPending: boolean;
};

export const LoginCaptcha = ({ image, registration, onRefresh, isPending }: LoginCaptchaProps) => {
  const { t } = useTranslation("common");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Image
          src={`data:image/png;base64,${image}`}
          alt={t("auth.login.captchaImage")}
          width={226}
          height={72}
          unoptimized
          className="rounded-md border"
        />
        <Button type="button" variant="outline" disabled={isPending} onClick={onRefresh}>
          {t("auth.login.captchaRefresh")}
        </Button>
      </div>
      <FormInputField
        id="captcha-answer"
        label={t("auth.login.captchaAnswer")}
        type="text"
        placeholder={t("auth.login.captchaPlaceholder")}
        registration={registration}
        autoComplete="off"
        maxLength={6}
        required
      />
    </div>
  );
};
