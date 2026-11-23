import { Landmark } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import type { LegalEntity } from '@/services/legal-entities';
import type { CPEntityPricing } from '@/types/project';

interface Props {
  entities: LegalEntity[];
  selectedIds: string[];
  pricingFor: (entity: LegalEntity) => CPEntityPricing;
  templateNameFor: (entity: LegalEntity) => string;
  onToggle: (entityId: string, checked: boolean) => void;
  onPricingChange: (entity: LegalEntity, patch: Partial<CPEntityPricing>) => void;
  formatPrice: (value: number) => string;
}

/** Legal entities that receive their own CP version and design. */
export function CpEntitiesSection({
  entities,
  selectedIds,
  pricingFor,
  templateNameFor,
  onToggle,
  onPricingChange,
  formatPrice,
}: Props) {
  return (
    <>
      <Separator />
      <div className="space-y-2">
        <h4 className="typo-section-label">Оформление КП</h4>
        <p className="typo-descriptor text-muted-foreground">
          Формат выбирается автоматически по связи юр. лица с шаблоном в справочнике документов.
          Если связи нет, используется универсальный формат Р-3 ГРУП.
        </p>
      </div>
      <Separator />
      <div className="space-y-3">
        <h4 className="typo-section-label flex items-center gap-2">
          <Landmark size={14} className="text-muted-foreground" /> Юр. лица КП
        </h4>
        <p className="typo-descriptor text-muted-foreground">Все записи справочника доступны для выбора, включая черновики и тестовые записи.</p>
        {entities.map((entity) => {
          const checked = selectedIds.includes(entity.id);
          const pricing = pricingFor(entity);
          return (
            <div key={entity.id} className="rounded-md border border-border p-3 space-y-2">
              <label className="flex items-start gap-2 cursor-pointer">
                <Checkbox checked={checked} onCheckedChange={(value) => onToggle(entity.id, Boolean(value))} />
                <span className="min-w-0 flex-1">
                  <span className="typo-text font-medium">{entity.name}</span>
                  <span className="block typo-descriptor text-muted-foreground">
                    ИНН {entity.inn || '—'} · {entity.status === 'draft' ? 'черновик' : entity.status === 'archived' ? 'архив' : 'опубликовано'}
                    {(entity as LegalEntity & { is_test?: boolean }).is_test ? ' · тест' : ''}
                  </span>
                  <span className="block text-xs text-primary mt-1">
                    Оформление: {templateNameFor(entity)}{entity.document_template_id ? '' : ' (fallback)'}
                  </span>
                </span>
              </label>
              {checked && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pl-6">
                  <Input aria-label={`Себестоимость ${entity.name}`} type="number" placeholder="Себестоимость"
                    value={pricing.cost || ''}
                    onChange={(event) => onPricingChange(entity, { cost: Number(event.target.value) || 0 })} />
                  <Input aria-label={`Скидка ${entity.name}`} type="number" placeholder="Скидка %"
                    value={pricing.discount_percent || ''}
                    onChange={(event) => onPricingChange(entity, { discount_percent: Number(event.target.value) || 0 })} />
                  <Input aria-label={`Наценка ${entity.name}`} type="number" placeholder="Наценка %"
                    value={pricing.markup_percent || ''}
                    onChange={(event) => onPricingChange(entity, { markup_percent: Number(event.target.value) || 0 })} />
                  <Input aria-label={`Ручная цена ${entity.name}`} type="number" placeholder="Цена вручную"
                    value={pricing.manual_price || ''}
                    onChange={(event) => onPricingChange(entity, { manual_price: event.target.value ? Number(event.target.value) : undefined })} />
                  <div className="col-span-2 md:col-span-4 typo-text font-semibold">Итого: {formatPrice(pricing.final_price)}</div>
                </div>
              )}
            </div>
          );
        })}
        {entities.length === 0 && <p className="typo-descriptor text-muted-foreground">Справочник юр. лиц пуст.</p>}
      </div>
    </>
  );
}
