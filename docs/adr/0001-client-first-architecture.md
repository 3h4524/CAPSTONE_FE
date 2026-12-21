# ADR 0001: Client-first frontend, TanStack Query + single axios client, HttpOnly cookie auth

- Status: Accepted (documented 2026-12-21; retrospective record of the initial setup decision)
- Deciders: project team
- Context area: `src/app`, `src/api/client.ts`, `src/hooks/queries|mutations`, `rules/05`, `rules/09`

## Context

The app is an authenticated, highly interactive print-on-demand workspace
(workflow canvas, live run status, assistant chat streaming). Most screens
have no SEO value and need per-user state within seconds of load. The team
needed one consistent way to call the API, keep server state out of component
state, and authenticate without exposing tokens to JavaScript.

## Decision

1. **Client-first pages.** Screens are client components. SSR is used only
   when SEO, server-only data, or `generateMetadata` requires it; page
   metadata comes from the single kernel `getPageMetadata({...})` in
   `page.tsx` (`rules/09`).
2. **One HTTP client.** All calls go through `src/api/client.ts` (axios,
   `withCredentials`). Access/refresh tokens live only in HttpOnly cookies
   set by the backend — the client never reads, stores, or attaches tokens.
   On 401 the client refreshes once (deduplicated in-flight) and retries.
   Streaming (assistant SSE) uses the same client with
   `adapter: "fetch"`, `responseType: "stream"`.
3. **Server state in TanStack Query, client state in Zustand.** Components
   never call `useQuery`/`useMutation` directly — only custom hook wrappers
   in `hooks/queries/` and `hooks/mutations/` (one hook per file). Zustand
   stores (`stores/<domain>.ts`) hold UI/client state only and never call APIs.

## Consequences

- Interactive screens stay simple and consistent; loading uses skeletons
  (route-level `PageLoading`, in-page `SectionLoading`).
- SEO is limited to the routes that opt into SSR/metadata; login-required
  routes set `robots: noindex` instead of leaking into indexes.
- The backend must set cookies with credentials-aware CORS; a token-storage
  bug on the client cannot leak credentials to XSS (OWASP A02/A07).

## Alternatives considered

- Full SSR / Server Actions for data: rejected — the core screens are
  stateful workspaces, not documents; SSR would split data logic between
  server and client for no SEO gain.
- Ad-hoc `fetch` per component: rejected — duplicates auth refresh, error
  handling, and cache behaviour across every screen.
- Token in `localStorage`/Zustand: rejected — any XSS would exfiltrate a
  long-lived credential; HttpOnly cookies keep tokens unreadable to JS.
