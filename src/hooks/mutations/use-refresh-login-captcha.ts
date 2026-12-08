"use client";

import { refreshLoginCaptchaRequest } from "@/api/auth";
import { useMutation } from "@/hooks/mutations/use-mutation";

export const useRefreshLoginCaptcha = () =>
  useMutation({
    mutationFn: refreshLoginCaptchaRequest,
    suppressErrorToast: true,
  });
