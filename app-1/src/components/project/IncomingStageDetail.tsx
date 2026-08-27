import { Project, LeadSource, LeadChannel, Employee } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { User, Hash, Mail, Phone, MessageCircle, Send, Globe, Copy, Clock, MapPin, UserPlus, Pencil, Check, X } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { useRole } from '@/contexts/RoleContext';
import { employeesApi, assigneesApi } from '@/services/api';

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

const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  email: 'Входящее письмо',
  phone: 'Входящий звонок',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  website_form: 'Форма на сайте',
  agent: 'Агент',
  auction: 'Аукцион',
};

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function IncomingStageDetail({ project, onProjectUpdate }: Props) {
  const channel = CHANNEL_CONFIG[project.lead_channel];
  const createdDate = new Date(project.created_at);
  const now = new Date();
  const minutesAgo = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60));
  const timeLabel = minutesAgo < 60 ? `${minutesAgo} мин. назад` : minutesAgo < 1440 ? `${Math.floor(minutesAgo / 60)} ч. назад` : `${Math.floor(minutesAgo / 1440)} дн. назад`;

  const { role } = useRole();
  const canAssignManager = role === 'director' || role === 'deputy_director' || role === 'head_manager';

  const [managers, setManagers] = useState<Employee[]>([]);
  const [loadingManagers, setLoadingManagers] = useState(false);

  useEffect(() => {
    if (canAssignManager && !project.assignees.head_manager) {
      setLoadingManagers(true);
      employeesApi.getByRole('head_manager').then(setManagers).finally(() => setLoadingManagers(false));
    }
  }, [canAssignManager, project.assignees.head_manager]);

  const handleAssignManager = (employeeId: string) => {
    const emp = managers.find(m => m.id === employeeId);
    if (!emp) return;
    assigneesApi.assign(project.id, employeeId, 'head_manager').catch(() => {});
    onProjectUpdate?.({
      assignees: {
        ...project.assignees,
        head_manager: { id: emp.id, name: emp.name, role: 'head_manager', email: emp.email || '', phone: emp.phone || '' },
      }
    });
    toast.success(`Менеджер ${emp.name} назначен`);
  };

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

  return (
    <div className="space-y-4">
      <SectionCard title="Ответственный менеджер" icon={<UserPlus size={14} className="text-muted-foreground" />}>
        {project.assignees.head_manager ? (
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-background">
            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <User size={16} className="text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="typo-text font-medium">{project.assignees.head_manager.name}</p>
              <p className="typo-descriptor">{project.assignees.head_manager.email}</p>
            </div>
            <Badge variant="default" className="shrink-0">Назначен</Badge>
            {canAssignManager && (
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 h-8 w-8 text-muted-foreground hover:text-destructive"
                onClick={() => {
                  onProjectUpdate?.({
                    assignees: {
                      ...project.assignees,
                      head_manager: undefined as any,
                    }
                  });
                  toast.success('Менеджер снят');
                }}
              >
                <X size={14} />
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="typo-descriptor">
              {canAssignManager
                ? 'Менеджер не назначен. Выберите ответственного для ведения заявки.'
                : 'Менеджер не назначен. Обратитесь к руководителю для назначения.'}
            </p>
            {canAssignManager && (
              <Select onValueChange={handleAssignManager}>
                <SelectTrigger className="w-auto min-w-[240px]">
                  <SelectValue placeholder={loadingManagers ? 'Загрузка...' : 'Выберите менеджера'} />
                </SelectTrigger>
                <SelectContent>
                  {managers.map(m => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                  {managers.length === 0 && !loadingManagers && (
                    <div className="px-3 py-2 text-sm text-muted-foreground">Нет доступных менеджеров</div>
                  )}
                </SelectContent>
              </Select>
            )}
          </div>
        )}
      </SectionCard>

      {/* ── Source / Classification ── */}
      <SectionCard title="Источник лида" icon={<Globe size={14} className="text-muted-foreground" />}>
        <Select value={project.sales.leads_source} onValueChange={(v) => onProjectUpdate?.({ sales: { ...project.sales, leads_source: v as LeadSource } })}>
          <SelectTrigger className="w-auto min-w-[200px]"><SelectValue placeholder="Выберите источник" /></SelectTrigger>
          <SelectContent>
            {(Object.entries(LEAD_SOURCE_LABELS) as [LeadSource, string][]).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SectionCard>

      <div className="p-3 rounded-xl bg-muted/50 border border-border">
        <p className="typo-descriptor">
          <span className="font-medium text-foreground">Условие перехода →</span> Свободный переход в «Продажи / Квиз» для формирования ТЗ.
        </p>
      </div>
    </div>
  );
}
