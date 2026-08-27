import { useState, useEffect } from 'react';
import { DocumentTemplate } from '@/types/project';
import { documentsApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileText, FileCheck, FilePlus, Upload, Eye, Download } from 'lucide-react';
import { cn } from '@/lib/utils';

const typeLabels: Record<string, string> = {
  cp: 'КП',
  contract: 'Договор',
  submission_112: 'Заявка 112',
  act: 'Акт',
};

const typeColors: Record<string, string> = {
  cp: 'bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))]',
  contract: 'bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))]',
  submission_112: 'bg-[hsl(var(--status-warning-bg))] text-[hsl(var(--status-warning))]',
  act: 'bg-[hsl(var(--status-error-bg))] text-[hsl(var(--status-error))]',
};

const typeIcons: Record<string, typeof FileText> = {
  cp: FilePlus,
  contract: FileCheck,
  submission_112: FileText,
  act: FileText,
};

const fileTypes = [
  { label: 'Фото монтажа', type: 'installation_photo' as const, accept: 'image/*' },
  { label: 'Скан договора', type: 'contract_scan' as const, accept: '.pdf,image/*' },
  { label: 'План БТИ', type: 'bti_plan' as const, accept: '.pdf,.dwg,image/*' },
];

export function DocumentsPage() {
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);

  useEffect(() => {
    documentsApi.getTemplates().then(setTemplates);
  }, []);

  return (
    <div className="p-6 max-w-5xl h-full overflow-auto scrollbar-thin">
      <div className="mb-6">
        <p className="typo-descriptor">Шаблоны документов и загрузка файлов</p>
      </div>

      {/* Templates */}
      <div className="mb-8">
        <h2 className="typo-section-label mb-3">Шаблоны</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {templates.map(tpl => {
            const Icon = typeIcons[tpl.type] || FileText;
            const isSelected = selectedTemplate?.id === tpl.id;
            return (
              <div
                key={tpl.id}
                className={cn(
                  'group relative rounded-xl border bg-card p-4 cursor-pointer transition-all hover:shadow-md',
                  isSelected
                    ? 'border-primary shadow-sm ring-1 ring-primary/20'
                    : 'border-border hover:border-primary/30'
                )}
                onClick={() => setSelectedTemplate(tpl)}
              >
                {/* Icon + type badge row */}
                <div className="flex items-start justify-between mb-3">
                  <div className={cn(
                    'w-10 h-10 rounded-lg flex items-center justify-center',
                    typeColors[tpl.type] || 'bg-muted text-muted-foreground'
                  )}>
                    <Icon size={20} />
                  </div>
                  <Badge variant="secondary" className="font-normal text-xs">
                    {typeLabels[tpl.type]}
                  </Badge>
                </div>

                {/* Title */}
                <h3 className="typo-text font-medium mb-1">{tpl.name}</h3>
                <p className="typo-descriptor line-clamp-2 mb-3">{tpl.description}</p>

                {/* Placeholders preview */}
                <div className="flex flex-wrap gap-1">
                  {tpl.placeholders.slice(0, 3).map(ph => (
                    <span key={ph} className="inline-block px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono" style={{ fontSize: '11px' }}>
                      {ph}
                    </span>
                  ))}
                  {tpl.placeholders.length > 3 && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-muted text-muted-foreground" style={{ fontSize: '11px' }}>
                      +{tpl.placeholders.length - 3}
                    </span>
                  )}
                </div>

                {/* Hover actions */}
                <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button className="w-7 h-7 rounded-md bg-background border border-border flex items-center justify-center hover:bg-accent transition-colors">
                    <Eye size={14} className="text-muted-foreground" />
                  </button>
                  <button className="w-7 h-7 rounded-md bg-background border border-border flex items-center justify-center hover:bg-accent transition-colors">
                    <Download size={14} className="text-muted-foreground" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Preview */}
      {selectedTemplate && (
        <div className="mb-8 p-4 rounded-xl border border-border bg-card">
          <h3 className="typo-h3 mb-3">Предпросмотр: {selectedTemplate.name}</h3>
          <div className="space-y-2 mb-4">
            {selectedTemplate.placeholders.map(ph => (
              <div key={ph} className="flex items-center gap-3">
                <span className="typo-descriptor w-40">{`{{${ph}}}`}</span>
                <input
                  className="flex-1 input-minimal py-1 px-0"
                  style={{ fontSize: '14px' }}
                  placeholder={`Введите ${ph.replace(/_/g, ' ')}`}
                />
              </div>
            ))}
          </div>
          <Button size="sm" className="gap-2">
            <FileText size={14} />
            Сгенерировать документ
          </Button>
        </div>
      )}

      {/* File upload */}
      <div>
        <h2 className="typo-section-label mb-3">Загрузка файлов</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {fileTypes.map(ft => (
            <label
              key={ft.type}
              className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-border hover:border-primary/40 transition-colors cursor-pointer bg-card"
            >
              <Upload size={20} className="text-muted-foreground mb-2" />
              <span className="typo-text font-medium">{ft.label}</span>
              <span className="typo-descriptor mt-1">Нажмите для загрузки</span>
              <input type="file" accept={ft.accept} className="hidden" />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
