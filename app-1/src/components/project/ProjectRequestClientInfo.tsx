import { useState } from 'react';
import { Project, LeadChannel } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  User, Hash, Mail, Phone, MessageCircle, Send, Globe, Copy, Clock, MapPin, Pencil, Check,
} from 'lucide-react';
import { ProjectObjectPassportCard } from './ProjectObjectPassportCard';
import { ProjectFolderCard } from './ProjectFolderCard';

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
  readOnly?: boolean;
}

export function ProjectRequestClientInfo({ project, onProjectUpdate, readOnly }: Props) {
  const channel = CHANNEL_CONFIG[project.lead_channel] ?? {
    label: project.lead_channel || 'Не указан',
    icon: <Globe size={14} />,
    color: 'bg-muted text-muted-foreground border-border',
  };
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
      {/* ── Заявка ── */}
      <SectionCard title="Заявка" icon={<Hash size={14} className="text-muted-foreground" />}>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Номер заявки</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-semibold text-foreground tracking-wide">{project.request_number}</span>
              {!readOnly && (
                <button onClick={() => { navigator.clipboard.writeText(project.request_number); toast.success('Номер скопирован'); }}
                  className="p-1 rounded hover:bg-muted transition-colors">
                  <Copy size={12} className="text-muted-foreground" />
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Поступила</span>
            <div className="flex items-center gap-1.5">
              <Clock size={12} className="text-muted-foreground" />
              <span className="typo-text">{createdDate.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              <span className="typo-descriptor">({timeLabel})</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Канал</span>
            <div className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium', channel.color)}>
              {channel.icon}
              {channel.label}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* ── Клиент ── */}
      <SectionCard
        title="Клиент"
        icon={<User size={14} className="text-muted-foreground" />}
        actions={
          readOnly ? null : editing ? (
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
              <Input className="w-[220px] h-8 text-sm font-mono" placeholder="+7 XXX XXX XX XX" value={editData.client_phone}
                onChange={(e) => setEditData(d => ({ ...d, client_phone: e.target.value }))} />
            ) : project.client_phone ? (
              <a href={`tel:${project.client_phone}`} className="typo-text text-primary hover:underline font-mono">{project.client_phone}</a>
            ) : <span className="typo-descriptor">—</span>}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><Mail size={14} /> Почта</div>
            {editing ? (
              <Input className="w-[220px] h-8 text-sm" placeholder="email@example.com" value={editData.client_email}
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
            <div className="flex items-center gap-2 typo-descriptor mb-1.5"><MessageCircle size={14} /> Комментарий заказчика</div>
            {editing ? (
              <Textarea className="min-h-[60px] resize-none text-sm" placeholder="Комментарий..."
                value={editData.client_comment}
                onChange={(e) => setEditData(d => ({ ...d, client_comment: e.target.value }))} />
            ) : project.client_comment ? (
              <div className="p-2.5 rounded-lg bg-muted/50 border border-border">
                <p className="typo-text text-foreground whitespace-pre-wrap">{project.client_comment}</p>
              </div>
            ) : (
              <span className="typo-descriptor">Не указан</span>
            )}
          </div>
        </div>
      </SectionCard>

      {/* ── Паспорт объекта ── */}
      <ProjectFolderCard project={project} onProjectUpdate={onProjectUpdate} readOnly={readOnly} />

      <ProjectObjectPassportCard
        project={project}
        onProjectUpdate={onProjectUpdate}
        readOnly={readOnly}
      />
    </div>
  );
}
