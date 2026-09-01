import { Landmark } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { BankDetails } from '@/services/invoice-pdf-generator';
import type { LegalEntity } from '@/services/legal-entities';

interface Props {
  bank: BankDetails;
  entities: LegalEntity[];
  selectedEntityId: string;
  loading: boolean;
  showBank: boolean;
  state: 'loading' | 'ready' | 'error';
  onSelectEntity: (id: string) => void;
  onBankChange: (bank: BankDetails) => void;
  onToggleBank: () => void;
}

export function ContractRequisitesSection({
  bank, entities, selectedEntityId, loading, showBank, state,
  onSelectEntity, onBankChange, onToggleBank,
}: Props) {
  return (
    <div className="rounded-xl border border-border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Landmark size={14} className="text-muted-foreground" />
          <span className="typo-section-label shrink-0">Реквизиты Р-3 ГРУП</span>
          {!showBank && <span className="typo-descriptor truncate">р/с {bank.account || '—'} · {bank.bank_name || '—'} · БИК {bank.bik || '—'}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="secondary" className="font-normal text-xs">Запоминаются</Badge>
          <Button variant="ghost" size="sm" onClick={onToggleBank}>{showBank ? 'Свернуть' : 'Изменить'}</Button>
        </div>
      </div>
      <div className="space-y-1">
        <Label className="typo-descriptor">Корпоративная карточка</Label>
        <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedEntityId} onChange={(event) => onSelectEntity(event.target.value)} disabled={loading}>
          <option value="">Не выбрана</option>
          {entities.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}
        </select>
        {state === 'error' && <p className="text-xs text-destructive">Справочник недоступен — реквизиты не подставлены.</p>}
        {state === 'ready' && !selectedEntityId && <p className="text-xs text-muted-foreground">Выберите заполненную карточку, чтобы подставить 4 банковских реквизита.</p>}
      </div>
      {showBank && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{([
        ['account', 'Расчётный счёт'], ['bank_name', 'Банк'], ['corr_account', 'Корр. счёт'], ['bik', 'БИК'],
      ] as const).map(([key, label]) => <div key={key} className="space-y-1">
        <Label className="typo-descriptor">{label}</Label>
        <Input className="h-9 text-sm" value={bank[key] ?? ''} onChange={(event) => onBankChange({ ...bank, [key]: event.target.value })} />
      </div>)}</div>}
    </div>
  );
}
