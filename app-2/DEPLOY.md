# Backend Deploy Notes

## Shared-hosting file storage

New durable uploads must use the project's managed storage, configured only in the backend with `AMAZI_STORAGE_API_URL` and `AMAZI_STORAGE_PROJECT_TOKEN`. The file, contract-pair, and chat-attachment upload handlers fail closed when storage is unavailable; none silently fall back to container-local files. Chat is private: upload is limited by the existing authenticated chat-role check, and URLs for attached messages are resolved only after the message handler verifies conversation membership. Managed download URLs are short-lived bearer links; keep them scoped to those authenticated API responses and never return the storage credential or persisted `storage://` reference.

Existing `/uploads/...` database references remain readable through the legacy local-file handler; do not rewrite or delete those records as part of a code-only deployment. The old upload volume is retained for that compatibility path, but new uploads do not depend on it. Reconcile/import any legacy files as a separate, explicitly authorized data operation before retiring their source.

PHP upload staging, Yii runtime/cache/log/session state, and BTI draft-job state use `/tmp`; none are durable file storage. The public request body and PHP upload caps remain `1 MiB`, and Nginx streams `/api` and legacy `/uploads` traffic rather than buffering bodies or responses to disk. BTI job records are capped at 2 MiB each, 48 MiB total and 128 retained jobs; a full queue returns `503`. Backend file logs rotate at 2 MiB with two retained files. Both production processes run as unprivileged users and fail startup unless all Linux capability sets are empty. No database migration or startup provisioning is required for this storage-only adaptation.

> The following release notes are historical. Do not run their unrelated migration or server commands as part of this storage-only deployment.

## Historical release notes: 2026-04-22

В этот релиз входят накопленные изменения, которые ещё не залиты на прод:

### 1. Task Patterns (от 2026-04-21) — НЕ ЗАДЕПЛОЕНО
- Миграция **`m260421_000001_create_task_pattern_table`** — таблица `task_pattern`
  (stage, title, assignee_role, priority, days_offset, blocking, completion_type,
  sort_order, is_active …).
- Модель **`backend/models/TaskPattern.php`**.
- Контроллер **`backend/controllers/TaskPatternController.php`** —
  REST CRUD `/api/task-pattern` с фильтрами `stage`, `assignee_role`, `active_only`.
- **`backend/config/look.php`** — зарегистрирован REST UrlRule для `task-pattern`.

> Симптом отсутствия деплоя на проде: `GET /api/task-pattern → 404`,
> на фронте задачи этапов не подгружаются (в т.ч. задача назначения монтажника
> для тех. директора в этапе «Заполнение анкеты»).

### 2. Роль `tech_director` (от 2026-04-22) — НЕ ЗАДЕПЛОЕНО
- Миграция **`m260422_000001_add_tech_director_role`** — досеивает строку
  `('tech_director', 'Технический директор')` в справочник `{{%role}}`.
- Идемпотентна: при повторном запуске ничего не делает.
- Фронт уже использует роль `tech_director` (kanban, /tasks, назначение монтажника).

### 3. Загрузка файлов на этапах проекта (фронт) — БЭК УЖЕ ГОТОВ
- На фронте `filesApi.upload` отправляет реальный `POST /file` (multipart) и
  больше не делает «тихий fallback» к `blob:`-URL — при недоступности бэка UI
  показывает «Не удалось загрузить».
- Серверная часть (`FileController::actionCreate`, модель `File`, миграция
  `m260415_000010_create_file_table`) сохраняет новые файлы в managed project
  storage; `backend/web/uploads` остаётся только для чтения legacy-ссылок.
- Убедиться, что:
  - backend окружение содержит `AMAZI_STORAGE_API_URL` и
    `AMAZI_STORAGE_PROJECT_TOKEN` (значения не помещать в Git);
  - PHP upload staging and request parsing are capped at `1M` and use `/tmp`;
  - frontend Nginx keeps the existing `1m` `client_max_body_size` on
    `/api/` and disables request buffering so it streams upstream;
  - the normal frontend sends API and multipart uploads to same-origin `/api`,
    which passes through that 1 MiB limit. PHP then streams staged upload bytes
    to managed project storage via cURL; do not raise the public limit to 500M.

This storage-only deployment changes no database schema and runs no migrations.

### Шаги деплоя

```bash
cd /path/to/backend
git pull

composer install --no-dev --optimize-autoloader

# Применит обе невыкаченные миграции:
#   m260421_000001_create_task_pattern_table
#   m260422_000001_add_tech_director_role
php yii migrate --interactive=0

# Перезапуск PHP-FPM
docker compose -f backend-stack/docker-compose.look.yml up -d --build php
# либо: sudo systemctl reload php-fpm
```

