"use client";

import { listAiVideoBackgrounds, videoWorkflowKeys } from "@/api/video-workflow";
import { useQuery } from "@/hooks/queries/use-query";

export const useAiVideoBackgrounds = () =>
  useQuery({
    queryKey: videoWorkflowKeys.aiBackgrounds(),
    queryFn: listAiVideoBackgrounds,
    staleTime: 60 * 60_000,
  });
