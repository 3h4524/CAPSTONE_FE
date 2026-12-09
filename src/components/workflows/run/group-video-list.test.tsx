import { beforeEach, describe, expect, it, vi } from "vitest";

import { GroupVideoList } from "@/components/workflows/run/group-video-list";
import { groupVideoState } from "@/hooks/queries/use-group-videos";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunViewStore } from "@/stores/workflow-run-view";
import { buildWorkflowNode } from "@/test/factories";
import type { PromoVideo, RunGroup, RunGroupTarget } from "@/types/video-workflow";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  group: null as RunGroup | null,
  runId: null as string | null,
  selectRun: vi.fn(),
  listRunVideos: vi.fn(),
  getWorkflowRun: vi.fn(),
  act: vi.fn(),
  approveAsync: vi.fn(),
  download: vi.fn(),
  continueReview: vi.fn(),
}));

vi.mock("@/hooks/queries/use-run-group", () => ({
  useRunGroupId: () => mocks.group?.id ?? null,
  useRunGroup: () => ({ data: mocks.group }),
}));
vi.mock("@/hooks/use-workflow-runtime", () => ({
  useWorkflowRuntime: () => ({ runId: mocks.runId, selectRun: mocks.selectRun }),
}));
vi.mock("@/hooks/mutations/use-workflow-run-action", () => ({
  useWorkflowRunAction: () => ({ mutate: mocks.act, mutateAsync: mocks.approveAsync }),
}));
vi.mock("@/hooks/mutations/use-run-group-actions", () => ({
  useContinueRunGroupReview: () => ({ mutate: mocks.continueReview, isPending: false }),
}));
vi.mock("@/hooks/mutations/use-media-download", () => ({
  useMediaDownload: () => ({ mutate: mocks.download, isPending: false }),
}));
vi.mock("@/components/workflows/media/composed-video-preview", () => ({
  ComposedVideoPreview: ({ video, maxHeightRem }: { video: PromoVideo; maxHeightRem: number }) =>
    <div data-testid="composed-preview" data-video-id={video.id} data-max-height={maxHeightRem} />,
}));
vi.mock("@/api/video-workflow", () => ({
  listRunVideos: mocks.listRunVideos,
  getWorkflowRun: mocks.getWorkflowRun,
  videoWorkflowKeys: { videos: (id: string | null) => ["workflow-videos", id], run: (id: string | null) => ["workflow-run", id] },
}));

const target = (index: number, runStatus: string, progress = 0, currentStep = "generate-video"): RunGroupTarget => ({
  key: `p:d${index}`, productId: "p", productName: `Tee ${index + 1}`, productType: "tshirt", artworkGroupKey: `d${index}`,
  designLabel: "Design 1", previewUrl: null, mockupCount: 1, approvedCount: 1, pendingCount: 0, selected: true,
  hasOverride: false, scenes: [], warnings: [], resolveError: null, runId: `run-${index}`, runStatus,
  currentStep, stage: null, progress, runError: null, config: null, hasOwnConfig: false,
});

const group = (targets: RunGroupTarget[]): RunGroup => ({
  id: "group", workflowId: "wf", batchId: "batch", batchJobId: null, status: "running", revision: 1, workflowRevision: 1,
  createdAt: "", maximumTargets: 10, selectedCount: targets.length,
  progress: { total: targets.length, queued: 0, running: 0, waitingForReview: 0, completed: 0, failed: 0, cancelled: 0, waitingForInput: 0 },
  targets,
});

const withQuery = (node: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.runId = null;
  useWorkflowStore.setState({ workflowId: "wf", nodes: [], selectedNodeIds: [] });
  useWorkflowRunViewStore.getState().resetForRun();
  mocks.listRunVideos.mockResolvedValue([{ id: "v", version: 2, thumbnailUrl: "/thumb.png", outputFormat: "square", reviewRevision: 4 } as PromoVideo]);
});

