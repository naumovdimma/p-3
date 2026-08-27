import { useState, useEffect } from 'react';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Mail, Phone, MessageCircle, Send, Globe, ExternalLink, Save, X, User, Building2, Hash, Loader2, Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Lead, LeadChannel, LeadStatus, LeadWorkDirection, LeadQualification } from '@/types/lead';
import { CHANNEL_LABELS, STATUS_LABELS, WORK_DIRECTION_LABELS, QUALIFICATION_LABELS } from '@/types/lead';

import { COLUMN_LABELS } from '@/types/kanban-guards';
import { projectsApi } from '@/services/api';
import { updateLead } from '@/services/leads-data';
import { objectsApi, subscribeObjects, openObjectPassport } from '@/services/object-passports';
import type { ObjectPassport } from '@/types/object-passport';
import { OBJECT_STATUS_LABELS } from '@/types/object-passport';
import type { Project } from '@/types/project';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { toast } from 'sonner';

const channelIcons: Record<LeadChannel, React.ReactNode> = {
  email: <Mail size={16} />,
  phone: <Phone size={16} />,
  whatsapp: <MessageCircle size={16} />,
  telegram: <Send size={16} />,
  website_form: <Globe size={16} />,
};

const statusColors: Record<LeadStatus, string> = {
  new: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] border-[hsl(var(--status-info)/.2)]',
  in_progress: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  converted: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] border-[hsl(var(--status-success)/.2)]',
  rejected: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))] border-[hsl(var(--status-error)/.2)]',
};

interface LeadDetailSheetProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeadUpdate: (lead: Lead) => void;
  onOpenProject?: (projectId: string) => void;
}

