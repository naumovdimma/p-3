import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { GripVertical, ListChecks, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { moveItem } from '@/lib/reorder';
import {
  CHECKLIST_SYSTEM_LABELS,
  CHECKLIST_SYSTEM_ORDER,
  checklistTemplatesApi,
  type ChecklistSystemKey,
  type ChecklistTemplateItem,
} from '@/services/mounting-checklist-templates';

const normalizeItems = (items: ChecklistTemplateItem[]) =>
  items.map((item, index) => ({ ...item, sort_order: index + 1 }));

export function MountingChecklistTemplates() {
  const [system, setSystem] = useState<ChecklistSystemKey>('base');
  const [drafts, setDrafts] = useState<Partial<Record<ChecklistSystemKey, ChecklistTemplateItem[]>>>({});
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderInputs, setOrderInputs] = useState<Record<string, string>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    checklistTemplatesApi.load()
      .then(() => {
        if (active) {
          const loaded = checklistTemplatesApi.all();
          const normalized: Partial<Record<ChecklistSystemKey, ChecklistTemplateItem[]>> = {};
          CHECKLIST_SYSTEM_ORDER.forEach(key => { normalized[key] = normalizeItems(loaded[key]); });
          setDrafts(normalized);
        }
      })
      .catch(() => { if (active) setError('Не удалось загрузить шаблоны чек-листов'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const items = useMemo(() => drafts[system] ?? [], [drafts, system]);

  const customized = !loading && checklistTemplatesApi.isCustomized(system);

  const updateDraft = (next: ChecklistTemplateItem[]) => {
    setDrafts(current => ({ ...current, [system]: normalizeItems(next) }));
  };

  const orderInputKey = (id: string) => `${system}:${id}`;

  const clearSystemOrderInputs = () => {
    const prefix = `${system}:`;
    setOrderInputs(current => Object.fromEntries(
      Object.entries(current).filter(([key]) => !key.startsWith(prefix)),
    ));
  };

  const applyManualOrder = (id: string) => {
    const key = orderInputKey(id);
    const raw = orderInputs[key];
    if (raw == null) return;

    const currentIndex = items.findIndex(item => item.id === id);
    const numericOrder = Number(raw);
    if (currentIndex < 0 || raw.trim() === '' || !Number.isFinite(numericOrder)) {
      setOrderInputs(current => { const next = { ...current }; delete next[key]; return next; });
      return;
    }

    const targetIndex = Math.max(0, Math.min(items.length - 1, Math.round(numericOrder) - 1));
    if (targetIndex !== currentIndex) updateDraft(moveItem(items, currentIndex, targetIndex));
    setOrderInputs(current => { const next = { ...current }; delete next[key]; return next; });
  };

  const clearDragState = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, id: string) => {
    if (saving) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
    setDraggingId(id);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>, id: string) => {
    if (draggingId == null || draggingId === id || saving) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverId(id);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, id: string) => {
    event.preventDefault();
    const sourceId = draggingId;
    clearDragState();
    if (sourceId == null || sourceId === id) return;
    const sourceIndex = items.findIndex(item => item.id === sourceId);
    const targetIndex = items.findIndex(item => item.id === id);
    if (sourceIndex < 0 || targetIndex < 0) return;
    updateDraft(moveItem(items, sourceIndex, targetIndex));
    clearSystemOrderInputs();
  };

  const addItem = () => {
    const title = draft.trim();
    if (!title) return;
    updateDraft([...items, { id: `${system}_${Date.now()}`, title }]);
    setDraft('');
  };

  const patch = (id: string, p: Partial<ChecklistTemplateItem>) =>
    updateDraft(items.map(i => (i.id === id ? { ...i, ...p } : i)));

  const remove = (id: string) => updateDraft(items.filter(i => i.id !== id));

  const save = () => {
    setSaving(true);
    setError(null);
    const nextItems = normalizeItems(items);
    void checklistTemplatesApi.save(system, nextItems)
      .then(() => toast.success('Шаблон чек-листа сохранён'))
      .catch(() => {
        setDrafts(current => ({ ...current, [system]: normalizeItems(checklistTemplatesApi.get(system)) }));
        clearSystemOrderInputs();
        setError('Не удалось сохранить шаблон чек-листа');
        toast.error('Не удалось сохранить шаблон чек-листа');
      })
      .finally(() => setSaving(false));
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 mb-3">
        <ListChecks size={14} className="text-muted-foreground" />
        <h3 className="typo-section-label">Шаблоны чек-листов монтажа</h3>
        <Badge variant="outline" className="ml-auto">{items.length} пунктов</Badge>
      </div>
      <p className="typo-descriptor text-muted-foreground mb-3">
        Из этих шаблонов на этапе «Производство и монтаж» разворачивается чек-лист: общий блок + блоки
        по системам объекта. Пункты попадают в наряд-задание, акт монтажа и акт скрытых работ.
      </p>

      {/* Типы систем */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {CHECKLIST_SYSTEM_ORDER.map(key => (
          <button
            key={key}
            onClick={() => setSystem(key)}
            className={cn(
              'px-2.5 py-1 rounded-lg border transition-colors',
              system === key
                ? 'border-primary bg-primary/10 text-foreground font-medium'
                : 'border-border text-muted-foreground hover:text-foreground hover:bg-accent'
            )}
            style={{ fontSize: '14px' }}
          >
            {CHECKLIST_SYSTEM_LABELS[key]}
          </button>
        ))}
      </div>

      <p className="typo-descriptor text-muted-foreground mb-3">
        Меняйте номер вручную и подтверждайте Enter или перетаскивайте пункт за маркер. Изменения
        остаются черновиком до нажатия «Сохранить».
      </p>

      {loading && <p className="typo-descriptor text-muted-foreground">Загрузка шаблонов…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="space-y-2">
        {items.map((it, index) => (
          <div
            key={it.id}
            className={cn(
              'rounded-lg border border-border px-3 py-2 space-y-2 transition-colors',
              dragOverId === it.id && 'border-primary bg-primary/5',
              draggingId === it.id && 'opacity-60',
            )}
            onDragOver={(event) => handleDragOver(event, it.id)}
            onDrop={(event) => handleDrop(event, it.id)}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                draggable={!saving}
                aria-label={`Перетащить пункт «${it.title}»`}
                title="Перетащить пункт для изменения порядка"
                className="cursor-grab rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed"
                onDragStart={(event) => handleDragStart(event, it.id)}
                onDragEnd={clearDragState}
                disabled={saving}
              >
                <GripVertical size={15} />
              </button>
              <div className="w-16 shrink-0">
                <Label className="sr-only" htmlFor={`checklist-order-${system}-${it.id}`}>
                  Порядок пункта «{it.title}»
                </Label>
                <Input
                  id={`checklist-order-${system}-${it.id}`}
                  type="number"
                  min={1}
                  max={items.length || 1}
                  className="h-8 text-sm text-center"
                  aria-label={`Порядок пункта «${it.title}»`}
                  value={orderInputs[orderInputKey(it.id)] ?? String(it.sort_order ?? index + 1)}
                  onChange={(event) => setOrderInputs(current => ({
                    ...current,
                    [orderInputKey(it.id)]: event.target.value,
                  }))}
                  onBlur={() => applyManualOrder(it.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      applyManualOrder(it.id);
                      event.currentTarget.blur();
                    }
                  }}
                  disabled={saving}
                />
              </div>
              <Input
                className="h-8 text-sm flex-1"
                value={it.title}
                onChange={(e) => patch(it.id, { title: e.target.value })}
              />
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => remove(it.id)} disabled={saving}>
                <Trash2 size={14} className="text-muted-foreground" />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {([
                ['hidden_works', 'Скрытые работы'],
                ['requires_photo', 'Требует фото'],
                ['requires_serial', 'Требует S/N'],
              ] as const).map(([flag, label]) => (
                <label key={flag} className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={!!it[flag]}
                    onCheckedChange={(v) => patch(it.id, { [flag]: !!v })}
                  />
                  <span className="typo-descriptor">{label}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <p className="typo-descriptor text-muted-foreground">Пунктов нет — добавьте первый.</p>
        )}
      </div>

      <div className="flex items-center gap-2 mt-3">
        <div className="flex-1">
          <Label className="sr-only">Новый пункт</Label>
          <Input
            className="h-8 text-sm"
            placeholder="Новый пункт чек-листа"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addItem(); }}
          />
        </div>
        <Button size="sm" variant="outline" className="h-8 gap-1" onClick={addItem} disabled={loading || saving}>
          <Plus size={13} /> Добавить
        </Button>
        <Button size="sm" className="h-8 gap-1" onClick={save} disabled={loading || saving}>
          {saving ? 'Сохранение…' : 'Сохранить'}
        </Button>
        {customized && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            onClick={() => {
              void checklistTemplatesApi.reset(system)
                .then(() => {
                  setDrafts(current => ({ ...current, [system]: normalizeItems(checklistTemplatesApi.get(system)) }));
                  clearSystemOrderInputs();
                  setError(null);
                  toast.success('Шаблон сброшен к типовому');
                })
                .catch(() => { setError('Не удалось сбросить шаблон чек-листа'); toast.error('Не удалось сбросить шаблон чек-листа'); });
            }}
            disabled={saving}
          >
            <RotateCcw size={13} /> Сбросить
          </Button>
        )}
      </div>
    </div>
  );
}
