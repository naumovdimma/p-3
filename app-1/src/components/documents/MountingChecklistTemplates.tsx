import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Plus, Trash2, RotateCcw, ListChecks, LockKeyhole, Workflow } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  CHECKLIST_SYSTEM_LABELS,
  CHECKLIST_SYSTEM_ORDER,
  checklistTemplatesApi,
  type ChecklistSystemKey,
  type ChecklistTemplateItem,
} from '@/services/mounting-checklist-templates';
import { taskPatternsApi, type TaskPattern } from '@/services/task-patterns';

export function MountingChecklistTemplates() {
  const [system, setSystem] = useState<ChecklistSystemKey>('base');
  const [drafts, setDrafts] = useState<Partial<Record<ChecklistSystemKey, ChecklistTemplateItem[]>>>({});
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [systemTasks, setSystemTasks] = useState<TaskPattern[]>([]);

  useEffect(() => {
    let active = true;
    checklistTemplatesApi.load()
      .then(() => {
        if (active) setDrafts(checklistTemplatesApi.all());
      })
      .catch(() => { if (active) setError('Не удалось загрузить шаблоны чек-листов'); })
      .finally(() => { if (active) setLoading(false); });
    setSystemTasks(taskPatternsApi.getSystemTasksByStage('mounting'));
    return () => { active = false; };
  }, []);

  const items = useMemo(() => drafts[system] ?? [], [drafts, system]);

  const customized = !loading && checklistTemplatesApi.isCustomized(system);

  const updateDraft = (next: ChecklistTemplateItem[]) => {
    setDrafts(current => ({ ...current, [system]: next }));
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
    void checklistTemplatesApi.save(system, items)
      .then(() => toast.success('Шаблон чек-листа сохранён'))
      .catch(() => {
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

      <section className="mb-5 rounded-lg border border-primary/20 bg-primary/[0.03] p-3" aria-labelledby="mounting-system-tasks-title">
        <div className="flex items-start gap-2">
          <Workflow size={15} className="mt-0.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 id="mounting-system-tasks-title" className="text-sm font-semibold">Автоматические задачи этапа</h4>
              <Badge variant="secondary">{systemTasks.length}</Badge>
              <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
                <LockKeyhole size={11} /> Только просмотр
              </Badge>
            </div>
            <p className="typo-descriptor mt-1 text-muted-foreground">
              Эти системные задачи создаются для этапа «Производство и монтаж» автоматически. Их нельзя изменить в справочнике.
            </p>
          </div>
        </div>
        <div className="mt-3 space-y-1.5">
          {systemTasks.map(task => (
            <div key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border/70 bg-background px-3 py-2">
              <span className="min-w-0 flex-1 text-sm font-medium">{task.title}</span>
              <Badge variant="outline" className="font-normal">{task.assignee_role || 'Исполнитель не указан'}</Badge>
              <span className="text-xs text-muted-foreground">
                {task.completion_type === 'auto' ? 'Завершение автоматически' : 'Завершение вручную'}
              </span>
            </div>
          ))}
          {!systemTasks.length && (
            <p className="typo-descriptor rounded-md border border-dashed border-border px-3 py-2 text-muted-foreground">
              Для этого этапа системные задачи не настроены.
            </p>
          )}
        </div>
      </section>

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

      {loading && <p className="typo-descriptor text-muted-foreground">Загрузка шаблонов…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="space-y-2">
        {items.map(it => (
          <div key={it.id} className="rounded-lg border border-border px-3 py-2 space-y-2">
            <div className="flex items-center gap-2">
              <Input
                className="h-8 text-sm"
                value={it.title}
                onChange={(e) => patch(it.id, { title: e.target.value })}
              />
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => remove(it.id)}>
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
                  setDrafts(current => ({ ...current, [system]: checklistTemplatesApi.get(system) }));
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
