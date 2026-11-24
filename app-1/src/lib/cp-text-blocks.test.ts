import { describe, expect, it } from 'vitest';
import type { CPTextBlock } from '@/types/project';
import {
  applyCpTextPlaceholders,
  composeCpDocTitle,
  composeCpIntro,
  composeCpNotes,
  composeCpScope,
  composeCpTableTitle,
  cpTotalLabel,
  createCustomTextBlock,
  defaultCpTextBlocks,
  resolveCpTextBlocks,
} from './cp-text-blocks';

const find = (blocks: CPTextBlock[], id: string) => blocks.find((block) => block.id === id);

describe('defaultCpTextBlocks', () => {
  it('includes РСО phrases for a project with РСПИ', () => {
    const blocks = defaultCpTextBlocks(['rspi']);
    expect(find(blocks, 'note-rso-contract')?.enabled).toBe(true);
    expect(find(blocks, 'intro-main')?.text).toContain('сопряжения ОСО');
    expect(find(blocks, 'table-title')?.text).toContain('АПУ РСО');
  });

  it('hides system phrases and uses a generic intro for other systems', () => {
    const blocks = defaultCpTextBlocks(['fire']);
    expect(find(blocks, 'note-rso-contract')?.enabled).toBe(false);
    expect(find(blocks, 'note-visit')?.enabled).toBe(false);
    expect(find(blocks, 'intro-main')?.text).toContain('монтажу');
    expect(find(blocks, 'table-title')?.text).toBe('Коммерческое предложение на работы и оборудование');
  });

  it('keeps all typical phrases while project systems are unknown', () => {
    const blocks = defaultCpTextBlocks([]);
    expect(find(blocks, 'note-rso-contract')?.enabled).toBe(true);
    expect(find(blocks, 'note-visit')?.enabled).toBe(true);
  });
});

describe('resolveCpTextBlocks', () => {
  it('applies saved edits and keeps missing typical phrases', () => {
    const saved = [
      { id: 'intro-main', kind: 'intro', text: 'Свой текст вступления', enabled: false },
      { id: 'note-validity', kind: 'note', text: 'Срок действия — 2 месяца', enabled: true },
    ];
    const blocks = resolveCpTextBlocks(saved, ['rspi']);

    expect(find(blocks, 'intro-main')).toMatchObject({ text: 'Свой текст вступления', enabled: false });
    expect(find(blocks, 'note-validity')?.text).toBe('Срок действия — 2 месяца');
    expect(find(blocks, 'note-rso-contract')).toBeDefined();
  });

  it('removes the recipient tail from a saved table title', () => {
    const blocks = resolveCpTextBlocks(
      [{ id: 'table-title', kind: 'tableTitle', text: 'СОПРЯЖЕНИЕ через АПУ РСО — {client}', enabled: true }],
      ['rspi'],
    );

    expect(composeCpTableTitle(blocks)).toBe('СОПРЯЖЕНИЕ через АПУ РСО');
  });

  it('keeps user phrases and ignores broken entries', () => {
    const custom = createCustomTextBlock('note');
    const blocks = resolveCpTextBlocks([
      { ...custom, text: 'Примечание заказчика' },
      { id: 'broken', kind: 'unknown', text: 'x' },
      null,
    ], []);

    expect(blocks.some((block) => block.id === custom.id && block.text === 'Примечание заказчика')).toBe(true);
    expect(blocks.some((block) => block.id === 'broken')).toBe(false);
  });
});

describe('document text composition', () => {
  const blocks: CPTextBlock[] = [
    { id: 'doc-title', kind: 'docTitle', text: 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', enabled: true },
    { id: 'intro-main', kind: 'intro', text: 'Первый абзац для {client}', enabled: true },
    { id: 'custom-intro', kind: 'intro', text: 'Второй абзац', enabled: true, custom: true },
    { id: 'intro-off', kind: 'intro', text: 'Выключенный абзац', enabled: false },
    { id: 'table-title', kind: 'tableTitle', text: 'Заголовок — {client}', enabled: true },
    { id: 'scope-main', kind: 'scope', text: 'Стоимость работ включает в себя:', enabled: true },
    { id: 'note-one', kind: 'note', text: 'Первое примечание', enabled: true },
    { id: 'note-two', kind: 'note', text: 'Второе примечание', enabled: false },
    { id: 'total-one-time', kind: 'total', text: 'Свой итог', enabled: true },
  ];

  it('joins enabled intro paragraphs and substitutes the client', () => {
    expect(composeCpIntro(blocks, { client: 'ООО «Ромашка»' })).toBe(
      'Первый абзац для ООО «Ромашка»\n\nВторой абзац',
    );
  });

  it('renders the table title, the scope line and only enabled notes', () => {
    expect(composeCpDocTitle(blocks)).toBe('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ');
    expect(composeCpTableTitle(blocks, { client: 'ООО «Ромашка»' })).toBe('Заголовок — ООО «Ромашка»');
    expect(composeCpScope(blocks)).toBe('Стоимость работ включает в себя:');
    expect(composeCpNotes(blocks)).toEqual(['Первое примечание']);
  });

  it('uses the edited total label and falls back when it is missing', () => {
    expect(cpTotalLabel(blocks, 'total-one-time', 'Типовой итог')).toBe('Свой итог');
    expect(cpTotalLabel(blocks, 'total-monthly', 'Типовой итог')).toBe('Типовой итог');
  });

  it('removes the dangling dash when the client is empty', () => {
    expect(applyCpTextPlaceholders('Заголовок — {client}')).toBe('Заголовок');
    expect(applyCpTextPlaceholders('Заголовок — {client}', { client: 'ООО «Ромашка»' })).toBe(
      'Заголовок — ООО «Ромашка»',
    );
  });

  it('substitutes the contact person details', () => {
    expect(
      applyCpTextPlaceholders('Контакт: {contact}, тел. {contactPhone}, {contactEmail}', {
        contact: 'Иванов Иван',
        contactPhone: '+7 900 111-11-11',
        contactEmail: 'ivan@romashka.ru',
      }),
    ).toBe('Контакт: Иванов Иван, тел. +7 900 111-11-11, ivan@romashka.ru');
  });
});

describe('createCustomTextBlock', () => {
  it('creates distinct enabled phrases', () => {
    const first = createCustomTextBlock('note');
    const second = createCustomTextBlock('note');
    expect(first.id).not.toBe(second.id);
    expect(first).toMatchObject({ kind: 'note', enabled: true, custom: true });
  });
});
