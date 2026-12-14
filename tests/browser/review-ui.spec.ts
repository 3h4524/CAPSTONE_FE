import { PAGE_GUIDE_VERSIONS } from "@/constants/onboarding";
import { LEGACY_EXPORT_WORKFLOW_DEFINITION } from "@/constants/workflow";
import type { BatchJobDetail } from "@/types/batch-jobs";
import { expect, type Page, test } from "@playwright/test";

const workflowId = "b6b8e5f2-9c68-4d31-b8ab-26f56ef03323";
const jobId = "0a4b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const groupId = "2a4b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const batchId = "5b1f0d6a-2f0e-4b1e-9a57-3c1f2f7a9d10";
const productId = "8346cc30-bc31-49b0-8f56-759092539a0a";
const runId = "650bb1e2-e1a2-4215-a710-02e593b67769";

const fixture = async (page: Page, reviewVideo: boolean, multipleDesigns = false, withScenePreview = false, withVideoFile = false) => {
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
  const job: BatchJobDetail = { id: jobId, batchId, batchName: "Summer collection", status: "completed", totalProducts: 12, processedProducts: 12,
    failedProducts: 0, progressPercentage: 100, startedAt: null, completedAt: null, variationCount: 1, aspectRatio: "1:1",
    counters: { pending: 0, processing: 0, completed: 12, failed: 0 }, requireApproval: true,
    products: targets.map((target, index) => ({ id: `row-${index}`, productId, productName: target.designLabel, productType: "tshirt",
      sequence: index, status: "image_review_required", errorMessage: null, images: [{ id: `image-${index}`, imageUrl: "/fixture-mockup.svg",
        variationIndex: 0, widthPx: 600, heightPx: 900, approvalStatus: "pending" }] })) };
  if (multipleDesigns) {
    for (const index of [0, 1])
      job.products[index].images.push({ ...job.products[index].images[0], id: `image-${index}-second`, variationIndex: 1 });
  }
  const run = { id: runId, workflowId, productId, status: "waiting_for_review", revision: 4, workflowRevision: 4,
    createdAt: "2026-10-05T00:00:00Z", errorMessage: null, nodes: definition.nodes.map(node => ({
      id: node.id, nodeId: node.id, nodeType: node.type, status: node.type === "review-video" ? "waiting_for_review" : "succeeded",
      attempt: 1, stage: null, progress: 100, errorMessage: null, output: node.type === "review-video" ? { videoId: "video-1" } : {},
    })) };
  let videoApproval = "pending";
  let failContinue = false;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = [];
    if (path === `/api/workflow-runs/${runId}/actions`) {
      const { action } = route.request().postDataJSON();
      videoApproval = action === "approve_video" ? "approved" : "rejected";
      run.revision++;
      json = run;
    }
    else if (path === `/api/run-groups/${groupId}/continue-review`) {
      if (failContinue) {
        failContinue = false;
        await route.fulfill({ status: 409, json: { message: "Review changed. Try again." } });
        return;
      }
      run.status = "running";
      run.revision++;
      for (const node of run.nodes) {
        node.status = node.nodeType === "export-zip" ? "running" : "succeeded";
        node.progress = node.nodeType === "export-zip" ? 10 : 100;
      }
      group.revision++;
      group.progress.waitingForReview = 0;
      group.progress.running = targets.length;
      for (const target of targets) {
        target.runStatus = "running";
        target.currentStep = "export-zip";
      }
      json = group;
    }
    else if (path === `/api/batch-jobs/${jobId}/products/row-0/regenerate`) {
      job.status = "queued";
      job.completedAt = null;
      job.products[0].status = "generating_image";
      json = { batchJobId: jobId, batchId, status: "queued" };
    }
    else if (path === `/api/batch-jobs/${jobId}/design-images/approval`) {
      const { designImageIds, status } = route.request().postDataJSON() as { designImageIds: string[]; status: string };
      for (const product of job.products) {
        const selected = product.images.filter(image => designImageIds.includes(image.id));
        if (selected.length === 0) continue;
        for (const image of product.images) {
          if (designImageIds.includes(image.id)) image.approvalStatus = status;
          else if (status === "approved") image.approvalStatus = "rejected";
        }
      }
      const images = job.products.flatMap(product => product.images);
      json = { updatedCount: designImageIds.length,
        pending: images.filter(image => image.approvalStatus === "pending").length,
        approved: images.filter(image => image.approvalStatus === "approved").length,
        rejected: images.filter(image => image.approvalStatus === "rejected").length };
    }
    else if (path === "/api/auth/me") json = { id: "tester", email: "review@example.test", fullName: "Review tester", roles: ["User", "Seller"] };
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
      approvalStatus: videoApproval, status: "completed", outputFormat: "portrait", width: 1080, height: 1920, aspectRatio: "9:16",
      reviewRevision: 1, previewUrl: withVideoFile ? "/video-templates/product-showcase-v2.mp4" : null,
      thumbnailUrl: "/fixture-mockup.svg", qa: { fullDecode: true }, scenes: [],
      preview: withScenePreview ? {
        storyboard: { template: "product_showcase", templateVersion: 2, durationSeconds: 9, outputDurationFrames: 270,
          productType: "tshirt", fingerprint: "scene-preview", outputFormat: "portrait", width: 1080, height: 1920,
          aspectRatio: "9:16", transitionOverlapFrames: 0,
          scenes: Array.from({ length: 3 }, (_, sceneOrder) => ({ mockupId: "scene-source", sourceRevision: 1,
            sourceHash: "fixture", role: "Hero", sceneOrder, durationFrames: 90,
            crop: { x: 0, y: 0, width: 1, height: 1 }, endCrop: { x: 0, y: 0, width: 1, height: 1 },
            motion: "static", transition: "none", text: "", generationStrategy: "standard", warnings: [] })),
        }, sources: { "scene-source": { url: "/fixture-mockup.svg", width: 600, height: 900 } }, clips: {},
      } : null }];
    await route.fulfill({ json, headers: { "access-control-allow-origin": route.request().headers().origin ?? new URL(test.info().project.use.baseURL!).origin, "access-control-allow-credentials": "true" } });
  });
  return {
    failNextContinue: () => { failContinue = true; },
    completeRegeneration: () => {
      job.products[0].images.push({ ...job.products[0].images[0], id: "new-design", variationIndex: 1,
        imageUrl: "/fixture-mockup.svg?regenerated", approvalStatus: "pending" });
      job.products[0].status = "image_review_required";
      job.status = "completed";
      job.completedAt = "2026-12-09T14:00:00Z";
    },
  };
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
    if (nodeId === "design-approval") {
      await expect(viewport.getByRole("list")).toHaveCount(12);
      const firstProduct = viewport.getByRole("region", { name: "Design 1", exact: true });
      await expect(firstProduct.getByRole("listitem")).toHaveCount(1);
      const filters = viewport.getByRole("group", { name: "Show designs" });
      await filters.getByRole("button", { name: /^Approved/ }).click();
      await expect(viewport.getByText("No designs match this filter.")).toBeVisible();
      await filters.getByRole("button", { name: /^All/ }).click();
      await viewport.evaluate(element => { element.scrollTop = element.scrollHeight; });
      await expect.poll(() => viewport.evaluate(element => element.scrollTop)).toBeGreaterThan(50);
    } else {
      await viewport.evaluate(element => { element.scrollTop = element.scrollHeight; });
      await expect.poll(() => viewport.evaluate(element => element.scrollTop)).toBeGreaterThan(50);
    }
    const after = await dock.boundingBox();
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    for (const dimension of ["x", "y", "width", "height"] as const)
      expect(Math.abs(after![dimension] - before![dimension])).toBeLessThan(1);
    await expect(dock.getByRole("button", { name: /Approve all remaining/ })).toBeVisible();
    await expect(dock.locator("[data-review-actions]")).toHaveCount(1);
    await viewport.evaluate(element => { element.scrollTop = 0; });
    await page.setViewportSize({ width: 1600, height: 1100 });
    const aside = page.locator("aside").filter({ has: dock });
    const separator = aside.getByRole("separator");
    for (let step = 0; step < 4; step++) await separator.press("Shift+ArrowLeft");
    await aside.screenshot({ path: `.next/workflow-ui-results/review-${nodeId}.png` });
  });
}

