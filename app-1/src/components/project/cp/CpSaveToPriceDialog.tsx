import { Loader2, PackagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import type { CpLine } from '@/lib/cp-constructor';

interface Props {
  line: CpLine | null;
  /** Current price list values of the row the line came from. */
  source?: { name: string; unit: string; price: number };
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (mode: 'create' | 'update') => void;
  formatPrice: (value: number) => string;
}

/**
 * Variant C of the price correction flow: a changed catalog position is never
 * overwritten silently. The CP author chooses between updating the shared row
 * and keeping it while storing the corrected position as a new one.
 */
export function CpSaveToPriceDialog({ line, source, saving, onOpenChange, onChoose, formatPrice }: Props) {
  return (
    <Dialog open={Boolean(line)} onOpenChange={(open) => { if (!saving) onOpenChange(open); }}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus size={18} /> Сохранить позицию в прайс
          </DialogTitle>
          <DialogDescription>
            Позиция отличается от строки прайса. Обновить существующую запись или создать новую?
          </DialogDescription>
        </DialogHeader>

        {line && (
          <div className="min-w-0 space-y-2 text-sm">
            <div className="min-w-0 rounded-lg border border-border p-3 space-y-1">
              <p className="typo-descriptor">В прайсе</p>
              <p className="font-medium break-words">{source?.name ?? '—'}</p>
              <p className="typo-descriptor">
                {source ? `${formatPrice(source.price)} / ${source.unit}` : 'Строка прайса недоступна'}
              </p>
            </div>
            <div className="min-w-0 rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-1">
              <p className="typo-descriptor">В этом КП</p>
              <p className="font-medium break-words">{line.name}</p>
              <p className="typo-descriptor">{formatPrice(line.price)} / {line.unit}</p>
            </div>
            <p className="typo-descriptor text-muted-foreground">
              «Обновить существующую» изменит цену для всех будущих КП. «Создать новую» оставит текущую
              строку прайса и добавит исправленную позицию в раздел «Из КП».
            </p>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between sm:space-x-0">
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>Отмена</Button>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={saving} onClick={() => onChoose('create')}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : null} Создать новую
            </Button>
            <Button disabled={saving || !source} onClick={() => onChoose('update')}>
              Обновить существующую
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
