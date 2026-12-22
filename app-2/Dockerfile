# syntax=docker/dockerfile:1.7
FROM php:8.1-cli AS base

ARG AMAZI_APP_DIR=app-2

# Production dependencies are pinned in composer.lock and installed as ZIP dist
# archives by Composer's native ZipArchive support; Git and a separate unzip
# binary are not needed in this image. Keep APT state in BuildKit caches so a
# slow Debian mirror or an interrupted build can resume without redownloading
# every package.
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean \
  && apt-get -o Acquire::Retries=3 update \
  && apt-get -o Acquire::Retries=3 install -y --no-install-recommends \
    libicu-dev \
    libpq-dev \
    libzip-dev \
    libcurl4-openssl-dev \
  && docker-php-ext-install -j"$(nproc)" curl pdo_pgsql intl zip opcache

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app

# Keep the legacy /uploads path available for existing local-file references.
# New uploads are stored in managed project storage.
VOLUME ["/app/backend/web/uploads"]

COPY ${AMAZI_APP_DIR}/docker/php/uploads.ini /usr/local/etc/php/conf.d/uploads.ini

FROM base AS development

ENV PHP_CLI_SERVER_WORKERS=4

CMD ["sh", "-c", "composer install --no-interaction --prefer-dist && mkdir -p backend/runtime backend/web/assets backend/web/uploads console/runtime && exec php -S 0.0.0.0:${PORT:?PORT must be configured} -t backend/web backend/web/router.php"]

FROM base AS production

ARG AMAZI_APP_DIR=app-2

COPY ${AMAZI_APP_DIR}/composer.json ${AMAZI_APP_DIR}/composer.lock ./

RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts

COPY ${AMAZI_APP_DIR}/ ./

RUN mkdir -p backend/runtime backend/web/assets backend/web/uploads console/runtime \
  && chown -R www-data:www-data backend/runtime backend/web/assets backend/web/uploads console/runtime

USER www-data

EXPOSE 8000

# A recognition request occupies one worker for up to four minutes while the
# browser polls the job status. The built-in server defaults to one worker,
# which queues those polls until the proxy times out.
ENV PHP_CLI_SERVER_WORKERS=4

CMD ["sh", "-c", "set -eu; cap_rows=\"$(grep -Ec '^Cap(Inh|Prm|Eff|Bnd|Amb):[[:space:]]*0+$' /proc/self/status || true)\"; if [ \"$cap_rows\" != 5 ]; then echo 'CAP_DROP ALL is required' >&2; exit 1; fi; mkdir -p /tmp/look-backend-runtime /tmp/look-backend-cache /tmp/look-backend-logs /tmp/look-backend-bti-jobs /tmp/look-backend-sessions; exec php -S 0.0.0.0:${PORT:?PORT must be configured} -t backend/web backend/web/router.php"]
