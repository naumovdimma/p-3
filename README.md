# P-3 Group

- `app-1` — React/Vite frontend on port 8080.
- `app-2` — Yii 2/PHP backend on port 8000.
- The backend owns the Amazi managed PostgreSQL database and reads `DATABASE_URL`.

During local Amazi development, the frontend proxies `/api` to the backend. Production builds use
the Dockerfiles in each application directory.
