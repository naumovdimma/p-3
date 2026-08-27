import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/** Спец-значение: закрытие в последний день месяца (28/29/30/31 — зависит от месяца). */
export const LAST_DAY_OF_MONTH = 31;

export const formatBillingDay = (day?: number | null): string =>
  !day || day >= LAST_DAY_OF_MONTH ? 'Последний день месяца' : String(day);

interface BillingDaySelectProps {
  value?: number | null;
  onChange: (value: number) => void;
  className?: string;
}

export function BillingDaySelect({ value, onChange, className }: BillingDaySelectProps) {
  const current = !value || value >= LAST_DAY_OF_MONTH ? LAST_DAY_OF_MONTH : value;

  return (
    <Select value={String(current)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-64">
        {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
          <SelectItem key={d} value={String(d)}>{d}</SelectItem>
        ))}
        <SelectItem value={String(LAST_DAY_OF_MONTH)}>Последний день месяца</SelectItem>
      </SelectContent>
    </Select>
  );
}
