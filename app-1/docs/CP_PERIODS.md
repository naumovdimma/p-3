# CP period dates

The period of a CP position («Период предоставления») is a **calendar date**,
not a number of months. Every position — one-time and monthly — carries its own
date, and the table prints a real date instead of «1 мес.» / «40 р.дн.».

## Storage

- The editable line keeps the date in `CpLine.periodDate` (`YYYY-MM-DD`).
- Generated proposals freeze the printed date in
  `CPVersionItem.period_date` inside `sales.cp_versions` (project stage JSON).
- The merge switch is `sales.cp_merge_periods` (default `true`).
- No database migration is involved: both fields live in the stage JSON.

## Fallback chain

The date printed for a position is resolved in this order:

1. the position's own date (`periodDate` / `period_date`);
2. the proposal deadline `sales.cp_deadline`;
3. the legacy label: «40 р.дн.» for one-time rows, «1 мес.» for monthly rows.

That keeps old proposals without dates looking exactly as before. Dates outside
2000–2100 are treated as missing, so a broken year (for example `0023-12-12`)
hits the fallback instead of the document.

## Merging rules

- Dates are counted and merged **per address**: the same date at two addresses
  never shares a cell.
- Merging also never crosses a CP section heading, a subtotal row, or the split
  between one-time and monthly positions.
- Rows with the **same date** stand side by side and print one vertically
  merged date cell.
- Rows with **different dates** are printed separately; dates are never summed.
- Rows without any date are printed one by one with the fallback label, so they
  are never merged by an empty value.
- When merging is enabled, positions inside a section are ordered by date
  (addresses keep their original order); when it is disabled, the constructor
  order is preserved.

## Constructor

- Every row has its own «Период предоставления» date input, so one position can
  get a different date without disabling merging first.
- «Единая дата для адреса» applies one date to every position of the address.
- The «Объединять одинаковые даты» switch stores `sales.cp_merge_periods`.
  When it is on, positions inside a section stand next to each other by date
  and the documents merge equal dates; when it is off, the constructor order is
  kept and every row prints its own period cell.
- When a proposal is reopened, dates are restored from the last version.

## Documents

- **PDF (R-3 template)**: positions of one address and section with equal dates
  use a single cell via the table `rowSpan`.
- **Excel**: the period column of equal dates is merged vertically
  (`mergeCells`), with the date only in the first row.
- **ПСК template**: the «Срок» column is merged the same way; lines without a
  date keep their previous text.

The shared helpers (`normalizePeriodDate`, `resolvePeriodDate`,
`sortRowsByPeriod`, `buildPeriodCells`) live in `src/lib/cp-periods.ts` and are
used by the constructor and all three generators.
