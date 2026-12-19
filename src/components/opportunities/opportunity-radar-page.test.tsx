import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  analyzeSellerOpportunity,
  getLatestSellerOpportunityAnalysis,
  getMarketRadarAccess,
  getSellerResearchProfile,
  listSellerMarketInsights,
  listSellerOpportunities,
  type OpportunityAnalysis,
  type SellerOpportunity,
} from "@/api/market-opportunities";
import { OpportunityRadarPage } from "@/components/opportunities/opportunity-radar-page";
import { i18n } from "@/i18n/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { errorToast } = vi.hoisted(() => ({ errorToast: vi.fn() }));

vi.mock("sonner", () => ({ toast: { error: errorToast, success: vi.fn(), info: vi.fn() } }));
vi.mock(import("@/api/market-opportunities"), async (importOriginal) => ({
  ...await importOriginal(),
  analyzeSellerOpportunity: vi.fn(),
  getLatestSellerOpportunityAnalysis: vi.fn(),
  getMarketRadarAccess: vi.fn(),
  getSellerResearchProfile: vi.fn(),
  listSellerMarketInsights: vi.fn(),
  listSellerOpportunities: vi.fn(),
}));
vi.mock("@/stores/auth", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector({ user: { id: "seller-1" }, isHydrated: true }),
}));
vi.mock("@/hooks/use-is-phone", () => ({ useIsPhone: () => false }));
vi.mock("@/components/opportunities/market-charts", () => ({
  LevelMeter: () => null,
  PriceInterestScatter: () => null,
  ShareDonut: () => null,
  StrongSellerBar: () => null,
  SupplySparkline: () => null,
  NicheMapChart: () => null,
}));
vi.mock("@/components/subscription/pro-paywall/pro-paywall-dialog", () => ({ ProPaywallDialog: () => null }));

const opportunity: SellerOpportunity = {
  id: "seller-opportunity-1", opportunityId: "opportunity-1", platform: "etsy",
  title: "Personalized wedding shirts", niche: "wedding", category: "Apparel", summary: "Observed wedding shirts",
  marketOpportunityScore: 80, confidence: 0.8, sellerFitScore: 85, finalScore: 82,
  rank: 1, state: "new", fitExplanation: "Matches your apparel profile", fitBreakdown: {},
  lastEvaluatedAt: "2026-12-19T00:00:00Z",
  insights: {
    evidenceCount: 10, distinctListingCount: 10, distinctSellerCount: 5,
    medianPrice: 20, minimumPrice: 10, maximumPrice: 30, priceLabel: "typical", engagementRate: null,
    engagementChangePercent: null, engagementTrend: "unknown", competitionLevel: "medium",
    confidenceLabel: "medium", evidenceQuality: "supported", observationPeriodCount: 3,
    firstObservedAt: "2026-12-17T00:00:00Z", lastObservedAt: "2026-12-19T00:00:00Z",
    dataSource: "real", realEvidenceCount: 10, syntheticEvidenceCount: 0,
    freshnessLabel: "fresh", freshnessAgeDays: 0, freshnessScore: 100, marketScoreBreakdown: {}, evidence: [],
  },
};
const analysis: OpportunityAnalysis = {
  runId: "run-1", sellerOpportunityId: opportunity.id, status: "succeeded", provider: "gemini", model: "test-model",
  summary: "Validate personalized wedding shirts before scaling.", recommendation: "Test one listing priced at $20.",
  supportingPoints: ["10 observed listings"], risks: ["No sales data"],
  actionPlan: ["Create a sample today", "Validate within seven days", "Review before scaling"],
  confidenceNote: "Based on public listing evidence.",
};

function renderRadar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><OpportunityRadarPage /></QueryClientProvider>);
  return client;
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.mocked(getSellerResearchProfile).mockResolvedValue({
    userId: "seller-1", shopGoal: "Sell apparel", targetAudiences: [], preferredCategories: ["Apparel"],
    excludedCategories: [], preferredKeywords: [], minimumPrice: null, maximumPrice: null,
    profileVersion: 1, updatedAt: "2026-12-19T00:00:00Z",
  });
  vi.mocked(listSellerOpportunities).mockResolvedValue([opportunity]);
  vi.mocked(listSellerMarketInsights).mockResolvedValue([]);
  vi.mocked(getMarketRadarAccess).mockResolvedValue({ full: true, analysesPerDay: 10, analysesUsedToday: 0, totalOpportunities: 1, visibleOpportunities: 1 });
  vi.mocked(getLatestSellerOpportunityAnalysis).mockResolvedValue(null);
  vi.mocked(analyzeSellerOpportunity).mockResolvedValue(analysis);
});

