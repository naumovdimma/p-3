import { useState } from 'react';
import { Project, LeadChannel, ApplicationStatus } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { FileAttachmentRow } from './FileAttachmentRow';
import { S112VisitCard } from './S112VisitCard';
import {
  User, Mail, Phone, MessageCircle, Send, Globe, MapPin,
  Pencil, Check, Wrench, HardHat, Construction, FileText,
  AlertTriangle, Zap, CheckCircle2, XCircle, Upload,
} from 'lucide-react';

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

const STATUS_LABEL: Record<ApplicationStatus, string> = {
  none: 'Не подана',
  submitted: 'Подана',
  in_review: 'На рассмотрении',
  approved: 'Одобрена',
  rejected: 'Отклонена',
};

const STATUS_COLOR: Record<ApplicationStatus, string> = {
  none: 'border-border text-muted-foreground',
  submitted: 'border-primary/30 text-primary bg-primary/10',
  in_review: 'border-status-warning/30 text-status-warning bg-status-warning/10',
  approved: 'border-status-success/30 text-status-success bg-status-success/10',
  rejected: 'border-status-error/30 text-status-error bg-status-error/10',
};

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function ActivationStageDetail({ project, onProjectUpdate }: Props) {
  const channel = CHANNEL_CONFIG[project.lead_channel];
  const impl = project.implementation;

  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState({
    client_name: project.client_name,
    client_phone: project.client_phone || '',
    client_email: project.client_email || '',
    address: project.address,
    client_comment: project.client_comment || '',
  });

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

  const updateImpl = (updates: Partial<typeof impl>) => {
    onProjectUpdate?.({ implementation: { ...impl, ...updates } });
  };

  const handleFileUpload = (field: keyof typeof impl) => {
    updateImpl({ [field]: true } as any);
    toast.success('Файл загружен');
  };

  const handleFileDelete = (field: keyof typeof impl) => {
    updateImpl({ [field]: false } as any);
    toast.success('Файл удалён');
  };

  const handleSubmitRso = () => {
    updateImpl({ rso_status: 'submitted' });
    toast.success('Заявка РСО подана');
  };

  const handleSubmitRspi = () => {
    updateImpl({ rspi_status: 'submitted' });
    toast.success('Заявка РСПИ подана');
  };

  return (
    <div className="space-y-4">
      <SectionCard title="Монтажные работы" icon={<Wrench size={14} className="text-muted-foreground" />}>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Монтажные работы завершены</span>
            <Switch checked={impl.mounting_complete} onCheckedChange={(v) => { updateImpl({ mounting_complete: v }); toast.success(v ? 'Монтаж отмечен как завершённый' : 'Статус монтажа сброшен'); }} />
          </div>

          <FileAttachmentRow name="План БТИ с кабельными трассами и оборудованием" uploaded={impl.bti_plan_file}
            onUpload={() => handleFileUpload('bti_plan_file')} onDelete={() => handleFileDelete('bti_plan_file')} projectId={project.id} category="bti_plan_file" ext="pdf" />

          <div className="pt-2 border-t border-border">
            <div className="flex items-center justify-between mb-2">
              <span className="typo-descriptor">Проект делаем мы?</span>
              <Switch checked={impl.our_project} onCheckedChange={(v) => updateImpl({ our_project: v })} />
            </div>
            {impl.our_project ? (
              <div className="p-2.5 rounded-lg bg-muted/50 border border-border">
                <div className="flex items-center gap-2 typo-descriptor mb-1">
                  <HardHat size={14} className="text-primary" />
                  <span className="text-foreground font-medium">Контроль проектной документации</span>
                </div>
                <p className="typo-descriptor">Проект должен быть готов до подачи заявки на сдачу. Контролируйте выполнение задач монтажников и менеджеров.</p>
                <div className="flex items-center justify-between mt-2">
                  <span className="typo-descriptor">Проектная документация готова</span>
                  <Switch checked={impl.project_docs_ready} onCheckedChange={(v) => { updateImpl({ project_docs_ready: v }); if (v) toast.success('Проектная документация готова'); }} />
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-status-warning-bg border border-status-warning/30">
                <div className="flex items-center gap-2 text-status-warning mb-1" style={{ fontSize: '13px' }}>
                  <AlertTriangle size={13} />
                  <span className="font-medium">Проект делает заказчик</span>
                </div>
                <p className="typo-descriptor text-status-warning">Необходимо пушить клиента сообщениями о сроках исполнения проектов.</p>
              </div>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Construction type */}
      <SectionCard title="Тип объекта" icon={<Construction size={14} className="text-muted-foreground" />}>
        <div className="flex items-center justify-between mb-3">
          <span className="typo-descriptor">Объект — стройка?</span>
          <Switch checked={impl.is_construction} onCheckedChange={(v) => updateImpl({ is_construction: v })} />
        </div>

        {impl.is_construction ? (
          <div className="space-y-3">
            <p className="typo-descriptor">Для стройки необходима подготовка документации на заключение договора технического обслуживания.</p>
            <FileAttachmentRow name="Договор технического обслуживания" uploaded={impl.maintenance_prep_contract}
              onUpload={() => handleFileUpload('maintenance_prep_contract')} onDelete={() => handleFileDelete('maintenance_prep_contract')} projectId={project.id} category="maintenance_prep_contract" ext="pdf" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* RSO Application */}
            <div>
              <h5 className="typo-section-label mb-2 text-sm">Подача заявки РСО</h5>
              <div className="space-y-1.5">
                <FileAttachmentRow name="Заявка на подключение" uploaded={impl.rso_application}
                  onUpload={() => handleFileUpload('rso_application')} onDelete={() => handleFileDelete('rso_application')} projectId={project.id} category="rso_application" ext="pdf" />
                <FileAttachmentRow name="Копия действующих ТУ на сопряжение" uploaded={impl.rso_tu_copy}
                  onUpload={() => handleFileUpload('rso_tu_copy')} onDelete={() => handleFileDelete('rso_tu_copy')} projectId={project.id} category="rso_tu_copy" ext="pdf" />
                <FileAttachmentRow name="Копия актов на монтаж и подключение оборудования" uploaded={impl.rso_mounting_acts}
                  onUpload={() => handleFileUpload('rso_mounting_acts')} onDelete={() => handleFileDelete('rso_mounting_acts')} projectId={project.id} category="rso_mounting_acts" ext="pdf" />
                <FileAttachmentRow name="Копии паспортов на оборудование сопряжения" uploaded={impl.rso_equipment_passports}
                  onUpload={() => handleFileUpload('rso_equipment_passports')} onDelete={() => handleFileDelete('rso_equipment_passports')} projectId={project.id} category="rso_equipment_passports" ext="pdf" />
                <FileAttachmentRow name="Копия договора на ТО оборудования сопряжения" uploaded={impl.rso_maintenance_contract}
                  onUpload={() => handleFileUpload('rso_maintenance_contract')} onDelete={() => handleFileDelete('rso_maintenance_contract')} projectId={project.id} category="rso_maintenance_contract" ext="pdf" />
                <FileAttachmentRow name="Копия договора на предоставление канала связи" uploaded={impl.rso_channel_contract}
                  onUpload={() => handleFileUpload('rso_channel_contract')} onDelete={() => handleFileDelete('rso_channel_contract')} projectId={project.id} category="rso_channel_contract" ext="pdf" />
                <FileAttachmentRow name="Планы БТИ" uploaded={impl.rso_bti_plans}
                  onUpload={() => handleFileUpload('rso_bti_plans')} onDelete={() => handleFileDelete('rso_bti_plans')} projectId={project.id} category="rso_bti_plans" ext="pdf" />
                <FileAttachmentRow name="Указание на чертежах мест установки оборудования и трасс" uploaded={impl.rso_equipment_location}
                  onUpload={() => handleFileUpload('rso_equipment_location')} onDelete={() => handleFileDelete('rso_equipment_location')} projectId={project.id} category="rso_equipment_location" ext="pdf" />
                <FileAttachmentRow name="Копия проектной документации" uploaded={impl.rso_project_docs}
                  onUpload={() => handleFileUpload('rso_project_docs')} onDelete={() => handleFileDelete('rso_project_docs')} projectId={project.id} category="rso_project_docs" ext="pdf" />
              </div>
              <div className="flex items-center justify-between mt-2">
                <Badge variant="outline" className={STATUS_COLOR[impl.rso_status]}>{STATUS_LABEL[impl.rso_status]}</Badge>
                {impl.rso_status === 'none' && (
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={handleSubmitRso}>
                    <Send size={14} /> Подать заявку
                  </Button>
                )}
              </div>
            </div>

            {/* Channel Activation */}
            <div>
              <h5 className="typo-section-label mb-2 text-sm">Активация каналов</h5>
              <div className="space-y-1.5">
                <FileAttachmentRow name="Бланк заявки на активацию каналов" uploaded={impl.channel_activation_file}
                  onUpload={() => handleFileUpload('channel_activation_file')} onDelete={() => handleFileDelete('channel_activation_file')} projectId={project.id} category="channel_activation_file" ext="pdf" />
                <div className="flex items-center gap-3 py-2 px-3">
                  <Checkbox checked={impl.channel_activation_email_sent}
                    onCheckedChange={(v) => { updateImpl({ channel_activation_email_sent: !!v }); if (v) toast.success('Отправка на почту подтверждена'); }} />
                  <Label className="typo-text cursor-pointer">Отправить на почту link@disayder.ru</Label>
                </div>
              </div>
            </div>

            {/* RSPI (CASPI) Application */}
            <div>
              <h5 className="typo-section-label mb-2 text-sm">Подача заявки РСПИ (ЦАСПИ)</h5>
              <div className="space-y-1.5">
                <FileAttachmentRow name="Заявка на подключение" uploaded={impl.rspi_application}
                  onUpload={() => handleFileUpload('rspi_application')} onDelete={() => handleFileDelete('rspi_application')} projectId={project.id} category="rspi_application" ext="pdf" />
                <FileAttachmentRow name="Копии актов на монтаж и подключение объектовой станции" uploaded={impl.rspi_mounting_acts}
                  onUpload={() => handleFileUpload('rspi_mounting_acts')} onDelete={() => handleFileDelete('rspi_mounting_acts')} projectId={project.id} category="rspi_mounting_acts" ext="pdf" />
                <FileAttachmentRow name="Копия лицензии подрядной организации (монтаж)" uploaded={impl.rspi_contractor_license}
                  onUpload={() => handleFileUpload('rspi_contractor_license')} onDelete={() => handleFileDelete('rspi_contractor_license')} projectId={project.id} category="rspi_contractor_license" ext="pdf" />
                <FileAttachmentRow name="Копия договора на ТО объектовой станции" uploaded={impl.rspi_maintenance_contract}
                  onUpload={() => handleFileUpload('rspi_maintenance_contract')} onDelete={() => handleFileDelete('rspi_maintenance_contract')} projectId={project.id} category="rspi_maintenance_contract" ext="pdf" />
                <FileAttachmentRow name="Копия лицензии организации (ТО объектовой станции)" uploaded={impl.rspi_maintenance_license}
                  onUpload={() => handleFileUpload('rspi_maintenance_license')} onDelete={() => handleFileDelete('rspi_maintenance_license')} projectId={project.id} category="rspi_maintenance_license" ext="pdf" />
                <FileAttachmentRow name="Копия договора на ТО пожарной сигнализации" uploaded={impl.rspi_fire_alarm_contract}
                  onUpload={() => handleFileUpload('rspi_fire_alarm_contract')} onDelete={() => handleFileDelete('rspi_fire_alarm_contract')} projectId={project.id} category="rspi_fire_alarm_contract" ext="pdf" />
                <FileAttachmentRow name="Копия лицензии организации (ТО пожарной сигнализации)" uploaded={impl.rspi_fire_alarm_license}
                  onUpload={() => handleFileUpload('rspi_fire_alarm_license')} onDelete={() => handleFileDelete('rspi_fire_alarm_license')} projectId={project.id} category="rspi_fire_alarm_license" ext="pdf" />
                <FileAttachmentRow name="Планы БТИ" uploaded={impl.rspi_bti_plans}
                  onUpload={() => handleFileUpload('rspi_bti_plans')} onDelete={() => handleFileDelete('rspi_bti_plans')} projectId={project.id} category="rspi_bti_plans" ext="pdf" />
                <FileAttachmentRow name="Указание на чертежах мест установки ПАК «Стрелец-Мониторинг»" uploaded={impl.rspi_equipment_location}
                  onUpload={() => handleFileUpload('rspi_equipment_location')} onDelete={() => handleFileDelete('rspi_equipment_location')} projectId={project.id} category="rspi_equipment_location" ext="pdf" />
                <FileAttachmentRow name="Копия проектной документации" uploaded={impl.rspi_project_docs}
                  onUpload={() => handleFileUpload('rspi_project_docs')} onDelete={() => handleFileDelete('rspi_project_docs')} projectId={project.id} category="rspi_project_docs" ext="pdf" />
                <FileAttachmentRow name="Копия договора на резервный канал связи (LTE)" uploaded={impl.rspi_channel_contract}
                  onUpload={() => handleFileUpload('rspi_channel_contract')} onDelete={() => handleFileDelete('rspi_channel_contract')} projectId={project.id} category="rspi_channel_contract" ext="pdf" />
              </div>
              <div className="flex items-center justify-between mt-2">
                <Badge variant="outline" className={STATUS_COLOR[impl.rspi_status]}>{STATUS_LABEL[impl.rspi_status]}</Badge>
                {impl.rspi_status === 'none' && (
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={handleSubmitRspi}>
                    <Send size={14} /> Подать заявку
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Оплата выезда Системы-112 и цикл переподачи */}
      <S112VisitCard project={project} onProjectUpdate={onProjectUpdate} />
    </div>
  );
}
