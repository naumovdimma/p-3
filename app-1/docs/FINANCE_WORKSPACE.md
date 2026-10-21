# Finance workspace

The accounting workspace is a protected route at `/finance-workspace`.
The existing director dashboard at `/finance` is separate and is not replaced
or duplicated by this workspace.

## Sources and data boundary

- Payment, document, project-finance and planning registers use synthetic examples
  from `src/services/finance-workspace-demo.ts`; the **Demo** badge explains this.
- The closing count in the monthly summary also includes eligible existing CRM
  monthly-service cycles for the current month, read-only. The other summary
  indicators reflect the corresponding synthetic payment/document examples.
- Payment creation, closing-readiness checks, and the displayed results are
  local UI demonstrations. They are not persisted and are discarded on reload.
- No accounting documents are created or transmitted. No 1C integration or
  finance write endpoint is called; the header shows one **1C not connected**
  state.
- The Closings tab reads existing monthly-service records through
  `monthlyApi.list()` / `monthlyApi.refresh()`. It shows those CRM records beside
  clearly labelled demo rows in one register and links back to their original
  CRM cards. It does not create or update contracts, cycles, projects, or services.
- Project-finance values remain synthetic. A CRM link is shown only for an exact
  project-title match; examples are never associated to arbitrary projects.
- Document previews are inline, non-valid mockups. They have no legal or
  accounting effect.

## Workflows

- The header provides a period selector, compact demo and 1C indicators, and a
  four-item summary. Summary items open the relevant register with a filter
  applied.
- Payments have quick status filters, search and secondary filters, a compact
  register, a detail panel, and a local-only planned-payment example.
- Closings combine read-only CRM service records and demo rows; the month,
  status filters, document summaries, per-record history, and batch readiness
  review are available without invoking an accounting operation.
- Documents are grouped by attention/signing/completion state. Details and
  their mock preview stay in the same side panel.
- Project finance uses a compact table with project financial details, synthetic
  receipt/expense examples, related demo documents, and only verified CRM links.
- Planning offers week/month calendar views, daily operation details, a compact
  cash-balance line, and an expandable demo cash-gap explanation.

When a real 1C integration is introduced, replace synthetic financial records
with source-labelled synchronized data and define an explicit, authorized
backend contract before enabling any accounting write operation.
