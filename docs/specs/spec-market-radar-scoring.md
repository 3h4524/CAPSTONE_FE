# Spec: Market Radar scoring display

- Status: Implemented (example spec distilled from [`docs/MARKET_RADAR_SCORING.md`](../MARKET_RADAR_SCORING.md), the source of truth for the formulas)
- Surface: Market Radar / Opportunities screens (`src/components/opportunities/`)

## Context

Sellers browse sourcing opportunities derived from public listings. The
backend computes per-opportunity scores; the FE only renders them. The spec
exists so the UI never misrepresents what the numbers mean: scores are
proxies computed from public listing data, **not** real revenue or order
counts, and the UI must keep that framing.

## Scope

- In: rendering Market Score and Seller Fit Score with correct labels,
  ordering, and empty/missing states.
- Out: changing formulas (backend-owned), fetching raw listing metrics to
  recompute scores on the client.

## Requirements

1. **Market Score (0–100)** = `Favorites Score × 55% + Views Score × 45%`,
   where each component is `log(1 + value)` normalised to 0–1 by the current
   batch min/max.
   - One indicator missing → its weight moves to the other indicator.
   - All listings equal on an indicator → that indicator scores 100.
2. **Seller Fit Score** = Category Fit × 40% + Keyword Fit × 35% +
   Price Fit × 25%.
   - Category Fit: preferred/product category match = 100; no category = 50;
     non-matching but allowed = 35; excluded category = 0.
   - Keyword Fit: matched seller keywords (max 3 counted) /
     `min(3, seller keyword count)` × 100.
3. Scores render as numbers with the same labels as the backend contract;
   no client-side rounding that changes rank order.

## Acceptance criteria

- [ ] A batch where every listing has identical views shows Views = 100
      component behaviour (no divide-by-zero, no blank score).
- [ ] An opportunity missing views still shows a Market Score (weight
      reallocated to favorites).
- [ ] Excluded-category opportunity shows Seller Fit driven to the bottom
      by Category Fit = 0.
- [ ] Page copy never presents scores as revenue/orders (proxy framing kept).
