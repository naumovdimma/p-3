# API baseline и границы авторизации

## Stage 5.1 migration baseline (development only)

Before `m260902_000001_create_shared_catalog_tables`, the affected tables
`legal_entity`, `checklist_template`, `checklist_item` and
`document_template` did not exist. Existing tables and data were not changed.
The migration creates only these four tables, indexes lifecycle/order columns,
and seeds three metadata-only document records. `safeDown()` removes the
foreign key and these four tables only; it never performs a destructive reset
or touches unrelated tables. Apply with `./yii migrate --interactive=0` in
development only; production is deliberately not published or migrated.

The catalogs expose `draft`, `published`, and `archived`, audit timestamps and
actor columns. A checklist is a template plus separate item entities.
Document templates are metadata only (no upload/blob and no replacement of
the existing code PDF generators). `PublishedCatalogController` centralizes
the rule that ordinary authenticated roles see only published rows, while
`director` and `admin` manage all statuses. The baseline script includes 401
checks for all new endpoints; role-specific filtering requires development
credentials and is not run with secrets in this repository.

Зафиксировано 28 августа 2026 года для development. Production не изменялся.

## Публичные маршруты

- `GET /health` и `HEAD /health` проверяют только запуск процесса PHP. Доступность БД на результат не влияет.
- `GET /api/health` выполняет `SELECT 1` через подключение приложения. При успехе возвращает HTTP 200 и `{"ok":true,"db":"up"}`, при ошибке подключения — HTTP 503 и `{"ok":false,"db":"down"}`. Ответ также содержит `service` и `timestamp`. `HEAD /api/health` возвращает тот же статус без тела.
- `POST /api/auth/login` — выдача Bearer-токена при валидных учётных данных.
- `OPTIONS /api/*` — CORS preflight.

Из каталога `app-2` после установки зависимостей Composer запустите `node scripts/check-health.mjs` с PHP в PATH и Node.js 22 или новее. Тест запускает временный сервер на loopback и проверяет отказ БД. Для проверки успешного подключения задайте `P3_TEST_DATABASE_URL` с адресом отдельной тестовой PostgreSQL на `127.0.0.1`. При обновлении превью сначала синхронизируйте Backend. Клиент ожидает подтверждённое состояние `db: up`.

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
старые query-параметры больше не принимаются. `project_id` заполняется только
для target `project`; у комментариев к лидам, задачам, ежемесячным услугам и
паспортам объектов он остаётся пустым и не может быть обязательным. Edit/delete
и attachments намеренно отложены.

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

### Positions saved from the КП constructor

`POST /api/catalog-price-item/save-from-cp` stores a CP line in the shared price
list. The body is `{ mode: 'create' | 'update', id?, name, unit, price,
is_monthly?, vat_note? }` and the response is `{ item, created }`.

* `create` always writes a published row in the `price-from-cp` category with a
  generated `cp-N` code, so the author can pick the position in the next
  proposal immediately.
* `update` corrects the row referenced by `id` (name, unit, price, recurrence)
  and keeps its category, code and status.
* Both modes stamp `cp_saved_at`, which is what the "Из КП" reference section
  lists. `GET /api/catalog-price-item?origin=cp` returns those rows newest
  first.

`is_monthly` states whether a position is billed per calendar month; it replaces
the former category-name heuristic for new rows while the frontend still falls
back to `price-maintenance`/`price-channels` for older data.

The write path uses the `CP_FORMERS` role set (project editors). Catalog
managers keep their separate REST create/update/delete permissions. The CP author
chooses between updating the source row and creating a new one; the API never
overwrites a price row implicitly.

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

### Stage 6: chat and notification safety fixes

Chat conversation previews exclude soft-deleted messages. The read endpoint
accepts an explicit `last_message_id` only when that message belongs to the
same conversation; a lower read position never moves the participant marker
backwards. Group membership changes remain restricted to the existing
participant role `owner`; there is no `chat_admin` or system override.

Task-assignment notification bodies use the persisted `project.title` with a
project-id fallback. Chat attachment consumers resolve relative `/uploads/*`
paths against the configured backend origin while preserving absolute and
legacy `blob:` URLs. Existing notification deep links for chat, task, project,
and monthly pages remain unchanged. Monthly-task notification policy, message
edit/delete rules, read receipts, realtime, and other business decisions are
separate follow-up work.

No migration, schema change, production change, or data operation is part of
this slice.

Price versioning/effective dates, legal entities, installation checklists and
document templates are intentionally out of scope. Tests without valid bearer
credentials can verify 401 and schema/migration behavior, but cannot prove a
published response for an authenticated role; use development test credentials
for that check.

In this worker runtime the PHP CLI is unavailable (`php yii migrate` could not
be executed), so application of the migration is still an Owner/runtime step;
the managed database is healthy and the unauthenticated API gate was verified.

### Reproducible invocation

From the backend application root, run `pnpm run api:baseline`. It uses the
local development listener by default (`http://127.0.0.1:${PORT:-8000}`). To
check another development origin, pass it as the first argument or set
`API_BASE`, for example `sh scripts/api-baseline.sh https://backend.preview`.

