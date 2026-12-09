import { PAGE_GUIDE_VERSIONS } from "@/constants/onboarding";
import { LEGACY_EXPORT_WORKFLOW_DEFINITION } from "@/constants/workflow";
import { expect, type Page, test } from "@playwright/test";

const workflowId = "b6b8e5f2-9c68-4d31-b8ab-26f56ef03323";
const jobId = "0a4b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const groupId = "2a4b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const batchId = "5b1f0d6a-2f0e-4b1e-9a57-3c1f2f7a9d10";
const productId = "8346cc30-bc31-49b0-8f56-759092539a0a";
const runId = "650bb1e2-e1a2-4215-a710-02e593b67769";

const fixture = async (page: Page, reviewVideo: boolean) => {
  const cookieUrl = new URL("/", test.info().project.use.baseURL!);
  cookieUrl.protocol = "https:";
  await page.context().addCookies([{ name: "__Host-apcs_refresh", value: "review-ui-fixture", url: cookieUrl.href,
    httpOnly: true, secure: true, sameSite: "Lax" }]);
  const definition = structuredClone(LEGACY_EXPORT_WORKFLOW_DEFINITION);
  definition.nodes.find(node => node.type === "product-input")!.config = { batchId, productId: "" };
  const workflow = { id: workflowId, name: "Review consistency", revision: 4, nodeCount: definition.nodes.length,
    description: "", createdAt: "2026-10-05T00:00:00Z", updatedAt: "2026-10-05T00:00:00Z", definition };
  const targets = Array.from({ length: 12 }, (_, index) => ({
    key: `design-${index}`, productId, productName: "Summer collection", productType: "tshirt", artworkGroupKey: `design-${index}`,
    designLabel: `Design ${index + 1}`, previewUrl: "/fixture-mockup.svg", mockupCount: 1, approvedCount: 0, pendingCount: 1,
    selected: false, hasOverride: false, config: null, hasOwnConfig: false, scenes: [], warnings: [], resolveError: null,
    runId: reviewVideo ? runId : null, runStatus: reviewVideo ? "waiting_for_review" : null,
    currentStep: reviewVideo ? "review-video" : null, stage: null, progress: 100, runError: null,
  }));
  const group = { id: groupId, workflowId, batchId, batchJobId: jobId, status: reviewVideo ? "running" : "waiting_for_targets",
    revision: 4, workflowRevision: 4, createdAt: "2026-10-05T00:00:00Z", maximumTargets: 20, selectedCount: 0, preparing: false,
    progress: { total: 12, queued: 0, running: 0, waitingForReview: reviewVideo ? 12 : 0, completed: 0, failed: 0, cancelled: 0, waitingForInput: 0 }, targets };
  const assets = targets.map((target, index) => ({ id: `mockup-${index}`, productId, sourceType: "upload", role: "Hero",
    artworkGroupKey: target.artworkGroupKey, variantKey: null, revision: 1, approvalStatus: "pending", approvedRevision: null,
    width: 600, height: 900, previewUrl: "/fixture-mockup.svg", warnings: [], regions: { focalPoint: null, product: null, artwork: null, detail: null } }));
  const job = { id: jobId, batchId, batchName: "Summer collection", status: "completed", totalProducts: 12, processedProducts: 12,
    failedProducts: 0, progressPercentage: 100, startedAt: null, completedAt: null, variationCount: 1, aspectRatio: "1:1",
    counters: { pending: 0, processing: 0, completed: 12, failed: 0 }, requireApproval: true,
    products: targets.map((target, index) => ({ id: `row-${index}`, productId, productName: target.designLabel, productType: "tshirt",
      sequence: index, status: "image_review_required", errorMessage: null, images: [{ id: `image-${index}`, imageUrl: "/fixture-mockup.svg",
        variationIndex: 0, widthPx: 600, heightPx: 900, approvalStatus: "pending" }] })) };
  const run = { id: runId, workflowId, productId, status: "waiting_for_review", revision: 4, workflowRevision: 4,
    createdAt: "2026-10-05T00:00:00Z", errorMessage: null, nodes: definition.nodes.map(node => ({
      id: node.id, nodeId: node.id, nodeType: node.type, status: node.type === "review-video" ? "waiting_for_review" : "succeeded",
      attempt: 1, stage: null, progress: 100, errorMessage: null, output: node.type === "review-video" ? { videoId: "video-1" } : {},
    })) };
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = [];
    if (path === "/api/auth/me") json = { id: "tester", email: "review@example.test", fullName: "Review tester", roles: ["User", "Seller"] };
    else if (path === "/api/profile/onboarding") json = { guideProgress: { workflows: { version: PAGE_GUIDE_VERSIONS.workflows, status: "skipped", step: 0 } }, checklistDismissed: true,
      signals: { apiKeyConnected: true, batchCreated: true, mockupTemplateUploaded: true, workflowRunStarted: true } };
    else if (path === "/api/allowances") json = { scope: null, items: [], mockupsPerRun: null };
    else if (path === "/api/subscriptions/entitlements") json = { hasPlan: true, planName: "Pro", tier: "pro", isTrial: false,
      trialEndsAt: null, maxBatchSize: 20, maxConcurrentJobs: 2, prioritySupport: false, features: [] };
    else if (path === "/api/workflows/capabilities") json = { definitionVersion: 2, nodes: definition.nodes.map(node => ({ type: node.type, enabled: true, description: "Available" })), videoModes: [] };
    else if (path === "/api/workflows") json = [workflow];
    else if (path === `/api/workflows/${workflowId}`) json = workflow;
    else if (path === `/api/run-groups/${groupId}`) json = group;
    else if (path === `/api/batch-jobs/${jobId}`) json = job;
    else if (path === `/api/batch-jobs/${jobId}/mockups`) json = { batchJobId: jobId, templateIds: [], garmentColors: [], templateColors: {} };
    else if (path === `/api/batch-jobs/${jobId}/mockups/images`) json = { images: [], removed: [], errors: [] };
    else if (path === `/api/products/${productId}/mockup-assets`) json = assets;
    else if (path === `/api/workflow-runs/${runId}`) json = run;
    else if (path.startsWith("/api/video-quality/")) json = { status: "skipped", scenes: [], technical: { fullDecode: true }, etsyCompliance: null };
    else if (path === `/api/workflow-runs/${runId}/videos`) json = [{ id: "video-1", runId, version: 1, mode: "standard", template: "product_showcase",
      approvalStatus: "pending", status: "completed", outputFormat: "portrait", width: 1080, height: 1920, aspectRatio: "9:16",
      reviewRevision: 1, previewUrl: null, thumbnailUrl: "/fixture-mockup.svg", qa: { fullDecode: true }, scenes: [] }];
    await route.fulfill({ json, headers: { "access-control-allow-origin": route.request().headers().origin ?? new URL(test.info().project.use.baseURL!).origin, "access-control-allow-credentials": "true" } });
  });
};

