import type { ChangeEvent } from 'react';
import { Download, FileText, Loader2, Upload } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { MaintenanceVisitData, MaintenanceVisitFile } from '@/types/maintenance-visit';
import {
  APU_CHANNEL_OWNER_OPTIONS,
  APU_EQUIPMENT_OPTIONS,
  isApuChannelEnabled,
  isMaintenanceVisitChecked,
  isRspiPersonalAccountUnavailable,
  RSPI_EQUIPMENT_OPTIONS,
  setRspiPersonalAccountUnavailable,
} from '@/services/maintenance-visit-form';

export type MaintenanceVisitUploadCategory = 'ТО АПУ' | 'ТО РСПИ' | 'Журналы и закрытие';
export type MaintenanceVisitUploadField =
  | 'to_apu_photos'
  | 'to_rspi_files'
  | 'journal_photo'
  | 'second_journal'
  | 'closing_files';
type UploadCategory = MaintenanceVisitUploadCategory;
type UploadField = MaintenanceVisitUploadField;
type OnUpdate = (key: keyof MaintenanceVisitData, value: string | boolean | string[]) => void;

interface Props {
  data: MaintenanceVisitData;
  changedFields: string[];
  files: MaintenanceVisitFile[];
  uploadingCategory?: UploadCategory | null;
  onUpdate: OnUpdate;
  onUpload: (category: UploadCategory, field: UploadField, files: File[]) => void;
}

