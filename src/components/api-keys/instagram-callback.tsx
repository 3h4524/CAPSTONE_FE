"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { INSTAGRAM_CONNECTION_MESSAGE } from "@/components/api-keys/instagram-connection";

export function InstagramCallback() {
  const { t } = useTranslation("common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [closeFailed, setCloseFailed] = useState(false);

  useEffect(() => {
    const outcome = searchParams.get("instagram") ?? "failed";
    const selectionId = searchParams.get("selection");
    const reason = searchParams.get("reason");
    const opener = window.opener as Window | null;
    if (opener && !opener.closed) {
      opener.postMessage({ type: INSTAGRAM_CONNECTION_MESSAGE, outcome, selectionId, reason }, window.location.origin);
      window.close();
      const timer = window.setTimeout(() => setCloseFailed(true), 800);
      return () => window.clearTimeout(timer);
    }
    const query = new URLSearchParams({ instagram: outcome });
    if (selectionId) query.set("selection", selectionId);
    if (reason) query.set("reason", reason);
    router.replace(`/api-keys?${query.toString()}`);
    return undefined;
  }, [router, searchParams]);

  return (
    <main className="bg-card text-ink-600 flex min-h-screen items-center justify-center p-6 text-center text-sm">
      {closeFailed ? <p>{t("apiKeys.instagramCallbackDone")}</p> : <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{t("apiKeys.instagramCallbackFinishing")}</p>}
    </main>
  );
}