describe("seller opportunity analysis results", () => {
  it.each(["Analyze top pick", "Analyze with AI"])("reopens %s results without another AI request", async (label) => {
    const user = userEvent.setup();
    const client = renderRadar();
    const analyzeButton = await screen.findByRole("button", { name: label === "Analyze with AI" ? /Analyze.*with AI/ : label });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View AI analysis" })).not.toBeInTheDocument();

    await user.click(analyzeButton);

    const dialog = await screen.findByRole("dialog", { name: "AI analyst" });
    expect(within(dialog).getByText(opportunity.title)).toBeVisible();
    expect(within(dialog).getByText(analysis.summary)).toBeVisible();
    expect(within(dialog).getByText(analysis.recommendation)).toBeVisible();
    for (const step of analysis.actionPlan) expect(within(dialog).getByText(step)).toBeVisible();
    expect(analyzeSellerOpportunity).toHaveBeenCalledWith(opportunity.id, expect.anything());
    expect(client.getQueryData(["seller-opportunity-analysis", opportunity.id])).toEqual(analysis);

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const viewButtons = screen.getAllByRole("button", { name: "View AI analysis" });
    expect(viewButtons).toHaveLength(2);
    await user.click(viewButtons[label === "Analyze top pick" ? 0 : 1]);
    const reopened = await screen.findByRole("dialog", { name: "AI analyst" });
    expect(within(reopened).getByText(analysis.summary)).toBeVisible();
    expect(within(reopened).getByText(analysis.recommendation)).toBeVisible();
    expect(analyzeSellerOpportunity).toHaveBeenCalledTimes(1);

    await user.click(within(reopened).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Analyze again" }));
    await screen.findByRole("dialog", { name: "AI analyst" });
    expect(analyzeSellerOpportunity).toHaveBeenCalledTimes(2);
  });

  it("opens a saved top-pick analysis after loading the page", async () => {
    vi.mocked(getLatestSellerOpportunityAnalysis).mockResolvedValue(analysis);
    const user = userEvent.setup();
    renderRadar();

    const buttons = await screen.findAllByRole("button", { name: "View AI analysis" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(buttons[0]);

    const dialog = await screen.findByRole("dialog", { name: "AI analyst" });
    expect(within(dialog).getByText(analysis.summary)).toBeVisible();
    expect(within(dialog).getByText(opportunity.title)).toBeVisible();
    expect(analyzeSellerOpportunity).not.toHaveBeenCalled();
  });

  it("keeps the top-pick analysis available when filtering it out of the cards", async () => {
    const savedOpportunity = { ...opportunity, id: "saved-opportunity", title: "Saved niche", state: "saved" as const };
    vi.mocked(listSellerOpportunities).mockImplementation((state) => Promise.resolve(state === "saved" ? [savedOpportunity] : [opportunity, savedOpportunity]));
    vi.mocked(getLatestSellerOpportunityAnalysis).mockImplementation((id) => Promise.resolve(id === opportunity.id ? analysis : null));
    const user = userEvent.setup();
    renderRadar();

    await screen.findAllByRole("button", { name: "View AI analysis" });
    await user.click(screen.getByRole("button", { name: /^Saved\s*1$/ }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "View AI analysis" })).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "View AI analysis" }));

    const dialog = await screen.findByRole("dialog", { name: "AI analyst" });
    expect(within(dialog).getByText(opportunity.title)).toBeVisible();
    expect(within(dialog).getByText(analysis.summary)).toBeVisible();
    expect(analyzeSellerOpportunity).not.toHaveBeenCalled();
  });

  it("shows the API failure detail without opening an empty result", async () => {
    vi.mocked(analyzeSellerOpportunity).mockRejectedValue({ response: { data: { detail: "The AI service is temporarily unavailable." } } });
    renderRadar();

    fireEvent.click(await screen.findByRole("button", { name: "Analyze top pick" }));

    await waitFor(() => expect(errorToast).toHaveBeenCalledWith("The AI service is temporarily unavailable."));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
