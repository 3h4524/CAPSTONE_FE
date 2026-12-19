"use client";

import { useSearchParams } from "next/navigation";

import { getRunGroup, runGroupKeys } from "@/api/run-groups";
import { RUN_GROUP_PARAM } from "@/constants/run-group";
import { useQuery } from "@/hooks/queries/use-query";
import { useRunGroupLive } from "@/stores/run-group-live";
import type { RunGroup } from "@/types/video-workflow";

export const ACTIVE_RUN_GROUP_STATUSES: RunGroup["status"][] = ["waiting_for_targets", "running"];

/** Polling while the hub is down; with the hub connected, changes arrive as events. */
const FALLBACK_POLL_MS = 15_000;

/**
 * A slower look while the hub is connected: an event can be missed (a step finished by another server sharing the
 * database, or sent while the page was reconnecting), and the batch would otherwise show its last state until a reload.
 */
const LIVE_POLL_MS = 30_000;

/** How often an open batch is read again: only while it is still going. */
export const runGroupPollMs = (group: RunGroup | undefined, live: boolean) =>
  group && (ACTIVE_RUN_GROUP_STATUSES.includes(group.status) ||
    (group.status === "completed" && group.targets?.some(target => target.listing?.status === "running")))
    ? (live ? LIVE_POLL_MS : FALLBACK_POLL_MS) : false;

export const useRunGroupId = () => useSearchParams().get(RUN_GROUP_PARAM);

export const useRunGroup = (groupId: string | null) => {
  const live = useRunGroupLive((state) => Boolean(groupId) && state.connectedGroupId === groupId);
  return useQuery({
    queryKey: runGroupKeys.detail(groupId),
    queryFn: () => getRunGroup(groupId!),
    enabled: Boolean(groupId),
    staleTime: 0,
    refetchInterval: (query) => runGroupPollMs(query.state.data, live),
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
};
