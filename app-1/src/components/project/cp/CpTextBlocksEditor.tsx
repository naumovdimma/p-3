import { Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cpTextBlockSystemLabel, createCustomTextBlock } from '@/lib/cp-text-blocks';
import { SYSTEM_CATALOG, systemShortLabel } from '@/lib/system-catalog';
import type { CPTextBlock, ProjectSiteSystemKey } from '@/types/project';

interface Props {
  blocks: CPTextBlock[];
  systems: ProjectSiteSystemKey[];
  onChange: (blocks: CPTextBlock[]) => void;
}

const snippet = (block: CPTextBlock) => {
  const text = block.text.trim();
  if (!text) return 'Без текста';
  return text.length > 42 ? `${text.slice(0, 42)}…` : text;
};

function BlockRow({
  block,
  toggleable,
  onChange,
  onRemove,
}: {
  block: CPTextBlock;
  toggleable: boolean;
  onChange: (patch: Partial<CPTextBlock>) => void;
  onRemove?: () => void;
}) {
  return (
    <div className={`rounded-md border border-border p-2 space-y-1.5 ${block.enabled ? '' : 'opacity-60'}`}>
      <div className="flex items-start gap-2">
        {toggleable && (
          <Checkbox
            checked={block.enabled}
            aria-label={`Включить фразу «${snippet(block)}»`}
            className="mt-2 shrink-0"
            onCheckedChange={(checked) => onChange({ enabled: Boolean(checked) })}
          />
        )}
        <Textarea
          aria-label="Текст фразы"
          className="min-h-[110px] flex-1 text-sm"
          value={block.text}
          placeholder="Текст фразы"
          rows={4}
          onChange={(event) => onChange({ text: event.target.value })}
        />
        {onRemove && (
          <button
            type="button"
            aria-label="Удалить фразу"
            title="Удалить фразу"
            onClick={onRemove}
            className="mt-1 p-1 rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {block.custom ? (
          <Select
            value={block.system ?? 'common'}
            onValueChange={(value) => onChange({ system: value === 'common' ? undefined : (value as ProjectSiteSystemKey) })}
          >
            <SelectTrigger aria-label="Привязка к системе" className="h-6 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="common">Общая фраза</SelectItem>
              {SYSTEM_CATALOG.map((system) => (
                <SelectItem key={system.key} value={system.key}>{system.short}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : block.system ? (
          <Badge variant="outline" className="text-[10px] h-5">
            {cpTextBlockSystemLabel(block.system)}
          </Badge>
        ) : null}
        <span className="typo-descriptor text-[10px] text-muted-foreground">
          {block.enabled ? 'Печатается в КП' : 'Не печатается'}
        </span>
      </div>
    </div>
  );
}

/** Настройка верхней надписи, примечаний и итоговых строк итогового КП. */
export function CpTextBlocksEditor({ blocks, systems, onChange }: Props) {
  const patchBlock = (id: string, patch: Partial<CPTextBlock>) => {
    onChange(blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)));
  };
  const removeBlock = (id: string) => onChange(blocks.filter((block) => block.id !== id));
  const addBlock = (kind: 'intro' | 'note') => onChange([...blocks, createCustomTextBlock(kind)]);

  const docTitle = blocks.filter((block) => block.kind === 'docTitle');
  const intro = blocks.filter((block) => block.kind === 'intro');
  const tableTitle = blocks.filter((block) => block.kind === 'tableTitle');
  const scope = blocks.filter((block) => block.kind === 'scope');
  const notes = blocks.filter((block) => block.kind === 'note');
  const totals = blocks.filter((block) => block.kind === 'total');
  const systemsLabel = systems.length > 0
    ? systems.map((system) => systemShortLabel(system)).join(', ')
    : 'системы не указаны — показаны все типовые фразы';

  return (
    <section className="rounded-lg border border-border p-3 space-y-3">
      <div className="space-y-1">
        <h4 className="typo-section-label">Тексты итогового КП</h4>
        <p className="typo-descriptor text-xs text-muted-foreground">
          Верхняя надпись, примечания и итоговые строки печатаются в PDF и Excel.
          Состав фраз зависит от выбранных систем: {systemsLabel}.
        </p>
        <p className="typo-descriptor text-xs text-muted-foreground">
          Подстановки: {'{client}'} — заказчик, {'{contact}'} — контактное лицо,
          {'{contactPhone}'} и {'{contactEmail}'} — телефон и почта контакта.
        </p>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <p className="typo-descriptor text-xs font-semibold">Верхняя надпись</p>
          {docTitle.map((block) => (
            <BlockRow
              key={block.id}
              block={block}
              toggleable={false}
              onChange={(patch) => patchBlock(block.id, patch)}
            />
          ))}
          {intro.map((block) => (
            <BlockRow
              key={block.id}
              block={block}
              toggleable
              onChange={(patch) => patchBlock(block.id, patch)}
              onRemove={block.custom ? () => removeBlock(block.id) : undefined}
            />
          ))}
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => addBlock('intro')}>
            <Plus size={13} /> Добавить абзац
          </Button>

          {tableTitle.map((block) => (
            <BlockRow
              key={block.id}
              block={block}
              toggleable={false}
              onChange={(patch) => patchBlock(block.id, patch)}
            />
          ))}
          {scope.map((block) => (
            <BlockRow
              key={block.id}
              block={block}
              toggleable={false}
              onChange={(patch) => patchBlock(block.id, patch)}
            />
          ))}
        </div>

        <div className="space-y-2">
          <p className="typo-descriptor text-xs font-semibold">Примечания под таблицей</p>
          {notes.map((block) => (
            <BlockRow
              key={block.id}
              block={block}
              toggleable
              onChange={(patch) => patchBlock(block.id, patch)}
              onRemove={block.custom ? () => removeBlock(block.id) : undefined}
            />
          ))}
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => addBlock('note')}>
            <Plus size={13} /> Добавить примечание
          </Button>
        </div>

        <div className="space-y-2">
          <p className="typo-descriptor text-xs font-semibold">Итоговые строки</p>
          {totals.map((block) => (
            <BlockRow
              key={block.id}
              block={block}
              toggleable={false}
              onChange={(patch) => patchBlock(block.id, patch)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
