import { api, LOGIN_ENDPOINT } from "@/api/client";
import type {
  AdminTwoFactorPayload,
  AdminTwoFactorResponse,
  AuthenticatedUser,
  LoginCaptchaChallenge,
  LoginResult,
  RegisterResult,
} from "@/types/auth";

export type RegisterPayload = {
  email: string;
  password: string;
  fullName?: string;
};

export const registerRequest = async (payload: RegisterPayload): Promise<RegisterResult> => {
  const { data } = await api.post<RegisterResult>("/api/auth/register", payload);
  return data;
};

export const verifyEmailRequest = async (token: string): Promise<void> => {
  await api.post("/api/auth/verify-email", { token });
};

export const resendVerificationEmailRequest = async (email: string): Promise<void> => {
  await api.post("/api/auth/resend-verification", { email });
};

export type LoginPayload = {
  email: string;
  password: string;
  captchaId?: string;
  captchaAnswer?: string;
};

export const loginRequest = async (payload: LoginPayload): Promise<LoginResult> => {
  const { data } = await api.post<LoginResult>(LOGIN_ENDPOINT, payload);
  return data;
};

export const refreshLoginCaptchaRequest = async (email: string): Promise<LoginCaptchaChallenge> => {
  const { data } = await api.post<LoginCaptchaChallenge>(`${LOGIN_ENDPOINT}/captcha`, { email });
  return data;
};

export const verifyAdminTwoFactorRequest = async (
  payload: AdminTwoFactorPayload
): Promise<LoginResult> => {
  const { data } = await api.post<LoginResult>("/api/auth/admin/verify-2fa", payload);
  return data;
};

export const resendAdminTwoFactorRequest = async (
  tempToken: string
): Promise<AdminTwoFactorResponse> => {
  const { data } = await api.post<AdminTwoFactorResponse>("/api/auth/admin/resend-otp", {
    tempToken,
  });
  return data;
};

export const googleLoginRequest = async (idToken: string): Promise<LoginResult> => {
  const { data } = await api.post<LoginResult>("/api/auth/google", { idToken });
  return data;
};

export const meRequest = async (): Promise<AuthenticatedUser> => {
  const { data } = await api.get<AuthenticatedUser>("/api/auth/me");
  return data;
};

export const forgotPasswordRequest = async (email: string): Promise<void> => {
  await api.post("/api/auth/forgot-password", { email });
};

export type ResetPasswordPayload = {
  token: string;
  newPassword: string;
};

export const resetPasswordRequest = async (payload: ResetPasswordPayload): Promise<void> => {
  await api.post("/api/auth/reset-password", payload);
};

export type ChangePasswordPayload = {
  currentPassword: string;
  newPassword: string;
};

export const changePasswordRequest = async (payload: ChangePasswordPayload): Promise<void> => {
  await api.post("/api/auth/change-password", payload);
};

export const logoutRequest = async (): Promise<void> => {
  await api.post("/api/auth/logout");
};
