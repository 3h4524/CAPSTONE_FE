"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Bot, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverArrow, PopoverContent } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ASSISTANT_LAUNCHER_SIZE_PX, ASSISTANT_WORKFLOW_HINT_DURATION_MS } from "@/constants/assistant";
import { useAssistantLauncherDrag } from "@/hooks/use-assistant-launcher-drag";
import { useAssistantRunNudge } from "@/hooks/use-assistant-run-nudge";
import { useAssistantStore } from "@/stores/assistant";
import { useOnboardingGuideStore } from "@/stores/onboarding-guide";
import { cn } from "@/utils/cn";

import styles from "./assistant-launcher.module.css";

export const AssistantLauncher = () => {
  const { t } = useTranslation("common");
  const pathname = usePathname();
  const isOpen = useAssistantStore((state) => state.isOpen);
  const setOpen = useAssistantStore((state) => state.setOpen);
  const toggleOpen = useAssistantStore((state) => state.toggleOpen);
  const isReplying = useAssistantStore((state) => state.streamingMessageId !== null);
  const hasDismissedWorkflowHint = useAssistantStore((state) => state.hasDismissedWorkflowHint);
  const dismissWorkflowHint = useAssistantStore((state) => state.dismissWorkflowHint);
  const activeGuide = useOnboardingGuideStore((state) => state.activeGuide);
  const { position, handlers, consumeClick } = useAssistantLauncherDrag(pathname);
  const { nudge } = useAssistantRunNudge();
  const isWorkflowHintOpen = pathname === "/workflows" && activeGuide === null && !isOpen && !isReplying && !nudge && !hasDismissedWorkflowHint;
  const workflowHint = t("commons.assistant.workflowHint.title");

  useEffect(() => {
    if (!isWorkflowHintOpen) return;
    const timeout = window.setTimeout(dismissWorkflowHint, ASSISTANT_WORKFLOW_HINT_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [isWorkflowHintOpen, dismissWorkflowHint]);

  const handleClick = () => {
    if (consumeClick()) return;
    if (isWorkflowHintOpen) dismissWorkflowHint();
    toggleOpen();
  };

  const openFromHint = () => {
    dismissWorkflowHint();
    setOpen(true);
  };

  return (
    <TooltipProvider>
      <Popover open={isWorkflowHintOpen} onOpenChange={(open) => { if (!open) dismissWorkflowHint(); }}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverAnchor asChild>
              <Button
                type="button"
                size="icon"
                aria-label={t("commons.assistant.open")}
                aria-describedby={isReplying ? "assistant-launcher-busy" : undefined}
                variant="outline"
                className="fixed z-40 cursor-grab touch-none overflow-hidden rounded-full p-0 shadow-lg transition-none active:cursor-grabbing"
                style={{ right: position.right, bottom: position.bottom, width: ASSISTANT_LAUNCHER_SIZE_PX, height: ASSISTANT_LAUNCHER_SIZE_PX }}
                onClick={handleClick}
                {...handlers}
              >
                <Bot className={cn("text-primary size-6", isWorkflowHintOpen && styles.launcherNudge)} aria-hidden="true" />
                {isReplying ? (
                  <span id="assistant-launcher-busy" className="bg-primary ring-background absolute top-1.5 right-1.5 size-2.5 animate-pulse rounded-full ring-2">
                    <span className="sr-only">{t("commons.assistant.replying")}</span>
                  </span>
                ) : nudge ? (
                  <span className="ring-background absolute top-1.5 right-1.5 size-2.5 rounded-full bg-amber-500 ring-2">
                    <span className="sr-only">{nudge.label}</span>
                  </span>
                ) : null}
              </Button>
            </PopoverAnchor>
          </TooltipTrigger>
          {!isWorkflowHintOpen && <TooltipContent side="left">{nudge ? nudge.label : t("commons.assistant.launcherHint")}</TooltipContent>}
        </Tooltip>
        <PopoverContent
          aria-label={workflowHint}
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onFocusOutside={(event) => event.preventDefault()}
          className={cn(
            "text-popover-foreground w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border-0 bg-(--podi-hint-surface) p-3.5 shadow-[0_14px_34px_-15px_#17345273] ring-1 ring-[#d8e3f2] dark:ring-[#354c6c]",
            styles.workflowHint,
          )}
        >
          <PopoverArrow width={16} height={8} className="fill-(--podi-hint-surface)" aria-hidden="true" />
          <div className="relative flex items-start gap-2.5 pr-6">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e1ebf8] text-[#29486f] dark:bg-[#2e4667] dark:text-[#d6e8ff]" aria-hidden="true">
              <Bot className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[0.6875rem] leading-none font-semibold text-[#47658b] dark:text-[#abc5e9]">Podi</p>
              <p className="mt-1.5 text-sm leading-snug font-semibold tracking-tight text-balance">{workflowHint}</p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mt-0.5 -ml-2 h-7 gap-1 px-2 py-0 text-xs text-[#234a76] hover:translate-y-0 hover:bg-[#e3ecf8] active:scale-95 dark:text-[#c2dcff] dark:hover:bg-[#2b4465]"
                onClick={openFromHint}
              >
                {t("commons.assistant.workflowHint.action")}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="absolute -top-1 -right-1 size-7 text-[#516b8b] hover:translate-y-0 hover:bg-[#e3ecf8] dark:text-[#a9bed9] dark:hover:bg-[#2b4465]"
              aria-label={t("commons.assistant.workflowHint.dismiss")}
              onClick={dismissWorkflowHint}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </TooltipProvider>
  );
};
