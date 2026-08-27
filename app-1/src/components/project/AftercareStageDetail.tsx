import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import {
  Project, AftercareStage, WarrantyClaim, WarrantyClaimKind, WarrantyClaimStatus,
  WARRANTY_CLAIM_KIND_LABELS, WARRANTY_CLAIM_STATUS_LABELS,
} from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MonthlyProjectWizard } from '@/components/monthly/MonthlyProjectWizard';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { ShieldCheck, TrendingUp, Plus, Trash2, Wrench, CalendarClock, ExternalLink } from 'lucide-react';

function SectionCard({ title, children, icon, actions }: { title: string; children: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {icon}
          <h4 className="typo-section-label">{title}</h4>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

const emptyAftercare = (): AftercareStage => ({ claims: [] });

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function AftercareStageDetail({ project, onProjectUpdate }: Props) {
  const ac = useMemo(() => ({ ...emptyAftercare(), ...(project.aftercare || {}) }), [project.aftercare]);
  const claims = Array.isArray(ac.claims) ? ac.claims : [];
  const [wizardOpen, setWizardOpen] = useState(false);
  const [newClaim, setNewClaim] = useState<{ date: string; kind: WarrantyClaimKind; description: string; engineer_name: string }>({
    date: format(new Date(), 'yyyy-MM-dd'),
    kind: 'visit',
    description: '',
    engineer_name: '',
  });

  const update = (patch: Partial<AftercareStage>) => {
    onProjectUpdate?.({ aftercare: { ...ac, ...patch } });
  };

  const warrantyDaysLeft = (() => {
    if (!ac.warranty_until) return undefined;
    const target = new Date(`${ac.warranty_until}T00:00:00`);
    if (Number.isNaN(target.getTime())) return undefined;
    return Math.ceil((target.getTime() - Date.now()) / 86_400_000);
  })();

  const applyWarrantyMonths = (months: number) => {
    const base = new Date();
    const until = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
    update({ warranty_months: months, warranty_until: format(until, 'yyyy-MM-dd') });
    toast.success(`Гарантия ${months} мес. зафиксирована`);
  };

  const addClaim = () => {
    if (!newClaim.description.trim()) {
      toast.error('Опишите обращение');
      return;
    }
    const claim: WarrantyClaim = {
      id: `wc_${Date.now()}`,
      date: newClaim.date,
      kind: newClaim.kind,
      description: newClaim.description.trim(),
      engineer_name: newClaim.engineer_name.trim() || undefined,
      status: 'new',
    };
    update({ claims: [claim, ...claims] });
    setNewClaim({ date: format(new Date(), 'yyyy-MM-dd'), kind: 'visit', description: '', engineer_name: '' });
    toast.success('Обращение добавлено');
  };

  const patchClaim = (id: string, patch: Partial<WarrantyClaim>) => {
    update({ claims: claims.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  };

  const removeClaim = (id: string) => {
    update({ claims: claims.filter((c) => c.id !== id) });
    toast.success('Обращение удалено');
  };

  const claimStatusClass = (status: WarrantyClaimStatus) =>
    status === 'closed' ? 'bg-status-success-bg text-status-success border-status-success/20'
      : status === 'in_progress' ? 'bg-status-warning-bg text-status-warning border-status-warning/20'
        : 'bg-muted text-muted-foreground border-border';

  const openClaims = claims.filter((c) => c.status !== 'closed').length;

  return (
    <div className="space-y-4">
      {/* Гарантия */}
      <SectionCard title="Гарантийное сопровождение" icon={<ShieldCheck size={14} className="text-muted-foreground" />}>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="typo-descriptor">Срок гарантии</Label>
            <Select
              value={ac.warranty_months ? String(ac.warranty_months) : undefined}
              onValueChange={(v) => applyWarrantyMonths(Number(v))}
            >
              <SelectTrigger><SelectValue placeholder="Выберите срок" /></SelectTrigger>
              <SelectContent>
                {[12, 18, 24, 36, 60].map((m) => (
                  <SelectItem key={m} value={String(m)}>{m} мес.</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="typo-descriptor">Гарантия до</Label>
            <Input
              type="date"
              value={ac.warranty_until || ''}
              onChange={(e) => update({ warranty_until: e.target.value })}
            />
          </div>
        </div>

        {warrantyDaysLeft !== undefined && (
          <div className={cn(
            'flex items-center gap-2 mt-3 p-2.5 rounded-lg border typo-text',
            warrantyDaysLeft < 0
              ? 'bg-status-error-bg text-status-error border-status-error/20'
              : warrantyDaysLeft <= 45
                ? 'bg-status-warning-bg text-status-warning border-status-warning/20'
                : 'bg-status-success-bg text-status-success border-status-success/20',
          )}>
            <CalendarClock size={14} />
            {warrantyDaysLeft < 0
              ? `Гарантия истекла ${Math.abs(warrantyDaysLeft)} дн. назад — предложите платное ТО`
              : `До окончания гарантии ${warrantyDaysLeft} дн.`}
          </div>
        )}
      </SectionCard>

      {/* Постгарантийные продажи — заметка менеджера + КП на ТО */}
      <SectionCard
        title="Постгарантийные продажи"
        icon={<TrendingUp size={14} className="text-muted-foreground" />}
      >
        <div className="space-y-1.5">
          <Label className="typo-descriptor">Заметка менеджера</Label>
          <Textarea
            rows={3}
            defaultValue={ac.upsell_comment || ''}
            onBlur={(e) => update({ upsell_comment: e.target.value })}
            placeholder="Что предложили заказчику, реакция, договорённости"
          />
        </div>

        <div className="flex items-center gap-2 mt-3">
          <Button size="sm" onClick={() => setWizardOpen(true)}>
            <Plus size={14} className="mr-1" /> Сформировать КП на ТО
          </Button>
          {ac.monthly_project_id && (
            <Button size="sm" variant="outline" asChild>
              <a href="/monthly"><ExternalLink size={14} className="mr-1" /> Открыть КП на ТО</a>
            </Button>
          )}
        </div>
        {ac.monthly_project_id && (
          <p className="typo-descriptor text-muted-foreground mt-2">
            КП на ежемесячные услуги сформировано — карточка в разделе «Ежемесячные услуги», колонка «Формирование КП».
          </p>
        )}
      </SectionCard>


      {/* Реестр обращений */}
      <SectionCard
        title="Реестр гарантийных обращений"
        icon={<Wrench size={14} className="text-muted-foreground" />}
        actions={<Badge variant="outline">{`Открыто: ${openClaims} / ${claims.length}`}</Badge>}
      >
        <div className="grid grid-cols-[120px_1fr] gap-2">
          <Input type="date" value={newClaim.date} onChange={(e) => setNewClaim({ ...newClaim, date: e.target.value })} />
          <div className="grid grid-cols-[160px_1fr] gap-2">
            <Select value={newClaim.kind} onValueChange={(v) => setNewClaim({ ...newClaim, kind: v as WarrantyClaimKind })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(WARRANTY_CLAIM_KIND_LABELS) as WarrantyClaimKind[]).map((k) => (
                  <SelectItem key={k} value={k}>{WARRANTY_CLAIM_KIND_LABELS[k]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Инженер"
              value={newClaim.engineer_name}
              onChange={(e) => setNewClaim({ ...newClaim, engineer_name: e.target.value })}
            />
          </div>
        </div>
        <div className="flex gap-2 mt-2">
          <Input
            placeholder="Описание обращения"
            value={newClaim.description}
            onChange={(e) => setNewClaim({ ...newClaim, description: e.target.value })}
          />
          <Button size="sm" variant="outline" onClick={addClaim}>
            <Plus size={14} className="mr-1" /> Добавить
          </Button>
        </div>

        <div className="space-y-2 mt-3">
          {claims.length === 0 && (
            <p className="typo-descriptor text-muted-foreground">Обращений нет</p>
          )}
          {claims.map((c) => (
            <div key={c.id} className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={claimStatusClass(c.status)}>
                  {WARRANTY_CLAIM_STATUS_LABELS[c.status]}
                </Badge>
                <span className="typo-text flex-1 min-w-0 truncate">{c.description}</span>
                <span className="typo-descriptor text-muted-foreground">
                  {c.date ? format(new Date(`${c.date}T00:00:00`), 'd MMM yyyy', { locale: ru }) : ''}
                </span>
                <button className="text-muted-foreground hover:text-status-error transition-colors" onClick={() => removeClaim(c.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className="typo-descriptor text-muted-foreground">
                  {WARRANTY_CLAIM_KIND_LABELS[c.kind]}{c.engineer_name ? ` · ${c.engineer_name}` : ''}
                </span>
                <div className="flex-1" />
                <Select value={c.status} onValueChange={(v) => patchClaim(c.id, {
                  status: v as WarrantyClaimStatus,
                  closed_at: v === 'closed' ? new Date().toISOString() : undefined,
                })}>
                  <SelectTrigger className="h-8 w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(WARRANTY_CLAIM_STATUS_LABELS) as WarrantyClaimStatus[]).map((s) => (
                      <SelectItem key={s} value={s}>{WARRANTY_CLAIM_STATUS_LABELS[s]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {c.status === 'closed' && (
                <Input
                  className="mt-2"
                  placeholder="Что сделано (результат закрытия)"
                  defaultValue={c.resolution || ''}
                  onBlur={(e) => patchClaim(c.id, { resolution: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
      </SectionCard>

      <MonthlyProjectWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        prefill={{
          title: `ТО — ${project.title}`,
          clientName: project.client_name,
          inn: project.client_inn || '',
          bik: project.client_bik || '',
          account: project.client_account || '',
          email: project.client_email || '',
          phone: project.client_phone || '',
          sourceProjectId: project.id,
          sourceProjectTitle: project.title,
          addresses: (project.sites?.length
            ? project.sites.map((s, i) => ({ id: `pa_${i}`, address: s.address, object_id: s.object_id }))
            : project.address
              ? [{ id: 'pa_0', address: project.address, object_id: project.object_id }]
              : []) as any,
        }}
        onCreated={(created) => {
          update({ monthly_project_id: created.id, upsell_status: 'in_progress' });
          toast.success('КП на ТО сформировано из проекта');
        }}
      />
    </div>
  );
}
