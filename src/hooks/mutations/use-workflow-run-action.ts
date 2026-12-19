"use client";
import { runGroupKeys } from "@/api/run-groups";
import { actOnWorkflowRun, videoWorkflowKeys } from "@/api/video-workflow";
import { getErrorMessage } from "@/helpers/error-message";
import { showToast } from "@/helpers/toast";
import { reportWorkflowContentIssues } from "@/helpers/workflow-content-issues";
import { useMutation } from "@/hooks/mutations/use-mutation";
import { useAppQueryClient } from "@/hooks/use-query-client";

export const useWorkflowRunAction = () => {
  const client = useAppQueryClient();
  return useMutation({
    mutationFn: actOnWorkflowRun,
    onError: (error) => {
      reportWorkflowContentIssues(error);
      showToast("error", getErrorMessage(error));
    },
    onSuccess: (run, variables) => {
      client.setQueryData(videoWorkflowKeys.run(run.id), run);
      void client.invalidateQueries({ queryKey: videoWorkflowKeys.videos(run.id) });
      void client.invalidateQueries({ queryKey: videoWorkflowKeys.sceneVideos(run.id) });
      if (variables.action === "save_config" && run.runGroupId)
        void client.invalidateQueries({ queryKey: runGroupKeys.detail(run.runGroupId) });
    },
  });
};
