import type { Project, KanbanColumn, GuardResult } from '@/types/project';

const columnOrder: KanbanColumn[] = ['incoming', 'sales_quiz', 'cp_approval', 'supply', 'installation', 'mounting', 'commissioning', 'handover_112', 'documents', 'maintenance', 'completed', 'cancelled', 'archived'];

export const COLUMN_LABELS: Record<KanbanColumn, string> = {
  incoming: 'Заявка',
  sales_quiz: 'Заполнение анкеты',
  cp_approval: 'Выставление КП',
  supply: 'Заключение договора',
  installation: 'Документы производства',
  mounting: 'Производство и монтаж',
  commissioning: 'Подача заявок',
  handover_112: 'Активация каналов связи',
  documents: 'Исполнительная документация',
  maintenance: 'Закрывающие документы',
  completed: 'Завершённые',
  cancelled: 'Отменённые',
  archived: 'Архив',
};

export function checkMoveGuard(project: Project, target: KanbanColumn): GuardResult {
  const checks: GuardResult['checks'] = [];

  // Incoming → Sales Quiz: free move
  // Sales Quiz → CP Approval: questionnaire filled
  if (target === 'cp_approval') {
    checks.push(
      { label: 'Анкета-опросник заполнена', passed: project.sales.questionnaire_filled, field: 'questionnaire_filled' },
    );
    const q = project.sales.questionnaire_data;
    if (q?.needs_survey && q.survey_stage === 'before_cp') {
      checks.push(
        { label: 'Обследование объекта проведено', passed: !!project.sales.survey_completed_at, field: 'survey_completed_at' },
      );
    }
  }


  // CP Approval → Supply: contract uploaded + advance paid
  if (target === 'supply') {
    checks.push(
      { label: 'КП сформировано', passed: project.sales.cp_generated, field: 'cp_generated' },
    );
  }

  // Supply → Installation: contract signed
  if (target === 'installation') {
    checks.push(
      { label: 'Договор подписан (скан загружен)', passed: project.sales.contract_file_uploaded, field: 'contract_file_uploaded' },
    );
    if (project.sales.has_advance) {
      checks.push(
        { label: 'Аванс получен', passed: project.sales.advance_payment_confirmed, field: 'advance_payment_confirmed' },
      );
    }
    // Банковская гарантия — обязательное условие подписания контракта
    if (project.sales.bg_required) {
      const bgOk = project.sales.bg_status === 'received' && !!project.sales.bg_file_uploaded;
      checks.push(
        { label: 'Банковская гарантия получена и загружена', passed: bgOk, field: 'bg_status' },
      );
      const bgValid = project.sales.bg_valid_until;
      const contractEnd = project.stage_deadlines?.maintenance || project.deadline;
      if (bgValid && contractEnd) {
        // Срок БГ должен покрывать срок контракта + 1 месяц (44-ФЗ)
        const needUntil = new Date(contractEnd);
        needUntil.setMonth(needUntil.getMonth() + 1);
        checks.push({
          label: 'Срок БГ покрывает срок контракта + 1 месяц',
          passed: new Date(bgValid).getTime() >= needUntil.getTime(),
          field: 'bg_valid_until',
        });
      }
    }
  }


  // Installation (Документы производства) → Mounting (Производство и монтаж)
  if (target === 'mounting') {
    const prod = project.production;
    const requiredDocs = project.sales.required_next_stage_docs || [];
    const docsUploaded = requiredDocs.length === 0 || requiredDocs.every(d => prod.uploaded_docs[d]);
    
    checks.push(
      { label: 'Материалы зарезервированы', passed: prod.materials_reserved, field: 'materials_reserved' },
      { label: 'Документы для подачи заявок подготовлены', passed: prod.application_docs_ready, field: 'application_docs_ready' },
    );
    if (requiredDocs.length > 0) {
      checks.push(
        { label: 'Документы производства загружены', passed: docsUploaded, field: 'uploaded_docs' },
      );
    }
  }

  // Mounting (Производство и монтаж) → Commissioning (Подача заявок)
  if (target === 'commissioning') {
    const impl = project.implementation;
    checks.push(
      { label: 'Фотоотчёт монтажа загружен', passed: impl.installation_photos.length > 0, field: 'installation_photos' },
      { label: 'Акт монтажа подписан', passed: impl.installation_act_uploaded, field: 'installation_act_uploaded' },
      { label: 'Монтажные работы завершены', passed: impl.mounting_complete, field: 'mounting_complete' },
    );
  }

  // Commissioning (Подача заявок) → Handover 112 (Активация каналов): applications approved
  if (target === 'handover_112') {
    const apps = project.applications;
    const hasTuTt = project.sales.questionnaire_data?.has_tu_tt;
    
    checks.push(
      { label: 'Заявка на организацию каналов подана', passed: apps.channel_org_approved, field: 'channel_org_approved' },
      { label: 'Заявка на отключение каналов подана', passed: apps.channel_disconnect_approved, field: 'channel_disconnect_approved' },
    );
    if (!hasTuTt) {
      checks.push(
        { label: 'Заявка на ТУ одобрена', passed: apps.tu_status === 'approved', field: 'tu_status' },
        { label: 'Заявка на ТТ одобрена', passed: apps.tt_status === 'approved', field: 'tt_status' },
      );
    }
  }

  // Handover 112 (Активация) → Documents (Исполнительная документация)
  if (target === 'documents') {
    const impl = project.implementation;
    checks.push(
      { label: 'Монтажные работы завершены', passed: impl.mounting_complete, field: 'mounting_complete' },
      { label: 'План БТИ загружен', passed: impl.bti_plan_file, field: 'bti_plan_file' },
    );
    if (!impl.is_construction) {
      checks.push(
        { label: 'Заявка РСО одобрена', passed: impl.rso_status === 'approved', field: 'rso_status' },
        { label: 'Заявка РСПИ одобрена', passed: impl.rspi_status === 'approved', field: 'rspi_status' },
      );
    } else {
      checks.push(
        { label: 'Договор ТО подготовлен', passed: impl.maintenance_prep_contract, field: 'maintenance_prep_contract' },
      );
    }
  }

  // Documents (Исполнительная документация) → Maintenance (Закрывающие документы)
  if (target === 'maintenance') {
    const ho = project.handover;
    checks.push(
      { label: 'Акт сдачи-приёмки загружен', passed: ho.acceptance_act, field: 'acceptance_act' },
      { label: 'Исполнительный чертёж подготовлен', passed: ho.executive_drawing, field: 'executive_drawing' },
      { label: 'Закрывающие бухгалтерские документы загружены', passed: ho.closing_accounting_docs, field: 'closing_accounting_docs' },
    );
  }

  return {
    canMove: checks.length === 0 || checks.every(c => c.passed),
    checks,
  };
}

export function getColumnIndex(col: KanbanColumn): number {
  return columnOrder.indexOf(col);
}
