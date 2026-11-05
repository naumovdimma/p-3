import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { R3_COMPANY, R3_MARGIN, registerR3Fonts } from './pdf/r3-cp-layout';
import { R3_LOGO_PNG, R3_SEAL_JPG } from './assets/r3-brand';
import type { Project, Employee, EmployeeRole } from '@/types/project';

const ROLE_LABELS: Record<EmployeeRole, string> = {
  director: 'Директор',
  deputy_director: 'Зам. директора',
  chief_accountant: 'Главный бухгалтер',
  tech_director: 'Технический директор',
  admin: 'Администратор',
  agent: 'Агент',
  head_manager: 'Главный менеджер',
  object_manager: 'Менеджер объекта',
  engineer: 'Инженер-монтажник',
  designer: 'Проектировщик',
  supply: 'Снабжение',
  accountant: 'Бухгалтер',
  tender_specialist: 'Тендерный специалист',
  commissioning_engineer: 'Инженер ПНР',
  service_engineer: 'Сервисная служба',
  installation_team: 'Монтажная бригада',
};

export interface CrewMember {
  role: string;
  name: string;
  phone: string;
  email: string;
}

function collectCrew(project: Project): CrewMember[] {
  const crew: CrewMember[] = [];
  const seen = new Set<string>();

  const push = (emp: Employee | undefined, roleLabel: string) => {
    if (!emp || !emp.id) return;
    const key = `${emp.id}:${roleLabel}`;
    if (seen.has(key)) return;
    seen.add(key);
    crew.push({
      role: roleLabel,
      name: emp.name,
      phone: emp.phone || '—',
      email: emp.email || '—',
    });
  };

  const a = project.assignees;
  push(a.head_manager, ROLE_LABELS.head_manager);
  push(a.object_manager, ROLE_LABELS.object_manager);
  push(a.engineer, ROLE_LABELS.engineer);
  push(a.designer, ROLE_LABELS.designer);
  push(a.supply, ROLE_LABELS.supply);
  push(a.accountant, ROLE_LABELS.accountant);

  // Installer (if assigned via SalesQuiz workflow but not yet in assignees.engineer)
  if (project.sales.installer_assigned_id && project.sales.installer_assigned_name) {
    const key = `${project.sales.installer_assigned_id}:${ROLE_LABELS.engineer}`;
    if (!seen.has(key)) {
      seen.add(key);
      crew.push({
        role: ROLE_LABELS.engineer,
        name: project.sales.installer_assigned_name,
        phone: '—',
        email: '—',
      });
    }
  }

  return crew;
}

const MONTH_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const ruDate = (d: Date) => `${d.getDate()} ${MONTH_GEN[d.getMonth()]} ${d.getFullYear()} г.`;

/** Фирменная шапка бланка R-3 ГРУП: логотип слева, реквизиты справа, дата и номер. */
function drawLetterhead(doc: jsPDF, docNumber: string): number {
  const pageW = doc.internal.pageSize.getWidth();
  let y = 16;

  doc.addImage(R3_LOGO_PNG, 'PNG', R3_MARGIN, y, 30, 20.7);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(R3_COMPANY.name, pageW - R3_MARGIN, y + 4, { align: 'right' });

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8.5);
  const info = [
    `ОГРН ${R3_COMPANY.ogrn}; ИНН ${R3_COMPANY.inn}; КПП ${R3_COMPANY.kpp}`,
    ...R3_COMPANY.addressLines,
    `e-mail: ${R3_COMPANY.email}; тел.: ${R3_COMPANY.phone}`,
  ];
  let hy = y + 9;
  info.forEach((line) => {
    doc.text(line, pageW - R3_MARGIN, hy, { align: 'right' });
    hy += 4.2;
  });
  y = Math.max(y + 24, hy) + 4;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(R3_MARGIN, y, pageW - R3_MARGIN, y);
  y += 8;

  doc.setFontSize(9);
  doc.text(`${ruDate(new Date())}   № ${docNumber}`, R3_MARGIN, y);
  return y + 10;
}

export function generateCrewListPdf(project: Project, overrideCrew?: CrewMember[]): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerR3Fonts(doc);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - R3_MARGIN * 2;

  let y = drawLetterhead(doc, `${project.request_number || project.id}-СС`);

  // Заголовок
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text('СПИСОК СОТРУДНИКОВ ПО ПРОЕКТУ', pageW / 2, y, { align: 'center' });
  y += 10;

  // Сведения об объекте
  autoTable(doc, {
    startY: y,
    margin: { left: R3_MARGIN, right: R3_MARGIN },
    body: [
      ['Объект', project.title || '—'],
      ['Адрес', project.address || '—'],
      ['Заказчик', project.client_name || '—'],
    ] as [string, string][],
    theme: 'grid',
    styles: { font: 'Roboto', fontSize: 9.5, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 40, fontStyle: 'bold' } },
  });
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;

  // Вводный абзац
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  const intro =
    'Уважаемый Заказчик! Информируем Вас о составе сотрудников, которые будут привлечены для выполнения работ по объекту. Просим обеспечить им допуск на территорию объекта.';
  const introLines = doc.splitTextToSize(intro, contentW);
  doc.text(introLines, R3_MARGIN, y);
  y += introLines.length * 5 + 5;

  const crew = overrideCrew && overrideCrew.length > 0 ? overrideCrew : collectCrew(project);

  if (crew.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(150, 50, 50);
    doc.text('Сотрудники по проекту ещё не назначены.', R3_MARGIN, y);
    y += 10;
    doc.setTextColor(0, 0, 0);
  } else {
    autoTable(doc, {
      startY: y,
      head: [['№', 'Должность', 'Ф.И.О.', 'Телефон', 'E-mail']],
      body: crew.map((m, i) => [String(i + 1), m.role, m.name, m.phone, m.email]),
      theme: 'grid',
      styles: { font: 'Roboto', fontSize: 9, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: [0, 0, 0] },
      headStyles: { fillColor: [217, 217, 217], textColor: [0, 0, 0], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 42 },
        2: { cellWidth: 48 },
        3: { cellWidth: 28 },
      },
      margin: { left: R3_MARGIN, right: R3_MARGIN },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  }

  // Блок подписи с печатью
  if (y + 50 > pageH - 15) {
    doc.addPage();
    y = 20;
  }
  const sealW = 42;
  doc.addImage(R3_SEAL_JPG, 'JPEG', pageW / 2 - sealW / 2, y - 4, sealW, sealW * 0.895);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(R3_COMPANY.signerTitle, R3_MARGIN, y + 12);
  let ny = y + 12;
  for (const part of R3_COMPANY.signerName) {
    doc.text(part, pageW - R3_MARGIN - 32, ny);
    ny += 5.5;
  }

  // Подвал
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.text(
    `Документ сформирован автоматически. ${R3_COMPANY.name}`,
    pageW / 2,
    pageH - 12,
    { align: 'center' },
  );

  return doc.output('blob');
}

export function downloadCrewListPdf(project: Project, overrideCrew?: CrewMember[]) {
  const blob = generateCrewListPdf(project, overrideCrew);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Список_сотрудников_${project.request_number || project.id}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
