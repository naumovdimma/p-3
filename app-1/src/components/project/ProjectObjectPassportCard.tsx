import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Building2, ExternalLink, MapPin, Users, Wifi, ShieldCheck, CalendarClock } from 'lucide-react';
import type { Project } from '@/types/project';
import type { ObjectPassport } from '@/types/object-passport';
import { OBJECT_STATUS_LABELS, SYSTEM_112_LABELS, daysUntil, TU_WARNING_DAYS } from '@/types/object-passport';
import { objectsApi, subscribeObjects, openObjectPassport } from '@/services/object-passports';
import { ObjectSearchSelect } from '@/components/objects/ObjectSearchSelect';
import { apiErrorMessage } from '@/lib/api-error';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
  readOnly?: boolean;
}

/** Обобщённая привязка сущности (проект / договор ТО) к паспортам объектов. */
export interface ObjectLinkage {
  objectIds?: (string | number | null | undefined)[];
  addresses?: (string | undefined)[];
  clientInn?: string;
}

function norm(v?: string) {
  return (v || '').trim().toLowerCase();
}

function matchLinkage(link: ObjectLinkage, all: ObjectPassport[]): ObjectPassport[] {
  const ids = new Set<string>();
  (link.objectIds || []).forEach(id => { if (id) ids.add(String(id)); });

  const byId = all.filter(o => ids.has(String(o.id)));
  if (byId.length > 0) return byId;

  const addresses = new Set<string>((link.addresses || []).map(norm).filter(Boolean));
  const inn = norm(link.clientInn);
  return all.filter(o =>
    (addresses.size > 0 && addresses.has(norm(o.address))) ||
    (!!inn && norm(o.client_inn) === inn)
  );
}


function PassportRow({ object }: { object: ObjectPassport }) {
  const net = object.network_details;
  const tuDays = object.tu_expiry_date ? daysUntil(object.tu_expiry_date) : null;
  const tuWarning = tuDays !== null && tuDays <= TU_WARNING_DAYS;

  return (
    <button
      onClick={() => openObjectPassport({ id: object.id })}
      className="w-full text-left rounded-lg border border-border bg-background p-3 hover:bg-muted/50 transition-colors group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 typo-text font-medium truncate">
            <MapPin size={13} className="text-muted-foreground shrink-0" />
            <span className="truncate">{object.address}</span>
          </div>
          <div className="typo-descriptor mt-0.5 truncate">
            {object.client_name || '—'}{object.client_inn ? ` · ИНН ${object.client_inn}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="outline" className="text-xs">{OBJECT_STATUS_LABELS[object.status]}</Badge>
          <ExternalLink size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-y-1.5 gap-x-3">
        <div className="flex items-center gap-1.5 typo-descriptor">
          <ShieldCheck size={13} className="shrink-0" />
          <span className="truncate">112: {SYSTEM_112_LABELS[object.system_112_status]}</span>
        </div>
        <div className="flex items-center gap-1.5 typo-descriptor">
          <CalendarClock size={13} className="shrink-0" />
          <span className={cn('truncate', tuWarning && 'text-status-warning font-medium')}>
            ТУ: {object.tu_number || '—'}
            {object.tu_expiry_date ? ` до ${new Date(object.tu_expiry_date).toLocaleDateString('ru-RU')}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1.5 typo-descriptor">
          <Users size={13} className="shrink-0" />
          <span className="truncate">Контакты: {object.contacts_on_site?.length || 0}</span>
        </div>
        <div className="flex items-center gap-1.5 typo-descriptor">
          <Wifi size={13} className="shrink-0" />
          <span className="truncate">
            {net?.ip_addresses?.length ? `IP: ${net.ip_addresses[0]}` : net?.router_model ? net.router_model : 'Сеть: не заполнена'}
          </span>
        </div>
      </div>
    </button>
  );
}

/** Карточка привязанных паспортов объекта — работает и для проектов, и для договоров ТО. */
export function ObjectPassportLinkCard({
  link, emptyHint, children,
}: { link: ObjectLinkage; emptyHint?: string; children?: React.ReactNode }) {
  const [objects, setObjects] = useState<ObjectPassport[]>(() => objectsApi.list());

  useEffect(() => {
    void objectsApi.refresh().then(setObjects).catch(() => {});
    return subscribeObjects(() => setObjects([...objectsApi.list()]));
  }, []);

  const linked = useMemo(() => matchLinkage(link, objects), [link, objects]);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 mb-3">
        <Building2 size={14} className="text-muted-foreground" />
        <h4 className="typo-section-label">Паспорт объекта</h4>
        {linked.length > 1 && (
          <Badge variant="secondary" className="text-xs">{linked.length}</Badge>
        )}
      </div>

      {linked.length === 0 ? (
        <div className="space-y-2">
          <p className="typo-descriptor">{emptyHint || 'Объект не привязан. Укажите объект в адресах проекта.'}</p>
          {children}
        </div>
      ) : (
        <div className="space-y-2">
          {linked.map(o => <PassportRow key={o.id} object={o} />)}
        </div>
      )}
    </div>
  );
}

export function ProjectObjectPassportCard({ project, onProjectUpdate, readOnly }: Props) {
  const [saving, setSaving] = useState(false);

  const link = useMemo<ObjectLinkage>(() => ({
    objectIds: [project.object_id, ...(project.sites || []).map(s => s.object_id)],
    addresses: [project.address, ...(project.sites || []).map(s => s.address)],
    clientInn: project.client_inn,
  }), [project]);

  /** Сохраняет привязку: главный объект проекта и площадку с тем же адресом. */
  const attachObject = (objectId: string, knownAddress?: string) => {
    const objectAddress = knownAddress || objectsApi.get(objectId)?.address || '';
    const sites = (project.sites ?? []).map(site => (
      !site.object_id && objectAddress && norm(site.address) === norm(objectAddress)
        ? { ...site, object_id: objectId }
        : site
    ));
    onProjectUpdate?.({ object_id: objectId, sites });
  };

  const createObject = async () => {
    const address = (project.address || '').trim();
    if (!address) {
      toast.error('У проекта нет адреса — добавьте его в данных клиента');
      return;
    }
    setSaving(true);
    try {
      const created = await objectsApi.create({
        address,
        client_name: project.client_name || undefined,
        client_inn: project.client_inn || undefined,
        client_id: project.lead_id || undefined,
      });
      attachObject(created.id, created.address);
      toast.success('Объект создан и привязан к проекту');
    } catch (error) {
      toast.error('Не удалось создать объект', {
        description: apiErrorMessage(error, 'Проверьте адрес и повторите попытку.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const canLink = Boolean(onProjectUpdate) && !readOnly;

  return (
    <ObjectPassportLinkCard
      link={link}
      emptyHint={project.address
        ? 'Объект не привязан. Выберите объект из реестра или создайте его по адресу проекта.'
        : 'Объект не привязан. Укажите адрес проекта, чтобы создать паспорт объекта.'}
    >
      {canLink && (
        <div className="space-y-2">
          <ObjectSearchSelect
            value={[]}
            onChange={ids => { if (ids[0]) attachObject(ids[0]); }}
            multiple={false}
            placeholder="Найти объект по адресу, заказчику, ИНН или ТУ"
          />
          {project.address && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => void createObject()}
            >
              <Building2 size={14} className="mr-1.5" />
              {saving ? 'Создание…' : 'Создать объект по адресу проекта'}
            </Button>
          )}
        </div>
      )}
    </ObjectPassportLinkCard>
  );
}

