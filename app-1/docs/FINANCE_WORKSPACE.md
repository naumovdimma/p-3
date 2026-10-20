# Finance workspace (demo mode)

The accounting workspace is a separate protected route at `/finance-workspace`.
It is intended for directors and accounting roles. The existing director dashboard
remains at `/finance` and is not replaced or duplicated by this workspace.

## Scope and data boundary

- Payment, contract closing, document, and cash-planning examples are synthetic
  frontend data from `src/services/finance-workspace-demo.ts`.
- Creating a planned payment and running a monthly closing batch are local UI
  demonstrations only. Their state is not persisted and is discarded on reload.
- Document previews are clearly marked non-valid mockups. No accounting files
  are created or transmitted.
- No 1C API, external integration, or finance write endpoint is called. The UI
  explicitly reports that 1C synchronization is not connected.
- Project rows may read the existing CRM project list to provide genuine links
  to project cards. All attached financial amounts and responsibility examples
  remain synthetic and are marked as demo data.

## Workflows

The workspace has Payments, Contracts and closings, Documents, Project finance,
and Planning tabs. Payment and document registers support period/search/status
filters and detail panels. Closing batches display per-contract simulated
outcomes, preserving incomplete-data examples as errors. Planning calculates a
sample cash-balance curve from an explicit demo opening balance and the bundled
events; negative balances are presented as risks, never as live forecasts.

## 1C boundary

This interface is a prototype and does not replace 1C. Do not describe a local
demo action as a completed accounting operation. When a real integration is
introduced, replace demo records with source-labelled synchronized data and
require an explicit backend contract for every write operation.
