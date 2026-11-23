import { DollarSign, FileCheck, Handshake, Landmark, Percent, ShoppingCart } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { CpTotals } from '@/lib/cp-constructor';
import type {
  AuctionFZ, DirectCommercialFormat, PaymentType, SalesStage,
} from '@/types/project';

const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  none: 'Не выбран',
  auction: 'Аукцион',
  quotation_portal: 'Котировка на Портале поставщиков',
  direct_portal: 'Прямой контракт на Портале поставщиков',
  direct_commercial: 'Прямой контракт коммерческий',
};

const PAYMENT_TYPE_ICONS: Record<PaymentType, React.ReactNode> = {
  none: <ShoppingCart size={14} />,
  auction: <Landmark size={14} />,
  quotation_portal: <FileCheck size={14} />,
  direct_portal: <Handshake size={14} />,
  direct_commercial: <Handshake size={14} />,
};

interface Props {
  sales: SalesStage;
  updateSales: (partial: Partial<SalesStage>) => void;
  totals: CpTotals;
  finalOneTime: number;
  finalMonthly: number;
  formatPrice: (value: number) => string;
}

/** Discount/markup, manual total and the payment terms of the proposal. */
export function CpPricingSection({
  sales,
  updateSales,
  totals,
  finalOneTime,
  finalMonthly,
  formatPrice,
}: Props) {
  const { oneTimeCount, monthlyCount } = totals;

  return (
    <>
      <Separator />
      <div className="space-y-3">
        <h4 className="typo-section-label flex items-center gap-2">
          <DollarSign size={14} className="text-muted-foreground" /> Корректировка стоимости
        </h4>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="typo-descriptor flex items-center gap-1.5"><Percent size={12} /> Скидка (%)</Label>
            <Input type="number" className="h-9 text-sm" placeholder="0" min={0} max={100}
              value={sales.cp_discount_percent ?? ''}
              onChange={(event) => updateSales({ cp_discount_percent: event.target.value ? Number(event.target.value) : undefined })} />
          </div>
          <div className="space-y-1.5">
            <Label className="typo-descriptor flex items-center gap-1.5"><Percent size={12} /> Наценка (%)</Label>
            <Input type="number" className="h-9 text-sm" placeholder="0" min={0}
              value={sales.cp_price_increase_percent ?? ''}
              onChange={(event) => updateSales({ cp_price_increase_percent: event.target.value ? Number(event.target.value) : undefined })} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="typo-descriptor flex items-center gap-1.5"><DollarSign size={12} /> Итоговая цена вручную — разовые (₽)</Label>
          <Input type="number" className="h-9 text-sm" placeholder="Оставьте пустым для авторасчёта"
            value={sales.cp_price_override ?? ''}
            onChange={(event) => updateSales({ cp_price_override: event.target.value ? Number(event.target.value) : undefined })} />
        </div>

        <div className="space-y-2">
          {(oneTimeCount > 0 || sales.cp_price_override) && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/20">
              <span className="font-semibold text-sm">Разовая стоимость</span>
              <span className="text-lg font-bold font-mono text-primary">{formatPrice(finalOneTime)}</span>
            </div>
          )}
          {monthlyCount > 0 && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50 border border-accent">
              <span className="font-semibold text-sm">Ежемесячная стоимость</span>
              <span className="text-lg font-bold font-mono text-foreground">{formatPrice(finalMonthly)}/мес</span>
            </div>
          )}
        </div>
      </div>

      <Separator />
      <div className="space-y-3">
        <h4 className="typo-section-label flex items-center gap-2">
          <Landmark size={14} className="text-muted-foreground" /> Тип оплаты
        </h4>
        <Select value={sales.payment_type} onValueChange={(value) => updateSales({ payment_type: value as PaymentType })}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Выберите вариант оплаты" />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(PAYMENT_TYPE_LABELS) as [PaymentType, string][])
              .filter(([key]) => key !== 'none')
              .map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  <div className="flex items-center gap-2">{PAYMENT_TYPE_ICONS[key]}{label}</div>
                </SelectItem>
              ))}
          </SelectContent>
        </Select>

        {sales.payment_type === 'auction' && (
          <div className="space-y-3 p-3 rounded-lg bg-muted/30 border border-border">
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Площадка</Label>
              <Input className="h-9 text-sm" placeholder="Название площадки"
                value={sales.auction_platform || ''}
                onChange={(event) => updateSales({ auction_platform: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Какой ФЗ</Label>
              <Select value={sales.auction_fz || ''} onValueChange={(value) => updateSales({ auction_fz: value as AuctionFZ })}>
                <SelectTrigger className="w-full h-9"><SelectValue placeholder="Выберите ФЗ" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="44">44-ФЗ</SelectItem>
                  <SelectItem value="223">223-ФЗ</SelectItem>
                  <SelectItem value="other">Другой</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Необходимые документы</Label>
              <Textarea className="min-h-[60px] resize-none text-sm" placeholder="Перечислите документы..."
                value={sales.auction_documents || ''}
                onChange={(event) => updateSales({ auction_documents: event.target.value })} />
            </div>
          </div>
        )}

        {sales.payment_type === 'direct_commercial' && (
          <div className="space-y-3 p-3 rounded-lg bg-muted/30 border border-border">
            <div className="space-y-1.5">
              <Label className="typo-descriptor">Формат</Label>
              <Select value={sales.direct_commercial_format || ''} onValueChange={(value) => updateSales({ direct_commercial_format: value as DirectCommercialFormat })}>
                <SelectTrigger className="w-full h-9"><SelectValue placeholder="Выберите формат" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="paper">Бумага</SelectItem>
                  <SelectItem value="edo">ЭДО</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="typo-descriptor">Аванс</Label>
                <div className="flex items-center gap-2">
                  <span className="typo-descriptor text-muted-foreground">В процентах</span>
                  <Switch checked={sales.advance_is_percent ?? true}
                    onCheckedChange={(checked) => updateSales({ advance_is_percent: checked })} />
                </div>
              </div>
              <Input type="number" className="h-9 text-sm"
                placeholder={sales.advance_is_percent !== false ? 'Процент аванса' : 'Сумма аванса (₽)'}
                value={sales.advance_amount ?? ''}
                onChange={(event) => updateSales({ advance_amount: event.target.value ? Number(event.target.value) : undefined })} />
              <p className="typo-descriptor text-muted-foreground">Обычно — стоимость оборудования по КП</p>
            </div>
          </div>
        )}

        {(sales.payment_type === 'quotation_portal' || sales.payment_type === 'direct_portal') && (
          <div className="p-3 rounded-lg bg-muted/30 border border-border">
            <p className="typo-descriptor text-muted-foreground">
              {sales.payment_type === 'quotation_portal'
                ? 'Котировка на Портале поставщиков — дополнительные параметры будут добавлены.'
                : 'Прямой контракт на Портале поставщиков — дополнительные параметры будут добавлены.'}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
