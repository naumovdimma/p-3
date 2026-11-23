# Price reference book

The price reference (Справочники → Прайс) lists the shared price positions that
feed the CP constructor. Every section is backed by `catalog_price_item`; the
`Из КП` section additionally filters rows that the CP constructor touched
(`cp_saved_at` is set) and sorts them by the newest change.

## Editing positions

Each row can be edited in place: name, unit, price, the “₽/мес” flag and the
note. Enter confirms a row, Escape cancels it. Saving sends
`PATCH /api/catalog-price-item/{id}` and replaces the row with the server
response, so the list always shows persisted values.

- Editing is allowed for the catalog managers (`director`, `admin`); the API
  enforces the same rule and the UI surfaces its error message.
- `Из КП` rows keep their source column read-only: “Добавлена из КП” for rows the
  constructor created and “Изменена из КП” for shared rows it updated, with the
  change date. Editing the position in the reference does not change that
  origin.
- The note is stored in `vat_note` (up to 255 characters) and is the same column
  the CP save dialog writes.

## Saving a CP position to the price list

`CpSaveToPriceDialog` offers two outcomes for a changed CP line:

- **Создать новую** creates a separate position in the `Из КП` category,
  published immediately, and stores the note typed in the dialog.
- **Обновить существующую** updates the shared catalog row and keeps its current
  note, so a CP author cannot overwrite reference notes by accident.
