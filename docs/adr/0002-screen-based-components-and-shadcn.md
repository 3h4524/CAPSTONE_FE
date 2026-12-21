# ADR 0002: Screen-based component structure built on shadcn/ui primitives

- Status: Accepted (documented 2026-12-21; retrospective record of the initial setup decision)
- Deciders: project team
- Context area: `src/components/` (`ui/`, `commons/`, `seo/`, per-screen folders), `rules/02`

## Context

The frontend grows screen by screen (landing, product, cart, checkout,
workflows, opportunities, assistant). Without an ownership rule, components
accumulate in flat folders, business logic leaks into presentational
components, and each screen invents its own buttons/inputs/dialogs.

## Decision

1. **One screen = one folder.** Each screen owns a folder under
   `src/components/` (e.g. `landing/`, `product/`, `workflows/`). Code shared
   by two or more screens goes to `commons/<sub-folder>/` (always a
   sub-folder: `icons/`, `layout/`, `toast/`, ...). `ui/` contains shadcn
   output only; `seo/` holds SEO-only components.
2. **One file = one component** (except shadcn compound components and Next.js
   convention files). Folders with many files split into topic sub-folders.
3. **No business logic in components.** Data fetching lives in query/mutation
   hooks, forms in RHF + zod schemas under `schemas/<domain>.ts`, client
   state in Zustand stores (`rules/02` §3, `rules/03`, `rules/05`).
4. **shadcn/ui is the only component library.** UI building blocks come from
   `components/ui/*` primitives (Tailwind v4); if a primitive is missing, add
   it with `npx shadcn@latest add <name>` before hand-rolling markup.

## Consequences

- A screen's code can be found, reviewed, and deleted as one unit; shared
  code is promoted to `commons/` only after a second consumer exists.
- Visual consistency and accessibility come from shared primitives instead of
  per-screen reinvention.
- Reviewers can check rule compliance per folder (naming, hooks, forms)
  without hunting through a flat tree.

## Alternatives considered

- Atomic-design layering (`atoms/molecules/organisms`): rejected — the team
  organises ownership by screen; atomic layers made reuse boundaries blurry
  and delayed finding the owning code.
- Domain-based folders copied from other projects: rejected for the same
  reason — screens, not domains, are what reviewers navigate.
- Hand-rolled components or a second UI library: rejected — duplicates
  focus/keyboard/ARIA behaviour that shadcn primitives already provide.
