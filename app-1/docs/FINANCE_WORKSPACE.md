# Finance workspace

The finance workspace is a protected route at `/finance-workspace`. The existing
director dashboard at `/finance` remains separate and is not replaced.

## Data boundaries

- The workspace has no 1C connection. It must not imply that real accounting
  records were synchronized or that a synchronization action is available.
- Demo payment, document, project-finance and planning examples come from
  `src/services/finance-workspace-demo.ts`. The compact **Демо** indicator marks
  the example mode. These examples are not accounting records, are not sent to
  1C and are discarded on reload.
- The payment tab has a separate CRM-owned plan register backed by the
  `finance_plan` table and protected API. Plans can be created, edited while
  planned, and cancelled; cancellation remains in CRM history. Plans do not
  create or change accounting records and are not considered paid or matched
  to an accounting fact.
- Actual-operation and accounting-document areas state that 1C data are
  unavailable. Synthetic examples are visually separate and excluded from the
  CRM-plan summaries and projections.
- The closings tab reads existing monthly-service records from CRM. It displays
  the CRM service stage and cycle presence separately from accounting document
  and payment states. It does not create or edit CRM service cycles or accounting
  records. Contract actions reuse the existing CRM task and internal-comment
  systems.
- When 1C is unavailable, document and payment states in the closing register
  remain unknown; CRM cycle fields are never used to infer them. The page does
  not offer batch-close, document-generation, or manual accounting-status
  actions.
- Demo document filenames are not real files; the detail panel shows an
  unavailable-file state instead of a mock document preview.
- Project-finance amounts remain synthetic. A CRM project link is shown only
  for an exact title match; example amounts are not attached to that project or
  used in CRM calculations.

## Workflows

- The header provides period selection, one compact demo indicator, the current
  1C connection state and the finance tabs.
- The first-screen payment summary uses saved CRM plans for the selected period,
  not the synthetic payment examples.
- Payments distinguish unavailable actual 1C operations, editable CRM plans,
  and separate transient demo scenarios. Plan editing/cancellation never sends
  a payment instruction or accounting document to 1C.
- The closings list uses the CRM service stage and cycle history, shows document
  and payment data from 1C as unavailable, and offers an existing contract link,
  CRM-task creation and internal notes.
- The document register presents only examples until accounting documents are
  received. Search, filtering, the detail panel and unavailable-file state remain
  available for those examples.
- Planning's calendar, table and future-flow chart use active CRM plans only.
  The chart displays cumulative net planned movement relative to zero, not a
  bank balance. The opening balance and actual 1C movements are unknown, so the
  interface does not calculate an exact forecast balance or assert a cash gap.
- Synthetic planning examples appear in a separate collapsed section and are
  excluded from the calendar, CRM plan register, summary values and forecast.
- Actual project receipts, expenses and project-to-fact reconciliation are not
  available. Example finance movements remain separate from CRM project totals.

A future accounting feed must be read-only from 1C to CRM, source-label every
synchronized record, preserve plan-versus-fact separation, avoid duplicate
counting when matching a plan to an actual transaction, and display unavailable
or stale data explicitly. Existing CRM plans must never create or alter 1C
records. Automatic plan-to-fact matching remains unavailable until actual
operations are received.
