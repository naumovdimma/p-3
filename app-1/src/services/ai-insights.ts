import type { Project } from '@/types/project';
import type { AIInsight } from '@/types/ai-assistant';

export function generateInsights(project: Project): AIInsight[] {
  const insights: AIInsight[] = [];
  const col = project.column;

  // ── INCOMING ──
  if (col === 'incoming') {
    if (!project.sales.survey_date) {
      insights.push({
        id: 'incoming_no_survey', level: 'info', title: 'Замер не назначен',
        problem: 'Дата выезда на замер не указана.', solution: 'Назначьте дату выезда инженера для осмотра объекта.',
      });
    }
  }

  // ── SALES QUIZ ──
  if (col === 'sales_quiz') {
    if (!project.sales.questionnaire_filled) {
      insights.push({
        id: 'quiz_not_filled', level: 'warning', title: 'Анкета не заполнена',
        problem: 'Без данных анкеты невозможно сгенерировать КП.', solution: 'Заполните анкету-квиз для разблокировки генерации КП.',
        actionLabel: 'Открыть анкету', actionId: 'open_quiz',
      });
    }
    if (project.sales.questionnaire_data?.needs_survey && !project.sales.installer_requested) {
      insights.push({
        id: 'quiz_installer_needed', level: 'info', title: 'Нужен монтажник для обследования',
        problem: 'По анкете требуется обследование, но заявка на монтажника не отправлена.',
        solution: 'Отправьте заявку на назначение монтажника.',
      });
    }
    if (project.sales.installer_requested && !project.sales.installer_assigned_id) {
      insights.push({
        id: 'quiz_installer_pending', level: 'warning', title: 'Ожидание назначения монтажника',
        problem: 'Заявка отправлена, начальник ещё не назначил ответственного.',
        solution: 'Свяжитесь с начальником монтажников.',
      });
    }
    if (project.sales.installer_crew_document_ready && !project.sales.installer_crew_document_sent) {
      insights.push({
        id: 'quiz_crew_doc', level: 'info', title: 'Список сотрудников не отправлен',
        problem: 'Документ сформирован, но не отправлен клиенту.',
        solution: 'Отправьте список сотрудников заказчику.',
      });
    }
  }

  // ── CP APPROVAL ──
  if (col === 'cp_approval') {
    if (project.sales.contract_status === 'client' && !project.sales.legal_checked) {
      insights.push({
        id: 'cp_legal_risk', level: 'critical', title: 'Договор заказчика без проверки',
        problem: 'Форма договора заказчика, но юридическая проверка не пройдена.',
        solution: 'Запросите юриста для анализа рискованных пунктов.',
        actionLabel: 'Анализ договора', actionId: 'analyze_contract',
      });
    }
    if (project.sales.cp_generated && project.sales.cp_status !== 'sent') {
      insights.push({
        id: 'cp_not_sent', level: 'info', title: 'КП готово, но не отправлено',
        problem: 'Коммерческое предложение сгенерировано, но не отправлено.',
        solution: 'Отправьте КП заказчику.', actionLabel: 'Отметить как отправленное', actionId: 'mark_cp_sent',
      });
    }
    if (project.sales.leads_source === 'auction') {
      insights.push({
        id: 'cp_auction', level: 'info', title: 'Источник: Аукцион',
        problem: 'Тендерные проекты требуют точного соответствия ТЗ.', solution: 'Проверьте бюджет и оборудование по конкурсной документации.',
      });
    }
    if (!project.sales.advance_paid && project.sales.contract_status !== 'none') {
      insights.push({
        id: 'cp_no_advance', level: 'warning', title: 'Аванс не получен',
        problem: 'Договор оформлен, но предоплата не поступила.', solution: 'Уточните сроки оплаты у клиента.',
      });
    }
  }

  // ── SUPPLY ──
  if (col === 'supply') {
    const deficit = project.supply.equipment_list.filter(eq => eq.stock_available !== null && eq.stock_available < eq.quantity && !eq.reserved);
    if (deficit.length > 0) {
      insights.push({
        id: 'supply_deficit', level: 'critical', title: `Дефицит: ${deficit.map(e => e.name).join(', ')}`,
        problem: `${deficit.length} позиций с недостаточным остатком.`, solution: 'Отправьте запрос на закупку или найдите альтернативы.',
        actionLabel: 'Найти альтернативы', actionId: 'find_alternatives',
      });
    }
    const pendingInvoices = project.supply.supplier_requests.filter(r => r.status === 'requested');
    if (pendingInvoices.length > 0) {
      insights.push({
        id: 'supply_pending', level: 'warning', title: `Ожидание ${pendingInvoices.length} счёт(ов)`,
        problem: 'Запросы отправлены, счета не получены.', solution: 'Свяжитесь с поставщиками.',
      });
    }
    if (!project.supply.logistics_assignee_id) {
      insights.push({
        id: 'supply_no_logist', level: 'warning', title: 'Логист не назначен',
        problem: 'Ответственный за логистику не указан.', solution: 'Назначьте логиста.',
      });
    }
  }

  // ── INSTALLATION ──
  if (col === 'installation') {
    if (!project.implementation.site_confirmed) {
      insights.push({
        id: 'install_site', level: 'warning', title: 'Объект не подтверждён',
        problem: 'Готовность площадки не подтверждена.', solution: 'Подтвердите готовность объекта.',
      });
    }
    if (project.implementation.installation_photos.length < 3) {
      insights.push({
        id: 'install_few_photos', level: 'info', title: `Мало фото (${project.implementation.installation_photos.length}/3)`,
        problem: 'Требуется минимум 3 фотографии.', solution: 'Загрузите фото монтажных работ.',
      });
    }
    if (project.implementation.supervisor_status === 'rejected') {
      insights.push({
        id: 'install_rejected', level: 'critical', title: 'Супервайзер отклонил работы',
        problem: 'Начальник отклонил результат монтажа.', solution: `Устраните замечания: "${project.implementation.supervisor_remarks || 'не указаны'}"`,
      });
    }
  }

  // ── COMMISSIONING ──
  if (col === 'commissioning') {
    if (project.implementation.ip_address && project.implementation.isp_status === 'inactive') {
      insights.push({
        id: 'comm_ip_offline', level: 'critical', title: 'IP заполнен, порт Offline',
        problem: 'IP-адрес заполнен, но провайдер неактивен.', solution: 'Проверьте настройки или свяжитесь с провайдером.',
      });
    }
    if (project.implementation.signal_test_result === 'fail') {
      insights.push({
        id: 'comm_signal_fail', level: 'critical', title: 'Тест сигнала не пройден',
        problem: 'Первичный тест не прошёл. Переход заблокирован.', solution: 'Проведите диагностику канала связи.',
      });
    }
  }

  // ── HANDOVER 112 ──
  if (col === 'handover_112') {
    if (project.handover.submission_112_date) {
      const submitted = new Date(project.handover.submission_112_date);
      const diffDays = Math.ceil((Date.now() - submitted.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays > 3 && project.handover.submission_112_status === 'pending') {
        insights.push({
          id: 'handover_delay', level: 'warning', title: 'Задержка ответа от 112',
          problem: `Прошло ${diffDays} дней с момента подачи заявки.`, solution: 'Свяжитесь с мониторинговым центром.',
        });
      }
    }
    if (!project.handover.client_present && project.handover.signal_confirmed) {
      insights.push({
        id: 'handover_no_client', level: 'warning', title: 'Заказчик не присутствует',
        problem: 'Сигнал подтверждён, но заказчик не был при приёмке.', solution: 'Организуйте визит заказчика.',
      });
    }
  }

  // ── DOCUMENTS ──
  if (col === 'documents') {
    const docsComplete = project.handover.doc_monitoring_contract && project.handover.doc_maintenance_contract && project.handover.doc_pnr_acts;
    if (!docsComplete) {
      const missing: string[] = [];
      if (!project.handover.doc_monitoring_contract) missing.push('Договор мониторинга');
      if (!project.handover.doc_maintenance_contract) missing.push('Договор ТО');
      if (!project.handover.doc_pnr_acts) missing.push('Акты ПНР');
      insights.push({
        id: 'docs_missing', level: 'warning', title: `Не хватает ${missing.length} документов`,
        problem: `Отсутствуют: ${missing.join(', ')}.`, solution: 'Загрузите недостающие документы.',
      });
    }
    if (!project.handover.final_payment_received) {
      insights.push({
        id: 'docs_no_payment', level: 'warning', title: 'Финальная оплата не получена',
        problem: 'Оплата от заказчика не подтверждена.', solution: 'Уточните статус оплаты.',
      });
    }
  }

  // ── MAINTENANCE ──
  if (col === 'maintenance') {
    if (project.maintenance.monitoring_connection === 'offline') {
      insights.push({
        id: 'maint_offline', level: 'critical', title: 'Мониторинг OFFLINE!',
        problem: 'Соединение потеряно. Объект без защиты.', solution: 'Создайте аварийную заявку.',
        actionLabel: 'Создать заявку', actionId: 'create_service_request',
      });
    }
    const debts = project.maintenance.payment_history.filter(p => p.status === 'debt');
    if (debts.length >= 2) {
      insights.push({
        id: 'maint_debt', level: 'critical', title: `Задолженность: ${debts.length} мес.`,
        problem: `Не оплачено ${debts.length} месяцев. Сумма: ${debts.reduce((s, d) => s + d.amount, 0).toLocaleString('ru')} ₽.`,
        solution: 'Отправьте письмо о приостановке.', actionLabel: 'Сформировать письмо', actionId: 'generate_debt_letter',
      });
    } else if (debts.length === 1) {
      insights.push({
        id: 'maint_debt_1', level: 'warning', title: 'Задолженность: 1 мес.',
        problem: `Не оплачен ${debts[0].month}. Сумма: ${debts[0].amount.toLocaleString('ru')} ₽.`, solution: 'Отправьте напоминание.',
      });
    }
    if (project.maintenance.next_service_date) {
      const nextDate = new Date(project.maintenance.next_service_date);
      const diffDays = Math.ceil((nextDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 3 && diffDays >= 0) {
        insights.push({
          id: 'maint_service_soon', level: 'info', title: 'Плановое ТО через ' + diffDays + ' дн.',
          problem: `Следующее обслуживание на ${nextDate.toLocaleDateString('ru')}.`, solution: 'Подтвердите визит инженера.',
        });
      }
    }
  }

  return insights;
}

export function getCriticalCount(project: Project): number {
  return generateInsights(project).filter(i => i.level === 'critical').length;
}
