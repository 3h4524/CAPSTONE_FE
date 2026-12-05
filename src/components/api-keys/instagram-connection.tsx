"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Instagram, Loader2, LogIn, RefreshCw, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  disconnectInstagramIntegration,
  getInstagramConnectUrl,
  getInstagramPendingSelection,
  type InstagramConnectionOutcome,
  type InstagramIntegration,
  instagramIntegrationKeys,
  selectInstagramAccount,
} from "@/api/instagram";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { showToast } from "@/helpers/toast";
import { useMutation } from "@/hooks/mutations/use-mutation";
import { useInstagramIntegrations } from "@/hooks/queries/use-instagram-integrations";
import { useQuery } from "@/hooks/queries/use-query";
import { useAppQueryClient } from "@/hooks/use-query-client";

export const INSTAGRAM_CONNECTION_MESSAGE = "apcs:instagram-connection";

const outcomes: InstagramConnectionOutcome[] = ["connected", "denied", "expired", "already_connected", "reconnect", "missing_permissions", "no_instagram_account", "select", "failed"];
const isOutcome = (value: unknown): value is InstagramConnectionOutcome =>
  typeof value === "string" && outcomes.includes(value as InstagramConnectionOutcome);

const openPopup = () => {
  const width = 520;
  const height = 720;
  const left = Math.max(0, window.screenX + (window.outerWidth - width) / 2);
  const top = Math.max(0, window.screenY + (window.outerHeight - height) / 2);
  return window.open("about:blank", "apcs-instagram-connect", `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
};

function useInstagramConnect(onOutcome: (outcome: InstagramConnectionOutcome, selectionId?: string) => void) {
  const [state, setState] = useState<"idle" | "starting" | "waiting">("idle");
  const popupRef = useRef<Window | null>(null);
  const onOutcomeRef = useRef(onOutcome);

  useEffect(() => {
    onOutcomeRef.current = onOutcome;
  }, [onOutcome]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: unknown; outcome?: unknown; selectionId?: unknown } | null;
      if (data?.type !== INSTAGRAM_CONNECTION_MESSAGE || !isOutcome(data.outcome)) return;
      popupRef.current = null;
      setState("idle");
      onOutcomeRef.current(data.outcome, typeof data.selectionId === "string" ? data.selectionId : undefined);
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (state !== "waiting") return;
    const timer = window.setInterval(() => {
      if (popupRef.current?.closed) {
        popupRef.current = null;
        setState("idle");
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [state]);

  const connect = useCallback(() => {
    const popup = openPopup();
    popupRef.current = popup;
    setState("starting");
    try {
      const authorizationUrl = getInstagramConnectUrl();
      if (popup && !popup.closed) {
        popup.location.href = authorizationUrl;
        popup.focus();
        setState("waiting");
      } else {
        window.location.assign(authorizationUrl);
      }
    } catch (error) {
      popup?.close();
      popupRef.current = null;
      setState("idle");
      throw error;
    }
  }, []);

  return { connect, connecting: state !== "idle" };
}

const outcomeMessage = (outcome: InstagramConnectionOutcome, t: (key: string) => string) => {
  switch (outcome) {
    case "connected": return t("apiKeys.instagramConnected");
    case "denied": return t("apiKeys.instagramDenied");
    case "expired": return t("apiKeys.instagramExpired");
    case "already_connected": return t("apiKeys.instagramAlreadyConnected");
    case "reconnect": return t("apiKeys.instagramReconnect");
    case "missing_permissions": return t("apiKeys.instagramMissingPermissions");
    case "no_instagram_account": return t("apiKeys.instagramNoProfessionalAccount");
    default: return t("apiKeys.instagramFailed");
  }
};

export function InstagramConnectionPanel({ userId }: { userId: string }) {
  const { t } = useTranslation("common");
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const [disconnectTarget, setDisconnectTarget] = useState<InstagramIntegration | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useAppQueryClient();
  const query = useInstagramIntegrations(userId);
  const instagramOutcome = searchParams.get("instagram");
  const selectionId = searchParams.get("selection");
  const selectionQuery = useQuery({
    queryKey: ["instagram-pending-selection", selectionId],
    queryFn: () => getInstagramPendingSelection(selectionId!),
    enabled: instagramOutcome === "select" && Boolean(selectionId),
    suppressErrorToast: true,
  });
  const remove = useMutation({
    mutationFn: disconnectInstagramIntegration,
    onSuccess: () => {
      setDisconnectTarget(null);
      showToast("success", t("apiKeys.instagramDisconnected"));
      void queryClient.invalidateQueries({ queryKey: instagramIntegrationKeys.all });
    },
  });
  const handleOutcome = useCallback((outcome: InstagramConnectionOutcome, selectionId?: string) => {
    if (outcome === "select" && selectionId) {
      router.replace(`/api-keys?instagram=select&selection=${encodeURIComponent(selectionId)}`, { scroll: false });
      return;
    }
    showToast(outcome === "connected" ? "success" : "error", outcomeMessage(outcome, t));
    void queryClient.invalidateQueries({ queryKey: instagramIntegrationKeys.all });
  }, [queryClient, router, t]);
  const select = useMutation({
    mutationFn: ({ pendingSelectionId, instagramAccountId }: { pendingSelectionId: string; instagramAccountId: string }) =>
      selectInstagramAccount(pendingSelectionId, instagramAccountId),
    onSuccess: () => {
      showToast("success", t("apiKeys.instagramConnected"));
      void queryClient.invalidateQueries({ queryKey: instagramIntegrationKeys.all });
      router.replace("/api-keys", { scroll: false });
    },
  });
  const connect = useInstagramConnect(handleOutcome);

  useEffect(() => {
    if (instagramOutcome === "select" || !isOutcome(instagramOutcome)) return;
    handleOutcome(instagramOutcome);
    router.replace("/api-keys", { scroll: false });
  }, [handleOutcome, instagramOutcome, router]);

  return (
    <section className="bg-card mb-4 overflow-hidden rounded-xl border shadow-sm" aria-labelledby="instagram-connections-title">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-pink-500/10 text-pink-600">
            <Instagram className="size-5" />
          </span>
          <div>
            <h2 id="instagram-connections-title" className="text-base font-semibold">{t("apiKeys.instagramTitle")}</h2>
            <p className="text-muted-foreground mt-0.5 text-xs">{t("apiKeys.instagramDescription")}</p>
          </div>
        </div>
        <Button type="button" size="sm" onClick={() => setConnectDialogOpen(true)} disabled={connect.connecting}>
          {connect.connecting ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
          {connect.connecting ? t("apiKeys.instagramConnecting") : t("apiKeys.instagramConnect")}
        </Button>
      </div>
      <Dialog open={connectDialogOpen} onOpenChange={setConnectDialogOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md overflow-hidden p-0">
          <div className="relative overflow-hidden bg-gradient-to-br from-fuchsia-600 via-pink-500 to-orange-400 px-6 pt-7 pb-8 text-white">
            <div className="absolute -top-16 -right-12 size-44 rounded-full bg-white/15 blur-2xl" />
            <div className="absolute -bottom-20 -left-10 size-40 rounded-full bg-violet-900/20 blur-2xl" />
            <div className="relative flex items-center justify-between gap-4">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-white/20 shadow-lg ring-1 ring-white/30 backdrop-blur">
                <Instagram className="size-8" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium ring-1 ring-white/25 backdrop-blur">
                <Sparkles className="size-3.5" />
                {t("apiKeys.instagramDialogEyebrow")}
              </span>
            </div>
            <div className="relative mt-6">
              <h2 className="text-2xl font-semibold tracking-tight">{t("apiKeys.instagramDialogTitle")}</h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-white/85">{t("apiKeys.instagramDialogDescription")}</p>
            </div>
          </div>
          <div className="space-y-3 px-6 py-5">
            <div className="bg-muted/35 flex gap-3 rounded-2xl border p-3.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                <ShieldCheck className="size-5" />
              </span>
              <div>
                <p className="text-sm font-medium">{t("apiKeys.instagramDialogSecure")}</p>
                <p className="text-muted-foreground mt-0.5 text-xs leading-5">{t("apiKeys.instagramDialogSecureDescription")}</p>
              </div>
            </div>
            <div className="bg-muted/35 flex gap-3 rounded-2xl border p-3.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-pink-500/10 text-pink-600">
                <Instagram className="size-5" />
              </span>
              <div>
                <p className="text-sm font-medium">{t("apiKeys.instagramDialogPermissions")}</p>
                <p className="text-muted-foreground mt-0.5 text-xs leading-5">{t("apiKeys.instagramDialogPermissionsDescription")}</p>
              </div>
            </div>
            <p className="text-muted-foreground px-1 text-xs leading-5">{t("apiKeys.instagramDialogNoToken")}</p>
          </div>
          <DialogFooter className="bg-muted/20 border-t px-6 py-4 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => setConnectDialogOpen(false)}>
              {t("apiKeys.instagramDialogCancel")}
            </Button>
            <Button
              type="button"
              className="bg-gradient-to-r from-fuchsia-600 via-pink-500 to-orange-400 text-white shadow-md hover:from-fuchsia-700 hover:via-pink-600 hover:to-orange-500"
              onClick={() => {
                setConnectDialogOpen(false);
                connect.connect();
              }}
            >
              {t("apiKeys.instagramDialogContinue")}
              <ArrowRight className="size-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(disconnectTarget)}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setDisconnectTarget(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md">
          <DialogHeader>
            <div className="bg-destructive/10 text-destructive mb-2 flex size-11 items-center justify-center rounded-full">
              <Trash2 className="size-5" />
            </div>
            <DialogTitle>{t("apiKeys.instagramDisconnectTitle")}</DialogTitle>
            <DialogDescription>
              {t("apiKeys.instagramDisconnectDescription", {
                account: disconnectTarget?.instagramUsername ? `@${disconnectTarget.instagramUsername}` : disconnectTarget?.instagramAccountId ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDisconnectTarget(null)} disabled={remove.isPending}>
              {t("apiKeys.instagramDisconnectCancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (disconnectTarget) remove.mutate(disconnectTarget.id);
              }}
            >
              <Trash2 className="size-4" />
              {remove.isPending ? t("apiKeys.instagramDisconnectWorking") : t("apiKeys.instagramDisconnectConfirmAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {instagramOutcome === "select" && selectionId && (
        <div className="border-t px-5 py-4" role="dialog" aria-labelledby="instagram-selection-title">
          <h3 id="instagram-selection-title" className="text-sm font-semibold">{t("apiKeys.instagramChooseAccount")}</h3>
          <p className="text-muted-foreground mt-1 text-xs">{t("apiKeys.instagramChooseAccountDescription")}</p>
          {selectionQuery.isPending ? (
            <div className="text-muted-foreground mt-3 flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" />{t("apiKeys.instagramLoading")}</div>
          ) : selectionQuery.isError ? (
            <p className="text-destructive mt-3 text-sm" role="alert">{t("apiKeys.instagramSelectionExpired")}</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {selectionQuery.data?.accounts.map((account) => (
                <Button
                  key={account.instagramAccountId}
                  type="button"
                  variant="outline"
                  className="h-auto justify-start px-3 py-3 text-left"
                  disabled={select.isPending}
                  onClick={() => select.mutate({ pendingSelectionId: selectionId, instagramAccountId: account.instagramAccountId })}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{account.instagramUsername ? `@${account.instagramUsername}` : account.instagramAccountId}</span>
                    <span className="text-muted-foreground block truncate text-xs">{account.pageName}</span>
                  </span>
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {query.isPending ? (
        <div className="text-muted-foreground flex items-center gap-2 border-t px-5 py-4 text-sm"><Loader2 className="size-4 animate-spin" />{t("apiKeys.instagramLoading")}</div>
      ) : query.isError ? (
        <div className="flex items-center justify-between gap-3 border-t px-5 py-4 text-sm" role="alert">
          <span className="text-destructive">{t("apiKeys.instagramLoadFailed")}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}><RefreshCw className="size-3.5" />{t("apiKeys.retry")}</Button>
        </div>
      ) : query.data?.length ? (
        <ul className="divide-border divide-y border-t">
          {query.data.map((integration: InstagramIntegration) => (
            <li key={integration.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span>{integration.instagramUsername ? `@${integration.instagramUsername}` : integration.instagramAccountId}</span>
                  {integration.isDefault && <span className="bg-success-background text-success-text rounded-full px-2 py-0.5 text-[10px]">{t("apiKeys.instagramDefault")}</span>}
                </div>
                <p className="text-muted-foreground text-xs">ID: {integration.instagramAccountId} · {integration.isOwner ? t("apiKeys.instagramOwner") : t("apiKeys.instagramShared")}</p>
              </div>
              {integration.isOwner && (
                <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={remove.isPending} onClick={() => setDisconnectTarget(integration)}>
                  <Trash2 className="size-3.5" />{t("apiKeys.instagramDisconnect")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground border-t px-5 py-4 text-sm">{t("apiKeys.instagramNotConnected")}</p>
      )}
    </section>
  );
}
