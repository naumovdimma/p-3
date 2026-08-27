import { useState } from 'react';
import { Project, LeadChannel, ApplicationStatus } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  User, Mail, Phone, MapPin,
  Pencil, Check, FileText, Send,
  CheckCircle2, XCircle, ClipboardList, FileCheck,
} from 'lucide-react';
import { FileAttachmentRow } from './FileAttachmentRow';
import { MonthlyProjectFormModal } from '@/components/monthly/MonthlyProjectFormModal';
import { Repeat } from 'lucide-react';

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

const STATUS_CONFIG: Record<ApplicationStatus, { label: string; color: string }> = {
  none: { label: 'Не подана', color: 'border-border text-muted-foreground' },
  submitted: { label: 'Подана', color: 'border-blue-500/30 text-blue-600 bg-blue-500/10' },
  in_review: { label: 'На рассмотрении', color: 'border-status-warning/30 text-status-warning bg-status-warning/10' },
  approved: { label: 'Одобрена', color: 'border-status-success/30 text-status-success bg-status-success/10' },
  rejected: { label: 'Отклонена', color: 'border-status-error/30 text-status-error bg-status-error/10' },
};

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function ApplicationsStageDetail({ project, onProjectUpdate }: Props) {
  const [editing, setEditing] = useState(false);
  const [monthlyOpen, setMonthlyOpen] = useState(false);
  const [editData, setEditData] = useState({
    client_name: project.client_name,
    client_phone: project.client_phone || '',
    client_email: project.client_email || '',
    address: project.address,
  });

  const apps = project.applications;
  const hasTuTt = project.sales.questionnaire_data?.has_tu_tt;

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
    });
    setEditing(true);
  };

  const updateApps = (updates: Partial<typeof apps>) => {
    onProjectUpdate?.({ applications: { ...apps, ...updates } });
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => setMonthlyOpen(true)}>
          <Repeat className="h-3.5 w-3.5 mr-1.5" /> Заключить договор на ТО и каналы
        </Button>
      </div>

      <MonthlyProjectFormModal
        open={monthlyOpen}
        onOpenChange={setMonthlyOpen}
        initial={{
          parent_project_id: project.id,
          title: `ТО и каналы: ${project.client_name}`,
          client_name: project.client_name,
          client_inn: project.client_inn,
          client_bik: project.client_bik,
          client_account: project.client_account,
          client_email: project.client_email,
          client_phone: project.client_phone,
          addresses: (project.sites?.length
            ? project.sites.map((s) => ({ id: s.id, address: s.address, object_type: s.object_type }))
            : [{ id: 'main', address: project.address, object_type: '' }]).filter((a) => a.address),
        }}
      />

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
        </div>
      </SectionCard>

      {/* Channel Organization Application */}
      <SectionCard title="Организация каналов" icon={<ClipboardList size={14} className="text-muted-foreground" />}>
        <div className="space-y-3">
          <FileAttachmentRow
            name="Бланк заявки на организацию каналов"
            uploaded={!!apps.channel_org_file}
            onUpload={() => { updateApps({ channel_org_file: true }); toast.success('Бланк заявки загружен'); }}
            onDelete={() => updateApps({ channel_org_file: false })}
            projectId={project.id}
            category="channel_org_file"
            ext="pdf"
          />

          <div className="flex items-center gap-2.5 py-2 px-2.5 rounded-lg border border-border bg-card">
            <Checkbox
              checked={apps.channel_org_email_sent}
              onCheckedChange={(v) => {
                updateApps({ channel_org_email_sent: !!v });
                if (v) toast.success('Отправлено на link@disayder.ru');
              }}
            />
            <span className={cn('typo-text flex-1', apps.channel_org_email_sent && 'text-muted-foreground line-through')}>
              Отправить на почту link@disayder.ru
            </span>
            <span className="typo-descriptor text-muted-foreground shrink-0">link@disayder.ru</span>
          </div>

          {apps.channel_org_file && apps.channel_org_email_sent && !apps.channel_org_approved && (
            <Button className="w-full gap-2" onClick={() => { updateApps({ channel_org_approved: true }); toast.success('Заявка на организацию каналов одобрена'); }}>
              <FileCheck size={14} /> Одобрено / Подано
            </Button>
          )}
          {apps.channel_org_approved && (
            <div className="flex items-center gap-1.5 text-status-success" style={{ fontSize: '13px' }}>
              <CheckCircle2 size={13} /><span>Заявка на организацию каналов подана</span>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Channel Disconnection Application */}
      <SectionCard title="Отключение каналов" icon={<ClipboardList size={14} className="text-muted-foreground" />}>
        <div className="space-y-3">
          <FileAttachmentRow
            name="Бланк заявки на отключение каналов"
            uploaded={!!apps.channel_disconnect_file}
            onUpload={() => { updateApps({ channel_disconnect_file: true }); toast.success('Бланк заявки загружен'); }}
            onDelete={() => updateApps({ channel_disconnect_file: false })}
            projectId={project.id}
            category="channel_disconnect_file"
            ext="pdf"
          />

          <div className="flex items-center gap-2.5 py-2 px-2.5 rounded-lg border border-border bg-card">
            <Checkbox
              checked={apps.channel_disconnect_email_sent}
              onCheckedChange={(v) => {
                updateApps({ channel_disconnect_email_sent: !!v });
                if (v) toast.success('Отправлено на link@disayder.ru');
              }}
            />
            <span className={cn('typo-text flex-1', apps.channel_disconnect_email_sent && 'text-muted-foreground line-through')}>
              Отправить на почту link@disayder.ru
            </span>
            <span className="typo-descriptor text-muted-foreground shrink-0">link@disayder.ru</span>
          </div>

          {apps.channel_disconnect_file && apps.channel_disconnect_email_sent && !apps.channel_disconnect_approved && (
            <Button className="w-full gap-2" onClick={() => { updateApps({ channel_disconnect_approved: true }); toast.success('Заявка на отключение каналов подана'); }}>
              <FileCheck size={14} /> Одобрено / Подано
            </Button>
          )}
          {apps.channel_disconnect_approved && (
            <div className="flex items-center gap-1.5 text-status-success" style={{ fontSize: '13px' }}>
              <CheckCircle2 size={13} /><span>Заявка на отключение каналов подана</span>
            </div>
          )}
        </div>
      </SectionCard>

      {/* TT / TU Section */}
      {!hasTuTt && (
        <SectionCard title="ТТ / ТУ" icon={<FileText size={14} className="text-muted-foreground" />}>
          <p className="typo-descriptor mb-3">
            Документы ТУ и ТТ отсутствуют — необходимо подать заявки
          </p>

          {/* TU Application */}
          <div className="rounded-lg border border-border p-3 mb-3">
            <h5 className="text-sm font-medium text-foreground mb-2.5">Получение ТУ</h5>
            <div className="space-y-2">
              <FileAttachmentRow
                name="Заполненный бланк заявления"
                uploaded={!!apps.tu_application_file}
                onUpload={() => { updateApps({ tu_application_file: true }); toast.success('Бланк заявления загружен'); }}
                onDelete={() => updateApps({ tu_application_file: false })}
                projectId={project.id}
                category="tu_application_file"
                ext="pdf"
              />

              <div className="flex items-center gap-2.5 py-2 px-2.5 rounded-lg border border-border bg-card">
                <Checkbox checked={apps.tu_proxy_checked} onCheckedChange={(v) => updateApps({ tu_proxy_checked: !!v })} />
                <span className={cn('typo-text flex-1', apps.tu_proxy_checked && 'text-muted-foreground line-through')}>
                  Доверенность подписанта
                </span>
              </div>

              <FileAttachmentRow
                name="Документ подтверждающий право собственности"
                uploaded={!!apps.tu_ownership_file}
                onUpload={() => { updateApps({ tu_ownership_file: true }); toast.success('Документ загружен'); }}
                onDelete={() => updateApps({ tu_ownership_file: false })}
                projectId={project.id}
                category="tu_ownership_file"
                ext="pdf"
              />

              {apps.tu_status === 'none' && apps.tu_application_file && apps.tu_proxy_checked && apps.tu_ownership_file && (
                <Button className="w-full gap-2" onClick={() => { updateApps({ tu_status: 'submitted' }); toast.success('Заявка на ТУ подана'); }}>
                  <Send size={14} /> Подать заявку
                </Button>
              )}

              {apps.tu_status !== 'none' && (
                <div className="flex items-center justify-between py-2 px-2.5 rounded-lg border border-border bg-card">
                  <span className="typo-text">Статус заявки ТУ</span>
                  <Badge variant="outline" className={STATUS_CONFIG[apps.tu_status].color}>
                    {STATUS_CONFIG[apps.tu_status].label}
                  </Badge>
                </div>
              )}
            </div>
          </div>

          {/* TT Application */}
          <div className="rounded-lg border border-border p-3">
            <h5 className="text-sm font-medium text-foreground mb-2.5">Получение ТТ</h5>
            <div className="space-y-2">
              <FileAttachmentRow
                name="Заполненный бланк заявления"
                uploaded={!!apps.tt_application_file}
                onUpload={() => { updateApps({ tt_application_file: true }); toast.success('Бланк заявления загружен'); }}
                onDelete={() => updateApps({ tt_application_file: false })}
                projectId={project.id}
                category="tt_application_file"
                ext="pdf"
              />

              <div className="flex items-center gap-2.5 py-2 px-2.5 rounded-lg border border-border bg-card">
                <Checkbox checked={apps.tt_proxy_checked} onCheckedChange={(v) => updateApps({ tt_proxy_checked: !!v })} />
                <span className={cn('typo-text flex-1', apps.tt_proxy_checked && 'text-muted-foreground line-through')}>
                  Доверенность подписанта
                </span>
              </div>

              <FileAttachmentRow
                name="Документ подтверждающий право собственности"
                uploaded={!!apps.tt_ownership_file}
                onUpload={() => { updateApps({ tt_ownership_file: true }); toast.success('Документ загружен'); }}
                onDelete={() => updateApps({ tt_ownership_file: false })}
                projectId={project.id}
                category="tt_ownership_file"
                ext="pdf"
              />

              {apps.tt_status === 'none' && apps.tt_application_file && apps.tt_proxy_checked && apps.tt_ownership_file && (
                <Button className="w-full gap-2" onClick={() => { updateApps({ tt_status: 'submitted' }); toast.success('Заявка на ТТ подана'); }}>
                  <Send size={14} /> Подать заявку
                </Button>
              )}

              {apps.tt_status !== 'none' && (
                <div className="flex items-center justify-between py-2 px-2.5 rounded-lg border border-border bg-card">
                  <span className="typo-text">Статус заявки ТТ</span>
                  <Badge variant="outline" className={STATUS_CONFIG[apps.tt_status].color}>
                    {STATUS_CONFIG[apps.tt_status].label}
                  </Badge>
                </div>
              )}
            </div>
          </div>
        </SectionCard>
      )}

      {/* Guard summary */}
      {(() => {
        const channelsOk = apps.channel_org_approved && apps.channel_disconnect_approved;
        const tuTtOk = hasTuTt || (apps.tu_status === 'approved' && apps.tt_status === 'approved');
        const allOk = channelsOk && tuTtOk;
        const pendingItems: string[] = [];
        if (!apps.channel_org_approved) pendingItems.push('Подать заявку на организацию каналов');
        if (!apps.channel_disconnect_approved) pendingItems.push('Подать заявку на отключение каналов');
        if (!hasTuTt && apps.tu_status !== 'approved') pendingItems.push('Получить одобрение ТУ');
        if (!hasTuTt && apps.tt_status !== 'approved') pendingItems.push('Получить одобрение ТТ');

        return (
          <div className={cn('p-3 rounded-xl border', allOk ? 'bg-status-success-bg border-status-success/20' : 'bg-muted/50 border-border')}>
            {allOk ? (
              <Badge variant="default">✓ Все заявки поданы — переход в «Активация каналов связи» доступен</Badge>
            ) : (
              <>
                <p className="typo-descriptor mb-2"><span className="font-medium text-foreground">Для перехода необходимо:</span></p>
                <ul className="space-y-1">
                  {pendingItems.map((item, i) => (
                    <li key={i} className="flex items-center gap-2 typo-descriptor text-status-warning" style={{ fontSize: '13px' }}>
                      <XCircle size={12} /> {item}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}
