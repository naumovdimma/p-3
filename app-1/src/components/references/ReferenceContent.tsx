import { lazy, Suspense } from 'react';
import { PriceSection } from './sections/PriceSection';
import { RolesSection } from './sections/RolesSection';
import { TaskPatternsSection } from './sections/TaskPatternsSection';
import { MonthlyTaskPatternsSection } from './sections/MonthlyTaskPatternsSection';
import { LegalEntitiesSection } from './sections/LegalEntitiesSection';
import { MountingChecklistTemplates } from '@/components/documents/MountingChecklistTemplates';

const DocumentTemplatesSection = lazy(() => import('@/components/documents/DocumentTemplatesSection')
  .then(m => ({ default: m.DocumentTemplatesSection })));

interface Props {
  activeCategory: string;
  search: string;
}

export function ReferenceContent({ activeCategory, search }: Props) {
  if (activeCategory.startsWith('price-')) {
    return <PriceSection categoryId={activeCategory} search={search} />;
  }

  if (activeCategory === 'roles') {
    return <RolesSection />;
  }

  if (activeCategory === 'task-patterns') {
    return <TaskPatternsSection />;
  }

  if (activeCategory === 'monthly-task-patterns') {
    return <MonthlyTaskPatternsSection />;
  }

  if (activeCategory === 'mounting-checklists') {
    return <MountingChecklistTemplates />;
  }

  if (activeCategory === 'legal-entities') {
    return <LegalEntitiesSection search={search} />;
  }

  if (activeCategory === 'doc-templates') {
    return (
      <Suspense fallback={<p role="status" className="typo-descriptor">Загрузка шаблонов…</p>}>
        <DocumentTemplatesSection />
      </Suspense>
    );
  }

  return <p className="typo-descriptor">Выберите раздел</p>;
}
