import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import type { GuardCheckItem } from '@/types/project';

interface GuardModalProps {
  open: boolean;
  onClose: () => void;
  checks: GuardCheckItem[];
  targetColumn: string;
}

export function GuardModal({ open, onClose, checks, targetColumn }: GuardModalProps) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 typo-h3">
            <ShieldAlert size={18} className="text-status-warning" />
            Чек-лист готовности
          </DialogTitle>
          <DialogDescription className="typo-descriptor">
            Для перемещения в «{targetColumn}» необходимо выполнить все пункты:
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          {checks.map((check, i) => (
            <div
              key={i}
              className="flex items-center gap-3 px-3 py-2 rounded-lg bg-muted/50 typo-text"
            >
              {check.passed ? (
                <CheckCircle2 size={16} className="text-status-success shrink-0" />
              ) : (
                <XCircle size={16} className="text-status-error shrink-0" />
              )}
              <span className={check.passed ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                {check.label}
              </span>
            </div>
          ))}
        </div>
        <Button variant="outline" onClick={onClose} className="w-full">
          Понятно
        </Button>
      </DialogContent>
    </Dialog>
  );
}
