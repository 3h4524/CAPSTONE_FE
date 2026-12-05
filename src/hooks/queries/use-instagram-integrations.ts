"use client";

import { instagramIntegrationKeys, listInstagramIntegrations } from "@/api/instagram";
import { useQuery } from "@/hooks/queries/use-query";

export const useInstagramIntegrations = (userId?: string) =>
  useQuery({
    queryKey: instagramIntegrationKeys.list(userId ?? ""),
    queryFn: () => listInstagramIntegrations(),
    enabled: Boolean(userId),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    suppressErrorToast: true,
  });
