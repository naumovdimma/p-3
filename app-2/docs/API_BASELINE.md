# API baseline и границы авторизации

Зафиксировано 28 августа 2026 года для development. Production не изменялся.

## Публичные маршруты

- `GET /api/health` — проверка процесса и подключения к БД (`ok`, `db`).
- `POST /api/auth/login` — выдача Bearer-токена при валидных учётных данных.
- `OPTIONS /api/*` — CORS preflight.

## Защищённые маршруты

`/api/auth/me`, `/api/auth/change-password`, REST-ресурсы проектов,
лидов, задач, комментариев, файлов, object-passport, monthly-project,
monthly-service-cycle, project-assignee, project-timeline, а также chat и
notifications требуют `Authorization: Bearer <token>`. Проверка выполняется
до контроллера в `BaseApiController`; отсутствие/ошибка токена — `401`,
неподходящая роль — `403`.

## Фактическая матрица

Полная матрица ролей находится в `backend/services/AuthorizationService.php`.
На этом срезе доступ к сущностям ограничен подтверждёнными ролями, а не
назначениями: код не подтверждает единое правило ownership для всех доменных
объектов. Поэтому assignment-only фильтрация намеренно не выдумана. Чаты
дополнительно проверяют членство, а изменение состава/удаление выполняет
только участник с ролью `owner`. Notifications всегда фильтруются по
`user_id` текущего пользователя.

## Миграции и схема

Доступные миграции находятся в `console/migrations/app`. Их порядок можно
получить без изменения БД командой:

```sh
sh yii migrate/history --interactive=0
```

До этапа 4 baseline development содержал 12 `monthly_project`, 8
`monthly_service_cycle`, 58 `task_status_override`, 4 `task` и 20
`monthly_address`. В схеме отсутствовали lifecycle/billing-поля monthly,
поля `deadline`, `subtasks`, `attachments` override; существовали FK
`fk_timeline_project` и `fk_task_project`.

В development применены только `m260820_000001_extend_task_override`,
`m260821_000001_monthly_lifecycle`, `m260821_000002_monthly_billing` и
`m260826_000001_task_allow_monthly_project`. После применения counts
остались 12/8/58; новые колонки и lifecycle index проверены через
`information_schema`/`pg_indexes`. Данные не удалялись. Стандартный rollback
возможен только после backup и отдельного подтверждения: lifecycle/billing
rollback удаляет добавленные колонки, а возврат FK task требует проверки
orphan monthly tasks.

`syncAddresses()` выполняется в одной транзакции с изменением
monthly-project; ошибка адреса откатывает обе части. Production не изменён:
применение этих миграций в production требует самостоятельного подтверждения.

## Воспроизводимая проверка

```sh
API_BASE=https://<backend-development-url> sh scripts/api-baseline.sh
```

Скрипт проверяет health и ожидаемый `401` для auth/projects/monthly-project,
comments/chats/notifications без учётных данных. Успешный login и сценарии
разных ролей требуют тестовых credentials и намеренно не выполняются
автоматически.

### Комментарии (Этап 3)

`GET /api/comment?entity_type=<type>&entity_id=<id>` и `POST /api/comment`
принимают только строгую пару `entity_type`/`entity_id`. Поддержаны
`project`, `task`, `lead`, `monthly_project` и `object_passport`; target должен
существовать и пройти ролевую проверку соответствующей сущности. Старые
`project_id`/`task_id` сохранены и backfill-нуты для переходного периода, но
старые query-параметры больше не принимаются. Edit/delete и attachments
намеренно отложены.

Проекты принимают только известные stage-коды Kanban и записывают изменение
`column` в `project_timeline` в одной транзакции с изменением проекта.
Prerequisite-проверки переходов (анкета, договор, документы и задачи) пока
не дублируются на backend: для них нужен отдельный подтверждённый доменный
контракт. Неизвестный stage отклоняется с `400`.
# Stage 5 slice: shared published catalog (development)

`catalog_price_item` is the first server-backed shared catalog. It contains
`code`, `name`, `category`, `unit`, `price`, `vat_note`, `status`, `sort_order`
and `created_at`/`updated_at`. Categories currently reuse the frontend reference
codes (equipment, integration/installation/design/maintenance services and
communication channels). `GET /api/catalog-price-item` requires the existing
Bearer authentication and returns published rows to ordinary permitted users.
Only `director` and `admin` (the existing managing roles) may inspect all
statuses or create/update/delete rows. No publish permission was confirmed in
the existing matrix, so no new permission was introduced.

The development migration is designed to seed the existing static XLSX-derived `mockPriceItems`
catalog as published rows. This is a migration provenance note, not a production
data import; production was not migrated or published. `safeDown()` drops only
this new table and does not touch user data in unrelated tables.

Task-pattern clients no longer silently create/update/delete local working data.
Built-in system tasks remain visibly available from code; backend patterns are
loaded from `/api/task-pattern`, and API failures are surfaced by existing
consumers rather than becoming a localStorage source of truth. The remaining
local built-in override storage is only a compatibility setting for system tasks.

Roles remain backend role codes. Frontend has one compatibility mapping boundary
for legacy labels and queries `/api/role`; it does not use a locally selected role
as an identity or authorization source.

## Follow-up slices

Price versioning/effective dates, legal entities, installation checklists and
document templates are intentionally out of scope. Tests without valid bearer
credentials can verify 401 and schema/migration behavior, but cannot prove a
published response for an authenticated role; use development test credentials
for that check.

In this worker runtime the PHP CLI is unavailable (`php yii migrate` could not
be executed), so application of the migration is still an Owner/runtime step;
the managed database is healthy and the unauthenticated API gate was verified.

