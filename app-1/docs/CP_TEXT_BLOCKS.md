# CP text blocks (header, notes, totals)

The final proposal prints several free-text phrases: the intro, the table
heading, the scope line, the notes under the table and the grand-total labels.
They are configured per proposal, not in code.

## Where the texts live

- Editor: the CP constructor, section «Тексты итогового КП».
- Storage: `sales.cp_text_blocks` in the project stage JSON. No database
  migration; edits apply to the current proposal only.
- Defaults and rules: `src/lib/cp-text-blocks.ts`
  (`defaultCpTextBlocks`, `resolveCpTextBlocks`, `composeCp*`).

Each block has `id`, `kind`, `text`, optional `system`, `enabled` and `custom`.
Kinds:

| Kind | Where it is printed |
| --- | --- |
| `docTitle` | Large document heading («КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ») |
| `intro` | Paragraphs above the table (one or several) |
| `tableTitle` | Heading row of the table |
| `scope` | Line «Стоимость работ включает в себя:» (Excel) |
| `note` | Numbered notes under the table |
| `total` | Grand-total labels (`total-one-time`, `total-monthly`) |

## Dependence on systems

Typical phrases may be bound to a project system (`fire`, `soue`, `rspi`,
`channels`, `apu`, and so on). Systems come from the project addresses
(`project.sites[].systems`). While the system is not selected, its phrase is
switched off by default; it stays visible in the editor and can be enabled
manually. If no systems are filled in, every typical phrase is available so
legacy proposals keep their usual text.

The default intro and table heading also depend on the systems: a project with
РСПИ gets the РСО wording, other projects get a generic sentence.

## Editing

- The checklist turns a phrase on or off; a switched-off phrase stays in the
  list and is excluded from the document.
- Every phrase is edited in place. Edits are saved to the current proposal with
  a short debounce, and are also stored when a CP version is generated.
- «Добавить абзац» and «Добавить примечание» create custom phrases; a custom
  phrase can be bound to a system or left common, and can be deleted.
- Placeholders in a phrase: `{client}` — organization, `{contact}` — contact
  person, `{contactPhone}` and `{contactEmail}` — their phone and e-mail. An
  empty value removes the placeholder together with a trailing dash, so a
  phrase never ends with «—».
- A saved table heading keeps the client tail from earlier versions; it is
  stripped on read (`stripTableTitleRecipient`), because the customer is
  printed in the top-right corner instead.

## Documents

The customer and their contact person are printed as a separate block in the
top-right corner of the first page, not inside the table heading. The data
comes from the CRM cards (`src/lib/cp-recipient.ts`): the organization from the
linked object passport, because the project card's «Имя / Компания» may hold
the contact person instead (that is how requests are created). The person is
taken from the first filled questionnaire contact, then from the project card,
then from the object's site contacts; position, phone and e-mail are filled
from the same source and from matching object contacts.

`generateCPPdf` and `generateCPXlsx` accept the block list as the trailing
`textBlocks` argument, followed by an optional `customer` object with the
passport organization and contacts. When they are omitted, the blocks are read
from the project (`cpTextBlocksForProject`) and only the project/questionnaire
cards are used. PDF prints the intro above the table, the table
heading, enabled notes in the footer and the edited total labels; Excel uses
the same texts in rows 14–16, its notes list and grand-total rows. The ПСК
template keeps its own supplier form and prints the same customer block on the
right.

Snapshots/versions keep their own line items; the generated files store the
texts as printed, so regenerating an old version is not required.
