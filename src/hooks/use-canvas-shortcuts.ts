"use client";

import { useEffect, useRef } from "react";

import { showWorkflowActionToast } from "@/helpers/toast";
import { useWorkflowStore } from "@/stores/workflow";

const CANVAS_SELECTOR = ".react-flow";

type CanvasShortcutsProps = {
  saveWorkflow: () => void;
};

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], .nokey'));

const isOutsideCanvas = (target: EventTarget | null) => {
  if (!(target instanceof Element)) return true;
  if (target.closest('[role="dialog"], [role="alertdialog"], dialog')) return true;
  return !target.closest(CANVAS_SELECTOR);
};

export const useCanvasShortcuts = ({ saveWorkflow }: CanvasShortcutsProps) => {
  const canvasFocused = useRef(false);

  useEffect(() => {
    const trackFocus = (event: Event) => {
      const target = event.composedPath()[0] ?? event.target;
      canvasFocused.current = !isEditableTarget(target) && !isOutsideCanvas(target);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const target = event.composedPath()[0] ?? event.target;
      const { clearSelection, clipboard, copySelectedNodes, duplicateSelectedNodes, isRunning, pasteNodes, redo, removeSelectedElements, selectAllNodes, selectedNodeIds, undo } =
        useWorkflowStore.getState();
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!(target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"], dialog'))) saveWorkflow();
        return;
      }
      // Text, settings and dialogs own their keys; graph shortcuts only run with focus on the canvas.
      // Deleting a focused node moves focus to body; keep Undo available until the user leaves the canvas.
      if (!canvasFocused.current || isEditableTarget(target) || (target !== document.body && isOutsideCanvas(target))) return;
      if (!modifier && !event.altKey && (event.key === "Delete" || event.key === "Backspace")) {
        if (!isRunning) {
          event.preventDefault();
          removeSelectedElements();
        }
        return;
      }
      if (modifier && event.key.toLowerCase() === "a") {
        event.preventDefault();
        selectAllNodes();
        return;
      }
      // With no node selected, or with text selected on the page, Ctrl+C copies as it always does.
      if (modifier && event.key.toLowerCase() === "c" && selectedNodeIds.length > 0 && !window.getSelection()?.toString()) {
        event.preventDefault();
        copySelectedNodes();
        showWorkflowActionToast("success", `Copied ${selectedNodeIds.length} node${selectedNodeIds.length === 1 ? "" : "s"}. Paste them with Ctrl+V.`);
        return;
      }
      if (modifier && event.key.toLowerCase() === "v" && clipboard) {
        event.preventDefault();
        if (!isRunning) pasteNodes();
        return;
      }
      if (modifier && event.key.toLowerCase() === "d") {
        event.preventDefault();
        if (!isRunning) duplicateSelectedNodes();
        return;
      }
      if (modifier && (event.key.toLowerCase() === "y" || (event.shiftKey && event.key.toLowerCase() === "z"))) {
        event.preventDefault();
        if (!isRunning) redo();
        return;
      }
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (!isRunning) undo();
        return;
      }
      if (event.key === "Escape" && !modifier) clearSelection();
    };
    window.addEventListener("pointerdown", trackFocus, true);
    window.addEventListener("focusin", trackFocus, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", trackFocus, true);
      window.removeEventListener("focusin", trackFocus, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [saveWorkflow]);
};
