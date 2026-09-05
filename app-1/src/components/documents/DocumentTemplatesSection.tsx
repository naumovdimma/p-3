import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Receipt, FileDown, FileSignature, FileText, Loader2, Search } from 'lucide-react';
import { InvoiceModal } from './InvoiceModal';
import { ContractModal } from './ContractModal';
import { http } from '@/services/http-client';
import { projectsApi } from '@/services/api';
import type { Project } from '@/types/project';
import { CPConstructorModal } from '@/components/project/CPConstructorModal';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Справочник шаблонов документов: ручное формирование без привязки к проекту. */
export function DocumentTemplatesSection() {
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [metadata, setMetadata] = useState<Array<{ id: number; name: string; type: string; description?: string }>>([]);
  const [metadataState, setMetadataState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [cpProjectOpen, setCpProjectOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsState, setProjectsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [projectSearch, setProjectSearch] = useState('');
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  useEffect(() => {
    http.get<typeof metadata>('/document-template').then(setMetadata).then(() => setMetadataState('ready')).catch(() => setMetadataState('error'));
  }, []);

  const openProjectPicker = () => {
    setProjectPickerOpen(true);
    if (projectsState !== 'idle') return;
    setProjectsState('loading');
    projectsApi.getAll().then((items) => { setProjects(items); setProjectsState('ready'); }).catch(() => setProjectsState('error'));
  };
  const filteredProjects = useMemo(() => {
    const query = projectSearch.trim().toLocaleLowerCase('ru-RU');
    if (!query) return projects;
    return projects.filter((project) => [project.title, project.client_name, project.address, project.request_number]
      .filter(Boolean).some((value) => value.toLocaleLowerCase('ru-RU').includes(query)));
  }, [projectSearch, projects]);
  const chooseProject = (project: Project) => {
    setSelectedProject(project);
    setProjectPickerOpen(false);
    setCpProjectOpen(true);
  };


  return (
    <div className="space-y-4">
      <div>
        <h2 className="typo-h2">Шаблоны документов</h2>
        <p className="typo-descriptor mt-1">
          Формирование документов на фирменном бланке выбранного юр. лица. В карточке проекта те же шаблоны
          заполняются автоматически из состава КП.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h3 className="typo-h3">Счёт на оплату</h3>
            <p className="typo-descriptor mt-1">
              Реквизиты сторон, банковские данные, таблица позиций, НДС, сумма прописью, печать и подпись.
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setInvoiceOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success))] flex items-center justify-center">
              <FileSignature size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h3 className="typo-h3">Договор подряда</h3>
            <p className="typo-descriptor mt-1">
              Типовой договор с редактируемыми пунктами, Приложение № 1 (сметный расчёт) и Приложение № 2
              (техническое задание).
            </p>
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={() => setContractOpen(true)}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-[hsl(var(--status-info-bg))] text-[hsl(var(--status-info))] flex items-center justify-center">
              <FileText size={20} />
            </div>
            <Badge variant="secondary" className="font-normal text-xs">PDF</Badge>
          </div>
          <div>
            <h3 className="typo-h3">Коммерческое предложение — деловой бланк</h3>
            <p className="typo-descriptor mt-1">
              Форма по образцу документа: реквизиты выбранного юр. лица, номер и дата, адрес объекта,
              таблица услуг, сроки, итоги и блок подписи.
            </p>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Выбирается при создании КП в карточке проекта и заполняется данными проекта автоматически.
          </div>
          <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={openProjectPicker}>
            <FileDown size={14} /> Заполнить и сформировать
          </Button>
        </div>

      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="typo-h3">Каталог метаданных</h3>
        {metadataState === 'loading' && <p className="typo-descriptor mt-2">Загрузка…</p>}
        {metadataState === 'error' && <p className="text-sm text-destructive mt-2">Каталог метаданных недоступен</p>}
        {metadataState === 'ready' && metadata.length === 0 && <p className="typo-descriptor mt-2">Опубликованных шаблонов пока нет</p>}
        {metadataState === 'ready' && <div className="mt-2 space-y-2">
          {metadata.filter((item) => item.type !== 'cp').map((item) => (
            <div key={item.id} className="flex justify-between gap-3 text-sm">
              <span>{item.name}</span><Badge variant="outline">{item.type}</Badge>
            </div>
          ))}
        </div>}
      </div>

      <InvoiceModal open={invoiceOpen} onOpenChange={setInvoiceOpen} />
      <ContractModal open={contractOpen} onOpenChange={setContractOpen} />

      <Dialog open={projectPickerOpen} onOpenChange={setProjectPickerOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Выберите проект для КП</DialogTitle>
            <DialogDescription>После выбора откроется конструктор КП с этим шаблоном.</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-muted-foreground" />
            <Input className="pl-9" placeholder="Поиск по проекту, клиенту или адресу…" value={projectSearch} onChange={(event) => setProjectSearch(event.target.value)} />
          </div>
          <div className="max-h-80 overflow-y-auto space-y-2">
            {projectsState === 'loading' && <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Загружаем проекты…</div>}
            {projectsState === 'error' && <p className="py-8 text-center text-sm text-destructive">Не удалось загрузить проекты. Повторите попытку.</p>}
            {projectsState === 'ready' && filteredProjects.map((project) => (
              <button key={project.id} type="button" className="w-full rounded-lg border border-border p-3 text-left hover:bg-accent/50 transition-colors" onClick={() => chooseProject(project)}>
                <span className="block typo-text font-medium">{project.title || 'Без названия'}</span>
                <span className="block typo-descriptor mt-1">{[project.request_number, project.client_name, project.address].filter(Boolean).join(' · ') || 'Данные проекта не указаны'}</span>
              </button>
            ))}
            {projectsState === 'ready' && filteredProjects.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Проекты не найдены</p>}
          </div>
        </DialogContent>
      </Dialog>
      {selectedProject && <CPConstructorModal open={cpProjectOpen} onOpenChange={setCpProjectOpen} project={selectedProject} />}

    </div>
  );
}