function Section({ title, description, children }: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div>
        <h3 className="typo-h3 font-medium">{title}</h3>
        {description && <p className="typo-descriptor mt-1">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function CheckRow({ label, checked, onCheckedChange }: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={value => onCheckedChange(value === true)} />
      <span>{label}</span>
    </label>
  );
}

function EquipmentSelect({ label = 'Список оборудования', value, options, onChange }: {
  label?: string;
  value: string | undefined;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const selected = value || 'none';
  const visibleOptions = value && !options.includes(value) ? [...options, value] : options;
  return (
    <div className="space-y-1.5">
      <Label className="typo-descriptor">{label}</Label>
      <Select value={selected} onValueChange={next => onChange(next === 'none' ? '' : next)}>
        <SelectTrigger><SelectValue placeholder="Выберите оборудование" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Выберите оборудование</SelectItem>
          {visibleOptions.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function ChannelDetails({ title, ip, owner, legacyValue, ipKey, legacyKey, changedFields, stacked = false, onIpChange, onOwnerChange, onLegacyChange }: {
  title: string;
  ip?: string;
  owner?: string;
  legacyValue?: string;
  ipKey: string;
  legacyKey: string;
  changedFields: string[];
  stacked?: boolean;
  onIpChange: (value: string) => void;
  onOwnerChange: (value: string) => void;
  onLegacyChange: (value: string) => void;
}) {
  const ownerOptions = owner && !APU_CHANNEL_OWNER_OPTIONS.includes(owner as typeof APU_CHANNEL_OWNER_OPTIONS[number])
    ? [...APU_CHANNEL_OWNER_OPTIONS, owner]
    : APU_CHANNEL_OWNER_OPTIONS;
  const showLegacyValue = legacyValue && !['да', 'true', '1'].includes(legacyValue.trim().toLocaleLowerCase('ru-RU'));
  return (
    <div className={`grid gap-3 rounded-lg border border-border bg-muted/30 p-3 ${stacked ? 'sm:grid-cols-1' : 'sm:grid-cols-2'}`}>
      {showLegacyValue && !ip && !owner && (
        <div className="space-y-1.5 sm:col-span-2">
          <Label className="typo-descriptor">Ранее сохранённые сведения</Label>
          <Input
            value={legacyValue}
            className={changedFields.includes(legacyKey) ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20' : ''}
            onChange={event => onLegacyChange(event.target.value)}
          />
        </div>
      )}
      <div className="space-y-1.5">
        <Label className="typo-descriptor">{title}: IP</Label>
        <Input
          value={ip ?? ''}
          placeholder="Введите IP-адрес"
          className={changedFields.includes(ipKey) ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20' : ''}
          onChange={event => onIpChange(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="typo-descriptor">Чей канал</Label>
        <Select value={owner && owner !== 'none' ? owner : undefined} onValueChange={onOwnerChange}>
          <SelectTrigger><SelectValue placeholder="Выберите владельца канала" /></SelectTrigger>
          <SelectContent>
            {ownerOptions.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function UploadedFiles({ category, field, files, importedNames = [] }: {
  category: UploadCategory;
  field: UploadField;
  files: MaintenanceVisitFile[];
  importedNames?: string[];
}) {
  const categoryFiles = files.filter(file => file.category === category || file.category === field);
  const storedNames = new Set(categoryFiles.map(file => file.original_name).filter(Boolean));
  const namesWithoutFileRecord = importedNames.filter(name => !storedNames.has(name));
  if (!categoryFiles.length && !namesWithoutFileRecord.length) return null;

  return (
    <ul className="mt-2 space-y-1" aria-label={`Загруженные файлы: ${category}`}>
      {categoryFiles.map(file => (
        <li key={file.id} className="flex min-w-0 items-center gap-2 text-sm">
          <FileText size={14} className="shrink-0 text-muted-foreground" />
          {file.path ? (
            <a className="truncate text-primary hover:underline" href={file.path} target="_blank" rel="noreferrer">
              {file.original_name || 'Открыть файл'}
            </a>
          ) : <span className="truncate">{file.original_name || 'Файл'}</span>}
          {file.path && <a href={file.path} target="_blank" rel="noreferrer" aria-label={`Скачать ${file.original_name || 'файл'}`}><Download size={14} /></a>}
        </li>
      ))}
      {namesWithoutFileRecord.map((name, index) => (
        <li key={`${name}-${index}`} className="flex items-center gap-2 text-sm text-muted-foreground">
          <FileText size={14} className="shrink-0" /> <span className="truncate">{name}</span>
        </li>
      ))}
    </ul>
  );
}

export function MaintenanceVisitFileUpload({ label, category, field, files, importedNames, uploading, onUpload }: {
  label: string;
  category: UploadCategory;
  field: UploadField;
  files: MaintenanceVisitFile[];
  importedNames?: string[];
  uploading: boolean;
  onUpload: (category: UploadCategory, field: UploadField, files: File[]) => void;
}) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onUpload(category, field, Array.from(event.currentTarget.files ?? []));
    event.currentTarget.value = '';
  };

  return (
    <div className="space-y-2">
      <Label className="typo-descriptor">{label}</Label>
      <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-primary/30 bg-muted/20 px-4 py-4 text-center hover:bg-muted/40">
        {uploading ? <Loader2 size={20} className="animate-spin text-primary" /> : <Upload size={20} className="text-primary" />}
        <span className="text-sm font-medium">{uploading ? 'Загрузка…' : 'Загрузить файлы'}</span>
        <span className="typo-descriptor">Фото, видео или документ</span>
        <input
          className="sr-only"
          type="file"
          multiple
          accept="image/*,video/*,application/pdf,.xls,.xlsx,.doc,.docx"
          disabled={uploading}
          onChange={handleChange}
        />
      </label>
      <UploadedFiles category={category} field={field} files={files} importedNames={importedNames} />
    </div>
  );
}

export function MaintenanceVisitSystemsForm({
  data,
  changedFields,
  files,
  uploadingCategory = null,
  onUpdate,
  onUpload,
}: Props) {
  const mainChannelEnabled = isApuChannelEnabled(data.to_apu_main_channel_enabled, data.to_apu_main_channel);
  const backupChannelEnabled = isApuChannelEnabled(data.to_apu_backup_channel_enabled, data.to_apu_backup_channel);
  const signalPassed = isMaintenanceVisitChecked(data.to_apu_signal);
  const accountUnavailable = isRspiPersonalAccountUnavailable(data);
  const apuEquipment = data.to_apu_equipment || '';
  const rspiEquipment = data.to_rspi_equipment || '';

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="ТО АПУ" description="Работы по аппаратуре передачи уведомлений">
          <EquipmentSelect
            value={apuEquipment}
            options={APU_EQUIPMENT_OPTIONS}
            onChange={value => onUpdate('to_apu_equipment', value)}
          />

          <div className="space-y-2">
            <CheckRow
              label="Основной канал"
              checked={mainChannelEnabled}
              onCheckedChange={checked => onUpdate('to_apu_main_channel_enabled', checked)}
            />
            {mainChannelEnabled && (
              <ChannelDetails
                title="Основной канал"
                ip={data.to_apu_main_channel_ip}
                owner={data.to_apu_main_channel_owner}
                legacyValue={data.to_apu_main_channel}
                ipKey="to_apu_main_channel_ip"
                legacyKey="to_apu_main_channel"
                changedFields={changedFields}
                stacked
                onIpChange={value => onUpdate('to_apu_main_channel_ip', value)}
                onOwnerChange={value => onUpdate('to_apu_main_channel_owner', value)}
                onLegacyChange={value => onUpdate('to_apu_main_channel', value)}
              />
            )}
            <CheckRow
              label="Резервный канал"
              checked={backupChannelEnabled}
              onCheckedChange={checked => onUpdate('to_apu_backup_channel_enabled', checked)}
            />
            {backupChannelEnabled && (
              <ChannelDetails
                title="Резервный канал"
                ip={data.to_apu_backup_channel_ip}
                owner={data.to_apu_backup_channel_owner}
                legacyValue={data.to_apu_backup_channel}
                ipKey="to_apu_backup_channel_ip"
                legacyKey="to_apu_backup_channel"
                changedFields={changedFields}
                stacked
                onIpChange={value => onUpdate('to_apu_backup_channel_ip', value)}
                onOwnerChange={value => onUpdate('to_apu_backup_channel_owner', value)}
                onLegacyChange={value => onUpdate('to_apu_backup_channel', value)}
              />
            )}
            <CheckRow
              label="Протирка"
              checked={isMaintenanceVisitChecked(data.to_apu_wipe)}
              onCheckedChange={checked => onUpdate('to_apu_wipe', checked)}
            />
            <CheckRow
              label="Проверка конфигов"
              checked={isMaintenanceVisitChecked(data.to_apu_configs)}
              onCheckedChange={checked => onUpdate('to_apu_configs', checked)}
            />
            <CheckRow
              label="Прохождение сигнала"
              checked={signalPassed}
              onCheckedChange={checked => onUpdate('to_apu_signal', checked)}
            />
          </div>

          {!signalPassed && (
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Комментарий к прохождению сигнала</Label>
              <Textarea
                rows={3}
                value={data.to_apu_comment ?? ''}
                placeholder="Укажите причину"
                className={changedFields.includes('to_apu_comment') ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20' : ''}
                onChange={event => onUpdate('to_apu_comment', event.target.value)}
              />
            </div>
          )}

          <MaintenanceVisitFileUpload
            label="Фото работ"
            category="ТО АПУ"
            field="to_apu_photos"
            files={files}
            importedNames={data.to_apu_photos}
            uploading={uploadingCategory === 'ТО АПУ'}
            onUpload={onUpload}
          />
        </Section>

        <Section title="ТО РСПИ" description="Работы по радиосистеме передачи извещений">
          <EquipmentSelect
            value={rspiEquipment}
            options={RSPI_EQUIPMENT_OPTIONS}
            onChange={value => onUpdate('to_rspi_equipment', value)}
          />

          <p className="typo-descriptor -mb-1">Работы по радиосистеме передачи извещений</p>
          <div className="space-y-2">
            <CheckRow label="Пожарка" checked={isMaintenanceVisitChecked(data.to_rspi_fire)} onCheckedChange={checked => onUpdate('to_rspi_fire', checked)} />
            <CheckRow label="Тандем" checked={isMaintenanceVisitChecked(data.to_rspi_tandem)} onCheckedChange={checked => onUpdate('to_rspi_tandem', checked)} />
            <CheckRow label="КТСО" checked={isMaintenanceVisitChecked(data.to_rspi_ktso)} onCheckedChange={checked => onUpdate('to_rspi_ktso', checked)} />
          </div>

          <div className="space-y-1.5">
            <Label className="typo-descriptor">Номер станции</Label>
            <Input value={data.to_rspi_station_number ?? ''} placeholder="Введите номер станции" onChange={event => onUpdate('to_rspi_station_number', event.target.value)} />
          </div>

          <div className="space-y-2">
            <CheckRow label="Постановка в регламент" checked={isMaintenanceVisitChecked(data.to_rspi_regulation)} onCheckedChange={checked => onUpdate('to_rspi_regulation', checked)} />
            <CheckRow label="Протирка" checked={isMaintenanceVisitChecked(data.to_rspi_wipe)} onCheckedChange={checked => onUpdate('to_rspi_wipe', checked)} />
            <CheckRow label="Сработка" checked={isMaintenanceVisitChecked(data.to_rspi_activation)} onCheckedChange={checked => onUpdate('to_rspi_activation', checked)} />
            {isMaintenanceVisitChecked(data.to_rspi_activation) && (
              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <MaintenanceVisitFileUpload
                  label="Файл сработки"
                  category="ТО РСПИ"
                  field="to_rspi_files"
                  files={files}
                  importedNames={data.to_rspi_files}
                  uploading={uploadingCategory === 'ТО РСПИ'}
                  onUpload={onUpload}
                />
              </div>
            )}
            <CheckRow label="АКБ — сработка" checked={isMaintenanceVisitChecked(data.to_rspi_battery)} onCheckedChange={checked => onUpdate('to_rspi_battery', checked)} />
          </div>

          <div className="space-y-2">
            <Label className="typo-descriptor">Проверка логов в личном кабинете</Label>
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
              <Input
                aria-label="Проверка логов"
                value={data.to_rspi_logs ?? ''}
                placeholder="Проверка логов"
                disabled={accountUnavailable}
                onChange={event => onUpdate('to_rspi_logs', event.target.value)}
              />
              <Input
                aria-label="Секунды логов"
                value={data.to_rspi_log_seconds ?? ''}
                placeholder="сек."
                disabled={accountUnavailable}
                onChange={event => onUpdate('to_rspi_log_seconds', event.target.value)}
              />
            </div>
            <CheckRow
              label="Не работает ЛК"
              checked={accountUnavailable}
              onCheckedChange={checked => {
                const next = setRspiPersonalAccountUnavailable(data, checked);
                onUpdate('to_rspi_lk_not_working', next.to_rspi_lk_not_working);
                onUpdate('to_rspi_logs', next.to_rspi_logs ?? '');
                onUpdate('to_rspi_log_seconds', next.to_rspi_log_seconds ?? '');
              }}
            />
          </div>
        </Section>
      </div>
    </div>
  );
}
