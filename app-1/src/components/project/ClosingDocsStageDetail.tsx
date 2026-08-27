import { useState } from 'react';
import { Project, LeadChannel } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { FileAttachmentRow } from './FileAttachmentRow';
import {
  User, Mail, Phone, MessageCircle, Send, Globe,
  Pencil, Check, FileText, Receipt, RefreshCw, CalendarClock,
  CheckCircle2,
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

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function ClosingDocsStageDetail({ project, onProjectUpdate }: Props) {
  const channel = CHANNEL_CONFIG[project.lead_channel];
  const ho = project.handover;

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

  const updateHandover = (updates: Partial<typeof ho>) => {
    onProjectUpdate?.({ handover: { ...ho, ...updates } });
  };

  const handleFileUpload = (field: keyof typeof ho) => {
    updateHandover({ [field]: true } as any);
    toast.success('Документ загружен');
  };

  const handleFileDelete = (field: keyof typeof ho) => {
    updateHandover({ [field]: false } as any);
    toast.success('Документ удалён');
  };

  return (
    <div className="space-y-4">
      <SectionCard title="Закрывающие документы" icon={<FileText size={14} className="text-muted-foreground" />}>
        <div className="space-y-1.5">
          <FileAttachmentRow name="Бухгалтерские закрывающие документы" uploaded={ho.accounting_closing_docs}
            onUpload={() => handleFileUpload('accounting_closing_docs')} onDelete={() => handleFileDelete('accounting_closing_docs')} projectId={project.id} category="accounting_closing_docs" ext="pdf" />
          <FileAttachmentRow name="Счета и акты" uploaded={ho.invoices_and_acts}
            onUpload={() => handleFileUpload('invoices_and_acts')} onDelete={() => handleFileDelete('invoices_and_acts')} projectId={project.id} category="invoices_and_acts" ext="pdf" />
        </div>

        {ho.accounting_closing_docs && ho.invoices_and_acts && (
          <div className="flex items-center gap-2 mt-3 p-2.5 rounded-lg bg-status-success-bg border border-status-success/20">
            <CheckCircle2 size={14} className="text-status-success" />
            <span className="typo-text text-status-success">Все закрывающие документы загружены</span>
          </div>
        )}
      </SectionCard>

      {/* Monthly service toggle */}
      <SectionCard title="Ежемесячная услуга" icon={<CalendarClock size={14} className="text-muted-foreground" />}>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <span className="typo-text block">Ежемесячная услуга (ТО / каналы связи)</span>
              <span className="typo-descriptor">Если включено — через месяц проект вернётся на этап «Выставление КП» для нового цикла</span>
            </div>
            <Switch checked={ho.is_monthly_service} onCheckedChange={(v) => {
              updateHandover({ is_monthly_service: v });
              toast.success(v ? 'Проект помечен как ежемесячная услуга' : 'Ежемесячная услуга отключена');
            }} />
          </div>

          {ho.is_monthly_service && (
            <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/20">
              <div className="flex items-center gap-2 mb-1">
                <RefreshCw size={14} className="text-primary" />
                <span className="typo-text text-primary font-medium">Рекуррентный проект</span>
              </div>
              <p className="typo-descriptor">
                После закрытия текущего цикла проект автоматически появится на этапе «Выставление КП» через 30 дней для формирования нового счёта.
              </p>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Final payment */}
      <SectionCard title="Финальная оплата" icon={<Receipt size={14} className="text-muted-foreground" />}>
        <div className="flex items-center justify-between">
          <span className="typo-descriptor">Финальная оплата получена</span>
          <Badge variant={ho.final_payment_received ? 'default' : 'secondary'}>
            {ho.final_payment_received ? 'Оплачено' : 'Ожидание'}
          </Badge>
        </div>
        {!ho.final_payment_received && (
          <Button variant="outline" size="sm" className="gap-1.5 w-full mt-2" onClick={() => {
            updateHandover({ final_payment_received: true });
            toast.success('Финальная оплата подтверждена');
          }}>
            <CheckCircle2 size={14} /> Подтвердить оплату
          </Button>
        )}
      </SectionCard>
    </div>
  );
}
