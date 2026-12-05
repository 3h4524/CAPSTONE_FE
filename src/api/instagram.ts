import { api } from "@/api/client";

export type InstagramIntegration = {
  id: string;
  instagramAccountId: string;
  instagramUsername: string | null;
  isDefault: boolean;
  isOwner: boolean;
  role: string;
  updatedAt: string;
  status?: "Active" | "NeedsReconnect";
  pageId?: string | null;
};

export type InstagramAccountChoice = {
  pageId: string;
  pageName: string;
  instagramAccountId: string;
  instagramUsername: string | null;
};

export type InstagramPendingSelection = {
  selectionId: string;
  accounts: InstagramAccountChoice[];
};

export type InstagramConnectionOutcome =
  | "connected"
  | "denied"
  | "expired"
  | "already_connected"
  | "reconnect"
  | "missing_permissions"
  | "no_instagram_account"
  | "select"
  | "failed";

export const instagramIntegrationKeys = {
  all: ["instagram-integrations"] as const,
  list: (userId: string) => ["instagram-integrations", userId] as const,
};

export const listInstagramIntegrations = async (signal?: AbortSignal) =>
  (await api.get<InstagramIntegration[]>("/api/integrations/instagram", { signal })).data;

export const getInstagramConnectUrl = () => {
  const baseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
  return `${baseUrl}/api/integrations/instagram/connect`;
};

export const getInstagramPendingSelection = async (selectionId: string, signal?: AbortSignal) =>
  (await api.get<InstagramPendingSelection>(`/api/integrations/instagram/oauth/pending/${encodeURIComponent(selectionId)}`, { signal })).data;

export const selectInstagramAccount = async (selectionId: string, instagramAccountId: string) =>
  (await api.post<InstagramIntegration>(`/api/integrations/instagram/oauth/select/${encodeURIComponent(selectionId)}`, { instagramAccountId })).data;

export const disconnectInstagramIntegration = async (id: string) => {
  await api.delete(`/api/integrations/instagram/${id}`);
};
