import { lazy, useEffect, useState } from 'react';
import { DeferredPanel } from '@/components/ui/deferred-panel';
import { objectsApi, OPEN_OBJECT_EVENT } from '@/services/object-passports';
import type { ObjectPassport } from '@/types/object-passport';

const ObjectPassportSheet = lazy(() => import('./ObjectPassportSheet').then(m => ({ default: m.ObjectPassportSheet })));

/**
 * Слушает событие `open-object-passport` и открывает паспорт объекта
 * из любого места приложения (канбан, лиды, ежемесячные услуги).
 */
export function ObjectPassportPortal() {
  const [object, setObject] = useState<ObjectPassport | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = async (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; address?: string }>).detail || {};
      let found: ObjectPassport | undefined;
      if (detail.id) {
        found = objectsApi.get(detail.id) ?? (await objectsApi.fetchById(detail.id));
      } else if (detail.address) {
        found = await objectsApi.ensureForAddress(detail.address);
      }
      if (found) { setObject(found); setOpen(true); }
    };
    window.addEventListener(OPEN_OBJECT_EVENT, handler as EventListener);
    return () => window.removeEventListener(OPEN_OBJECT_EVENT, handler as EventListener);
  }, []);

  if (!object) return null;
  return (
    <DeferredPanel message="Открываем объект…">
      <ObjectPassportSheet object={object} open={open} onOpenChange={setOpen} />
    </DeferredPanel>
  );
}
