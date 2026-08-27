import { Project } from '@/types/project';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { FileAttachmentRow } from './FileAttachmentRow';
import { Banknote, RefreshCw, AlertTriangle, CheckCircle2, Send } from 'lucide-react';

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function S112VisitCard({ project, onProjectUpdate }: Props) {
  const impl = project.implementation;
  const patchImpl = (patch: Partial<typeof impl>) => {
    onProjectUpdate?.({ implementation: { ...impl, ...patch } });
  };

  const fmtRub = (v?: number) => (v ? v.toLocaleString('ru-RU') + ' ₽' : '—');

  const resubmit = (kind: 'rso' | 'rspi') => {
    if (kind === 'rso') {
      patchImpl({
        rso_status: 'submitted',
        rso_resubmit_count: (impl.rso_resubmit_count || 0) + 1,
      });
      toast.success('Заявка РСО переподана', {
        description: `Цикл переподачи: ${(impl.rso_resubmit_count || 0) + 1}`,
      });
    } else {
      patchImpl({
        rspi_status: 'submitted',
        rspi_resubmit_count: (impl.rspi_resubmit_count || 0) + 1,
      });
      toast.success('Заявка РСПИ переподана', {
        description: `Цикл переподачи: ${(impl.rspi_resubmit_count || 0) + 1}`,
      });
    }
  };

  const showRsoResubmit = impl.rso_status === 'rejected' || (impl.rso_resubmit_count || 0) > 0;
  const showRspiResubmit = impl.rspi_status === 'rejected' || (impl.rspi_resubmit_count || 0) > 0;

  return (
    <div className="space-y-4">
      {/* Оплата выезда сотрудника Системы-112 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Banknote size={14} className="text-muted-foreground" />
          <h4 className="typo-section-label">Выезд сотрудника Системы-112</h4>
          {impl.s112_visit_paid && (
            <Badge variant="outline" className="ml-auto border-status-success/30 text-status-success bg-status-success/10">
              Оплачено
            </Badge>
          )}
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="typo-descriptor block mb-1">Дата выезда</label>
              <Input
                type="date"
                className="h-8 text-sm"
                value={impl.s112_visit_date || ''}
                onChange={(e) => patchImpl({ s112_visit_date: e.target.value })}
              />
            </div>
            <div>
              <label className="typo-descriptor block mb-1">Сумма, ₽</label>
              <Input
                type="number"
                className="h-8 text-sm"
                value={impl.s112_visit_amount || ''}
                placeholder="0"
                onChange={(e) => patchImpl({ s112_visit_amount: Number(e.target.value) || 0 })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between py-1">
            <span className="typo-descriptor">Оплата подтверждена</span>
            <Switch
              checked={!!impl.s112_visit_paid}
              onCheckedChange={(v) => {
                patchImpl({ s112_visit_paid: v });
                if (v) toast.success('Оплата выезда Системы-112 подтверждена');
              }}
            />
          </div>

          <FileAttachmentRow
            name="Акт о выезде сотрудника Системы-112"
            uploaded={!!impl.s112_visit_act_uploaded}
            onUpload={() => { patchImpl({ s112_visit_act_uploaded: true }); toast.success('Акт загружен'); }}
            onDelete={() => patchImpl({ s112_visit_act_uploaded: false })}
            projectId={project.id}
            category="s112_visit_act"
            ext="pdf"
          />

          {impl.s112_visit_amount ? (
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="typo-descriptor">Итого к оплате</span>
              <span className="typo-text font-medium">{fmtRub(impl.s112_visit_amount)}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Цикл переподачи заявки при замечаниях */}
      {(showRsoResubmit || showRspiResubmit) && (
        <div className="rounded-xl border border-status-warning/30 bg-status-warning-bg p-4">
          <div className="flex items-center gap-2 mb-3">
            <RefreshCw size={14} className="text-status-warning" />
            <h4 className="typo-section-label">Цикл переподачи заявки</h4>
          </div>

          <div className="space-y-4">
            {showRsoResubmit && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="typo-text font-medium">РСО</span>
                  <Badge variant="outline" className={cn(
                    impl.rso_status === 'rejected'
                      ? 'border-status-error/30 text-status-error bg-status-error/10'
                      : 'border-status-warning/30 text-status-warning bg-status-warning/10',
                  )}>
                    {impl.rso_status === 'rejected' ? 'Отклонена' : 'На рассмотрении'}
                  </Badge>
                  <span className="typo-descriptor ml-auto">Переподач: {impl.rso_resubmit_count || 0}</span>
                </div>
                {impl.rso_status === 'rejected' && (
                  <>
                    <Textarea
                      className="min-h-[50px] resize-none text-sm"
                      placeholder="Замечания от Системы-112..."
                      value={impl.rso_remark || ''}
                      onChange={(e) => patchImpl({ rso_remark: e.target.value })}
                    />
                    <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => resubmit('rso')}>
                      <Send size={14} /> Переподать заявку РСО
                    </Button>
                  </>
                )}
                {impl.rso_status !== 'rejected' && (impl.rso_resubmit_count || 0) > 0 && (
                  <div className="flex items-center gap-1.5 text-status-success" style={{ fontSize: '13px' }}>
                    <CheckCircle2 size={13} /><span>Заявка принята после переподачи</span>
                  </div>
                )}
              </div>
            )}

            {showRspiResubmit && (
              <div className="space-y-2 pt-3 border-t border-status-warning/20">
                <div className="flex items-center gap-2">
                  <span className="typo-text font-medium">РСПИ (ЦАСПИ)</span>
                  <Badge variant="outline" className={cn(
                    impl.rspi_status === 'rejected'
                      ? 'border-status-error/30 text-status-error bg-status-error/10'
                      : 'border-status-warning/30 text-status-warning bg-status-warning/10',
                  )}>
                    {impl.rspi_status === 'rejected' ? 'Отклонена' : 'На рассмотрении'}
                  </Badge>
                  <span className="typo-descriptor ml-auto">Переподач: {impl.rspi_resubmit_count || 0}</span>
                </div>
                {impl.rspi_status === 'rejected' && (
                  <>
                    <Textarea
                      className="min-h-[50px] resize-none text-sm"
                      placeholder="Замечания от Системы-112..."
                      value={impl.rspi_remark || ''}
                      onChange={(e) => patchImpl({ rspi_remark: e.target.value })}
                    />
                    <Button variant="outline" size="sm" className="gap-1.5 w-full" onClick={() => resubmit('rspi')}>
                      <Send size={14} /> Переподать заявку РСПИ
                    </Button>
                  </>
                )}
                {impl.rspi_status !== 'rejected' && (impl.rspi_resubmit_count || 0) > 0 && (
                  <div className="flex items-center gap-1.5 text-status-success" style={{ fontSize: '13px' }}>
                    <CheckCircle2 size={13} /><span>Заявка принята после переподачи</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
