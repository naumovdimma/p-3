import { useRef, useState } from 'react';
import { Project, LeadChannel, PartnerCP, CPApprovalOutcome, CPOutcomeHistoryEntry, CP_KIND_LABELS, CP_OUTCOME_LABELS } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  User, Hash, Mail, Phone, MessageCircle, Send, Globe, Copy, Clock, MapPin,
  Pencil, Check, FileText, Calculator, History, Users, Plus, Trash2, FileCheck, Paperclip, Receipt,
} from 'lucide-react';
import { CPConstructorModal } from './CPConstructorModal';
import { InvoiceModal, type InvoicePrefill } from '@/components/documents/InvoiceModal';
import { useProjectFiles } from '@/hooks/useProjectFiles';
import { filesApi } from '@/services/api';


const FILE_BASE_URL = (import.meta.env.VITE_API_URL || 'https://backend-lly-crm.ruyou.ru/api').replace(/\/api$/, '');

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

const CHANNEL_CONFIG: Record<LeadChannel, { label: string; icon: React.ReactNode; color: string }> = {
  email: { label: 'Входящее письмо', icon: <Mail size={14} />, color: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  phone: { label: 'Входящий звонок', icon: <Phone size={14} />, color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle size={14} />, color: 'bg-green-500/10 text-green-600 border-green-500/20' },
  telegram: { label: 'Telegram', icon: <Send size={14} />, color: 'bg-sky-500/10 text-sky-600 border-sky-500/20' },
  website_form: { label: 'Форма на сайте → TG-бот', icon: <Globe size={14} />, color: 'bg-violet-500/10 text-violet-600 border-violet-500/20' },
};

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function CPApprovalStageDetail({ project, onProjectUpdate }: Props) {
  const channel = CHANNEL_CONFIG[project.lead_channel];
  const createdDate = new Date(project.created_at);
  const now = new Date();
  const minutesAgo = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60));
  const timeLabel = minutesAgo < 60 ? `${minutesAgo} мин. назад` : minutesAgo < 1440 ? `${Math.floor(minutesAgo / 60)} ч. назад` : `${Math.floor(minutesAgo / 1440)} дн. назад`;

  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState({
    client_name: project.client_name,
    client_phone: project.client_phone || '',
    client_email: project.client_email || '',
    address: project.address,
    client_comment: project.client_comment || '',
  });
  const [cpModalOpen, setCpModalOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const handleSave = () => {
    onProjectUpdate?.(editData);
    setEditing(false);
    toast.success('Данные клиента обновлены');
  };

  const handleStartEdit = () => {
    setEditData({
      client_name: project.client_name,
      client_phone: project.client_phone || '',
      client_email: project.client_email || '',
      address: project.address,
      client_comment: project.client_comment || '',
    });
    setEditing(true);
  };

  const sales = project.sales;

  const { files: projectFiles } = useProjectFiles(String(project.id));
  // Find the most recent CP PDF (uploaded with name like "КП_<request>_<date>.pdf").
  const cpFile = (() => {
    const candidates = projectFiles.filter((f) => /^КП[_\s]/i.test(f.original_name || ''));
    if (candidates.length === 0) return undefined;
    return candidates.slice().sort((a, b) => {
      const ta = a.created_at ? Date.parse(a.created_at) : 0;
      const tb = b.created_at ? Date.parse(b.created_at) : 0;
      return tb - ta;
    })[0];
  })();
  // Автозаполнение счёта из последней версии КП
  const lastCpVersion = (sales.cp_versions ?? []).slice().sort((a, b) => b.version - a.version)[0];
  const qd = sales.questionnaire_data;
  const invoicePrefill: InvoicePrefill = {
    number: String(project.request_number || ''),
    buyer_name: qd?.full_name || project.client_name || '',
    buyer_inn: project.client_inn || qd?.inn || '',
    buyer_address: qd?.object_address || project.address || '',
    buyer_phone: project.client_phone || '',
    lines: (lastCpVersion?.items ?? [])
      .filter((it) => !it.is_monthly)
      .map((it, i) => ({
        id: `cp-${i}`,
        name: it.name,
        unit: it.unit,
        qty: it.qty,
        price: it.price,
      })),
  };

  const cpFileUrl = cpFile ? `${FILE_BASE_URL}${cpFile.path.startsWith('/') ? '' : '/'}${cpFile.path}` : undefined;

  return (
    <div className="space-y-4">
      {sales.cp_generated && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <FileText size={14} className="text-primary" />
            <h4 className="typo-section-label">Коммерческое предложение</h4>
          </div>
          {cpFileUrl ? (
            <a
              href={cpFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <FileText size={16} className="text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="typo-text text-foreground truncate">{cpFile?.original_name || `КП — ${project.request_number}`}</p>
                <p className="typo-descriptor mt-0.5">Нажмите, чтобы открыть PDF</p>
              </div>
            </a>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background">
              <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                <FileText size={16} className="text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="typo-text text-foreground">КП — {project.request_number}</p>
                <p className="typo-descriptor mt-0.5 text-muted-foreground">Файл не найден. Переформируйте КП.</p>
              </div>
            </div>
          )}
          <Button variant="outline" className="w-full gap-2" onClick={() => setCpModalOpen(true)}>
            <Calculator size={14} /> Переделать КП
          </Button>
        </div>
      )}

      {!sales.cp_generated && (
        <Button className="w-full gap-2" onClick={() => setCpModalOpen(true)}>
          <Calculator size={16} /> Сформировать КП
        </Button>
      )}

      {sales.cp_generated && (
        <Button variant="outline" className="w-full gap-2" onClick={() => setInvoiceOpen(true)}>
          <Receipt size={14} /> Сформировать счёт по КП
        </Button>
      )}

      <InvoiceModal
        open={invoiceOpen}
        onOpenChange={setInvoiceOpen}
        projectId={project.id}
        prefill={invoicePrefill}
      />

      <CPConstructorModal
        open={cpModalOpen}
        onOpenChange={setCpModalOpen}
        project={project}
        onProjectUpdate={onProjectUpdate}
      />

      <CPVersionsCard project={project} onProjectUpdate={onProjectUpdate} />

      <PartnerCPsCard project={project} onProjectUpdate={onProjectUpdate} />

      <CPOutcomeCard project={project} onProjectUpdate={onProjectUpdate} />

      <div className="p-3 rounded-xl bg-muted/50 border border-border">
        <p className="typo-descriptor">
          <span className="font-medium text-foreground">Условие перехода →</span> Для перемещения в «Заключение договора» необходимо сформировать КП.
        </p>
      </div>
    </div>
  );
}