for (const nodeId of ["design-approval", "approval", "review"]) {
  test(`${nodeId} opens manual review and keeps actions fixed`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 800 });
    await fixture(page, nodeId === "review");
    await page.goto(`/workflows?id=${workflowId}&group=${groupId}${nodeId === "design-approval" ? `&job=${jobId}` : nodeId === "review" ? `&run=${runId}` : ""}`);
    await expect(page.locator(`.react-flow__node[data-id="${nodeId}"]`)).toHaveClass(/selected/);
    await expect(page.locator("aside").getByRole("button", { name: "Results", exact: true })).toHaveAttribute("aria-pressed", "true");
    const dock = page.locator("[data-review-dock]");
    await expect(dock.getByRole("button", { name: /Approve all remaining/ })).toBeVisible();
    await expect(dock.getByRole("button", { name: "Continue", exact: true })).toHaveCount(1);
    const viewport = page.locator("aside").filter({ has: dock }).locator("[data-radix-scroll-area-viewport]").first();
    if (nodeId === "design-approval") {
      const status = dock.locator("[data-review-job-status]");
      await expect(status.getByText("12 of 12 products processed")).toBeVisible();
      const statusBounds = await status.boundingBox();
      const buttonBounds = await dock.getByRole("button", { name: /Approve all remaining/ }).boundingBox();
      expect(statusBounds!.height).toBeLessThan(80);
      expect(statusBounds!.y + statusBounds!.height).toBeLessThan(buttonBounds!.y);
      await expect(viewport.locator("[data-review-job-status]")).toHaveCount(0);
      await expect(status.getByText("Pending", { exact: true })).toBeHidden();
      await status.locator("summary").click();
      await expect(status.getByText("Pending", { exact: true })).toBeVisible();
      await status.locator("summary").click();
    }
    const before = await dock.boundingBox();
    await viewport.evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect.poll(() => viewport.evaluate(element => element.scrollTop)).toBeGreaterThan(50);
    const after = await dock.boundingBox();
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    for (const dimension of ["x", "y", "width", "height"] as const)
      expect(Math.abs(after![dimension] - before![dimension])).toBeLessThan(1);
    await expect(dock.getByRole("button", { name: /Approve all remaining/ })).toBeVisible();
    await expect(dock.locator("[data-review-actions]")).toHaveCount(1);
    await viewport.evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: `.next/workflow-ui-results/review-${nodeId}.png` });
  });
}
