# Look backend

Минимальный Yii2 API-каркас для проекта `look`.

Рабочие точки входа:

- `backend/backend/web/index.php` использует конфиг `backend/backend/config/look.php`
- `backend/yii` использует консольный конфиг `backend/console/config/look.php`

Рабочий эндпоинт:

- `GET /api/health`


## GreenSMS для OTP

Для боевого SMS-провайдера `greensms.ru` backend читает настройки из переменных окружения:

- `GREENSMS_TOKEN` — обязательный токен API GreenSMS.
- `GREENSMS_ENABLED` — флаг отправки SMS (`1` по умолчанию, `0` чтобы временно отключить).
- `GREENSMS_SENDER` — необязательное имя отправителя (если выдано провайдером).
- `GREENSMS_API_URL` — необязательный override URL API (по умолчанию `https://api3.greensms.ru/sms/send`).

Пример для окружения (docker-compose / CI / systemd env):

```env
GREENSMS_TOKEN=your_production_token
GREENSMS_ENABLED=1
GREENSMS_SENDER=YourBrand
```

### Troubleshooting

Если `POST /api/auth/send-otp` возвращает `500` с текстом `Сервис отправки SMS не настроен.`,
значит backend не видит обязательную переменную окружения `GREENSMS_TOKEN`.

Проверьте:

1. Переменная `GREENSMS_TOKEN` реально задана в окружении процесса PHP-FPM/Apache/Nginx Unit, а не только в shell.
2. После изменения env перезапущен процесс приложения.
3. Для временной работы без SMS (например, в dev) установлено `GREENSMS_ENABLED=0`.

Минимальный рабочий набор:

```env
GREENSMS_TOKEN=your_token
GREENSMS_ENABLED=1
```


## Email OTP (Mail.ru SMTP)

Для OTP по email backend использует стандартный Yii mailer (Symfony Mailer) и читает настройки из env:

- `MAILER_ENABLED` — `1` для реальной отправки, `0` (по умолчанию) для file transport.
- `MAILER_SCHEME` — обычно `smtps`.
- `MAILER_HOST` — для Mail.ru: `smtp.mail.ru`.
- `MAILER_PORT` — для Mail.ru обычно `465`.
- `MAILER_DSN` — приоритетный DSN Symfony Mailer (если задан, он важнее остальных SMTP-полей).
- `MAILER_USERNAME` — логин SMTP (ваш mailbox).
- `MAILER_PASSWORD` — пароль SMTP / пароль приложения.
- `MAILER_FROM_EMAIL` — email отправителя (если пусто, берется `MAILER_USERNAME`).
- `MAILER_FROM_NAME` — отображаемое имя отправителя.

Пример:

```env
MAILER_ENABLED=1
MAILER_SCHEME=smtps
MAILER_HOST=smtp.mail.ru
MAILER_PORT=465
# опционально, можно задать сразу DSN (рекомендуется)
MAILER_DSN=smtps://your_mailbox%40mail.ru:your_app_password@smtp.mail.ru:465
MAILER_USERNAME=your_mailbox@mail.ru
MAILER_PASSWORD=your_app_password
MAILER_FROM_EMAIL=your_mailbox@mail.ru
MAILER_FROM_NAME=Sonic Wellbeing Labs
```




Почему это важно: `yii2-symfonymailer` в некоторых конфигурациях может игнорировать разрозненные поля transport и уходить в sendmail fallback. Явный `dsn` гарантирует SMTP transport.

### Troubleshooting email OTP

Если в логах есть `sendmail: not found`, значит приложение взяло дефолтный sendmail transport вместо SMTP.
Проверьте, что контейнер `php` получает `MAILER_*` переменные и после правок выполнен перезапуск (`docker compose up -d --build php`).
Для legacy-установок (где уже сгенерирован `common/config/main-local.php`) перезапустите инициализацию окружения или синхронизируйте локальный `main-local.php` с SMTP-настройками.

## Хранение файлов

Загрузки backend сохраняются в общем Amazi Project Storage, а в таблице `file`
хранится только непрозрачная ссылка `storage://...`. API запрашивает временную
ссылку на скачивание только после авторизованного запроса, поэтому токен
хранилища не попадает в браузер или в базу данных.

Каталог `backend/web/uploads` оставлен только для совместимости с локальными
старыми файлами и одноразовой авторизованной миграции КП. Он исключён из
production-образа и не используется как постоянное хранилище.

DIRECTORY STRUCTURE
-------------------

```
common
    config/              contains shared configurations
    mail/                contains view files for e-mails
    models/              contains model classes used in both backend and frontend
    tests/               contains tests for common classes    
console
    config/              contains console configurations
    controllers/         contains console controllers (commands)
    migrations/          contains database migrations
    models/              contains console-specific model classes
    runtime/             contains files generated during runtime
backend
    assets/              contains application assets such as JavaScript and CSS
    config/              contains backend configurations
    controllers/         contains Web controller classes
    models/              contains backend-specific model classes
    runtime/             contains files generated during runtime
    tests/               contains tests for backend application    
    views/               contains view files for the Web application
    web/                 contains the entry script and Web resources
frontend
    assets/              contains application assets such as JavaScript and CSS
    config/              contains frontend configurations
    controllers/         contains Web controller classes
    models/              contains frontend-specific model classes
    runtime/             contains files generated during runtime
    tests/               contains tests for frontend application
    views/               contains view files for the Web application
    web/                 contains the entry script and Web resources
    widgets/             contains frontend widgets
vendor/                  contains dependent 3rd-party packages
environments/            contains environment-based overrides
```
