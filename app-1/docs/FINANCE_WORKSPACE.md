# Finance workspace

The finance workspace is a protected route at `/finance-workspace`. The existing
director dashboard at `/finance` remains separate and is not replaced.

## Data boundaries

- The workspace has no 1C connection. It must not imply that real accounting
  records were synchronized or that a synchronization action is available.
- Simulated 1C examples come from `src/services/finance-workspace-demo.ts` and
  are rendered inline in the normal payment, closing, document, project-finance
  and planning views. They use a visible **Демо** marker and are fictional,
  local display data—not a live feed, real accounting records, or data sent to
  1C. They are not attached to real CRM entities.
- The payment tab has a separate CRM-owned plan register backed by the
  `finance_plan` table and protected API. Plans can be created, edited while
  planned, and cancelled; cancellation remains in CRM history. Plans do not
  create or change accounting records and are not considered paid or matched
  to an accounting fact.
- Payment and document registers show simulated 1C rows when no feed is
  connected; their headings and document details identify the data as demo.
  CRM plan summaries remain based on saved CRM plans, not demo rows.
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
- Project-finance shows sample projects inline beside CRM projects. Each is
  marked **Демо**, has its own detail panel, is not linked to a real project,
  and is excluded from CRM totals/calculations.

## Workflows

- The header provides period selection, one compact demo indicator, the current
  1C connection state and the finance tabs.
- The first-screen payment summary uses saved CRM plans for the selected period,
  not the synthetic payment examples.
- Payments show sample 1C-style transactions in the main read-only register,
  separately from editable CRM plans. Plan editing/cancellation never sends a
  payment instruction or accounting document to 1C.
- The closings list combines actual read-only CRM monthly-service records with
  clearly marked sample 1C-style contract/document/payment statuses. CRM records
  retain their contract link, task creation and internal notes; demo rows have
  no CRM actions.
- The document register uses the ordinary search, filters, table and detail
  panel for sample 1C-style documents until a feed is connected. Demo files are
  unavailable, not fabricated previews.
- Planning's calendar and table distinguish CRM plans from inline sample 1C
  movements with separate visual labels. The forecast chart uses active CRM
  plans only and displays cumulative net planned movement relative to zero, not
  a bank balance. The opening balance and real actual movements are unknown, so
  the interface does not calculate an exact forecast balance or assert a cash
  gap. Demo movements never affect CRM summaries or forecast calculations.
- Actual project receipts, expenses and project-to-fact reconciliation are not
  available. Example finance movements remain separate from CRM project totals.

A future accounting feed must be read-only from 1C to CRM, source-label every
synchronized record, preserve plan-versus-fact separation, avoid duplicate
counting when matching a plan to an actual transaction, and display unavailable
or stale data explicitly. Existing CRM plans must never create or alter 1C
records. Automatic plan-to-fact matching remains unavailable until actual
operations are received.
