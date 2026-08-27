import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sparkles, ClipboardList } from 'lucide-react';
import { toast } from 'sonner';
import { FileAttachmentRow } from './FileAttachmentRow';

interface Props {
  projectId: string;
}

/**
 * Заглушка AI-анализа технического задания, полученного от заказчика.
 * ТЗ загружается в документы проекта (категория `tz_customer`),
 * затем формируется мок-разбор: состав работ, риски, соответствие КП.
 */
export function TzAiAnalysisCard({ projectId }: Props) {
  const [uploaded, setUploaded] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleAnalyze = () => {
    setAnalyzing(true);
    setTimeout(() => {
      setResult(
        [
          '📄 Документ распознан: техническое задание заказчика (14 страниц)',
          '',
          '🔧 Состав работ, выделенный из ТЗ:',
          '• Монтаж СКС — 42 порта, кабель-канал по коридору 1 этажа',
          '• Установка коммутационного шкафа 19" 12U с ИБП',
          '• Пусконаладка канала связи (основной + резервный, автопереключение)',
          '• Сдача исполнительной документации в электронном виде',
          '',
          '⚠️ Риски и разночтения:',
          '• Срок выполнения 20 календарных дней — короче типового цикла (45 р.д.)',
          '• Требование круглосуточного SLA 24/7 не покрыто текущим договором ТО',
          '• Не указан способ прокладки на участке фасада — уточнить у заказчика',
          '',
          '📊 Соответствие нашему КП:',
          '• 9 из 11 позиций ТЗ покрыты составом КП',
          '• Отсутствуют: резервный канал связи, обучение персонала',
          '',
          'ℹ️ Демо-режим: анализ выполняется заглушкой, реальный AI-разбор подключается позже.',
        ].join('\n'),
      );
      setAnalyzing(false);
      toast.success('AI-анализ ТЗ завершён');
    }, 1800);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="typo-descriptor">
          Загрузите ТЗ, полученное от заказчика, — AI-агент выделит состав работ, сроки и расхождения с нашим КП.
        </p>
        <Badge variant="secondary" className="font-normal text-xs shrink-0 ml-2">Демо</Badge>
      </div>

      <FileAttachmentRow
        name="Техническое задание заказчика"
        uploaded={uploaded}
        onUpload={(res) => {
          if (res) {
            setUploaded(true);
            setResult(null);
          }
        }}
        onDelete={() => {
          setUploaded(false);
          setResult(null);
        }}
        projectId={projectId}
        category="tz_customer"
        accept="application/pdf,.doc,.docx,image/*"
      />

      {!result && (
        <Button
          variant="outline"
          className="w-full gap-2"
          onClick={handleAnalyze}
          disabled={analyzing}
        >
          <Sparkles size={14} className={analyzing ? 'animate-spin' : ''} />
          {analyzing ? 'AI анализирует ТЗ...' : 'AI-анализ технического задания'}
        </Button>
      )}

      {result && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
          <div className="flex items-center gap-2 mb-2">
            <ClipboardList size={14} className="text-primary" />
            <span className="text-sm font-medium text-foreground">Результат AI-анализа ТЗ</span>
          </div>
          <pre className="typo-text text-foreground whitespace-pre-wrap text-[13px] leading-relaxed">
            {result}
          </pre>
          <Button variant="ghost" size="sm" className="mt-2 gap-1.5" onClick={handleAnalyze} disabled={analyzing}>
            <Sparkles size={13} /> Проанализировать заново
          </Button>
        </div>
      )}
    </div>
  );
}
