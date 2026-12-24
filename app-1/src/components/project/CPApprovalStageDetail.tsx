import { useEffect, useState } from 'react';
import { Project, LeadChannel, CPApprovalOutcome, CPOutcomeHistoryEntry, CP_KIND_LABELS, CP_OUTCOME_LABELS } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  User, Hash, Mail, Phone, MessageCircle, Send, Globe, Copy, Clock, MapPin,
  Pencil, Check, FileText, Calculator, History, Users, FileCheck, Paperclip,
} from 'lucide-react';
import { CPConstructorModal } from './CPConstructorModal';
import { useProjectFiles } from '@/hooks/useProjectFiles';
import { legalEntitiesApi, subscribeLegalEntities, type LegalEntity } from '@/services/legal-entities';
import { resolveBackendAssetUrl } from '@/services/asset-url';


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

  const cpFileUrl = cpFile ? resolveBackendAssetUrl(cpFile.path) : undefined;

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
                <p className="typo-descriptor mt-0.5">Нажмите, чтобы открыть файл КП</p>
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
  const { files: projectFiles } = useProjectFiles(String(project.id));
  if (versions.length === 0) return null;

  return (
    <SectionCard title="Версии КП" icon={<History size={14} className="text-primary" />}>
      <div className="space-y-2">
        {versions.slice().reverse().map((v) => (
          <div key={v.id} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-background">
            <Badge variant="outline" className="typo-descriptor shrink-0">v{v.version}</Badge>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="typo-text text-foreground">{v.kind ? CP_KIND_LABELS[v.kind] : 'КП'}</span>
                <span className="typo-descriptor text-muted-foreground">
                  {new Date(v.created_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </div>
              <p className="typo-descriptor text-muted-foreground mt-0.5">
                {typeof v.total_one_time === 'number' && `Разово: ${v.total_one_time.toLocaleString('ru-RU')} ₽`}
                {typeof v.total_monthly === 'number' && v.total_monthly > 0 && ` · Ежемесячно: ${v.total_monthly.toLocaleString('ru-RU')} ₽`}
              </p>
              {v.files.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {v.files.map((fileName) => {
                    const file = projectFiles.find((candidate) => candidate.original_name === fileName);
                    const href = file ? resolveBackendAssetUrl(file.path) : undefined;
                    const isExcel = /\.xlsx$/i.test(fileName);
                    return href ? (
                      <a key={fileName} href={href} download={fileName} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-foreground hover:bg-accent">
                        <FileText size={12} /> {isExcel ? 'Скачать Excel' : 'Скачать PDF'}
                      </a>
                    ) : (
                      <span key={fileName} className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground" title="Файл ещё не найден в хранилище">
                        {isExcel ? 'Excel ещё не сформирован' : 'PDF ещё не найден'}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/** Read-only register of generated CPs issued by non-primary legal entities. */
function PartnerCPsCard({ project }: Props) {
  const [entities, setEntities] = useState<LegalEntity[]>(() => legalEntitiesApi.list());
  const { files } = useProjectFiles(String(project.id));
  useEffect(() => subscribeLegalEntities(() => setEntities(legalEntitiesApi.list())), []);
  const generated = Object.values(project.sales.cp_entity_pricing ?? {})
    // НМЦК включает КП основного и всех выбранных дополнительных юрлиц.
    .filter((entry) => entry.files.length > 0)
    .map((entry) => ({ entry, entity: entities.find((candidate) => candidate.id === entry.legal_entity_id) }))
    .filter((row): row is { entry: NonNullable<typeof row.entry>; entity: LegalEntity } => Boolean(row.entity));

  return (
    <SectionCard
      title="КП ПАРТНЁРОВ (НМЦК)"
      icon={<Users size={14} className="text-primary" />}
      actions={<Badge variant="outline" className="typo-descriptor">{generated.length}</Badge>}
    >
      <div className="space-y-2">
        {generated.map(({ entry, entity }) => (
          <div key={entry.legal_entity_id} className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-background">
            <div className="flex-1 min-w-0">
              <p className="typo-text text-foreground truncate">{entity.name} · v{entry.version}</p>
              <p className="typo-descriptor text-muted-foreground">
                {entry.final_price.toLocaleString('ru-RU')} ₽ · {entry.updated_at ? new Date(entry.updated_at).toLocaleDateString('ru-RU') : 'Дата не указана'} · {entity.status === 'draft' ? 'черновик' : entity.status === 'archived' ? 'архив' : 'опубликовано'}
              </p>
              {entry.files.map((fileName) => (
                fileName ? (
                  <a
                    key={fileName}
                    href={(() => {
                      const file = files.find((candidate) => candidate.original_name === fileName);
                      return file ? resolveBackendAssetUrl(file.path) : undefined;
                    })()}
                    download={fileName}
                    aria-disabled={!files.some((file) => file.original_name === fileName)}
                    onClick={(event) => {
                      if (!files.some((file) => file.original_name === fileName)) event.preventDefault();
                    }}
                    rel="noopener noreferrer"
                    className={cn(
                      'inline-flex items-center gap-1 typo-descriptor mt-0.5',
                      files.some((file) => file.original_name === fileName)
                        ? 'text-primary hover:underline'
                        : 'text-muted-foreground cursor-not-allowed',
                    )}
                  >
                    <FileText size={11} /> {fileName}
                  </a>
                ) : null
              ))}
            </div>
          </div>
        ))}
        {generated.length === 0 && <p className="typo-descriptor text-muted-foreground">КП от других юр. лиц ещё не сформированы.</p>}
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

