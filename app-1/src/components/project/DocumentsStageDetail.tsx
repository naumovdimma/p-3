import { Project } from '@/types/project';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, Upload, FileText, FileCheck, Receipt, Warehouse, AlertTriangle, Download, Eye } from 'lucide-react';

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h4 className="typo-section-label mb-3">{title}</h4>
      {children}
    </div>
  );
}

function DocumentCard({ name, uploaded, onUpload, onView }: {
  name: string; uploaded: boolean; onUpload?: () => void; onView?: () => void;
}) {
  if (!uploaded) {
    return (
      <button onClick={onUpload} className="flex items-center gap-3 w-full p-3 rounded-lg border border-dashed border-border bg-muted/30 hover:bg-muted/50 transition-colors text-left">
        <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0"><Upload size={16} className="text-muted-foreground" /></div>
        <div className="flex-1 min-w-0"><p className="typo-text text-muted-foreground">{name}</p><p className="typo-descriptor">Нажмите, чтобы загрузить</p></div>
      </button>
    );
  }
  return (
    <div onClick={onView} className="flex items-center gap-3 w-full p-3 rounded-lg border border-border bg-background hover:bg-accent/50 transition-colors cursor-pointer">
      <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><FileText size={16} className="text-primary" /></div>
      <div className="flex-1 min-w-0"><p className="typo-text text-foreground truncate">{name}</p></div>
      <div className="flex items-center gap-1 shrink-0">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => e.stopPropagation()}><Download size={14} className="text-muted-foreground" /></Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); onView?.(); }}><Eye size={14} className="text-muted-foreground" /></Button>
      </div>
    </div>
  );
}

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function DocumentsStageDetail({ project, onProjectUpdate }: Props) {
  const ho = project.handover;

  const DOC_ITEMS = [
    { label: 'Договор на мониторинг', scan: ho.doc_monitoring_contract, original: ho.doc_monitoring_contract_original, scanField: 'doc_monitoring_contract', origField: 'doc_monitoring_contract_original' },
    { label: 'Договор на ТО', scan: ho.doc_maintenance_contract, original: ho.doc_maintenance_contract_original, scanField: 'doc_maintenance_contract', origField: 'doc_maintenance_contract_original' },
    { label: 'Акты ПНР', scan: ho.doc_pnr_acts, original: ho.doc_pnr_acts_original, scanField: 'doc_pnr_acts', origField: 'doc_pnr_acts_original' },
  ] as const;
  const allOriginalsReceived = DOC_ITEMS.every(d => d.original);

  const guardItems = [
    { label: 'Получить все оригиналы документов', done: allOriginalsReceived },
    { label: 'Подготовить закрывающие документы', done: ho.closing_documents_signed },
    { label: 'Подтвердить финальную оплату', done: ho.final_payment_received },
  ];
  const allGuardsPassed = guardItems.every(g => g.done);
  const pendingGuards = guardItems.filter(g => !g.done);

  return (
    <div className="space-y-4">
      <SectionCard title="Документальный архив">
        <div className="space-y-2">
          <p className="typo-descriptor mb-1">Чек-лист оригиналов</p>
          {DOC_ITEMS.map((doc, i) => (
            <div key={i} className="flex items-center justify-between py-2 px-2.5 rounded-lg border border-border bg-card">
              <span className="typo-text text-foreground">{doc.label}</span>
              <div className="flex items-center gap-3 shrink-0">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" className="accent-primary w-3.5 h-3.5" checked={doc.scan}
                    onChange={(e) => onProjectUpdate?.({ handover: { ...ho, [doc.scanField]: e.target.checked } })} />
                  <span className="typo-descriptor" style={{ fontSize: '11px' }}>Скан</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" className="accent-primary w-3.5 h-3.5" checked={doc.original}
                    onChange={(e) => onProjectUpdate?.({ handover: { ...ho, [doc.origField]: e.target.checked } })} />
                  <span className="typo-descriptor" style={{ fontSize: '11px' }}>Оригинал</span>
                </label>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2 typo-descriptor"><Warehouse size={14} /> Место хранения</div>
            <Input className="w-[200px] h-8 text-sm" placeholder="Папка №_, сейф" value={ho.documents_storage_location || ''}
              onChange={(e) => onProjectUpdate?.({ handover: { ...ho, documents_storage_location: e.target.value } })} />
          </div>
          {!allOriginalsReceived && (
            <div className="flex items-center gap-1.5 mt-1 text-status-warning" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} /><span>Не все оригиналы получены</span>
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Закрывающие документы">
        <div className="space-y-3">
          <DocumentCard name="Закрывающие акты" uploaded={ho.closing_documents_signed}
            onUpload={() => { onProjectUpdate?.({ handover: { ...ho, closing_documents_signed: true } }); toast.success('Закрывающие документы загружены'); }}
            onView={() => toast.info('Просмотр документов...')} />
          {!ho.final_act_generated && ho.client_present && ho.signal_act_uploaded && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => {
              onProjectUpdate?.({ handover: { ...ho, final_act_generated: true, closing_documents_signed: true } });
              toast.success('Финальный акт сгенерирован');
            }}>
              <FileCheck size={14} /> Сгенерировать финальный акт
            </Button>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Финансовый финал">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><Receipt size={14} /> Финальная оплата</div>
            <Badge variant={ho.final_payment_received ? 'default' : 'secondary'}>
              {ho.final_payment_received ? 'Оплачено' : 'Ожидание'}
            </Badge>
          </div>
          {!ho.final_payment_received && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => {
              onProjectUpdate?.({ handover: { ...ho, final_payment_received: true } });
              toast.success('Финальная оплата подтверждена');
            }}>
              <CheckCircle2 size={14} /> Подтвердить оплату
            </Button>
          )}
        </div>
      </SectionCard>

      <div className={cn('p-3 rounded-xl border', allGuardsPassed ? 'bg-status-success-bg border-status-success/20' : 'bg-muted/50 border-border')}>
        {allGuardsPassed ? (
          <Badge variant="default">✓ Все условия выполнены — переход в «ТО» доступен</Badge>
        ) : (
          <>
            <p className="typo-descriptor mb-2"><span className="font-medium text-foreground">Для перехода в «ТО» необходимо:</span></p>
            <ul className="space-y-1">
              {pendingGuards.map((g, i) => (
                <li key={i} className="flex items-center gap-2 typo-descriptor text-status-warning" style={{ fontSize: '13px' }}>
                  <XCircle size={12} /> {g.label}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