for (const mode of ["MP4", "composed"] as const) {
  test(`Review Video cards open an enlarged ${mode} preview on desktop and phone`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await fixture(page, true, false, mode === "composed", mode === "MP4");
    await page.goto(`/workflows?id=${workflowId}&group=${groupId}&run=${runId}`);
    const cards = page.getByRole("list", { name: "Videos of this run", exact: true });
    const card = cards.getByRole("listitem").nth(1).getByRole("button", { name: /Summer collection/ });
    await expect(card).toContainText("Version 1");
    await card.click();
    const dialog = page.getByRole("dialog", { name: "Summer collection", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Design 2 · Version 1")).toBeVisible();
    if (mode === "MP4") {
      const player = dialog.locator("video");
      await expect(player).toHaveAttribute("controls", "");
      await expect(player).toHaveAttribute("src", "/video-templates/product-showcase-v2.mp4");
      await player.evaluate((element: HTMLVideoElement) => element.play());
      await expect.poll(() => player.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
    } else {
      await expect(dialog.getByRole("button", { name: /Play/ }).first()).toBeVisible();
    }
    const desktop = await dialog.boundingBox();
    expect(desktop!.height).toBeGreaterThan(500);
    await dialog.screenshot({ path: `.next/workflow-ui-results/review-video-${mode}.png` });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(card).toBeFocused();

    await page.setViewportSize({ width: 390, height: 844 });
    const phoneCard = cards.getByRole("listitem").first().getByRole("button", { name: /Summer collection/ });
    await phoneCard.click();
    await expect(dialog).toBeVisible();
    const phone = await dialog.boundingBox();
    expect(phone!.x).toBeGreaterThanOrEqual(0);
    expect(phone!.y).toBeGreaterThanOrEqual(0);
    expect(phone!.x + phone!.width).toBeLessThanOrEqual(390);
    expect(phone!.y + phone!.height).toBeLessThanOrEqual(844);
    await dialog.screenshot({ path: `.next/workflow-ui-results/review-video-${mode}-phone.png` });
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("video Continue closes review and focuses the running export after a failed attempt", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const server = await fixture(page, true);
  await page.goto(`/workflows?id=${workflowId}&group=${groupId}&run=${runId}`);
  const dock = page.locator("[data-review-dock]");
  const aside = page.locator("aside").filter({ has: dock });
  const goOn = dock.getByRole("button", { name: "Continue", exact: true });
  await dock.getByRole("button", { name: /Approve all remaining/ }).click();
  await expect(goOn).toBeEnabled();
  await expect(page.locator('[data-id="review"].selected')).toHaveCount(1);
  // Panning pauses camera follow; a successful Continue must restore it.
  const canvas = page.locator("[data-guide='workflows.canvas']");
  const bounds = await canvas.boundingBox();
  await page.mouse.move(bounds!.x + 20, bounds!.y + 50);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 160, bounds!.y + 50, { steps: 5 });
  await page.mouse.up();
  server.failNextContinue();
  const failure = page.waitForResponse(response => response.url().endsWith("/continue-review") && response.status() === 409);
  await goOn.click();
  await failure;
  await expect(goOn).toBeEnabled();
  await expect(page.locator('[data-id="review"].selected')).toHaveCount(1);
  await expect(aside).toBeVisible();

  await goOn.click();

  await expect(page.locator('[data-id="review"].selected')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show panels", exact: true })).toBeVisible();
  await expect(aside).toBeHidden();
  const runningExport = page.locator('.react-flow__node[data-id="export"]');
  await expect(runningExport.getByRole("status")).toContainText("Running");
  await expect.poll(async () => {
    const [nodeBox, canvasBox] = await Promise.all([runningExport.boundingBox(), canvas.boundingBox()]);
    return Math.abs(nodeBox!.x + nodeBox!.width / 2 - (canvasBox!.x + canvasBox!.width / 2));
  }).toBeLessThan(30);
  await page.screenshot({ path: ".next/workflow-ui-results/video-continue-focused.png" });
});

test("bulk design approval leaves multiple designs for a manual choice", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.addInitScript(() => localStorage.setItem("apcs.workflows.panel-width", "600"));
  await fixture(page, false, true);
  await page.goto(`/workflows?id=${workflowId}&group=${groupId}&job=${jobId}`);
  const dock = page.locator("[data-review-dock]");
  const aside = page.locator("aside").filter({ has: dock });
  const request = page.waitForRequest(request => request.url().endsWith(`/batch-jobs/${jobId}/design-images/approval`));
  await dock.getByRole("button", { name: /Approve all remaining/ }).click();
  expect((await request).postDataJSON()).toEqual({
    designImageIds: Array.from({ length: 10 }, (_, index) => `image-${index + 2}`), status: "approved",
  });
  await expect(aside.locator("[data-manual-design-choice]")).toHaveCount(2);
  const firstProduct = aside.getByRole("region", { name: "Design 1", exact: true });
  await expect(firstProduct.getByRole("listitem")).toHaveCount(2);
  await expect(firstProduct.getByRole("button", { name: "Approve Design 1, variation 2" })).toBeEnabled();
  const dismissTip = page.getByRole("button", { name: "Dismiss Podi’s workflow tip" });
  if (await dismissTip.isVisible()) await dismissTip.click();
  await aside.screenshot({ path: ".next/workflow-ui-results/design-manual-choice.png" });
  const choice = page.waitForRequest(request => request.url().endsWith(`/batch-jobs/${jobId}/design-images/approval`));
  await firstProduct.getByRole("button", { name: "Approve Design 1, variation 2" }).click();
  expect((await choice).postDataJSON()).toEqual({ designImageIds: ["image-0-second"], status: "approved" });
  await expect(firstProduct.getByRole("button", { name: /^Take back approval/ })).toHaveCount(1);
  await expect(firstProduct.getByRole("button", { name: "Take back approval of Design 1, variation 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(firstProduct.getByRole("button", { name: "Take back rejection of Design 1, variation 1" })).toHaveAttribute("aria-pressed", "true");
  await expect(firstProduct).not.toHaveAttribute("data-manual-design-choice");
  await expect(aside.locator("[data-manual-design-choice]")).toHaveCount(1);
});

test("regeneration keeps the original design beside a skeleton until the new design arrives", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.addInitScript(() => localStorage.setItem("apcs.workflows.panel-width", "600"));
  const { completeRegeneration } = await fixture(page, false);
  await page.goto(`/workflows?id=${workflowId}&group=${groupId}&job=${jobId}`);
  const dock = page.locator("[data-review-dock]");
  const aside = page.locator("aside").filter({ has: dock });
  const product = aside.getByRole("region", { name: "Design 1", exact: true });
  const request = page.waitForRequest(request => request.url().endsWith(`/products/row-0/regenerate`));
  await product.getByRole("button", { name: "Regenerate Design 1, variation 1" }).click();
  expect((await request).postDataJSON()).toEqual({ variationCount: 1 });
  const skeleton = product.getByRole("listitem", { name: "Generating a new design for Design 1" });
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toHaveAttribute("aria-busy", "true");
  await expect(product.getByRole("img", { name: "Design 1, variation 1" })).toBeVisible();
  await expect(product.getByRole("button", { name: "Regenerate Design 1, variation 1" })).toBeDisabled();
  await expect(dock.getByRole("button", { name: /Approve all remaining/ })).toBeDisabled();
  const dismissTip = page.getByRole("button", { name: "Dismiss Podi’s workflow tip" });
  if (await dismissTip.isVisible()) await dismissTip.click();
  await aside.screenshot({ path: ".next/workflow-ui-results/design-regenerating.png" });
  completeRegeneration();
  await expect(product.getByRole("img", { name: "Design 1, variation 2" })).toBeVisible({ timeout: 10_000 });
  await expect(skeleton).toHaveCount(0);
  await expect(product.getByRole("listitem")).toHaveCount(2);
  await expect(product.getByRole("button", { name: "Approve Design 1, variation 2" })).toBeEnabled();
  await aside.screenshot({ path: ".next/workflow-ui-results/design-regenerated.png" });
});

test("scene preview opens larger with playback controls and fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await fixture(page, true, false, true);
  await page.goto(`/workflows?id=${workflowId}&group=${groupId}&run=${runId}`);
  const panel = page.locator("aside").filter({ has: page.locator("[data-review-dock]") });
  await panel.getByRole("button", { name: "Close node settings", exact: true }).click();
  await page.getByRole("button", { name: "Fit View", exact: true }).click();
  await page.getByRole("button", { name: "Expand Scene 2", exact: true }).click();
  await expect(page.locator('.react-flow__node[data-id="video"]')).not.toHaveClass(/selected/);
  const dialog = page.getByRole("dialog", { name: "Scene 2", exact: true });
  const preview = dialog.getByRole("region", { name: "Expand Scene 2" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Video v1 · Photo motion · 1080×1920px")).toBeVisible();
  await expect(preview.getByRole("button", { name: /Pause/ })).toBeVisible();
  const desktop = await preview.boundingBox();
  expect(desktop!.height).toBeGreaterThan(400);
  expect(desktop!.height / desktop!.width).toBeCloseTo(1920 / 1080, 1);
  await dialog.screenshot({ path: ".next/workflow-ui-results/scene-enlarged.png" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "View diagram" }).click();
  await page.getByRole("button", { name: "Fit View", exact: true }).click();
  await page.getByRole("button", { name: "Expand Scene 2", exact: true }).click({ timeout: 10_000 });
  await expect(dialog).toBeVisible();
  const phone = await dialog.boundingBox();
  expect(phone!.x).toBeGreaterThanOrEqual(0);
  expect(phone!.y).toBeGreaterThanOrEqual(0);
  expect(phone!.x + phone!.width).toBeLessThanOrEqual(390);
  expect(phone!.y + phone!.height).toBeLessThanOrEqual(844);
  await dialog.screenshot({ path: ".next/workflow-ui-results/scene-enlarged-phone.png" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
