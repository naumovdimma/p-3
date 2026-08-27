import { PriceSection } from './sections/PriceSection';
import { RolesSection } from './sections/RolesSection';
import { TaskPatternsSection } from './sections/TaskPatternsSection';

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

  return <p className="typo-descriptor">Выберите раздел</p>;
}