export function LeadDetailSheet({ lead, open, onOpenChange, onLeadUpdate, onOpenProject }: LeadDetailSheetProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Lead | null>(null);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [objects, setObjects] = useState<ObjectPassport[]>(() => objectsApi.list());

  useEffect(() => {
    if (open && lead) {
      projectsApi.getAll().then(setAllProjects);
      void objectsApi.refresh();
    }
  }, [open, lead]);

  useEffect(() => subscribeObjects(() => setObjects([...objectsApi.list()])), []);

  const currentLead = editing && form ? form : lead;

  const norm = (s?: string) => (s || '').toLowerCase().replace(/[\s.,]+/g, '');
  const linkedObjects = objects.filter(o => {
    if (!lead) return false;
    if (lead.client_inn && o.client_inn && lead.client_inn === o.client_inn) return true;
    if (lead.client_address && o.address && norm(lead.client_address) === norm(o.address)) return true;
    return !!lead.client_name && !!o.client_name && norm(lead.client_name) === norm(o.client_name);
  });

  if (!currentLead) return null;


  const linkedProjects = allProjects.filter(p => lead?.project_id === p.id);

  const startEdit = () => {
    setForm({ ...currentLead });
    setEditing(true);
  };

  const cancelEdit = () => {
    setForm(null);
    setEditing(false);
  };

  const saveEdit = async () => {
    if (!form || !lead) return;
    setSaving(true);
    try {
      const updated = await updateLead(lead.id, form);
      onLeadUpdate(updated);
      toast.success('Лид обновлён');
      setEditing(false);
      setForm(null);
    } catch (e) {
      console.error('[LeadDetailSheet] save error', e);
      toast.error('Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const updateField = <K extends keyof Lead>(key: K, value: Lead[K]) => {
    if (form) setForm({ ...form, [key]: value });
  };

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) cancelEdit(); onOpenChange(v); }}>
      <SheetContent side="right" className="w-full sm:max-w-[580px] p-0 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-border shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <User size={20} className="text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">{currentLead.client_name}</h2>
                <span className="text-sm text-muted-foreground font-mono">{currentLead.request_number}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className={cn('text-xs', statusColors[currentLead.status])}>
                {STATUS_LABELS[currentLead.status]}
              </Badge>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1.5">
              {channelIcons[currentLead.channel]}
              <span>{CHANNEL_LABELS[currentLead.channel]}</span>
            </div>
            <span>·</span>
            <span>{(() => { const d = new Date(currentLead.created_at); return isNaN(d.getTime()) ? '—' : format(d, 'dd MMM yyyy', { locale: ru }); })()}</span>
            {currentLead.assigned_manager_name && (
              <>
                <span>·</span>
                <span>{currentLead.assigned_manager_name}</span>
              </>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {/* Action bar */}
          <div className="px-6 py-3 border-b border-border flex items-center gap-2">
            {editing ? (
              <>
                <Button size="sm" onClick={saveEdit} className="gap-1.5" disabled={saving}>
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Сохранить
                </Button>
                <Button size="sm" variant="ghost" onClick={cancelEdit} className="gap-1.5">
                  <X size={14} />
                  Отмена
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={startEdit}>
                Редактировать
              </Button>
            )}
          </div>

          {/* Client info */}
          <div className="px-6 py-5 space-y-6">
            {/* Client info card */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Building2 size={16} className="text-muted-foreground" />
                  Информация о клиенте
                </h3>
              </div>
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Имя / Организация</Label>
                    {editing ? (
                      <Input value={form?.client_name ?? ''} onChange={e => updateField('client_name', e.target.value)} className="h-9" />
                    ) : (
                      <p className="text-sm font-medium">{currentLead.client_name}</p>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Канал</Label>
                    {editing ? (
                      <Select value={form?.channel} onValueChange={v => updateField('channel', v as LeadChannel)}>
                        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(CHANNEL_LABELS).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="text-sm font-medium flex items-center gap-1.5">{channelIcons[currentLead.channel]} {CHANNEL_LABELS[currentLead.channel]}</p>
                    )}
                  </div>
                </div>

                <div className="h-px bg-border" />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Телефон</Label>
                    {editing ? (
                      <Input value={form?.client_phone ?? ''} onChange={e => updateField('client_phone', e.target.value)} className="h-9" />
                    ) : (
                      <p className="text-sm font-medium">{currentLead.client_phone || '—'}</p>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Email</Label>
                    {editing ? (
                      <Input value={form?.client_email ?? ''} onChange={e => updateField('client_email', e.target.value)} className="h-9" />
                    ) : (
                      <p className="text-sm font-medium">{currentLead.client_email || '—'}</p>
                    )}
                  </div>
                </div>

                {currentLead.agent && (
                  <>
                    <div className="h-px bg-border" />
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1.5 block">Агент</Label>
                      {editing ? (
                        <Input value={form?.agent ?? ''} onChange={e => updateField('agent', e.target.value)} className="h-9" />
                      ) : (
                        <p className="text-sm font-medium">{currentLead.agent}</p>
                      )}
                    </div>
                  </>
                )}

                <div className="h-px bg-border" />

                <div>
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Комментарий</Label>
                  {editing ? (
                    <Textarea value={form?.client_comment ?? ''} onChange={e => updateField('client_comment', e.target.value)} className="min-h-[60px]" />
                  ) : (
                    <p className="text-sm">{currentLead.client_comment || '—'}</p>
                  )}
                </div>

                {editing && (
                  <>
                    <div className="h-px bg-border" />
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1.5 block">Статус</Label>
                      <Select value={form?.status} onValueChange={v => updateField('status', v as LeadStatus)}>
                        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(STATUS_LABELS).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Qualification card */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Target size={16} className="text-muted-foreground" />
                  Квалификация
                </h3>
                <Badge variant="outline" className="text-xs">
                  {QUALIFICATION_LABELS[currentLead.qualification || 'not_qualified']}
                </Badge>
              </div>
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Направление работ</Label>
                    {editing ? (
                      <Select
                        value={form?.work_direction ?? ''}
                        onValueChange={v => updateField('work_direction', v as LeadWorkDirection)}
                      >
                        <SelectTrigger className="h-9"><SelectValue placeholder="Не выбрано" /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(WORK_DIRECTION_LABELS).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="text-sm font-medium">
                        {currentLead.work_direction ? WORK_DIRECTION_LABELS[currentLead.work_direction] : '—'}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Бюджет, ₽</Label>
                    {editing ? (
                      <Input
                        type="number"
                        value={form?.budget_amount ?? ''}
                        onChange={e => updateField('budget_amount', e.target.value === '' ? undefined : Number(e.target.value))}
                        className="h-9"
                      />
                    ) : (
                      <p className="text-sm font-medium">
                        {currentLead.budget_amount != null
                          ? `${currentLead.budget_amount.toLocaleString('ru-RU')} ₽`
                          : '—'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="h-px bg-border" />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Желаемый срок</Label>
                    {editing ? (
                      <Input
                        type="date"
                        value={form?.target_deadline ?? ''}
                        onChange={e => updateField('target_deadline', e.target.value)}
                        className="h-9"
                      />
                    ) : (
                      <p className="text-sm font-medium">
                        {currentLead.target_deadline
                          ? format(new Date(`${currentLead.target_deadline}T00:00:00`), 'dd MMM yyyy', { locale: ru })
                          : '—'}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Итог квалификации</Label>
                    {editing ? (
                      <Select
                        value={form?.qualification ?? 'not_qualified'}
                        onValueChange={v => updateField('qualification', v as LeadQualification)}
                      >
                        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(QUALIFICATION_LABELS).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="text-sm font-medium">
                        {QUALIFICATION_LABELS[currentLead.qualification || 'not_qualified']}
                      </p>
                    )}
                  </div>
                </div>

                <div className="h-px bg-border" />

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label className="text-sm font-medium">Нужно обследование объекта</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Бесплатное обследование удваивает шанс заключения договора
                    </p>
                  </div>
                  <Switch
                    checked={!!currentLead.needs_survey}
                    disabled={!editing}
                    onCheckedChange={v => updateField('needs_survey', v)}
                  />
                </div>

                <div className="h-px bg-border" />

                <div>
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Уточнение потребности</Label>
                  {editing ? (
                    <Textarea
                      value={form?.qualification_note ?? ''}
                      onChange={e => updateField('qualification_note', e.target.value)}
                      className="min-h-[60px]"
                      placeholder="Что именно нужно заказчику, объём, ограничения"
                    />
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{currentLead.qualification_note || '—'}</p>
                  )}
                </div>
              </div>
            </div>


            {/* Linked projects card */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Hash size={16} className="text-muted-foreground" />
                  Связанные проекты
                </h3>
              </div>
              <div className="p-4">
                {linkedProjects.length === 0 ? (
                  <div className="py-6 text-sm text-muted-foreground text-center">
                    Нет связанных проектов
                  </div>
                ) : (
                  <div className="space-y-2">
                    {linkedProjects.map(project => (
                      <button
                        key={project.id}
                        onClick={() => onOpenProject?.(project.id)}
                        className="w-full flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors text-left group"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{project.title}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {project.request_number} · {project.client_name}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-3">
                          <Badge variant="outline" className="text-xs">
                            {COLUMN_LABELS[project.column]}
                          </Badge>
                          <ExternalLink size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Linked object passports */}
            {linkedObjects.length > 0 && (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-muted/30">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Building2 size={16} className="text-muted-foreground" />
                    Паспорт объекта
                  </h3>
                </div>
                <div className="p-4 space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Контакт связан с объектами в базе:
                  </p>
                  {linkedObjects.map(obj => (
                    <button
                      key={obj.id}
                      onClick={() => openObjectPassport({ id: obj.id })}
                      className="w-full flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors text-left group"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{obj.address}</div>
                        <div className="text-xs text-muted-foreground mt-0.5 truncate">
                          {obj.client_name || '—'}{obj.client_inn ? ` · ИНН ${obj.client_inn}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        <Badge variant="outline" className="text-xs">
                          {OBJECT_STATUS_LABELS[obj.status]}
                        </Badge>
                        <ExternalLink size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

        </div>
      </SheetContent>
    </Sheet>
  );
}
