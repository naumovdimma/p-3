import { AlertTriangle, Sparkles } from 'lucide-react';
import { mockAIInsights } from '@/services/finance-data';
import { cn } from '@/lib/utils';

export function AIInsightsBar() {
  return (
    <div className="space-y-2">
      {mockAIInsights.map((insight, i) => (
        <div
          key={i}
          className={cn(
            'flex items-start gap-3 p-4 rounded-lg border',
            insight.type === 'warning'
              ? 'bg-[hsl(var(--status-warning-bg))] border-[hsl(var(--status-warning))] border-opacity-30'
              : 'bg-[hsl(var(--status-error-bg))] border-[hsl(var(--status-error))] border-opacity-30'
          )}
        >
          <div className={cn(
            'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
            insight.type === 'warning' ? 'bg-[hsl(var(--status-warning))]/15' : 'bg-[hsl(var(--status-error))]/15'
          )}>
            {insight.type === 'warning'
              ? <AlertTriangle size={16} style={{ color: 'hsl(var(--status-warning))' }} />
              : <Sparkles size={16} style={{ color: 'hsl(var(--status-error))' }} />
            }
          </div>
          <div className="min-w-0">
            <p className="typo-text font-medium">{insight.title}</p>
            <p className="typo-descriptor mt-0.5">{insight.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
