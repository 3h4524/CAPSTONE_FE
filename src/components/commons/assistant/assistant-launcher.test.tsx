import { beforeEach, describe, expect, it, vi } from "vitest";

import { AssistantLauncher } from "@/components/commons/assistant/assistant-launcher";
import { ASSISTANT_LAUNCHER_STORAGE_KEY } from "@/constants/assistant";
import { useAssistantStore } from "@/stores/assistant";
import { useOnboardingGuideStore } from "@/stores/onboarding-guide";
import { usePathname } from "@/test/__mocks__/next/navigation";
import { renderWithQuery } from "@/test/render-with-query";
import { act, fireEvent, screen } from "@testing-library/react";

const launcher = () => screen.getByRole("button", { name: "Open Podi" });

const drag = (element: HTMLElement, from: [number, number], to: [number, number]) => {
  fireEvent.pointerDown(element, { clientX: from[0], clientY: from[1], button: 0, pointerId: 1 });
  fireEvent.pointerMove(element, { clientX: to[0], clientY: to[1], pointerId: 1 });
  fireEvent.pointerUp(element, { clientX: to[0], clientY: to[1], pointerId: 1 });
  fireEvent.click(element);
};

describe("AssistantLauncher", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAssistantStore.setState(useAssistantStore.getInitialState(), true);
    useOnboardingGuideStore.setState(useOnboardingGuideStore.getInitialState(), true);
    usePathname.mockReturnValue("/dashboard");
    window.innerWidth = 1000;
    window.innerHeight = 800;
  });

  it("opens the panel on a plain click", () => {
    renderWithQuery(<AssistantLauncher />);

    fireEvent.click(launcher());

    expect(useAssistantStore.getState().isOpen).toBe(true);
  });

  it("offers help when entering the workflow page and opens Podi from the hint", () => {
    const { rerender } = renderWithQuery(<AssistantLauncher />);
    expect(screen.queryByRole("button", { name: "Ask Podi" })).not.toBeInTheDocument();

    usePathname.mockReturnValue("/workflows");
    rerender(<AssistantLauncher />);
    expect(screen.getByRole("dialog", { name: "Not sure where to start?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask Podi" }));

    expect(useAssistantStore.getState().isOpen).toBe(true);
    act(() => useAssistantStore.getState().setOpen(false));
    expect(screen.queryByRole("button", { name: "Ask Podi" })).not.toBeInTheDocument();
  });

  it("dismisses the workflow hint without opening the panel", () => {
    usePathname.mockReturnValue("/workflows");
    const { rerender } = renderWithQuery(<AssistantLauncher />);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss Podi’s workflow tip" }));
    usePathname.mockReturnValue("/dashboard");
    rerender(<AssistantLauncher />);
    usePathname.mockReturnValue("/workflows");
    rerender(<AssistantLauncher />);

    expect(useAssistantStore.getState().isOpen).toBe(false);
    expect(screen.queryByRole("button", { name: "Ask Podi" })).not.toBeInTheDocument();
  });

  it("waits for the workflow guide to close before offering help", () => {
    usePathname.mockReturnValue("/workflows");
    useOnboardingGuideStore.getState().start("workflows");
    renderWithQuery(<AssistantLauncher />);

    expect(screen.queryByRole("button", { name: "Ask Podi" })).not.toBeInTheDocument();
    act(() => useOnboardingGuideStore.getState().stop());
    expect(screen.getByRole("button", { name: "Ask Podi" })).toBeInTheDocument();
  });

  it("automatically dismisses the workflow hint after five seconds", () => {
    vi.useFakeTimers();
    try {
      usePathname.mockReturnValue("/workflows");
      renderWithQuery(<AssistantLauncher />);

      act(() => vi.advanceTimersByTime(4_999));
      expect(screen.getByRole("button", { name: "Ask Podi" })).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(1));
      expect(screen.queryByRole("button", { name: "Ask Podi" })).not.toBeInTheDocument();
      expect(useAssistantStore.getState().isOpen).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("starts in the bottom-right corner", () => {
    renderWithQuery(<AssistantLauncher />);

    expect(launcher()).toHaveStyle({ right: "16px", bottom: "16px" });
  });

  it("moves with the pointer and does not open the panel after a drag", () => {
    renderWithQuery(<AssistantLauncher />);

    drag(launcher(), [900, 700], [800, 600]);

    expect(launcher()).toHaveStyle({ right: "116px", bottom: "116px" });
    expect(useAssistantStore.getState().isOpen).toBe(false);
  });

  it("treats a tiny movement as a click", () => {
    renderWithQuery(<AssistantLauncher />);

    drag(launcher(), [900, 700], [901, 701]);

    expect(useAssistantStore.getState().isOpen).toBe(true);
    expect(launcher()).toHaveStyle({ right: "16px", bottom: "16px" });
  });

  it("cannot be dragged outside the viewport", () => {
    renderWithQuery(<AssistantLauncher />);

    drag(launcher(), [900, 700], [5000, 5000]);

    expect(launcher()).toHaveStyle({ right: "8px", bottom: "8px" });
  });

  it("remembers the position after a drag", () => {
    renderWithQuery(<AssistantLauncher />);

    drag(launcher(), [900, 700], [800, 600]);

    expect(JSON.parse(window.localStorage.getItem(ASSISTANT_LAUNCHER_STORAGE_KEY) ?? "null")).toEqual({ right: 116, bottom: 116 });
  });

  it("restores a saved position on mount", () => {
    window.localStorage.setItem(ASSISTANT_LAUNCHER_STORAGE_KEY, JSON.stringify({ right: 200, bottom: 120 }));

    renderWithQuery(<AssistantLauncher />);

    expect(launcher()).toHaveStyle({ right: "200px", bottom: "120px" });
  });

  it("moves with Shift+Arrow keys for keyboard users", () => {
    renderWithQuery(<AssistantLauncher />);

    fireEvent.keyDown(launcher(), { key: "ArrowUp", shiftKey: true });

    expect(launcher()).toHaveStyle({ bottom: "32px" });
  });

  it("ignores the secondary mouse button", () => {
    renderWithQuery(<AssistantLauncher />);

    fireEvent.pointerDown(launcher(), { clientX: 900, clientY: 700, button: 2, pointerId: 1 });
    fireEvent.pointerMove(launcher(), { clientX: 800, clientY: 600, pointerId: 1 });

    expect(launcher()).toHaveStyle({ right: "16px", bottom: "16px" });
  });

  it("shows a busy indicator while a reply streams and hides it when idle", () => {
    useAssistantStore.setState({ streamingMessageId: "a-1" });
    renderWithQuery(<AssistantLauncher />);

    expect(launcher()).toHaveAccessibleDescription("Podi is replying");

    act(() => useAssistantStore.setState({ streamingMessageId: null }));

    expect(screen.queryByText("Podi is replying")).not.toBeInTheDocument();
  });
});

