import { ClipboardCheck, ExternalLink, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { MAINTENANCE_VISIT_STATUS_LABELS, type MaintenanceVisit } from '@/types/maintenance-visit';

const sections = [
  ['ТО АПУ', {
    to_apu_equipment: 'Оборудование', to_apu_main_channel_enabled: 'Основной канал',
    to_apu_main_channel: 'Данные основного канала', to_apu_main_channel_ip: 'IP основного канала',
    to_apu_main_channel_owner: 'Владелец основного канала', to_apu_backup_channel_enabled: 'Резервный канал',
    to_apu_backup_channel: 'Данные резервного канала', to_apu_backup_channel_ip: 'IP резервного канала',
    to_apu_backup_channel_owner: 'Владелец резервного канала', to_apu_wipe: 'Протирка',
    to_apu_configs: 'Конфигурации', to_apu_signal: 'Прохождение сигнала', to_apu_comment: 'Комментарий к сигналу',
  }],
  ['ТО РСПИ', {
    to_rspi_equipment: 'Оборудование', to_rspi_station_number: 'Номер станции', to_rspi_fire: 'Пожарка',
    to_rspi_tandem: 'Тандем', to_rspi_ktso: 'КТСО', to_rspi_regulation: 'Постановка в регламент',
    to_rspi_wipe: 'Протирка', to_rspi_activation: 'Сработка', to_rspi_video: 'Видео',
    to_rspi_battery: 'АКБ', to_rspi_logs: 'Журнал событий', to_rspi_log_seconds: 'Задержка, с',
    to_rspi_lk_not_working: 'Личный кабинет недоступен',
  }],
  ['Журналы и закрытие', {
    journal_copies: 'Экземпляры журнала', customer_representative: 'Представитель заказчика',
    closing_documents_accepted_by: 'Кто принял документы', note_for_technical_department: 'Для технического отдела',
    comment: 'Комментарий монтажника',
  }],
] as const;

const display = (value: unknown) => typeof value === 'boolean' ? (value ? 'Да' : 'Нет') : String(value ?? '');
const fileLabels: Record<string, string> = {
  journal_photo: 'Фото журнала', second_journal: 'Второй журнал', to_apu_photos: 'Фото работ',
  to_rspi_files: 'Сработка РСПИ', closing_files: 'Закрывающие документы', protocol: 'Протокол измерений',
  measurement_protocol: 'Протокол измерений', visit_confirm: 'Подтверждение выезда', to_confirm: 'Подтверждение ТО',
};

function VisitForm({ visit, address }: { visit: MaintenanceVisit; address?: string }) {
  const place = address || visit.object_address || `Объект №${visit.object_id}`;
  const date = visit.visit_date?.split('-').reverse().join('.');
  const files = visit.files ?? [];
  const details = sections.map(([title, labels]) => ({
    title,
    rows: Object.entries(labels).filter(([field]) => display(visit.data[field]).trim()),
  })).filter(group => group.rows.length);
  const comments = [...new Set([visit.data.comment, visit.data.to_apu_comment, visit.data.note_for_technical_department]
    .filter((v): v is string => typeof v === 'string' && !!v.trim()))];
  return (
    <div className="space-y-1.5 rounded-lg border bg-background p-3 text-xs">
      {!address && <p className="font-medium break-words">{place}</p>}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="font-medium">{date} · {visit.engineer_name || 'Исполнитель не указан'}</span>
        <span className="text-muted-foreground">{MAINTENANCE_VISIT_STATUS_LABELS[visit.status]}</span>
      </div>
      {visit.legacy_merged && <p className="text-amber-700">Сводная анкета. Файлы могут относиться к разным выездам и требуют сверки.</p>}
      {comments.map(comment => <p key={comment} className="whitespace-pre-wrap break-words text-muted-foreground">{comment}</p>)}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="link" className="h-auto gap-1.5 p-0 text-xs" aria-label={`Открыть анкету монтажника №${visit.id}`}>
              <ClipboardCheck size={14} />Открыть анкету монтажника
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] w-[94vw] max-w-xl overflow-y-auto" aria-describedby={undefined}>
            <DialogTitle>Анкета ТО · {date} · №{visit.id}</DialogTitle>
            <div className="text-sm break-words">{place}<p className="text-muted-foreground">{visit.engineer_name || 'Исполнитель не указан'} · {MAINTENANCE_VISIT_STATUS_LABELS[visit.status]}</p></div>
            {details.map(({ title, rows }) => (
              <section key={title} className="space-y-1.5">
                <h4 className="text-sm font-semibold">{title}</h4>
                <dl className="divide-y rounded-lg border px-3 text-sm">
                  {rows.map(([key, label]) => (
                    <div key={key} className="grid gap-1 py-2 sm:grid-cols-2"><dt className="text-muted-foreground">{label}</dt>
                      <dd className="whitespace-pre-wrap break-words">{display(visit.data[key])}</dd></div>
                  ))}
                </dl>
              </section>
            ))}
            {!details.length && <p className="text-sm text-muted-foreground">Результаты проверок пока не заполнены.</p>}
            {!!files.length && <section className="min-w-0 space-y-2">
              <h4 className="font-semibold text-sm">Вложения · {files.length}</h4>
              {files.map(file => (
                <a key={file.id} href={file.path} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-primary">
                  <ExternalLink size={14} className="shrink-0" />
                  <span className="break-all">{fileLabels[file.category ?? ''] || 'Файл'} · {file.original_name}</span>
                </a>
              ))}
            </section>}
          </DialogContent>
        </Dialog>
        <span className="flex items-center gap-1 text-muted-foreground"><Paperclip size={12} />{files.length} · №{visit.id}</span>
      </div>
    </div>
  );
}

export function CycleVisits({ visits, address }: { visits: MaintenanceVisit[]; address?: string }) {
  if (!visits.length) return null;
  return (
    <section className="space-y-2 text-left">
      <h4 className="text-xs font-medium text-muted-foreground">Выезды за месяц · {visits.length}</h4>
      {visits.map(visit => <VisitForm key={visit.id} visit={visit} address={address} />)}
    </section>
  );
}
