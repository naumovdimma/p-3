# Finance workspace

The protected workspace is `/finance-workspace`; the director dashboard at
`/finance` remains separate. The shared application header owns the page title.
The workspace adds the short finance-control subtitle and keeps the period,
source state, and a single demo-mode indicator in its top row.

## Data boundaries

- 1C is the accounting source of truth. The workspace does not create, post, or
  change accounting documents or payment records in 1C.
- The 1C connection is not configured. The header's demo-mode tooltip explains
  that seeded 1C examples are illustrative, not synchronized records. CRM plan
  records remain distinct from those examples.
- The factual payment register contains only completed payment examples. Due,
  overdue, and scheduled items are not presented as executed bank operations;
  payment-control examples appear with their closing records or as forecasts.
- CRM payment plans are stored through the finance-plan API. They can be created,
  edited while planned, or cancelled. Cancellation remains in CRM history.
  Plans are not considered paid, matched to 1C, or sent to 1C.
- The plan model has no confirmed paid/completed status. The plan register must
  not imply completion from a planned date; actual payment status belongs to the
  1C source when it becomes available.
- Example documents and project-finance records are synthetic and are not
  linked to real CRM entities. Unavailable document files are shown as
  **«Файл недоступен»**, never as fabricated previews.

## Workspace behavior

- The period summary has four management metrics: contracts under control,
  documents expected, overdue payments, and upcoming payouts. The attention
  shortcuts open their corresponding filtered registers.
- Payments show completed 1C-style operations first, followed by the separate
  CRM plan register. When no plans exist, a compact empty state offers to add a
  planned payment instead of rendering an empty table.
- Closings combine existing monthly-service CRM records with illustrative
  accounting-status rows. Filters cover all rows, problems, missing documents,
  review, and expected payment. CRM service stage, accounting documents,
  document acceptance, and payment remain separate fields. Unknown accounting
  states stay unknown rather than being inferred from CRM cycle state.
- The document register exposes type/number, counterparty, contract, date,
  status, acceptance, and last update. Acceptance is shown only when supplied;
  absent acceptance data remains unknown.
- Project finance defaults to rows with financial data. “Требуют внимания” and
  “Без сопоставления” narrow the sample/plan records; “Все” additionally
  reveals CRM projects without financial data.
- Planning prioritizes the payment calendar. CRM plans and illustrative
  forecast events use distinct labels. An initial or calculated balance is
  identified as a scenario estimate; a bank balance or precise cash gap is not
  claimed without a confirmed opening balance and actual 1C movements. The chart
  remains a secondary view of movement, not an account balance.
- Empty states use a compact icon, concise explanation, and one relevant action
  such as adding a plan, clearing filters, or opening the related register.

A future accounting feed must be read-only from 1C to CRM, preserve source
labels and acceptance/status history, and avoid double counting when matching a
CRM plan to an actual transaction. No automatic matching is available before
actual operations are received.