describe("groupVideoState", () => {
  it("names each state of a design's video", () => {
    expect(groupVideoState(target(0, "waiting_for_review"))).toBe("review");
    expect(groupVideoState(target(0, "completed"))).toBe("approved");
    expect(groupVideoState(target(0, "queued"))).toBe("queued");
    expect(groupVideoState(target(0, "running"))).toBe("processing");
    expect(groupVideoState(target(0, "failed"))).toBe("stopped");
  });

  it("keeps an approved video approved while its ZIP is exported", () => {
    expect(groupVideoState(target(0, "running", 30, "export-zip"))).toBe("approved");
  });

  // Push to Printify runs beside the video: a run failed by Printify still has its video made and approved.
  it("reads the video's own status, not a run failed by Push to Printify", () => {
    expect(groupVideoState({ ...target(0, "failed"), videoStatus: "completed" })).toBe("approved");
    expect(groupVideoState({ ...target(0, "running"), videoStatus: "failed" })).toBe("stopped");
  });
});

describe("GroupVideoList", () => {
  it("lists every design's video with where it is, and says how far the review is", () => {
    mocks.group = group([target(0, "completed"), target(1, "waiting_for_review"), target(2, "running", 42.6), target(3, "queued")]);
    withQuery(<GroupVideoList />);

    expect(screen.getByText("1 of 4 approved · 1 waiting for you")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    const list = within(screen.getByRole("list"));
    expect(list.getByText("Rendering 43%")).toBeInTheDocument();
    expect(list.getByText("To review")).toBeInTheDocument();
    expect(list.getByText("Approved")).toBeInTheDocument();
  });

  it("filters to the videos waiting for review", async () => {
    mocks.group = group([target(0, "completed"), target(1, "waiting_for_review"), target(2, "running", 10)]);
    withQuery(<GroupVideoList />);

    await userEvent.click(screen.getByRole("button", { name: /To review/, pressed: false }));

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByText("Tee 2")).toBeInTheDocument();
  });

  it("opens a video's run when it is chosen and marks the open one", async () => {
    mocks.group = group([target(0, "completed"), target(1, "waiting_for_review")]);
    mocks.runId = "run-0";
    withQuery(<GroupVideoList />);

    expect(screen.getByRole("button", { name: /Tee 1/ })).toHaveAttribute("aria-current", "true");
    await userEvent.click(screen.getByRole("button", { name: /Tee 2/ }));
    expect(mocks.selectRun).toHaveBeenCalledWith("run-1");
  });

  it("steps to the next video waiting for review", async () => {
    mocks.group = group([target(0, "waiting_for_review"), target(1, "completed"), target(2, "waiting_for_review")]);
    mocks.runId = "run-0";
    withQuery(<GroupVideoList />);

    await userEvent.click(screen.getByRole("button", { name: "Review next" }));

    expect(mocks.selectRun).toHaveBeenCalledWith("run-2");
  });

  it("offers no next video when nothing else waits", () => {
    mocks.group = group([target(0, "waiting_for_review"), target(1, "completed")]);
    mocks.runId = "run-0";
    withQuery(<GroupVideoList />);

    expect(screen.queryByRole("button", { name: "Review next" })).not.toBeInTheDocument();
  });

  it.each(["approved", "rejected"])("opens the clicked %s video's enlarged player and restores focus on close", async (approvalStatus) => {
    mocks.group = group([target(0, "completed"), target(1, "completed")]);
    mocks.listRunVideos.mockImplementation((id: string) => Promise.resolve([{
      id: `video-${id}`, runId: id, version: 2, thumbnailUrl: "/thumb.png", previewUrl: `/${id}.mp4`,
      width: 1080, height: 1920, approvalStatus, reviewRevision: 4,
    } as PromoVideo]));
    withQuery(<GroupVideoList />);
    const card = await screen.findByRole("button", { name: /Tee 2.*Version 2/ });
    await userEvent.click(card);

    const dialog = screen.getByRole("dialog", { name: "Tee 2" });
    const player = dialog.querySelector("video")!;
    expect(player).toHaveAttribute("src", "/run-1.mp4");
    expect(player).toHaveAttribute("controls");
    expect(player).toHaveAttribute("playsinline");
    expect(within(dialog).getByText("Design 1 · Version 2")).toBeInTheDocument();
    expect(mocks.selectRun).toHaveBeenCalledWith("run-1");

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(card).toHaveFocus();
    expect(player).not.toBeInTheDocument();
  });

  it("opens the composed preview when the video has scenes but no MP4 yet", async () => {
    mocks.group = group([target(0, "waiting_for_review")]);
    mocks.listRunVideos.mockResolvedValue([{
      id: "composed-video", runId: "run-0", version: 3, width: 1920, height: 1080,
      mode: "standard", template: "product_showcase", reviewRevision: 1, status: "ready",
      previewUrl: null, thumbnailUrl: null, qa: {}, scenes: [], outputFormat: "landscape", aspectRatio: "16:9",
      preview: { storyboard: { template: "product_showcase", templateVersion: 2, durationSeconds: 3,
        outputDurationFrames: 90, productType: "tshirt", fingerprint: "composed", outputFormat: "landscape",
        width: 1920, height: 1080, aspectRatio: "16:9", scenes: [] }, sources: {}, clips: {} }, approvalStatus: "pending",
    } satisfies PromoVideo]);
    withQuery(<GroupVideoList />);
    await userEvent.click(await screen.findByRole("button", { name: /Tee 1.*Version 3/ }));

    const dialog = screen.getByRole("dialog", { name: "Tee 1" });
    expect(within(dialog).getByTestId("composed-preview")).toHaveAttribute("data-video-id", "composed-video");
    expect(within(dialog).getByTestId("composed-preview")).toHaveAttribute("data-max-height", "40");
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("composed-preview")).not.toBeInTheDocument();
  });

  it("keeps a queued card selectable without opening a video preview", async () => {
    mocks.group = group([target(0, "queued")]);
    withQuery(<GroupVideoList />);
    await userEvent.click(screen.getByRole("button", { name: /Tee 1.*Design 1/ }));
    expect(mocks.selectRun).toHaveBeenCalledWith("run-0");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("GroupVideoList approval", () => {
  const waitingRun = (videoId: string) => ({
    id: "run-1", revision: 9, status: "waiting_for_review", nodes: [{ nodeType: "review-video", output: { videoId } }],
  });

  it("approves only remaining videos using their fresh review revisions", async () => {
    mocks.group = group([target(0, "waiting_for_review"), target(1, "waiting_for_review"), target(2, "waiting_for_review")]);
    mocks.listRunVideos.mockImplementation((id: string) => Promise.resolve([{
      id: `v-${id}`, version: 2, outputFormat: "square", reviewRevision: 12,
      approvalStatus: id === "run-1" ? "rejected" : id === "run-2" ? "approved" : "pending",
    }]));
    mocks.getWorkflowRun.mockImplementation((id: string) => Promise.resolve({ ...waitingRun(`v-${id}`), id, revision: 16 }));
    mocks.approveAsync.mockResolvedValue({});
    withQuery(<GroupVideoList />);

    const approveAll = await screen.findByRole("button", { name: "Approve all remaining (1)" });
    await vi.waitFor(() => expect(approveAll).toBeEnabled());
    await userEvent.click(approveAll);

    await vi.waitFor(() => expect(mocks.approveAsync).toHaveBeenCalledExactlyOnceWith({
      runId: "run-0", expectedRevision: 16, action: "approve_video", videoId: "v-run-0", reviewRevision: 12,
    }));
    expect(mocks.continueReview).not.toHaveBeenCalled();
  });

  it("does not bulk approve a video replaced since the list loaded", async () => {
    mocks.group = group([target(0, "waiting_for_review")]);
    mocks.getWorkflowRun.mockResolvedValue(waitingRun("a-new-video"));
    withQuery(<GroupVideoList />);
    const approveAll = await screen.findByRole("button", { name: "Approve all remaining (1)" });
    await vi.waitFor(() => expect(approveAll).toBeEnabled());
    await userEvent.click(approveAll);

    await vi.waitFor(() => expect(mocks.getWorkflowRun).toHaveBeenCalled());
    expect(mocks.approveAsync).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("approves the video waiting for review, on the run's current revision", async () => {
    mocks.group = group([target(0, "completed"), target(1, "waiting_for_review")]);
    mocks.getWorkflowRun.mockResolvedValue(waitingRun("v"));
    withQuery(<GroupVideoList />);

    const approve = await screen.findAllByRole("button", { name: "Approve video" });
    await userEvent.click(approve[1]!);

    await vi.waitFor(() =>
      expect(mocks.act).toHaveBeenCalledWith(
        { runId: "run-1", expectedRevision: 9, action: "approve_video", videoId: "v", reviewRevision: 4 },
        expect.anything()
      )
    );
  });

  it("rejects the video waiting for review", async () => {
    mocks.group = group([target(0, "waiting_for_review")]);
    mocks.getWorkflowRun.mockResolvedValue(waitingRun("v"));
    withQuery(<GroupVideoList />);

    await userEvent.click(await screen.findByRole("button", { name: "Reject video" }));

    await vi.waitFor(() =>
      expect(mocks.act).toHaveBeenCalledWith(expect.objectContaining({ action: "reject_video", videoId: "v" }), expect.anything())
    );
  });

  const decided = (approvalStatus: string) =>
    mocks.listRunVideos.mockResolvedValue([{ id: "v", version: 2, thumbnailUrl: "/thumb.png", outputFormat: "square", reviewRevision: 5, approvalStatus } as PromoVideo]);

  it("shows a rejected video as rejected and lets the decision change before Continue", async () => {
    decided("rejected");
    mocks.group = group([target(0, "waiting_for_review")]);
    withQuery(<GroupVideoList />);

    const list = within(screen.getByRole("list"));
    expect(await list.findByText("Rejected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject video" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Reject video" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve video" })).toBeEnabled();
  });

  it("shows an approved video still waiting for Continue as approved, and lets it be rejected", async () => {
    decided("approved");
    mocks.group = group([target(0, "waiting_for_review")]);
    withQuery(<GroupVideoList />);

    expect(await within(screen.getByRole("list")).findByText("Approved")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve video" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject video" })).toBeEnabled();
  });

  it("continues once every video is approved or rejected", async () => {
    decided("approved");
    mocks.group = group([target(0, "waiting_for_review"), target(1, "waiting_for_review")]);
    withQuery(<GroupVideoList />);

    const goOn = screen.getByRole("button", { name: "Continue" });
    await vi.waitFor(() => expect(goOn).toBeEnabled());
    await userEvent.click(goOn);

    expect(mocks.continueReview).toHaveBeenCalledWith({ groupId: "group", expectedRevision: 1 }, expect.anything());
  });

  it("closes review and resumes camera follow only after Continue succeeds", async () => {
    decided("approved");
    mocks.group = group([target(0, "waiting_for_review")]);
    useWorkflowStore.setState({
      nodes: [buildWorkflowNode({ id: "review", data: { type: "review-video", label: "Review", config: {}, status: "waiting_for_review" } })],
      selectedNodeIds: ["review"],
    });
    useWorkflowRunViewStore.setState({ followPaused: true, panelsRevealed: true });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["workflow-run", "run-0"], {});
    render(<QueryClientProvider client={client}><GroupVideoList /></QueryClientProvider>);
    const goOn = screen.getByRole("button", { name: "Continue" });
    await vi.waitFor(() => expect(goOn).toBeEnabled());
    await userEvent.click(goOn);

    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["review"]);
    expect(useWorkflowRunViewStore.getState()).toMatchObject({ followPaused: true, panelsRevealed: true });
    act(() => mocks.continueReview.mock.calls[0]![1].onSuccess());

    expect(useWorkflowStore.getState().selectedNodeIds).toEqual([]);
    expect(useWorkflowRunViewStore.getState()).toMatchObject({ followPaused: false, panelsRevealed: false });
    expect(client.getQueryState(["workflow-run", "run-0"])?.isInvalidated).toBe(true);
  });

  it("keeps another panel open if selection changes before Continue succeeds", async () => {
    decided("approved");
    mocks.group = group([target(0, "waiting_for_review")]);
    useWorkflowStore.setState({
      nodes: [buildWorkflowNode({ id: "review", data: { type: "review-video", label: "Review", config: {}, status: "waiting_for_review" } })],
      selectedNodeIds: ["review"],
    });
    useWorkflowRunViewStore.setState({ followPaused: true, panelsRevealed: true });
    withQuery(<GroupVideoList />);
    const goOn = screen.getByRole("button", { name: "Continue" });
    await vi.waitFor(() => expect(goOn).toBeEnabled());
    await userEvent.click(goOn);
    act(() => useWorkflowStore.getState().selectNode("other"));
    act(() => mocks.continueReview.mock.calls[0]![1].onSuccess());

    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["other"]);
    expect(useWorkflowRunViewStore.getState()).toMatchObject({ followPaused: true, panelsRevealed: true });
  });

  it("holds Continue until every video is decided", () => {
    mocks.group = group([target(0, "waiting_for_review")]);
    withQuery(<GroupVideoList />);

    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(screen.getByText("Approve or reject every video, then Continue.")).toBeInTheDocument();
  });

  it("holds Continue while a video is still being made", () => {
    decided("approved");
    mocks.group = group([target(0, "waiting_for_review"), target(1, "running", 40)]);
    withQuery(<GroupVideoList />);

    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(screen.getByText("Continue once every video has been made.")).toBeInTheDocument();
  });

  it("keeps a rejected video rejected and locked after Continue", async () => {
    decided("rejected");
    const step = (status: string) => ({ status, stage: null, progress: 0, error: null });
    mocks.group = group([{ ...target(0, "running", 30, "export-zip"), generateVideo: step("succeeded"),
      reviewVideo: step("succeeded"), exportZip: step("running") }]);
    withQuery(<GroupVideoList />);

    expect(await within(screen.getByRole("list")).findByText("Rejected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve video" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject video" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("downloads a finished video's MP4, approved or still waiting for review", async () => {
    mocks.listRunVideos.mockResolvedValue([{ id: "v", version: 2, thumbnailUrl: "/thumb.png", previewUrl: "/video.mp4", outputFormat: "square", reviewRevision: 4 } as PromoVideo]);
    mocks.group = group([target(0, "completed"), target(1, "waiting_for_review")]);
    withQuery(<GroupVideoList />);

    await vi.waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Download video" }).every((button) => !(button as HTMLButtonElement).disabled)).toBe(true)
    );
    await userEvent.click(screen.getAllByRole("button", { name: "Download video" })[1]!);

    expect(mocks.download).toHaveBeenCalledWith({ id: "v", zip: false }, expect.anything());
  });

  it("offers no download before a video is rendered", () => {
    mocks.group = group([target(0, "running", 10)]);
    withQuery(<GroupVideoList />);

    expect(screen.getByRole("button", { name: "Download video" })).toBeDisabled();
  });

  it("does not offer a decision on a video that is not waiting for review", () => {
    mocks.group = group([target(0, "completed"), target(1, "running", 10)]);
    withQuery(<GroupVideoList />);

    const approve = screen.getAllByRole("button", { name: "Approve video" });
    expect(approve[0]).toHaveAttribute("aria-pressed", "true");
    for (const button of [...approve, ...screen.getAllByRole("button", { name: "Reject video" })]) expect(button).toBeDisabled();
  });
});
