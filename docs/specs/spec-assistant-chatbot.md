# Spec: Podi assistant chatbot (FE)

- Status: Implemented (example spec; fully specified backend behaviour in
  `CAPSTONE_BE/docs/ASSISTANT.md`, this spec covers the FE contract)
- Surface: assistant panel mounted in seller and admin layouts

## Context

Sellers need answers about POD/Podivo and help operating their workflows
(run status, next actions) without leaving the canvas. Admins need FAQ help
only. The assistant streams answers (SSE) and can propose actions; anything
that mutates a workflow must be explicit, undoable where client-side, and
confirmed before it runs.

## Scope

- In: chat panel in both layouts; streaming render; conversation reload &
  reattach; starter chips, choice chips, action chips (apply/dismiss,
  confirm/reject); navigation to workflows; canvas suggestions applied only
  with explicit permission.
- Out: backend tool implementations, RAG ingestion (see BE spec), billing.

## Requirements

1. **Streaming.** Consume the BE SSE stream through `src/api/client.ts`
   (`adapter: "fetch"`, `responseType: "stream"`); render `delta` events
   incrementally; show tool activity (`tool_started`/`tool_finished`) and
   citations when present.
2. **Resumable.** On reload, reattach with `Last-Event-ID`; if the server
   answers the buffer expired, reload the conversation instead of erroring.
   Stop button calls the BE stop endpoint; partial text stays visible.
3. **Chips.** Starter chips per screen; choice chips answer the agent's
   question; action chips are never auto-applied — canvas edits require
   explicit user permission (and stay undoable), workflow actions require
   the confirm step.
4. **Roles.** Seller sees workflow tools; admin sees FAQ/navigation only —
   enforced by the BE, mirrored in UI menu visibility (never relied on for
   security, OWASP A01).
5. **States.** Route-level loading uses `PageLoading`; in-panel loading uses
   skeletons; errors surface via `showToast` with BE problem messages.

## Acceptance criteria

- [ ] Reloading mid-answer resumes the stream without duplicated text.
- [ ] A proposed layout/canvas change does nothing until the user applies
      the chip; dismissing persists across reload.
- [ ] Confirm is required before a workflow run action executes; reject
      leaves the workflow untouched.
- [ ] Admin account never sees workflow action chips.
- [ ] No auth token is read or stored by the panel (HttpOnly cookie only,
      ADR 0001).