/** История версий КП: типовое / уточнённое, суммы, файлы */
function CPVersionsCard({ project, onProjectUpdate }: Props) {
  const sales = project.sales;
  const versions = sales.cp_versions ?? [];
  if (versions.length === 0) return null;

  return (
    <SectionCard title="Версии КП" icon={<History size={14} className="text-primary" />}>
      <div className="space-y-2">
        {versions.slice().reverse().map((v) => (
          <div key={v.id} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-background">
            <Badge variant="outline" className="typo-descriptor shrink-0">v{v.version}</Badge>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="typo-text text-foreground">{CP_KIND_LABELS[v.kind]}</span>
                <span className="typo-descriptor text-muted-foreground">
                  {new Date(v.created_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </div>
              <p className="typo-descriptor text-muted-foreground mt-0.5">
                {typeof v.total_one_time === 'number' && `Разово: ${v.total_one_time.toLocaleString('ru-RU')} ₽`}
                {typeof v.total_monthly === 'number' && v.total_monthly > 0 && ` · Ежемесячно: ${v.total_monthly.toLocaleString('ru-RU')} ₽`}
              </p>
              {v.files.length > 0 && (
                <p className="typo-descriptor text-muted-foreground mt-0.5 truncate">{v.files.join(', ')}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/** Мини-реестр КП партнёров для расчёта НМЦК (2-4 шт.) */
function PartnerCPsCard({ project, onProjectUpdate }: Props) {
  const sales = project.sales;
  const list = sales.partner_cps ?? [];
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { refresh: refreshFiles } = useProjectFiles(String(project.id));

  const update = (next: PartnerCP[]) => onProjectUpdate?.({ sales: { ...sales, partner_cps: next } });

  const add = async () => {
    if (!name.trim()) { toast.error('Укажите партнёра'); return; }
    let file_name: string | undefined;
    let file_path: string | undefined;
    let file_id: string | undefined;

    if (file) {
      setUploading(true);
      try {
        const uploaded = await filesApi.upload(String(project.id), file, 'partner_cp');
        file_name = uploaded.name;
        file_path = uploaded.url;
        file_id = uploaded.id;
        refreshFiles();
        window.dispatchEvent(new CustomEvent('project-files-changed', { detail: { projectId: project.id } }));
      } catch {
        toast.error('Не удалось загрузить файл КП партнёра');
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    update([...list, {
      id: `pcp-${Date.now()}`,
      partner_name: name.trim(),
      amount: amount ? Number(amount) : undefined,
      received_at: new Date().toISOString(),
      file_name,
      file_path,
      file_id,
    }]);
    setName('');
    setAmount('');
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    toast.success('КП партнёра добавлено');
  };

  const remove = (p: PartnerCP) => {
    if (p.file_id) filesApi.delete(p.file_id).catch(() => {});
    update(list.filter(x => x.id !== p.id));
  };

  const avg = list.filter(p => typeof p.amount === 'number').reduce((s, p) => s + (p.amount || 0), 0)
    / Math.max(1, list.filter(p => typeof p.amount === 'number').length);

  return (
    <SectionCard
      title="КП партнёров (НМЦК)"
      icon={<Users size={14} className="text-primary" />}
      actions={<Badge variant="outline" className="typo-descriptor">{list.length} из 2–4</Badge>}
    >
      <div className="space-y-2">
        {list.map((p) => (
          <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-background">
            <div className="flex-1 min-w-0">
              <p className="typo-text text-foreground truncate">{p.partner_name}</p>
              <p className="typo-descriptor text-muted-foreground">
                {typeof p.amount === 'number' ? `${p.amount.toLocaleString('ru-RU')} ₽` : 'Сумма не указана'}
                {p.received_at && ` · ${new Date(p.received_at).toLocaleDateString('ru-RU')}`}
              </p>
              {p.file_name && (
                p.file_path ? (
                  <a
                    href={`${FILE_BASE_URL}${p.file_path.startsWith('/') ? '' : '/'}${p.file_path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 typo-descriptor text-primary hover:underline mt-0.5"
                  >
                    <Paperclip size={11} /> {p.file_name}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 typo-descriptor text-muted-foreground mt-0.5">
                    <Paperclip size={11} /> {p.file_name}
                  </span>
                )
              )}
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(p)}>
              <Trash2 size={14} className="text-muted-foreground" />
            </Button>
          </div>
        ))}

        <div className="flex items-center gap-2">
          <Input className="h-9 text-sm flex-1" placeholder="Партнёр" value={name} onChange={(e) => setName(e.target.value)} />
          <Input className="h-9 text-sm w-32" type="number" placeholder="Сумма ₽" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" disabled={uploading} onClick={add}><Plus size={14} /></Button>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <Button variant="outline" className="h-9 gap-2 flex-1 justify-start" onClick={() => fileInputRef.current?.click()}>
            <Paperclip size={14} />
            <span className="truncate typo-text">{file ? file.name : 'Прикрепить файл КП партнёра'}</span>
          </Button>
          {file && (
            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => {
              setFile(null);
              if (fileInputRef.current) fileInputRef.current.value = '';
            }}>
              <Trash2 size={14} className="text-muted-foreground" />
            </Button>
          )}
        </div>

        {list.length >= 2 && Number.isFinite(avg) && avg > 0 && (
          <p className="typo-descriptor text-muted-foreground">
            Средняя цена по партнёрским КП: <span className="text-foreground font-medium">{Math.round(avg).toLocaleString('ru-RU')} ₽</span>
          </p>
        )}
      </div>
    </SectionCard>
  );
}


/** Итог согласования КП: согласовано / доработка / отказ с причиной */
function CPOutcomeCard({ project, onProjectUpdate }: Props) {
  const sales = project.sales;
  const outcome: CPApprovalOutcome = sales.cp_outcome ?? 'pending';
  const [reason, setReason] = useState(sales.cp_outcome_reason || '');

  const setOutcome = (next: CPApprovalOutcome) => {
    if (next !== 'approved' && !reason.trim()) {
      toast.error('Укажите причину');
      return;
    }
    const at = new Date().toISOString();
    const versions = sales.cp_versions ?? [];
    const entry: CPOutcomeHistoryEntry = {
      id: `cpo-${Date.now()}`,
      outcome: next,
      reason: reason.trim() || undefined,
      cp_version: versions.length > 0 ? versions[versions.length - 1].version : undefined,
      created_at: at,
    };
    onProjectUpdate?.({
      sales: {
        ...sales,
        cp_outcome: next,
        cp_outcome_reason: next === 'approved' ? reason.trim() || undefined : reason.trim(),
        cp_outcome_at: at,
        cp_outcome_history: [...(sales.cp_outcome_history ?? []), entry],
      },
    });
    toast.success(`Итог согласования: ${CP_OUTCOME_LABELS[next]}`);
  };


  const outcomeStyle: Record<CPApprovalOutcome, string> = {
    pending: 'bg-muted text-muted-foreground border-border',
    approved: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    revision: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
    rejected: 'bg-destructive/10 text-destructive border-destructive/20',
  };

  return (
    <SectionCard
      title="Итог согласования КП"
      icon={<FileCheck size={14} className="text-primary" />}
      actions={<Badge variant="outline" className={cn('typo-descriptor', outcomeStyle[outcome])}>{CP_OUTCOME_LABELS[outcome]}</Badge>}
    >
      <div className="space-y-2.5">
        <Textarea
          className="text-sm min-h-[64px]"
          placeholder="Причина доработки / отказа или комментарий заказчика"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="grid grid-cols-3 gap-2">
          <Button variant={outcome === 'approved' ? 'default' : 'outline'} className="gap-1.5" onClick={() => setOutcome('approved')}>
            <Check size={14} /> Согласовано
          </Button>
          <Button variant={outcome === 'revision' ? 'default' : 'outline'} onClick={() => setOutcome('revision')}>
            Доработка
          </Button>
          <Button variant={outcome === 'rejected' ? 'destructive' : 'outline'} onClick={() => setOutcome('rejected')}>
            Отказ
          </Button>
        </div>
        {sales.cp_outcome_at && (
          <p className="typo-descriptor text-muted-foreground">
            Зафиксировано {new Date(sales.cp_outcome_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}
          </p>
        )}
      </div>
    </SectionCard>
  );
}

