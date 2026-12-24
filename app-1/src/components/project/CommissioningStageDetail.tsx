import { Project } from '@/types/project';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Monitor, Wifi, Zap, Shield, CheckCircle2, XCircle } from 'lucide-react';

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h4 className="typo-section-label mb-3">{title}</h4>
      {children}
    </div>
  );
}

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function CommissioningStageDetail({ project, onProjectUpdate }: Props) {
  const impl = project.implementation;

  const guardItems = [
    { label: 'Порт активирован', done: impl.isp_status === 'active' },
    { label: 'Тест сигнала пройден', done: impl.signal_test_result === 'success' },
  ];
  const allGuardsPassed = guardItems.every(g => g.done);
  const pendingGuards = guardItems.filter(g => !g.done);

  return (
    <div className="space-y-4">
      <SectionCard title="Каналы связи">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="typo-descriptor">Тип канала</span>
            <Select value={impl.channel_type} onValueChange={(v) => onProjectUpdate?.({ implementation: { ...impl, channel_type: v as 'internet' | 'sim' } })}>
              <SelectTrigger className="w-[160px] h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="internet">Интернет</SelectItem>
                <SelectItem value="sim">SIM-карта</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor">
              <Monitor size={14} /> {impl.channel_type === 'sim' ? 'Номер SIM' : 'IP-адрес'}
            </div>
            <Input className="w-[200px] h-8 text-sm font-mono"
              placeholder={impl.channel_type === 'sim' ? '+7 XXX XXX XX XX' : '192.168.0.1'}
              value={impl.channel_type === 'sim' ? (impl.sim_number || '') : (impl.ip_address || '')}
              onChange={(e) => {
                if (impl.channel_type === 'sim') {
                  onProjectUpdate?.({ implementation: { ...impl, sim_number: e.target.value } });
                } else {
                  onProjectUpdate?.({ implementation: { ...impl, ip_address: e.target.value } });
                }
              }}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 typo-descriptor"><Wifi size={14} /> Статус порта</div>
            <Badge variant={impl.isp_status === 'active' ? 'default' : 'secondary'}>
              {impl.isp_status === 'active' ? 'Active' : impl.isp_status === 'pending' ? 'Pending' : 'Inactive'}
            </Badge>
          </div>

          {impl.isp_status !== 'active' && (
            <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => {
              onProjectUpdate?.({ implementation: { ...impl, isp_status: 'pending' } });
              toast.success('Запрос на активацию отправлен провайдеру');
            }}>
              <Zap size={14} /> Запросить активацию
            </Button>
          )}
        </div>

        <div className="pt-2 border-t border-border mt-1">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2 typo-descriptor"><Shield size={14} /> Результат теста сигнала</div>
            <Select value={impl.signal_test_result || 'not_tested'} onValueChange={(v) => {
              onProjectUpdate?.({ implementation: { ...impl, signal_test_result: v as typeof impl.signal_test_result } });
              if (v === 'success') toast.success('Тест сигнала пройден');
              else if (v === 'fail') toast.error('Тест не пройден — требуется диагностика');
            }}>
              <SelectTrigger className="w-[180px] h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="not_tested">Не проверено</SelectItem>
                <SelectItem value="success">Пройден ✓</SelectItem>
                <SelectItem value="fail">Не пройден ✗</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {impl.signal_test_result === 'fail' && (
            <Textarea className="min-h-[50px] resize-none text-sm mt-1.5" placeholder="Опишите проблему..."
              value={impl.signal_test_note || ''} onChange={(e) => onProjectUpdate?.({ implementation: { ...impl, signal_test_note: e.target.value } })} />
          )}
          {impl.signal_test_result === 'success' && (
            <div className="flex items-center gap-1.5 mt-1 text-status-success" style={{ fontSize: '13px' }}>
              <CheckCircle2 size={13} /><span>Приборы видят станцию мониторинга</span>
            </div>
          )}
        </div>

        {impl.isp_status === 'active' && (impl.ip_address || impl.sim_number) && (
          <div className="flex items-center gap-1.5 mt-3 text-status-success" style={{ fontSize: '13px' }}>
            <CheckCircle2 size={13} /><span>Канал связи настроен</span>
          </div>
        )}
      </SectionCard>

      <div className={cn('p-3 rounded-xl border', allGuardsPassed ? 'bg-status-success-bg border-status-success/20' : 'bg-muted/50 border-border')}>
        {allGuardsPassed ? (
          <Badge variant="default">✓ Все условия выполнены — переход в «Сдача 112» доступен</Badge>
        ) : (
          <>
            <p className="typo-descriptor mb-2"><span className="font-medium text-foreground">Для перехода в «Сдача 112» необходимо:</span></p>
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
