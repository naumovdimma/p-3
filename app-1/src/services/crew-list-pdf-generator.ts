import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ROBOTO_REGULAR } from './fonts/roboto-regular';
import { ROBOTO_BOLD } from './fonts/roboto-bold';
import type { Project, Employee, EmployeeRole } from '@/types/project';

const ROLE_LABELS: Record<EmployeeRole, string> = {
  head_manager: 'Главный менеджер',
  object_manager: 'Менеджер объекта',
  engineer: 'Инженер-монтажник',
  designer: 'Проектировщик',
  supply: 'Снабжение',
  accountant: 'Бухгалтер',
};

function registerFonts(doc: jsPDF) {
  doc.addFileToVFS('Roboto-Regular.ttf', ROBOTO_REGULAR);
  doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
  doc.addFileToVFS('Roboto-Bold.ttf', ROBOTO_BOLD);
  doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
  doc.setFont('Roboto', 'normal');
}

interface CrewMember {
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

export function generateCrewListPdf(project: Project): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerFonts(doc);

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 20;
  const today = new Date().toLocaleDateString('ru-RU');
  let y = 20;

  // Header
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text('P-3', margin, y);

  doc.setFontSize(16);
  doc.setTextColor(30, 30, 30);
  doc.text('Список сотрудников по проекту', pageW / 2, y, { align: 'center' });
  y += 8;

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text(`№ ${project.request_number}  от ${today}`, pageW / 2, y, { align: 'center' });
  y += 10;

  doc.setDrawColor(200, 200, 200);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  // Project info
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.text('Объект', margin, y);
  y += 5;

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(60, 60, 60);
  doc.text(project.title || '—', margin, y);
  y += 5;
  doc.text(project.address || '—', margin, y);
  y += 5;
  doc.text(`Заказчик: ${project.client_name || '—'}`, margin, y);
  y += 8;

  // Intro
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(60, 60, 60);
  const intro = 'Уважаемый Заказчик! Информируем Вас о составе сотрудников, которые будут привлечены для выполнения работ по объекту. Просим обеспечить им допуск на территорию объекта.';
  const introLines = doc.splitTextToSize(intro, pageW - margin * 2);
  doc.text(introLines, margin, y);
  y += introLines.length * 5 + 4;

  // Crew table
  const crew = collectCrew(project);

  if (crew.length === 0) {
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(150, 50, 50);
    doc.text('Сотрудники по проекту ещё не назначены.', margin, y);
  } else {
    autoTable(doc, {
      startY: y,
      head: [['№', 'Должность', 'ФИО', 'Телефон', 'E-mail']],
      body: crew.map((m, i) => [String(i + 1), m.role, m.name, m.phone, m.email]),
      styles: { font: 'Roboto', fontSize: 9, cellPadding: 2.5, textColor: [40, 40, 40] },
      headStyles: { fillColor: [240, 240, 245], textColor: [30, 30, 30], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 250, 252] },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 40 },
        2: { cellWidth: 50 },
        3: { cellWidth: 30 },
      },
      margin: { left: margin, right: margin },
    });
    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    y += 10;
  }

  // Footer
  const footY = doc.internal.pageSize.getHeight() - 20;
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(150, 150, 150);
  doc.text('Документ сформирован автоматически системой P-3', pageW / 2, footY, { align: 'center' });

  return doc.output('blob');
}

export function downloadCrewListPdf(project: Project) {
  const blob = generateCrewListPdf(project);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Список_сотрудников_${project.request_number || project.id}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
