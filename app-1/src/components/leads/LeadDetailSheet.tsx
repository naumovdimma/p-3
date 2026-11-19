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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Mail, Phone, MessageCircle, Send, Globe, ExternalLink, Save, X, User, Users, Database, Building2, Hash, Loader2, Target, ArrowRight,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import type { Lead, LeadChannel, LeadStatus, LeadWorkDirection, LeadQualification, LeadRejectReason } from '@/types/lead';
import { CHANNEL_LABELS, STATUS_LABELS, WORK_DIRECTION_LABELS, QUALIFICATION_LABELS, REJECT_REASON_LABELS, LEAD_STATUS_COLORS, PIPELINE_STAGES } from '@/types/lead';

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
import { EntityComments } from '@/components/comments/EntityComments';
import { formatRussianPhone } from '@/lib/phone-format';
import {
  contactValuesList,
  isValidEmailValue,
  normalizeContactValues,
  normalizeEmailValue,
} from '@/lib/contact-values';
import { apiErrorMessage } from '@/lib/api-error';
import { ContactValuesField } from '@/components/contacts/ContactValuesField';
import { ContactValuesSummary } from '@/components/contacts/ContactValuesSummary';
import { LeadActivityPanel } from '@/components/leads/LeadActivityPanel';
import { getExplicitLeadProject, isProjectLinkedToLead } from '@/lib/lead-project-links';
import { ConvertLeadDialog } from './ConvertLeadDialog';

const channelIcons: Record<LeadChannel, React.ReactNode> = {
  email: <Mail size={16} />,
  phone: <Phone size={16} />,
  whatsapp: <MessageCircle size={16} />,
  telegram: <Send size={16} />,
  website_form: <Globe size={16} />,
  old_client: <Users size={16} />,
  manager_database: <Database size={16} />,
  cold_call: <Phone size={16} />,
};

const statusColors = LEAD_STATUS_COLORS;

