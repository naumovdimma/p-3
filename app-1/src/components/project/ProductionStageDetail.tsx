import { useState } from 'react';
import { Project, LeadChannel } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  User, Mail, Phone, MessageCircle, Send, Globe, MapPin,
  Pencil, Check, FileText, Package, AlertTriangle,
  CheckCircle2, XCircle, Warehouse, ClipboardList, RefreshCw,
} from 'lucide-react';
import { FileAttachmentRow } from './FileAttachmentRow';
import { SupplyProcurementCard } from './SupplyProcurementCard';
import { AccessPermitsCard } from './AccessPermitsCard';
import { DesignPnrCard } from './DesignPnrCard';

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

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void | Promise<Project | void>;
}

export function ProductionStageDetail({ project, onProjectUpdate }: Props) {
  const [editing, setEditing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editData, setEditData] = useState({
    client_name: project.client_name,
    client_phone: project.client_phone || '',
    client_email: project.client_email || '',
    address: project.address,
    client_comment: project.client_comment || '',
  });

  const prod = project.production;
  const requiredDocs = project.sales.required_next_stage_docs || [];
  const hasTuTt = project.sales.questionnaire_data?.has_tu_tt;

  const applicationDocs = [
    'Бланк заявки на организацию каналов',
    'Бланк заявки на отключение каналов',
    ...(!hasTuTt ? ['Заполненный бланк заявления ТУ', 'Заполненный бланк заявления ТТ'] : []),
  ];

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

  const toggleDocUploaded = (docName: string) => {
    const uploaded = { ...prod.uploaded_docs };
    uploaded[docName] = !uploaded[docName];
    onProjectUpdate?.({ production: { ...prod, uploaded_docs: uploaded } });
    if (uploaded[docName]) toast.success(`Документ «${docName}» загружен`);
  };

  const toggleAppDocUploaded = (docName: string) => {
    const uploaded = { ...prod.uploaded_application_docs };
    uploaded[docName] = !uploaded[docName];
    onProjectUpdate?.({ production: { ...prod, uploaded_application_docs: uploaded } });
    if (uploaded[docName]) toast.success(`Документ «${docName}» загружен`);
  };

  const handleRefreshStock = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      toast.success('Остаток на складе актуализирован');
    }, 1200);
  };

  const equipment = project.supply.equipment_list;
  const shortages = equipment.filter(eq => eq.stock_available !== null && eq.stock_available < eq.quantity && !eq.reserved);

  const docsUploaded = requiredDocs.length === 0 || requiredDocs.every(d => prod.uploaded_docs[d]);
  const appDocsReady = applicationDocs.every(d => prod.uploaded_application_docs[d]);

  return (
    <div className="space-y-4">
      {/* Client block */}
      <SectionCard
        title="Клиент"
        icon={<User size={14} className="text-muted-foreground" />}
        actions={
          editing ? (
            <Button variant="default" size="sm" className="gap-1.5 h-7" onClick={handleSave}>
              <Check size={12} /> Сохранить
            </Button>
          ) : (
            <Button variant="ghost" size="sm" className="gap-1.5 h-7 text-muted-foreground" onClick={handleStartEdit}>
              <Pencil size={12} /> Изменить
            </Button>
          )
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><User size={14} /> Имя / Компания</div>
            {editing ? (
              <Input className="w-[220px] h-8 text-sm" value={editData.client_name}
                onChange={(e) => setEditData(d => ({ ...d, client_name: e.target.value }))} />
            ) : (
              <span className="typo-text font-medium">{project.client_name || '—'}</span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><Phone size={14} /> Телефон</div>
            {editing ? (
              <Input className="w-[220px] h-8 text-sm font-mono" value={editData.client_phone}
                onChange={(e) => setEditData(d => ({ ...d, client_phone: e.target.value }))} />
            ) : project.client_phone ? (
              <a href={`tel:${project.client_phone}`} className="typo-text text-primary hover:underline font-mono">{project.client_phone}</a>
            ) : <span className="typo-descriptor">—</span>}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><Mail size={14} /> Почта</div>
            {editing ? (
              <Input className="w-[220px] h-8 text-sm" value={editData.client_email}
                onChange={(e) => setEditData(d => ({ ...d, client_email: e.target.value }))} />
            ) : project.client_email ? (
              <a href={`mailto:${project.client_email}`} className="typo-text text-primary hover:underline">{project.client_email}</a>
            ) : <span className="typo-descriptor">—</span>}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><MapPin size={14} /> Адрес</div>
            {editing ? (
              <Input className="w-[220px] h-8 text-sm" value={editData.address}
                onChange={(e) => setEditData(d => ({ ...d, address: e.target.value }))} />
            ) : (
              <span className="typo-text">{project.address || '—'}</span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 typo-descriptor mb-1.5"><MessageCircle size={14} /> Комментарий</div>
            {editing ? (
              <Textarea className="min-h-[60px] resize-none text-sm" value={editData.client_comment}
                onChange={(e) => setEditData(d => ({ ...d, client_comment: e.target.value }))} />
            ) : project.client_comment ? (
              <div className="p-2.5 rounded-lg bg-muted/50 border border-border">
                <p className="typo-text text-foreground whitespace-pre-wrap">{project.client_comment}</p>
              </div>
            ) : <span className="typo-descriptor">Не указан</span>}
          </div>
        </div>
      </SectionCard>

      {/* Required docs from contract stage */}
      {requiredDocs.length > 0 && (
        <SectionCard title="Документы производства" icon={<FileText size={14} className="text-muted-foreground" />}>
          <p className="typo-descriptor mb-2">Документы, назначенные на предыдущем этапе</p>
          <div className="space-y-1.5">
            {requiredDocs.map((doc) => (
              <FileAttachmentRow
                key={doc}
                name={doc}
                uploaded={!!prod.uploaded_docs[doc]}
                onUpload={() => toggleDocUploaded(doc)}
                onDelete={() => toggleDocUploaded(doc)}
                projectId={project.id}
                category={`production_doc_${doc}`}
                ext="pdf"
              />
            ))}
          </div>
          {!docsUploaded && (
            <div className="flex items-center gap-1.5 mt-2 text-status-warning" style={{ fontSize: '13px' }}>
              <AlertTriangle size={13} /><span>Не все документы загружены</span>
            </div>
          )}
        </SectionCard>
      )}

      {/* Warehouse stock */}
      <SectionCard
        title="Остаток на складе"
        icon={<Warehouse size={14} className="text-muted-foreground" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 h-7"
            onClick={handleRefreshStock}
            disabled={refreshing}
          >
            <RefreshCw size={12} className={cn(refreshing && 'animate-spin')} />
            {refreshing ? 'Обновление...' : 'Обновить'}
          </Button>
        }
      >
        {equipment.length === 0 ? (
          <p className="typo-descriptor">Спецификация оборудования не заполнена</p>
        ) : (
          <div className="space-y-1.5">
            {equipment.map(eq => {
              const stockOk = eq.stock_available !== null && eq.stock_available >= eq.quantity;
              const stockInsufficient = eq.stock_available !== null && eq.stock_available < eq.quantity;
              return (
                <div key={eq.id} className={cn(
                  'flex items-center justify-between py-2 px-2.5 rounded-lg border',
                  eq.reserved ? 'border-border/50 bg-transparent' : 'border-border bg-card',
                )}>
                  <div className="flex items-center gap-2 typo-text min-w-0 flex-1">
                    <Package size={14} className="text-muted-foreground shrink-0" />
                    <span className="text-foreground truncate">{eq.name}</span>
                    <span className="typo-descriptor shrink-0">× {eq.quantity}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {eq.stock_available !== null && (
                      <span className={cn('text-xs', stockOk ? 'text-status-success' : 'text-status-warning')}>
                        Склад: {eq.stock_available}
                      </span>
                    )}
                    {eq.reserved ? (
                      <Badge variant="outline" className="border-status-success/30 text-status-success bg-status-success/10">
                        Зарезервировано
                      </Badge>
                    ) : stockInsufficient ? (
                      <Badge variant="outline" className="border-status-warning/30 text-status-warning bg-status-warning/10">
                        Недостаточно
                      </Badge>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {shortages.length > 0 && (
          <div className="flex items-center gap-1.5 mt-2 p-2.5 rounded-lg bg-status-warning/10 border border-status-warning/20">
            <AlertTriangle size={14} className="text-status-warning shrink-0" />
            <span className="text-sm text-status-warning">
              Не хватает {shortages.length} позиц. для проекта — создайте запрос на закупку
            </span>
          </div>
        )}
      </SectionCard>

      {/* Закупка у поставщиков */}
      <SupplyProcurementCard project={project} onProjectUpdate={onProjectUpdate} />

      {/* Пропуска и допуски */}
      <AccessPermitsCard project={project} onProjectUpdate={onProjectUpdate} />

      {/* Проектирование и Пусконаладка (ПНР) */}
      <DesignPnrCard project={project} onProjectUpdate={onProjectUpdate} />

      {/* Application documents */}
      <SectionCard title="Документы для подачи заявок" icon={<ClipboardList size={14} className="text-muted-foreground" />}>
        <p className="typo-descriptor mb-2">Подготовка документов для следующего этапа</p>
        <div className="space-y-1.5">
          {applicationDocs.map((doc) => (
            <FileAttachmentRow
              key={doc}
              name={doc}
              uploaded={!!prod.uploaded_application_docs[doc]}
              onUpload={() => toggleAppDocUploaded(doc)}
              onDelete={() => toggleAppDocUploaded(doc)}
              projectId={project.id}
              category={`application_doc_${doc}`}
              ext="pdf"
            />
          ))}
        </div>
      </SectionCard>

      {/* Guard summary */}
      <div className={cn('p-3 rounded-xl border', docsUploaded && appDocsReady ? 'bg-status-success-bg border-status-success/20' : 'bg-muted/50 border-border')}>
        {docsUploaded && appDocsReady ? (
          <Badge variant="default">✓ Все условия выполнены — переход в «Подача заявок» доступен</Badge>
        ) : (
          <>
            <p className="typo-descriptor mb-2"><span className="font-medium text-foreground">Для перехода необходимо:</span></p>
            <ul className="space-y-1">
              {!docsUploaded && (
                <li className="flex items-center gap-2 typo-descriptor text-status-warning" style={{ fontSize: '13px' }}>
                  <XCircle size={12} /> Загрузить все документы производства
                </li>
              )}
              {!appDocsReady && (
                <li className="flex items-center gap-2 typo-descriptor text-status-warning" style={{ fontSize: '13px' }}>
                  <XCircle size={12} /> Загрузить все документы для подачи заявок
                </li>
              )}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
