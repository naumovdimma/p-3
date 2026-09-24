import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { LogOut, Send, CheckCircle2, FilePlus2, LayoutDashboard } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LeadChannel } from '@/types/lead';
import { CHANNEL_LABELS } from '@/types/lead';
import { formatRussianPhone } from '@/lib/phone-format';
import { createLead } from '@/services/leads-data';
import { useAuth } from '@/contexts/AuthContext';
import { KanbanBoard } from '@/components/kanban/KanbanBoard';

interface FormState {
  client_name: string;
  client_phone: string;
  client_email: string;
  client_address: string;
  client_inn: string;
  client_comment: string;
  channel: LeadChannel;
}

const empty: FormState = {
  client_name: '',
  client_phone: '',
  client_email: '',
  client_address: '',
  client_inn: '',
  client_comment: '',
  channel: 'phone',
};

type AgentTab = 'new_lead' | 'projects';

export default function AgentLeadForm() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<AgentTab>('new_lead');
  const [form, setForm] = useState<FormState>(empty);
  const [loading, setLoading] = useState(false);
  const [lastCreated, setLastCreated] = useState<string | null>(null);

  const update = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm(prev => ({ ...prev, [k]: v }));

  const isValid = form.client_name.trim().length > 0;

  const handleSubmit = async () => {
    if (!isValid) return;
    setLoading(true);
    try {
      const lead = await createLead({
        client_name: form.client_name.trim(),
        client_phone: form.client_phone.trim() || undefined,
        client_email: form.client_email.trim() || undefined,
        client_address: form.client_address.trim() || undefined,
        client_inn: form.client_inn.trim() || undefined,
        client_comment: form.client_comment.trim() || undefined,
        channel: form.channel,
        agent: user?.name || user?.username || 'Агент',
        is_agent: true,
      });
      setLastCreated(lead.client_name);
      setForm(empty);
      toast.success('Лид отправлен', { description: lead.client_name });
    } catch {
      toast.error('Ошибка отправки');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      {/* Top bar */}
      <header className="border-b border-border bg-card shrink-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="typo-h2 truncate">P-3 · Агентский кабинет</div>
            <div className="typo-text text-muted-foreground truncate">{user?.name || user?.username}</div>
          </div>

          {/* Segmented switcher */}
          <div className="hidden sm:inline-flex bg-muted rounded-lg p-1 gap-1">
            <TabButton active={tab === 'new_lead'} onClick={() => setTab('new_lead')} icon={<FilePlus2 size={14} />}>
              Новый лид
            </TabButton>
            <TabButton active={tab === 'projects'} onClick={() => setTab('projects')} icon={<LayoutDashboard size={14} />}>
              Мои проекты
            </TabButton>
          </div>

          <Button variant="ghost" size="sm" onClick={logout} className="gap-1.5 shrink-0 px-2 sm:px-3">
            <LogOut size={16} />
            <span className="hidden sm:inline">Выйти</span>
          </Button>
        </div>

        {/* Mobile switcher */}
        <div className="sm:hidden border-t border-border px-3 py-2 flex gap-1">
          <TabButton active={tab === 'new_lead'} onClick={() => setTab('new_lead')} icon={<FilePlus2 size={14} />} fullWidth>
            Новый лид
          </TabButton>
          <TabButton active={tab === 'projects'} onClick={() => setTab('projects')} icon={<LayoutDashboard size={14} />} fullWidth>
            Мои проекты
          </TabButton>
        </div>
      </header>

      {/* Content */}
      {tab === 'new_lead' ? (
        <main className="flex-1 overflow-auto">
          <div className="max-w-2xl mx-auto px-4 sm:px-6 py-4 sm:py-8">
            {lastCreated && (
              <Card className="p-4 mb-6 bg-primary/5 border-primary/20 flex items-start gap-3">
                <CheckCircle2 className="text-primary mt-0.5 shrink-0" size={20} />
                <div>
                  <div className="typo-text font-medium">Лид «{lastCreated}» успешно передан</div>
                  <div className="typo-text text-muted-foreground mt-0.5">
                    Менеджер свяжется с клиентом. Можете отправить следующий лид ниже.
                  </div>
                </div>
              </Card>
            )}

            <Card className="p-4 sm:p-6">
              <div className="mb-6">
                <h1 className="typo-h1">Новый лид</h1>
                <p className="typo-text text-muted-foreground mt-1">
                  Заполните данные клиента — заявка автоматически попадёт менеджеру с пометкой «агентская».
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="typo-text font-medium">
                    Контактное лицо <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    placeholder="ФИО клиента"
                    value={form.client_name}
                    onChange={e => update('client_name', e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="typo-text font-medium">Телефон</Label>
                    <Input
                      placeholder="+7 (999) 123-45-67"
                      inputMode="tel"
                      autoComplete="tel"
                      value={form.client_phone}
                      onChange={e => update('client_phone', formatRussianPhone(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="typo-text font-medium">Email</Label>
                    <Input
                      placeholder="email@example.com"
                      value={form.client_email}
                      onChange={e => update('client_email', e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="typo-text font-medium">Адрес</Label>
                    <Input
                      placeholder="ул. Ленина, 42"
                      value={form.client_address}
                      onChange={e => update('client_address', e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="typo-text font-medium">ИНН</Label>
                    <Input
                      placeholder="1234567890"
                      value={form.client_inn}
                      onChange={e => update('client_inn', e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="typo-text font-medium">Канал связи</Label>
                  <Select value={form.channel} onValueChange={v => update('channel', v as LeadChannel)}>
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.entries(CHANNEL_LABELS) as [LeadChannel, string][]).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="typo-text font-medium">Комментарий</Label>
                  <Textarea
                    placeholder="Что хочет клиент, бюджет, сроки..."
                    value={form.client_comment}
                    onChange={e => update('client_comment', e.target.value)}
                    rows={4}
                  />
                </div>

                <Button
                  className="w-full h-11 gap-2"
                  onClick={handleSubmit}
                  disabled={!isValid || loading}
                >
                  <Send size={16} />
                  {loading ? 'Отправка...' : 'Отправить лид'}
                </Button>
              </div>
            </Card>
          </div>
        </main>
      ) : (
        <main className="flex-1 min-h-0 overflow-hidden">
          <KanbanBoard />
        </main>
      )}
    </div>
  );
}

function TabButton({
  active, onClick, icon, children, fullWidth,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md typo-text font-medium transition-colors',
        fullWidth && 'flex-1',
        active
          ? 'bg-card text-foreground shadow-sm'
          : 'text-muted-foreground hover:text-foreground'
      )}
    >
      {icon}
      {children}
    </button>
  );
}
