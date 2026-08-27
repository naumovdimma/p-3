# look

Фронт на Vite + React и минимальный backend на Yii2.

## Что лежит в репозитории

- `backend/` - Yii2 API-каркас.
- `backend-stack/` - docker compose для backend, mysql и phpMyAdmin.
- `Dockerfile` - сборка и публикация фронта в nginx.
- `sh.sh` - серверный деплой: `git pull`, rebuild фронта, `docker compose up`, `composer install`, миграции.

## Порты

Подобраны без пересечения с контейнерами, которые уже крутятся на сервере:

- фронт: `5571`
- backend nginx: `8096`
- phpMyAdmin: `8097`

## Быстрый деплой на сервере

```bash
bash sh.sh
```

Если `backend-stack/.env.look` отсутствует, он будет создан из `.env.look.example`.

После первого старта healthcheck доступен по `http://localhost:8096/api/health`.
