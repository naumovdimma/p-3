# Finance workspace

The finance workspace is a protected route at `/finance-workspace`. The existing
director dashboard at `/finance` remains separate and is not replaced.

## Data boundaries

- The workspace currently has no 1C connection. It must not imply that real
  accounting records have been synchronized or that a synchronization action is
  available.
- Demo payment, document, project-finance, and planning examples come from
  `src/services/finance-workspace-demo.ts`. The compact **Демо** indicator marks
  those examples. They are not accounting records, are not included with CRM
  monthly-service entries, are not sent to 1C, and are discarded on reload.
- The payment tab has a separate CRM-owned plan register backed by the
  `finance_plan` table and protected API. Plans can be created, edited while
  planned, and cancelled; cancellation is retained as a status. This register
  does not read from or write to 1C and does not claim a plan is paid or matched
  to an accounting fact.
- A separate payment example form remains transient demonstration behavior. It
  is not a saved CRM plan and is discarded on reload.
- The closings tab reads existing monthly-service records from CRM in read-only
  mode. It does not create, edit, or delete cycles, documents, payments, or
  accounting records. CRM cycle presence is shown separately from accounting
  document and payment states.
- When 1C is not connected, the closings tab displays accounting document and
  payment states as unavailable instead of inferring them from CRM cycle fields.
  It does not offer batch-close, document-generation, or manual accounting-status
  actions.
- The document register contains demo scenarios only. Its sample filenames do
  not represent available files; the detail panel says the file is unavailable
  rather than rendering a mock accounting document.
- Project-finance amounts and planning forecasts are synthetic scenarios. A CRM
  project link is shown only for an exact project-title match; example amounts
  are not associated with CRM projects or used in CRM calculations.

## Workflows

- The header provides period selection, one compact demo indicator, an explicit
  1C-not-connected state, and links into the appropriate registers.
- Payments provide quick filters, search, detail panels, and a transient demo
  payment form alongside a distinct saved CRM plan register.
- Planning shows active CRM plans for the selected month and selected date in
  a visually separate group from the synthetic calendar examples. The existing
  chart remains a clearly labeled demo scenario; it is not a CRM-plan forecast.
- Closings show CRM monthly-service cycles and clearly separate unknown 1C
  document/payment states. Details show the CRM contract, cycle history, and a
  link to the original CRM service card.
- Documents provide search, filtering, a read-only detail panel, and an explicit
  unavailable-file state for examples.
- Project finance provides a compact example register with separate example
  movements, documents, and only verified CRM links.
- Planning provides a demo calendar, example cash-flow chart, and example risk
  details, plus a separate calendar listing of saved CRM plans. Neither the
  opening balance nor forecast is a live balance or a real cash-flow prediction;
  CRM plans are not yet part of the chart or the project-finance totals.

A future 1C integration must be read-only from 1C to CRM, source-label every
synchronized record, preserve plan-versus-fact separation, avoid duplicate
counting when matching a plan to an actual transaction, and display unavailable
or stale data explicitly. Existing CRM plans are durable CRM records and must
never create or alter 1C records. CRM project-finance totals, matching to facts,
and forecast integration are not yet connected to this plan register.
