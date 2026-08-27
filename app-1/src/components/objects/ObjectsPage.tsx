import { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Building2, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  objectsApi, subscribeObjects, refreshObjects,
} from '@/services/object-passports';
import {
  OBJECT_STATUS_LABELS, SYSTEM_112_LABELS, daysUntil, TU_WARNING_DAYS,
} from '@/types/object-passport';
import type { ObjectPassport, ObjectPassportStatus } from '@/types/object-passport';
import { ObjectPassportSheet } from './ObjectPassportSheet';
import { NewObjectModal } from './NewObjectModal';

const statusTone: Record<ObjectPassportStatus, string> = {
  lead_inspection: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] border-[hsl(var(--status-info)/.2)]',
  under_construction: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning)/.2)]',
  active_service: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] border-[hsl(var(--status-success)/.2)]',
  archived: 'bg-muted text-muted-foreground border-border',
};

export function ObjectsPage() {
  const [objects, setObjects] = useState<ObjectPassport[]>(objectsApi.list());
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | ObjectPassportStatus>('all');
  const [selected, setSelected] = useState<ObjectPassport | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    void refreshObjects();
    return subscribeObjects(() => setObjects([...objectsApi.list()]));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return objects.filter(o => {
      if (status !== 'all' && o.status !== status) return false;
      if (!q) return true;
      return [o.address, o.client_name, o.client_inn, o.tu_number]
        .some(v => v?.toLowerCase().includes(q));
    });
  }, [objects, query, status]);

  const openObject = (o: ObjectPassport) => { setSelected(o); setSheetOpen(true); };

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-border shrink-0">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Поиск по адресу, заказчику, ИНН, № ТУ"
            className="pl-9"
          />
        </div>
        <Select value={status} onValueChange={v => setStatus(v as typeof status)}>
          <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все статусы</SelectItem>
            {Object.entries(OBJECT_STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus size={15} className="mr-1.5" /> Новый объект
        </Button>
      </div>

      {objectsApi.isLocalMode() && (
        <div className="px-5 py-2 typo-descriptor text-[hsl(var(--status-warning))] bg-[hsl(var(--status-warning-bg))] shrink-0">
          Раздел работает локально: API паспортов объектов ещё не задеплоен на сервер.
        </div>
      )}


      {/* Table */}
      <div className="flex-1 overflow-auto scrollbar-thin">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
            <Building2 size={28} className="text-muted-foreground" />
            <p className="typo-text text-muted-foreground">
              Паспортов объектов пока нет
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="sticky top-0 bg-background border-b border-border">
              <tr className="text-left typo-descriptor text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Адрес</th>
                <th className="px-3 py-2.5 font-medium">Заказчик</th>
                <th className="px-3 py-2.5 font-medium">Статус</th>
                <th className="px-3 py-2.5 font-medium">Система-112</th>
                <th className="px-3 py-2.5 font-medium">ТУ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(o => {
                const left = daysUntil(o.tu_expiry_date);
                return (
                  <tr
                    key={o.id}
                    onClick={() => openObject(o)}
                    className="border-b border-border/60 cursor-pointer hover:bg-accent/50 transition-colors"
                  >
                    <td className="px-5 py-3 typo-text">
                      <div className="flex items-center gap-2 min-w-0">
                        <Building2 size={14} className="text-muted-foreground shrink-0" />
                        <span className="truncate">{o.address || '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 typo-text text-muted-foreground truncate">
                      {o.client_name || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant="outline" className={statusTone[o.status]}>
                        {OBJECT_STATUS_LABELS[o.status]}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 typo-text text-muted-foreground">
                      {SYSTEM_112_LABELS[o.system_112_status]}
                    </td>
                    <td className="px-3 py-3 typo-text">
                      {o.tu_expiry_date ? (
                        <span
                          className={cn(
                            left !== undefined && left < 0
                              ? 'text-[hsl(var(--status-error))]'
                              : left !== undefined && left <= TU_WARNING_DAYS
                                ? 'text-[hsl(var(--status-warning))]'
                                : 'text-muted-foreground',
                          )}
                        >
                          до {new Date(o.tu_expiry_date).toLocaleDateString('ru-RU')}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ObjectPassportSheet object={selected} open={sheetOpen} onOpenChange={setSheetOpen} />
      <NewObjectModal open={createOpen} onOpenChange={setCreateOpen} onCreated={openObject} />
    </div>
  );
}
