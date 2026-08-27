import { Project } from '@/types/project';
import { toast } from 'sonner';
import { FileAttachmentRow } from './FileAttachmentRow';
import { FileText } from 'lucide-react';

function SectionCard({ title, children, icon, actions }: { title: string; children: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {icon}
          <h4 className="typo-section-label">{title}</h4>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

interface Props {
  project: Project;
  onProjectUpdate?: (updates: Partial<Project>) => void;
}

export function ExecutiveDocsStageDetail({ project, onProjectUpdate }: Props) {
  const ho = project.handover;

  const updateHandover = (updates: Partial<typeof ho>) => {
    onProjectUpdate?.({ handover: { ...ho, ...updates } });
  };

  const handleFileUpload = (field: keyof typeof ho) => {
    updateHandover({ [field]: true } as any);
    toast.success('Документ загружен');
  };

  const handleFileDelete = (field: keyof typeof ho) => {
    updateHandover({ [field]: false } as any);
    toast.success('Документ удалён');
  };

  return (
    <div className="space-y-4">
      <SectionCard title="Исполнительная документация" icon={<FileText size={14} className="text-muted-foreground" />}>
        <div className="space-y-1.5">
          <FileAttachmentRow name="Акт сдачи-приёмки (по форме)" uploaded={ho.acceptance_act}
            onUpload={() => handleFileUpload('acceptance_act')} onDelete={() => handleFileDelete('acceptance_act')} projectId={project.id} category="acceptance_act" ext="pdf" />

          <FileAttachmentRow name="Исполнительный чертёж" uploaded={ho.executive_drawing}
            onUpload={() => handleFileUpload('executive_drawing')} onDelete={() => handleFileDelete('executive_drawing')} projectId={project.id} category="executive_drawing" ext="pdf" />

          <FileAttachmentRow name="Закрывающие бухгалтерские документы" uploaded={ho.closing_accounting_docs}
            onUpload={() => handleFileUpload('closing_accounting_docs')} onDelete={() => handleFileDelete('closing_accounting_docs')} projectId={project.id} category="closing_accounting_docs" ext="pdf" />

          <FileAttachmentRow name="Сопроводительное письмо к документации" uploaded={ho.cover_letter}
            onUpload={() => handleFileUpload('cover_letter')} onDelete={() => handleFileDelete('cover_letter')} projectId={project.id} category="cover_letter" ext="pdf" />
        </div>
      </SectionCard>
    </div>
  );
}
