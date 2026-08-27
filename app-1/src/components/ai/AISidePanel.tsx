import { useState, useMemo } from 'react';
import { Project, AIMessage } from '@/types/project';
import { STAGE_AI_CONFIG } from '@/types/ai-assistant';
import type { AIInsight, AIInsightLevel } from '@/types/ai-assistant';
import { generateInsights } from '@/services/ai-insights';
import { aiApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Send, FileCheck, FileText, Camera, Search, Shield, Package, Wrench,
  AlertTriangle, DollarSign, ClipboardCheck, MapPin, Wifi, Clock,
  Sparkles, X, ChevronRight, Bot, LayoutDashboard, MessageSquare,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface AISidePanelProps {
  project: Project | null;
  open: boolean;
  onClose: () => void;
  onQuizOpen?: () => void;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

const ICON_MAP: Record<string, React.ElementType> = {
  FileCheck, FileText, Camera, Search, Shield, Package, Wrench,
  AlertTriangle, DollarSign, ClipboardCheck, MapPin, Wifi, Clock,
};

const LEVEL_STYLES: Record<AIInsightLevel, { border: string; icon: string; badge: string }> = {
  critical: { border: 'border-l-status-error', icon: 'text-status-error', badge: 'bg-status-error text-white' },
  warning: { border: 'border-l-status-warning', icon: 'text-status-warning', badge: 'bg-status-warning text-white' },
  info: { border: 'border-l-primary', icon: 'text-primary', badge: 'bg-primary text-primary-foreground' },
  success: { border: 'border-l-status-success', icon: 'text-status-success', badge: 'bg-status-success text-white' },
};

const LEVEL_LABEL: Record<AIInsightLevel, string> = {
  critical: 'Критично',
  warning: 'Внимание',
  info: 'Информация',
  success: 'Готово',
};

function InsightCard({ insight, onAction }: { insight: AIInsight; onAction?: (id: string) => void }) {
  const styles = LEVEL_STYLES[insight.level];
  return (
    <div className={cn('rounded-xl border border-border border-l-[3px] p-3 space-y-2 bg-muted/50', styles.border)}>
      <div className="flex items-start gap-2">
        <AlertTriangle size={14} className={cn('shrink-0 mt-0.5', styles.icon)} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={cn('typo-descriptor px-1.5 py-0.5 rounded text-[12px] font-semibold', styles.badge)}>
              {LEVEL_LABEL[insight.level]}
            </span>
            <span className="typo-text font-semibold truncate">{insight.title}</span>
          </div>
          <p className="typo-descriptor leading-snug">{insight.problem}</p>
          <p className="typo-text leading-snug mt-1">💡 {insight.solution}</p>
        </div>
      </div>
      {insight.actionLabel && insight.actionId && (
        <Button
          size="sm"
          variant="outline"
          className="w-full gap-1.5 h-8"
          onClick={() => onAction?.(insight.actionId!)}
        >
          {insight.actionLabel}
          <ChevronRight size={14} />
        </Button>
      )}
    </div>
  );
}

export function AISidePanel({ project, open, onClose, onQuizOpen, onProjectUpdate }: AISidePanelProps) {
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('panel');

  const insights = useMemo(() => project ? generateInsights(project) : [], [project]);
  const stageConfig = project ? STAGE_AI_CONFIG[project.column] : null;

  if (!open || !project || !stageConfig) return null;

  const criticalInsights = insights.filter(i => i.level === 'critical');
  const otherInsights = insights.filter(i => i.level !== 'critical');

  const handleAction = (actionId: string) => {
    switch (actionId) {
      case 'open_quiz':
        onQuizOpen?.();
        break;
      case 'mark_cp_sent':
        onProjectUpdate?.({ sales: { ...project.sales, cp_status: 'sent' } });
        toast.success('КП отмечено как отправленное');
        break;
      case 'analyze_contract':
      case 'auction_hint':
      case 'find_alternatives':
      case 'create_service_request':
      case 'generate_debt_letter':
      case 'analyze_failures':
        sendMessage(insights.find(i => i.actionId === actionId)?.actionLabel || actionId);
        break;
      default:
        toast.info('Действие будет доступно после подключения бэкенда');
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;

    // Switch to chat tab when sending a message
    setActiveTab('chat');

    const userMsg: AIMessage = {
      id: `m_${Date.now()}`, role: 'user', content: text, timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await aiApi.sendMessage(project, text);
      const aiMsg: AIMessage = {
        id: `m_${Date.now() + 1}`, role: 'assistant', content: response, timestamp: new Date().toISOString(),
      };
      setMessages(prev => [...prev, aiMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="absolute right-full top-0 bottom-0 z-10 flex flex-col border-r border-border shadow-lg bg-background"
      style={{ width: '420px' }}
      data-ai-panel
    >
      {/* Header with tabs */}
      <div className="px-4 pt-4 pb-0 border-b border-border shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h3 className="typo-h3 flex items-center gap-2">
            <Sparkles size={18} className="text-primary" />
            AI-ассистент
          </h3>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
            <X size={16} />
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full grid grid-cols-2 h-9 mb-0">
            <TabsTrigger value="panel" className="gap-1.5">
              <LayoutDashboard size={14} /> Панель
            </TabsTrigger>
            <TabsTrigger value="chat" className="gap-1.5">
              <MessageSquare size={14} /> Чат
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Panel tab content */}
      {activeTab === 'panel' && (
        <ScrollArea className="flex-1">
          <div className="px-4 py-3 space-y-4">
            {criticalInsights.length > 0 && (
              <div>
                <h4 className="typo-section-label mb-2 flex items-center gap-1.5">
                  <AlertTriangle size={13} className="text-status-error" />
                  Критические замечания ({criticalInsights.length})
                </h4>
                <div className="space-y-2">
                  {criticalInsights.map(i => (
                    <InsightCard key={i.id} insight={i} onAction={handleAction} />
                  ))}
                </div>
              </div>
            )}

            {otherInsights.length > 0 && (
              <div>
                <h4 className="typo-section-label mb-2">
                  Замечания и рекомендации ({otherInsights.length})
                </h4>
                <div className="space-y-2">
                  {otherInsights.map(i => (
                    <InsightCard key={i.id} insight={i} onAction={handleAction} />
                  ))}
                </div>
              </div>
            )}

            {insights.length === 0 && (
              <div className="flex flex-col items-center py-6 text-muted-foreground">
                <Sparkles size={24} className="mb-2 opacity-30" />
                <p className="typo-descriptor">На этом этапе замечаний нет ✨</p>
              </div>
            )}

            {/* Quick actions */}
            <div>
              <h4 className="typo-section-label mb-2">Быстрые действия</h4>
              <div className="grid grid-cols-2 gap-2">
                {stageConfig.quickActions.map((action) => {
                  const Icon = ICON_MAP[action.icon] || FileText;
                  return (
                    <button
                      key={action.id}
                      onClick={() => sendMessage(action.label)}
                      disabled={loading}
                      className={cn(
                        'flex flex-col items-start gap-1 p-2.5 rounded-lg border border-border',
                        'bg-card hover:bg-accent transition-colors text-left',
                        'disabled:opacity-50 disabled:cursor-not-allowed',
                      )}
                    >
                      <Icon size={16} className="text-primary shrink-0" />
                      <span className="typo-text font-medium leading-tight">{action.label}</span>
                      <span className="typo-descriptor text-[12px]">{action.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ScrollArea>
      )}

      {/* Chat tab content */}
      {activeTab === 'chat' && (
        <>
          <ScrollArea className="flex-1">
            <div className="px-4 py-3 space-y-2">
              {messages.length === 0 && (
                <div className="flex flex-col items-center py-10 text-muted-foreground">
                  <Bot size={24} className="mb-2 opacity-30" />
                  <p className="typo-descriptor">Задайте вопрос AI-ассистенту</p>
                </div>
              )}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    'rounded-xl px-3 py-2.5 typo-text whitespace-pre-wrap',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground ml-8'
                      : 'bg-muted text-foreground mr-4',
                  )}
                >
                  {msg.content}
                </div>
              ))}
              {loading && (
                <div className="bg-muted rounded-xl px-3 py-2.5 typo-text mr-4">
                  <span className="animate-pulse">Анализирую...</span>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Chat input */}
          <div className="px-4 pb-4 pt-2 border-t border-border shrink-0">
            <div className="flex gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
                }}
                placeholder="Спросите AI..."
                className="min-h-[40px] max-h-[100px] resize-none typo-text"
                rows={1}
              />
              <Button
                size="icon"
                onClick={() => sendMessage(input)}
                disabled={loading || !input.trim()}
              >
                <Send size={16} />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
