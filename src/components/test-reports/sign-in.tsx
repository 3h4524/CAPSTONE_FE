"use client";

import { useTranslation } from "react-i18next";

import { FormLogin } from "@/components/auth/form-login";
import { GuestGuard } from "@/components/auth/guest-guard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { useLogout } from "@/hooks/mutations/use-logout";
import { useAuthStore } from "@/stores/auth";

export const TestReportsSignIn = ({ returnUrl }: { returnUrl: string }) => {
  const { t } = useTranslation("common");
  const user = useAuthStore((state) => state.user);
  const { mutate: logout, isPending } = useLogout();
  const hasWrongRole = user && !user.roles.some((role) => role.trim().toLowerCase() === "admin");

  return (
    <main className="bg-ink-50 dark:bg-background flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-2xl font-semibold">{t("admin.testReports.dashboard.title")}</h1>
          <CardDescription>
            {t(hasWrongRole ? "errors.unauthorizedDescription" : "admin.testReports.signIn")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasWrongRole ? (
            <Button disabled={isPending} onClick={() => logout()}>
              {t("account.logout")}
            </Button>
          ) : (
            <GuestGuard returnUrl={returnUrl}>
              <FormLogin emailOnly />
            </GuestGuard>
          )}
        </CardContent>
      </Card>
    </main>
  );
};