### Проверка после деплоя

```bash
# История миграций — должны появиться m260421_000001 и m260422_000001
php yii migrate/history --limit=5

# Task patterns endpoint должен вернуть [] (а не 404)
curl -s -H "Authorization: Bearer <TOKEN>" \
  https://backend-lly-crm.ruyou.ru/api/task-pattern

# Роль tech_director присутствует в справочнике
curl -s -H "Authorization: Bearer <TOKEN>" \
  https://backend-lly-crm.ruyou.ru/api/role | grep tech_director

# Загрузка файла — 201 Created с записью в БД
curl -X POST https://backend-lly-crm.ruyou.ru/api/file \
  -H "Authorization: Bearer <TOKEN>" \
  -F "file=@/path/to/test.pdf" \
  -F "entity_type=project" -F "entity_id=1" \
  -F "project_id=1" -F "category=other"
```

### Откат

```bash
# Откатит m260422_000001 и m260421_000001
php yii migrate/down 2 --interactive=0
```

---

## Предыдущий релиз: 2026-04-21 (Task Patterns)

### Изменения
1. **Новая миграция** `m260421_000001_create_task_pattern_table` — таблица `task_pattern` (stage, title, assignee_role, priority, days_offset, blocking, completion_type, sort_order, is_active …).
2. **Новая модель** `backend/models/TaskPattern.php`.
3. **Новый контроллер** `backend/controllers/TaskPatternController.php` — REST CRUD `/api/task-pattern` с фильтрами `stage`, `assignee_role`, `active_only`.
4. **`backend/config/look.php`** — зарегистрирован REST UrlRule для `task-pattern`.

Деплой: `php yii migrate --interactive=0` + перезапуск PHP-FPM.

## Предыдущий релиз: 2026-04-17 (Agent Lead Form) + hotfix

> **Hotfix:** `LeadController` больше не использует `Yii::$app->user` (в проекте JWT-аутентификация без настройки `identityClass`). Текущий пользователь определяется через `AuthController::authenticateByToken()`, роль берётся из `Employee.primary_role`. Это устраняет 500 `User::identityClass must be set` на `GET /api/lead`.

## Последний релиз: 2026-04-17 (Agent Lead Form)

### Изменения в backend
1. **Новая миграция** `m260417_000001_add_agent_fields_to_lead`
   - Добавляет в таблицу `lead`:
     - `is_agent BOOLEAN NOT NULL DEFAULT FALSE` + индекс
     - `agent_user_id INTEGER NULL` + индекс
2. **`backend/models/Lead.php`** — поля `is_agent`, `agent_user_id` в правилах модели.
3. **`backend/controllers/LeadController.php`**:
   - `actionCreate` автоматически проставляет `is_agent=true` и `agent_user_id=<auth user id>` для пользователей с ролью `agent`.
   - `prepareDataProvider` фильтрует выдачу: агенты видят только свои лиды.

### Шаги деплоя на сервер

```bash
# 1. Подтянуть код
cd /path/to/backend
git pull

# 2. Установить/обновить зависимости (если изменился composer.json — не изменился)
composer install --no-dev --optimize-autoloader

# 3. Применить миграции
php yii migrate --interactive=0

# 4. Перезапустить PHP-FPM (или контейнер)
docker compose -f backend-stack/docker-compose.look.yml up -d --build php
# либо для bare-metal:
# sudo systemctl reload php-fpm
```

### Проверка после деплоя

```bash
# Health
curl -s https://backend-lly-crm.ruyou.ru/api/health

# Список миграций — m260417_000001 должен быть применён
php yii migrate/history --limit=5

# Создание лида под агентом (с токеном агента)
curl -X POST https://backend-lly-crm.ruyou.ru/api/lead \
  -H "Authorization: Bearer <AGENT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"client_name":"Test","channel":"phone"}'
# В ответе должен быть is_agent=true, agent_user_id=<id агента>
```

### Откат (rollback)

```bash
php yii migrate/down 1 --interactive=0
```

---

## Ранее задеплоенные миграции (для справки)

| Миграция | Назначение |
|----------|-----------|
| m260413_000001 | базовая таблица user |
| m260415_000001 | role |
| m260415_000002 | employee |
| m260415_000003 | lead |
| m260415_000004 | project |
| m260415_000005 | project_stage_data |
| m260415_000006 | project_assignee |
| m260415_000007 | project_timeline |
| m260415_000008 | task |
| m260415_000009 | comment |
| m260415_000010 | file |
| m260415_000011 | questionnaire |
| m260415_000012 | stage_deadline |
| m260416_000001 | seed_role_users |
| m260416_000002 | add_task_title_to_comment |
| **m260417_000001** | **add_agent_fields_to_lead (новая)** |