const normText = (value?: string) => (value || '').toLowerCase().replace(/[«»"'.,]/g, '').replace(/\s+/g, ' ').trim();
const normDigits = (value?: string) => (value || '').replace(/\D/g, '');

interface LeadDetailSheetProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeadUpdate: (lead: Lead) => void;
  onActivitiesChanged?: () => void;
  onOpenProject?: (projectId: string) => void;
}

export function LeadDetailSheet({ lead, open, onOpenChange, onLeadUpdate, onActivitiesChanged, onOpenProject }: LeadDetailSheetProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState<LeadRejectReason | undefined>(undefined);
  const [convertOpen, setConvertOpen] = useState(false);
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

  if (!currentLead) return null;

  const explicitProject = getExplicitLeadProject(currentLead, allProjects);
  const linkedProjects = allProjects.filter(project => isProjectLinkedToLead(project, currentLead));
  const relatedProjects = linkedProjects.filter(project =>
    project.id !== explicitProject?.id
    && !(project.lead_id && String(project.lead_id) === String(currentLead.id)));
  const linkedObjects = objects.filter(o => {
    if (currentLead.object_id && String(currentLead.object_id) === String(o.id)) return true;
    if (currentLead.client_inn && o.client_inn && normDigits(currentLead.client_inn) === normDigits(o.client_inn)) return true;
    if (currentLead.client_address && o.address && normText(currentLead.client_address) === normText(o.address)) return true;
    return !!currentLead.client_name && !!o.client_name && normText(currentLead.client_name) === normText(o.client_name);
  });

  const startEdit = () => {
    setForm({
      ...currentLead,
      client_phone: formatRussianPhone(contactValuesList(currentLead.client_phone, currentLead.phones)[0] || ''),
      phones: contactValuesList(currentLead.client_phone, currentLead.phones).map(value => formatRussianPhone(value)),
      emails: normalizeContactValues(
        contactValuesList(currentLead.client_email, currentLead.emails).map(normalizeEmailValue),
      ),
      work_directions: currentLead.work_directions?.length
        ? [...currentLead.work_directions]
        : currentLead.work_direction ? [currentLead.work_direction] : [],
    });
    setEditing(true);
  };

  const cancelEdit = () => {
    setForm(null);
    setEditing(false);
  };

  const saveEdit = async () => {
    if (!form || !lead) return;
    if ((form.client_bik && !/^\d{9}$/.test(form.client_bik)) || (form.client_account && !/^\d{20}$/.test(form.client_account))) {
      toast.error('Проверьте БИК (9 цифр) и расчётный счёт (20 цифр)');
      return;
    }
    if (form.status === 'rejected' && !form.reject_reason) {
      toast.error('Укажите причину отказа');
      return;
    }
    setSaving(true);
    try {
      const phones = normalizeContactValues(form.phones ?? []);
      const emails = normalizeContactValues((form.emails ?? []).map(normalizeEmailValue));
      const invalidEmail = emails.find(value => value && !isValidEmailValue(value));
      if (invalidEmail) {
        toast.error('Проверьте формат email', { description: invalidEmail });
        return;
      }
      const updated = await updateLead(lead.id, {
        ...form,
        client_phone: phones[0] || '',
        phones,
        client_email: emails[0] || '',
        emails,
      });
      onLeadUpdate(updated);
      toast.success('Лид обновлён');
      setEditing(false);
      setForm(null);
    } catch (e) {
      console.error('[LeadDetailSheet] save error', e);
      toast.error('Ошибка сохранения', { description: apiErrorMessage(e, 'Проверьте заполненные поля и повторите попытку.') });
    } finally {
      setSaving(false);
    }
  };

  const updateField = <K extends keyof Lead>(key: K, value: Lead[K]) => {
    if (form) setForm({ ...form, [key]: value });
  };

  /** Быстрая смена статуса без входа в режим редактирования. */
  const changeStatus = async (status: LeadStatus, rejectReason?: LeadRejectReason) => {
    if (!lead || status === lead.status) return;
    // "Сконвертирован" is not just a label: it must create or attach a
    // project. Show the conversion confirmation instead of silently patching
    // the status.
    if (status === 'converted') {
      setConvertOpen(true);
      return;
    }
    if (status === 'rejected' && !rejectReason && !lead.reject_reason) {
      setRejectOpen(true);
      return;
    }
    setStatusSaving(true);
    try {
      const patch: Partial<Lead> = { status };
      if (status === 'rejected') patch.reject_reason = rejectReason || lead.reject_reason;
      const updated = await updateLead(lead.id, patch as Lead);
      onLeadUpdate(updated);
      if (form) setForm({ ...form, ...patch });
      setRejectOpen(false);
      setRejectReason(undefined);
      toast.success(`Статус: ${STATUS_LABELS[status]}`);
    } catch (e) {
      console.error('[LeadDetailSheet] status change error', e);
      toast.error('Не удалось изменить статус');
    } finally {
      setStatusSaving(false);
    }
  };

  const handleConverted = (updatedLead: Lead, project: Project) => {
    onLeadUpdate(updatedLead);
    setAllProjects(prev => [project, ...prev.filter(item => item.id !== project.id)]);
    if (form) setForm({ ...form, ...updatedLead });
  };

  const nextStage = (() => {
    const idx = PIPELINE_STAGES.indexOf(currentLead.status);
    if (idx < 0 || idx >= PIPELINE_STAGES.length - 1) return null;
    return PIPELINE_STAGES[idx + 1];
  })();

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
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground font-mono">{currentLead.request_number}</span>
                  {currentLead.project_id && (
                    <button
                      type="button"
                      onClick={() => onOpenProject?.(String(currentLead.project_id))}
                      className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                    >
                      <ExternalLink size={11} />
                      Проект
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={currentLead.status}
                onValueChange={(v) => changeStatus(v as LeadStatus)}
                disabled={statusSaving || editing}
              >
                <SelectTrigger className={cn('h-8 w-[210px] text-sm', statusColors[currentLead.status])}>
                  {statusSaving
                    ? <span className="flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /> Сохранение…</span>
                    : <SelectValue />}
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(STATUS_LABELS) as LeadStatus[]).map(s => (
                    <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              <>
                <Button size="sm" variant="outline" onClick={startEdit}>
                  Редактировать
                </Button>
                {nextStage && (
                  <Button size="sm" className="gap-1.5" disabled={statusSaving} onClick={() => changeStatus(nextStage)}>
                    {nextStage === 'converted' ? <Building2 size={14} /> : <ArrowRight size={14} />}
                    {nextStage === 'converted' ? 'Сконвертировать в проект' : STATUS_LABELS[nextStage]}
                  </Button>
                )}
                {currentLead.status !== 'rejected' && (
                  <Button size="sm" variant="ghost" disabled={statusSaving} onClick={() => setRejectOpen(true)}>
                    Отклонить
                  </Button>
                )}
              </>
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

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">БИК</Label>
                    {editing ? <Input inputMode="numeric" maxLength={9} value={form?.client_bik ?? ''} onChange={e => updateField('client_bik', e.target.value.replace(/\D/g, ''))} className="h-9" /> : <p className="text-sm font-medium">{currentLead.client_bik || '—'}</p>}
                    {editing && form?.client_bik && form.client_bik.length !== 9 && <p className="text-xs text-destructive mt-1">БИК должен содержать 9 цифр</p>}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Расчётный счёт</Label>
                    {editing ? <Input inputMode="numeric" maxLength={20} value={form?.client_account ?? ''} onChange={e => updateField('client_account', e.target.value.replace(/\D/g, ''))} className="h-9" /> : <p className="text-sm font-medium">{currentLead.client_account || '—'}</p>}
                    {editing && form?.client_account && form.client_account.length !== 20 && <p className="text-xs text-destructive mt-1">Счёт должен содержать 20 цифр</p>}
                  </div>
                </div>

                <div className="h-px bg-border" />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Телефоны</Label>
                    {editing ? (
                      <ContactValuesField
                        label="Телефон"
                        kind="phone"
                        compact
                        values={form?.phones ?? ['']}
                        onChange={values => updateField('phones', values)}
                        hint="Первый номер — основной."
                      />
                    ) : (
                      <ContactValuesSummary
                        kind="phone"
                        primary={currentLead.client_phone}
                        values={currentLead.phones}
                        className="text-sm font-medium"
                      />
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Email</Label>
                    {editing ? (
                      <ContactValuesField
                        label="Email"
                        kind="email"
                        compact
                        values={form?.emails ?? ['']}
                        onChange={values => updateField('emails', values)}
                        hint="Первый адрес — основной."
                      />
                    ) : (
                      <ContactValuesSummary
                        kind="email"
                        primary={currentLead.client_email}
                        values={currentLead.emails}
                        className="text-sm font-medium"
                      />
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
                          {PIPELINE_STAGES.map(k => (
                            <SelectItem key={k} value={k}>{STATUS_LABELS[k]}</SelectItem>
                          ))}
                          <SelectItem value="rejected">{STATUS_LABELS.rejected}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {form?.status === 'rejected' && (
                      <div className="grid grid-cols-1 gap-3">
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1.5 block">
                            Причина отказа <span className="text-destructive">*</span>
                          </Label>
                          <Select
                            value={form?.reject_reason ?? ''}
                            onValueChange={v => updateField('reject_reason', v as LeadRejectReason)}
                          >
                            <SelectTrigger className="h-9"><SelectValue placeholder="Выберите причину" /></SelectTrigger>
                            <SelectContent>
                              {Object.entries(REJECT_REASON_LABELS).map(([k, v]) => (
                                <SelectItem key={k} value={k}>{v}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1.5 block">Комментарий к отказу</Label>
                          <Textarea
                            value={form?.reject_comment ?? ''}
                            onChange={e => updateField('reject_comment', e.target.value)}
                            className="min-h-[60px]"
                            placeholder="Детали: конкурент, ожидаемая цена, срок возврата к диалогу"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {!editing && currentLead.status === 'rejected' && (
                  <>
                    <div className="h-px bg-border" />
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1.5 block">Причина отказа</Label>
                      <p className="text-sm font-medium">
                        {currentLead.reject_reason ? REJECT_REASON_LABELS[currentLead.reject_reason] : '— не указана'}
                      </p>
                      {currentLead.reject_comment && (
                        <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{currentLead.reject_comment}</p>
                      )}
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
                <div className="space-y-4">
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Направления работ</Label>
                    {editing ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-border p-3">
                        {(Object.entries(WORK_DIRECTION_LABELS) as [LeadWorkDirection, string][]).map(([key, label]) => {
                          const selected = form?.work_directions ?? [];
                          return (
                            <label key={key} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                              <Checkbox
                                checked={selected.includes(key)}
                                onCheckedChange={checked => updateField(
                                  'work_directions',
                                  checked === true ? [...selected, key] : selected.filter(item => item !== key),
                                )}
                              />
                              <span>{label}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {(currentLead.work_directions?.length
                          ? currentLead.work_directions
                          : currentLead.work_direction ? [currentLead.work_direction] : []
                        ).map(direction => (
                          <Badge key={direction} variant="secondary" className="font-normal">
                            {WORK_DIRECTION_LABELS[direction]}
                          </Badge>
                        ))}
                        {!currentLead.work_directions?.length && !currentLead.work_direction && (
                          <span className="text-sm font-medium">—</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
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

            {/* Lead-scoped contact history and calendar actions */}
            <LeadActivityPanel leadId={currentLead.id} open={open} onChanged={onActivitiesChanged} />


            {/* Lead → project connection */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Hash size={16} className="text-muted-foreground" />
                  Проект
                </h3>
              </div>
              <div className="p-4 space-y-3">
                {explicitProject ? (
                  <button
                    type="button"
                    onClick={() => onOpenProject?.(explicitProject.id)}
                    className="w-full flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors text-left group"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{explicitProject.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {explicitProject.request_number} · {explicitProject.client_name}
                      </div>
                      <div className="mt-1 text-[11px] text-[hsl(var(--status-success))]">
                        Связан с лидом
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <Badge variant="outline" className="text-xs">
                        {COLUMN_LABELS[explicitProject.column]}
                      </Badge>
                      <ExternalLink size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </button>
                ) : currentLead.project_id ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => onOpenProject?.(String(currentLead.project_id))}
                  >
                    <ExternalLink size={14} />
                    Открыть привязанный проект
                  </Button>
                ) : (
                  <div className="rounded-lg border border-dashed border-border p-3">
                    <p className="text-sm">
                      {currentLead.status === 'converted'
                        ? 'Лид отмечен как сконвертированный, но проект ещё не привязан.'
                        : 'Проект ещё не создан. Конвертация переведёт лид в проект и свяжет их.'}
                    </p>
                    <Button size="sm" className="mt-2 gap-1.5" onClick={() => setConvertOpen(true)}>
                      <Building2 size={14} />
                      {currentLead.status === 'converted' ? 'Привязать проект' : 'Конвертировать в проект'}
                    </Button>
                  </div>
                )}

                {relatedProjects.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-xs text-muted-foreground">
                      Похожие проекты по контактам — не привязаны к лиду
                    </p>
                    <div className="space-y-1.5">
                      {relatedProjects.map(project => (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => onOpenProject?.(project.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50"
                        >
                          <span className="min-w-0 truncate">
                            {project.title} · {project.request_number}
                          </span>
                          <ExternalLink size={12} className="shrink-0 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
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
            <div className="mt-6 border-t border-border pt-4">
              <EntityComments entityType="lead" entityId={currentLead.id} readOnly={editing} />
            </div>
          </div>

        </div>

        <ConvertLeadDialog
          lead={lead}
          projects={allProjects}
          open={convertOpen}
          onOpenChange={setConvertOpen}
          onConverted={handleConverted}
        />

        <Dialog open={rejectOpen} onOpenChange={(v) => { setRejectOpen(v); if (!v) setRejectReason(undefined); }}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <DialogTitle>Причина отказа</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label className="text-sm">Выберите причину</Label>
              <Select value={rejectReason} onValueChange={(v) => setRejectReason(v as LeadRejectReason)}>
                <SelectTrigger><SelectValue placeholder="Не выбрано" /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(REJECT_REASON_LABELS) as LeadRejectReason[]).map(r => (
                    <SelectItem key={r} value={r}>{REJECT_REASON_LABELS[r]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setRejectOpen(false)}>Отмена</Button>
              <Button
                disabled={!rejectReason || statusSaving}
                onClick={() => rejectReason && changeStatus('rejected', rejectReason)}
              >
                {statusSaving ? <Loader2 size={14} className="animate-spin" /> : 'Отклонить лид'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
