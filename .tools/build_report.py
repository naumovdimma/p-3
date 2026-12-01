import textwrap

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

FONT = "Arial"
INK = "1F2A37"
MUTED = "5B6670"
LINE = "D9DEE3"
HEAD_FILL = "1F2A37"

thin = Side(style="thin", color=LINE)
medium = Side(style="medium", color="9AA5B1")

PERIODS = [
    ("1–3 ноября", "01.11.2026 – 03.11.2026"),
    ("7–11 ноября", "07.11.2026 – 11.11.2026"),
    ("14–19 ноября", "14.11.2026 – 19.11.2026"),
    ("21–22 ноября", "21.11.2026 – 22.11.2026"),
    ("26–30 ноября", "26.11.2026 – 30.11.2026"),
]

ROWS = [
    (
        "1–3 ноября",
        "01.11.2026 – 03.11.2026",
        "Coffee Smile OS",
        "1 ноября — шапка и вход сотрудника: выбор рабочей роли, личный PIN, сообщения об ошибках внизу экрана. "
        "3 ноября — разделы «Инвентаризация», «Списания», «Поступления», «Стоп-листы»; доступ к «Поступлениям»; "
        "открытие записи по клику на строку таблицы.",
        110,
        "частично замер",
    ),
    (
        "1–3 ноября",
        "02.11.2026",
        "GIGO Marketplace",
        "Убраны постоянные перезагрузки экранов (каждые 15 и 5 секунд), карточки смен на планшетах, русский календарь, "
        "сохранение переносов строк в описании смены, выбор ИП/ООО и отдельное название точки, ручная проверка ИНН в админке.",
        65,
        "оценка",
    ),
    (
        "1–3 ноября",
        "02.11.2026 – 03.11.2026",
        "Alsma",
        "Instagram: ошибка публикации фото, прокси для изображений, публикация заработала. MAX: идентификатор канала и загрузка фото. "
        "VK: тестовое мини-приложение, перенос загрузки фото на сервер, причина отказа публикации. Ответы заказчику по каналам.",
        110,
        "оценка",
    ),
    (
        "1–3 ноября",
        "03.11.2026",
        "НТК",
        "Разбор присланного PDF с правками и реестр задач; правки в перевозках, заявках, расчётах, сообщениях, финансах, "
        "партнёрской сети; истёкшие предложения; счётчики партнёрской сети; прокрутка широких таблиц; видео 5 секунд 1080p; "
        "памятка по анимации при прокрутке.",
        95,
        "оценка",
    ),
    (
        "7–11 ноября",
        "09.11.2026",
        "Coffee Smile OS",
        "Новый вход в кассу: сотрудник → рабочая роль → личный PIN, блокировка экрана, переходы по роли.",
        50,
        "оценка",
    ),
    (
        "7–11 ноября",
        "09.11.2026 – 11.11.2026",
        "Coffee Smile OS",
        "Права на всех страницах (146 тестов), «Меню и номенклатура», табель.",
        130,
        "оценка",
    ),
    (
        "7–11 ноября",
        "09.11.2026",
        "НТК",
        "11 пунктов правок по кабинету и план этапов работ.",
        90,
        "оценка",
    ),
    (
        "7–11 ноября",
        "10.11.2026 – 11.11.2026",
        "НТК",
        "Разделение версий документов по заявке и корректная выгрузка по перевозке; 249 тестов; PDF-отчёт заказчику; "
        "блок «Услуга в цифрах» на пяти страницах услуг.",
        150,
        "оценка",
    ),
    (
        "7–11 ноября",
        "10.11.2026 – 11.11.2026",
        "GIGO Marketplace",
        "Бейджи без лишних иконок, ваши иконки VK и Telegram, диагностика белого экрана превью, кнопка «Зарегистрироваться» "
        "над «Войти», разбор домена и парковки сайта.",
        120,
        "оценка",
    ),
    (
        "7–11 ноября",
        "10.11.2026 – 11.11.2026",
        "Alsma",
        "Instagram: оценка качества фото, прокси, публикация; Mango: ошибка доступа к сервису; MAX: диалоги и сортировка.",
        80,
        "оценка",
    ),
    (
        "14–19 ноября",
        "16.11.2026 – 19.11.2026",
        "НТК",
        "Сайт: ролик в первом экране и тонирующий слой; страница «О компании»; кнопка «Предварительный расчёт» и поле описания; "
        "разбор документа с правками от 17 ноября; промпт для видео над рекой.",
        300,
        "оценка",
    ),
    (
        "14–19 ноября",
        "17.11.2026 – 19.11.2026",
        "Coffee Smile OS",
        "«Лояльность», «Контроль качества», «Интеграции», главная-дашборд, аналитика на 7 вкладок, «Пригласи друга», профиль "
        "(17 ноября — 19 задач, 18 ноября — 7 задач).",
        310,
        "частично замер",
    ),
    (
        "14–19 ноября",
        "19.11.2026",
        "P-3 Group",
        "Разбор конвертации лида в проект и вариантов переноса КП, предложение решения. Код не меняли.",
        20,
        "оценка",
    ),
    (
        "26–30 ноября",
        "26.11.2026 – 27.11.2026",
        "Coffee Smile OS",
        "Карточка товара-«сторис», сиропы и БЖУ, анимация раскрытия, нижняя плашка корзины, прототип корзины, отказ от «Кофепасс» "
        "и фото на чеке, отказ от нижнего меню, выбор кофейни на карте, верхний слайд, «Поделиться», модалка акции, "
        "чистка неиспользуемых страниц.",
        480,
        "частично замер",
    ),
    (
        "26–30 ноября",
        "30.11.2026",
        "Coffee Smile OS",
        "Профиль, история заказов, электронный чек, экран заказа с этапами и отзывом, бонусы с QR, карточка «Кофебокс», "
        "карточка напитка без тега.",
        225,
        "замер",
    ),
    (
        "26–30 ноября",
        "27.11.2026",
        "GIGO Marketplace",
        "Разбор сайта и приложения, юридические тексты (политика, cookies, соглашение, удаление аккаунта), SEO, sitemap, статьи, "
        "подвал, мобильная вёрстка 320 px, сводка по Метрике.",
        180,
        "оценка",
    ),
    (
        "26–30 ноября",
        "30.11.2026",
        "GIGO Marketplace",
        "9 целей Метрики в коде и документации (9 из 9 тестов), safe-area для iPhone, диагностика AppMetrica, обязательные поля, "
        "блокировка пользователя и экран блокировки при входе.",
        135,
        "оценка",
    ),
    (
        "26–30 ноября",
        "26.11.2026",
        "НТК",
        "Видео для первого экрана и клипы, правки по вагонам и ливрее, блок «Команда», профиль Горячевского, «О компании», "
        "генерации Gemini/FLUX/Kling, разбор сбоя видеосервиса и цен моделей; убраны лишние ссылки на согласия в заявке и резюме.",
        180,
        "оценка",
    ),
]

