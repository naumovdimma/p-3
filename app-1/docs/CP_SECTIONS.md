# CP sections (blocks by system)

A CP section ("раздел КП") is the heading that groups positions inside a
proposal. It is deliberately **not** an engineering system and **not** a price
category: one block can collect several price categories, and any position can
be moved to another block manually.

The catalogue of blocks lives in `src/lib/cp-sections.ts`. Keys and default
titles are fixed; titles can be overridden per proposal.

| Key | Default title | Price categories assigned by default |
| --- | --- | --- |
| `rso` | Сопряжение ОСО с РСО | `price-integration`, `price-design` |
| `rspi` | Подключение ОСПИ к ЦАСПИ | — (assigned manually) |
| `channels` | Организация каналов связи | `price-channels` |
| `maintenance` | Техническое обслуживание | `price-maintenance` |
| `other` | Прочие работы и оборудование | `price-equipment`, `price-installation`, `price-from-cp` |

## Order and visibility

- Blocks always follow the table order: РСО → РСПИ → каналы связи → ТО → прочее.
- Empty blocks are not printed; only blocks with at least one position appear.
- Other systems (АПС, СОУЭ, ОС, видеонаблюдение, СКУД, АПУ) do not have their
  own blocks yet and fall into `other`.
- Техническое обслуживание is always a separate block. Monthly positions can be
  attributed by category or moved manually.
- Blocks exist inside each address (site scope); the «Общее» scope keeps its
  existing behaviour.

## Assignment

- A new position gets its block from the price category
  (`sectionForCategory`); unknown categories fall back to `other`.
- The price picker has a single category selector; the block of the next
  positions follows from that category and is shown as a hint under the
  selector, so the picker never asks for the same choice twice.
- The row editor has a «Раздел КП» selector, which moves an existing line to
  another block without changing its price or quantity.
- Block titles are renamed right in the table heading and stored per proposal in
  `sales.cp_section_titles` (`Record<string, string>`). No database migration is
  involved: the map lives in the project stage JSON.

## Snapshots

`CPVersionItem.section` stores the block of every generated position. Proposals
created before the field existed are normalised on restore: a known key is kept,
anything else becomes `other`; if the snapshot has no block at all, the block is
derived from the source price category.

## Documents

PDF, Excel and the ПСК template print one heading row per non-empty block:

- position numbering stays continuous across the whole proposal;
- each block ends with its own subtotal (separately for one-time and monthly
  amounts);
- grand totals stay at the end of the proposal and are not split by block.

`generateCPPdf`, `generateCPXlsx` and `generateProjectCpByTemplate` accept the
per-proposal title map as the trailing `sectionTitles` argument.

Section headings also break period merging: a merged period cell never crosses
a heading, a subtotal or the one-time/monthly split. See
[`CP_PERIODS.md`](./CP_PERIODS.md) for the date and merging rules.
