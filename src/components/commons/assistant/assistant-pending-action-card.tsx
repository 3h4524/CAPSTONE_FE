"use client";

import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";

import { AssistantChip } from "@/components/commons/assistant/assistant-chip";
import { AssistantNavigateChip } from "@/components/commons/assistant/assistant-navigate-chip";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { toAssistantUiMessage } from "@/helpers/assistant-messages";
import { formatActionTimeLeft, getConflictedActionStatus, getPendingActionLink } from "@/helpers/assistant-pending-action";
import { getErrorMessage } from "@/helpers/error-message";
import { showToast } from "@/helpers/toast";
import { useConfirmAssistantAction } from "@/hooks/mutations/use-confirm-assistant-action";
import { useRejectAssistantAction } from "@/hooks/mutations/use-reject-assistant-action";
import { useAssistantActionCountdown } from "@/hooks/use-assistant-action-countdown";
import { useRefreshAssistantPendingActions } from "@/hooks/use-refresh-assistant-pending-actions";
import { useSettleAssistantClientAction } from "@/hooks/use-settle-assistant-client-action";
import { useAssistantStore } from "@/stores/assistant";
import { useAssistantRunNudgeStore } from "@/stores/assistant-run-nudge";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowCommandStore } from "@/stores/workflow-command";
import type { AssistantActionResult, AssistantPendingAction } from "@/types/assistant";



type AssistantPendingActionCardProps = {
  action: AssistantPendingAction;
};

export const AssistantPendingActionCard = ({ action }: AssistantPendingActionCardProps) => {
  const { t } = useTranslation("common");
  const pathname = usePathname();
  const openWorkflowId = useWorkflowStore((state) => state.workflowId);
  const requestCommand = useWorkflowCommandStore((state) => state.request);
  const watchRun = useAssistantRunNudgeStore((state) => state.watch);
  const settleClientAction = useSettleAssistantClientAction();
  const conversationId = useAssistantStore((state) => state.conversationId ?? state.selectedConversationId);
  const upsertPendingAction = useAssistantStore((state) => state.upsertPendingAction);
  const appendMessage = useAssistantStore((state) => state.appendMessage);
  const refreshPendingActions = useRefreshAssistantPendingActions();
  const { mutate: confirmAction, isPending: isConfirming } = useConfirmAssistantAction();
  const { mutate: rejectAction, isPending: isRejecting } = useRejectAssistantAction();
  const { remainingMs, isExpired } = useAssistantActionCountdown(action.expiresAt, action.status === "pending");
  const status = action.status === "pending" && isExpired ? "expired" : action.status;
  const link = getPendingActionLink(action);
  const isBusy = isConfirming || isRejecting;

  const applyResult = (result: AssistantActionResult) => {
    upsertPendingAction(result.action);
    appendMessage(toAssistantUiMessage(result.message));
  };

  const continueRunIfReady = (executed: AssistantPendingAction) => {
    if ((action.toolName !== "review_designs" && action.toolName !== "review_mockups") || executed.status !== "executed") return;
    if (pathname !== "/workflows" || !openWorkflowId) return;
    for (const message of [...useAssistantStore.getState().messages].reverse()) {
      for (const candidate of message.clientActions) {
        if (candidate.kind !== "continue_run" || candidate.payload.workflowId !== openWorkflowId) continue;
        if ((message.clientActionStates[candidate.id] ?? "idle") !== "idle") continue;
        const { stage, batchJobId, runGroupId, runId } = candidate.payload;
        requestCommand({ id: candidate.id, workflowId: candidate.payload.workflowId, kind: "continue", stage, batchJobId, runGroupId, runId });
        watchRun(candidate.payload.workflowId);
        settleClientAction(message.id, candidate.id, "applied");
        return;
      }
    }
  };

  const handleConfirmSuccess = (result: AssistantActionResult) => {
    applyResult(result);
    continueRunIfReady(result.action);
  };

  const handleError = (error: unknown) => {
    showToast("error", getErrorMessage(error));
    const conflictedStatus = getConflictedActionStatus(error);
    if (conflictedStatus === null) return;
    upsertPendingAction({ ...action, status: conflictedStatus });
    refreshPendingActions(conversationId);
  };

  return (
    <Card className="gap-2 py-3">
      <CardHeader className="gap-1 px-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-sm">{action.title}</CardTitle>
          <Badge variant={status === "failed" ? "destructive" : "secondary"}>{t(`commons.assistant.actionStatuses.${status}`)}</Badge>
        </div>
        <CardDescription className="text-xs">{action.summary}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2 px-3">
        {status === "pending" ? (
          <>
            <AssistantChip
              label={t("commons.popup.confirm")}
              variant="default"
              disabled={isBusy}
              onClick={() => confirmAction(action.id, { onSuccess: handleConfirmSuccess, onError: handleError })}
            />
            <AssistantChip
              label={t("commons.popup.cancel")}
              variant="ghost"
              disabled={isBusy}
              onClick={() => rejectAction(action.id, { onSuccess: applyResult, onError: handleError })}
            />
            {remainingMs === null ? null : (
              <span className="text-muted-foreground text-xs">{formatActionTimeLeft(remainingMs)}</span>
            )}
          </>
        ) : null}
        {status === "executing" ? <Spinner className="size-4" /> : null}
        {status === "failed" && action.errorMessage ? <p className="text-destructive text-xs">{action.errorMessage}</p> : null}
        {link ? <AssistantNavigateChip payload={link} /> : null}
      </CardContent>
    </Card>
  );
};