PROJECTS = ["Coffee Smile OS", "GIGO Marketplace", "Alsma", "НТК", "P-3 Group"]

NO_WORK = [
    ("Анкета p-3", "Сентябрь 2026", "В ноябре сообщений и задач нет."),
    ("Высота — история восхождения", "26–30 октября 2026", "В ноябре сообщений и задач нет."),
    ("Привратник", "21–27 октября 2026", "В ноябре сообщений и задач нет."),
    ("RuYou — Digital Playground", "12 и 20 ноября 2026", "Работы были вне запрошенных периодов."),
    (
        "P-3 Group",
        "23–25 ноября 2026",
        "В запрошенные периоды попал только разбор 19 ноября; лид → проект и конструктор КП — 23–25 ноября.",
    ),
]

NOTES = [
    "Время: «замер» — по журналу задач, «частично замер» — часть задач замерена, часть оценена, «оценка» — по длительности рабочих сессий.",
    "Все правки остались в предпросмотре. На рабочие сайты вышли только правки Alsma по каналам 2–3 ноября.",
    "GIGO: AppMetrica не получает данные — нужен API-ключ и новая сборка приложения; Метрика работает.",
    "21–22 ноября — выходные, работ не было ни в одном проекте.",
    "23–25 ноября (около 9 часов работ) в отчёт не входят: этих дней нет в запрошенных периодах.",
]


def header_row(ws, row, headers, widths):
    for col, (title, width) in enumerate(zip(headers, widths), start=1):
        cell = ws.cell(row=row, column=col, value=title)
        cell.font = Font(name=FONT, size=9, bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=HEAD_FILL)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = Border(left=Side(style="thin", color=HEAD_FILL), right=Side(style="thin", color="FFFFFF"))
        ws.column_dimensions[get_column_letter(col)].width = width
    ws.row_dimensions[row].height = 30


def build():
    wb = Workbook()
    detail = wb.active
    detail.title = "По периодам"
    summary = wb.create_sheet("Сводка", 0)
    absent = wb.create_sheet("Где работ не было")

    # ---------- Сводка ----------
    summary.sheet_view.showGridLines = False
    summary.column_dimensions["A"].width = 26
    summary.column_dimensions["B"].width = 46
    summary.column_dimensions["C"].width = 14
    summary.column_dimensions["D"].width = 16
    summary.column_dimensions["E"].width = 14

    title = summary["A1"]
    title.value = "Работа по проектам за ноябрь 2026"
    title.font = Font(name=FONT, size=16, bold=True, color=INK)
    summary.row_dimensions[1].height = 24

    sub = summary["A2"]
    sub.value = (
        "Запрошенные периоды: 1–3, 7–11, 14–19, 21–22 и 26–30 ноября. "
        "Проекты: Coffee Smile OS, GIGO Marketplace, Alsma, НТК, P-3 Group, RuYou, Высота, Привратник, Анкета p-3."
    )
    sub.font = Font(name=FONT, size=9, color=MUTED)
    sub.alignment = Alignment(wrap_text=True, vertical="top")
    summary.merge_cells("A2:E2")
    summary.row_dimensions[2].height = 28
    summary["A2"].border = Border(bottom=Side(style="medium", color="9AA5B1"))

    period_total = {}
    for period, _ in PERIODS:
        period_total[period] = sum(r[4] for r in ROWS if r[0] == period)
    grand = sum(period_total.values())
    project_total = {p: sum(r[4] for r in ROWS if r[2] == p) for p in PROJECTS}

    summary["A4"].value = "Итоги по периодам"
    summary["A4"].font = Font(name=FONT, size=11, bold=True, color=INK)

    header_row(summary, 5, ["Период", "Даты", "Минуты", "Часы", "Доля"], [26, 30, 14, 16, 14])
    row = 6
    for period, dates in PERIODS:
        minutes = period_total[period]
        values = [period, dates, minutes, round(minutes / 60, 1), (minutes / grand if grand else 0)]
        for col, value in enumerate(values, start=1):
            cell = summary.cell(row=row, column=col, value=value)
            cell.font = Font(name=FONT, size=10, color=INK)
            cell.border = Border(bottom=thin)
            if col >= 3:
                cell.alignment = Alignment(horizontal="right", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")
        summary.cell(row=row, column=3).number_format = "#,##0"
        summary.cell(row=row, column=4).number_format = '0.0" ч"'
        summary.cell(row=row, column=5).number_format = "0.0%"
        row += 1

    total_row = row
    for col, value in enumerate(["Итого", "", grand, round(grand / 60, 1), 1.0], start=1):
        cell = summary.cell(row=total_row, column=col, value=value)
        cell.font = Font(name=FONT, size=10, bold=True, color=INK)
        cell.border = Border(top=medium)
        cell.alignment = Alignment(horizontal="right" if col >= 3 else "left", vertical="center")
    summary.cell(row=total_row, column=3).number_format = "#,##0"
    summary.cell(row=total_row, column=4).number_format = '0.0" ч"'
    summary.cell(row=total_row, column=5).number_format = "0.0%"

    row = total_row + 3
    summary.cell(row=row, column=1, value="Итоги по проектам").font = Font(name=FONT, size=11, bold=True, color=INK)
    header_row(summary, row + 1, ["Проект", "Периоды с работой", "Минуты", "Часы", "Доля"], [26, 46, 14, 16, 14])

    periods_by_project = {}
    for r in ROWS:
        periods_by_project.setdefault(r[2], [])
        if r[0] not in periods_by_project[r[2]]:
            periods_by_project[r[2]].append(r[0])

    row += 2
    for project in sorted(PROJECTS, key=lambda p: -project_total[p]):
        minutes = project_total[project]
        values = [
            project,
            ", ".join(periods_by_project.get(project, [])),
            minutes,
            round(minutes / 60, 1),
            (minutes / grand if grand else 0),
        ]
        for col, value in enumerate(values, start=1):
            cell = summary.cell(row=row, column=col, value=value)
            cell.font = Font(name=FONT, size=10, color=INK)
            cell.border = Border(bottom=thin)
            cell.alignment = Alignment(
                horizontal="right" if col >= 3 else "left", vertical="center", wrap_text=col == 2
            )
        summary.cell(row=row, column=3).number_format = "#,##0"
        summary.cell(row=row, column=4).number_format = '0.0" ч"'
        summary.cell(row=row, column=5).number_format = "0.0%"
        summary.row_dimensions[row].height = 28
        row += 1

    for col, value in enumerate(["Итого", "", grand, round(grand / 60, 1), 1.0], start=1):
        cell = summary.cell(row=row, column=col, value=value)
        cell.font = Font(name=FONT, size=10, bold=True, color=INK)
        cell.border = Border(top=medium)
        cell.alignment = Alignment(horizontal="right" if col >= 3 else "left", vertical="center")
    summary.cell(row=row, column=3).number_format = "#,##0"
    summary.cell(row=row, column=4).number_format = '0.0" ч"'
    summary.cell(row=row, column=5).number_format = "0.0%"
    row += 1

    row += 2
    summary.cell(row=row, column=1, value="Как считать").font = Font(name=FONT, size=11, bold=True, color=INK)
    row += 1
    for note in NOTES:
        cell = summary.cell(row=row, column=1, value=note)
        cell.font = Font(name=FONT, size=9, color=MUTED)
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        summary.merge_cells(start_row=row, start_column=1, end_row=row, end_column=5)
        summary.row_dimensions[row].height = 16 if len(note) < 110 else 28
        row += 1

    summary.page_setup.orientation = "landscape"
    summary.page_setup.fitToWidth = 1
    summary.page_setup.fitToHeight = 0
    summary.sheet_properties.pageSetUpPr.fitToPage = True

    # ---------- По периодам ----------
    detail.sheet_view.showGridLines = False
    headers = ["Период", "Даты", "Проект", "Что сделали", "Минуты", "Время", "Точность"]
    widths = [16, 21, 21, 78, 10, 9, 15]
    header_row(detail, 1, headers, widths)

    r = 2
    previous_period = None
    for period, dates, project, what, minutes, accuracy in ROWS:
        values = [period, dates, project, what, minutes, minutes / 1440, accuracy]
        for col, value in enumerate(values, start=1):
            cell = detail.cell(row=r, column=col, value=value)
            cell.font = Font(name=FONT, size=9, color=INK)
            cell.alignment = Alignment(
                horizontal="right" if col in (5, 6) else "left",
                vertical="top",
                wrap_text=col in (2, 3, 4, 7),
            )
            cell.border = Border(
                bottom=thin,
                top=medium if (col == 1 and period != previous_period) else None,
            )
        detail.cell(row=r, column=5).number_format = "#,##0"
        detail.cell(row=r, column=6).number_format = "[h]:mm"
        lines = max(
            len(textwrap.wrap(what, width=74)),
            len(textwrap.wrap(dates, width=19)),
            len(textwrap.wrap(project, width=19)),
        )
        detail.row_dimensions[r].height = max(16, lines * 12 + 4)
        previous_period = period
        r += 1

    total_r = r
    for col, value in enumerate(["Итого", "", "", "", grand, grand / 1440, ""], start=1):
        cell = detail.cell(row=total_r, column=col, value=value)
        cell.font = Font(name=FONT, size=9, bold=True, color=INK)
        cell.border = Border(top=medium)
        cell.alignment = Alignment(horizontal="right" if col in (5, 6) else "left", vertical="center")
    detail.cell(row=total_r, column=5).number_format = "#,##0"
    detail.cell(row=total_r, column=6).number_format = "[h]:mm"
    detail.row_dimensions[total_r].height = 18

    detail.freeze_panes = "D2"
    detail.auto_filter.ref = f"A1:G{total_r - 1}"
    detail.page_setup.orientation = "landscape"
    detail.page_setup.fitToWidth = 1
    detail.page_setup.fitToHeight = 0
    detail.sheet_properties.pageSetUpPr.fitToPage = True
    detail.print_title_rows = "1:1"

    # ---------- Где работ не было ----------
    absent.sheet_view.showGridLines = False
    header_row(absent, 1, ["Проект", "Последняя активность", "Комментарий"], [32, 24, 78])
    r = 2
    for project, last, comment in NO_WORK:
        for col, value in enumerate([project, last, comment], start=1):
            cell = absent.cell(row=r, column=col, value=value)
            cell.font = Font(name=FONT, size=10, color=INK)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            cell.border = Border(bottom=thin)
        lines = max(
            len(textwrap.wrap(comment, width=74)),
            len(textwrap.wrap(project, width=30)),
        )
        absent.row_dimensions[r].height = max(17, lines * 13 + 4)
        r += 1

    absent.page_setup.orientation = "landscape"
    absent.page_setup.fitToWidth = 1
    absent.sheet_properties.pageSetUpPr.fitToPage = True

    path = "Отчёт_работа_по_проектам_2026-11.xlsx"
    wb.save(path)
    print("saved", path, "rows", len(ROWS), "total_minutes", grand)


if __name__ == "__main__":
    build()
