FROM node:20-alpine AS build

ARG AMAZI_APP_DIR=app-1

WORKDIR /app

COPY ${AMAZI_APP_DIR}/package*.json ./
RUN npm install

COPY ${AMAZI_APP_DIR}/ ./
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine

ARG AMAZI_APP_DIR=app-1

COPY ${AMAZI_APP_DIR}/docker/nginx/frontend.conf /etc/nginx/frontend.template.conf
COPY --from=build /app/dist /usr/share/nginx/html

# The upstream runtime runs unprivileged and exposes TCP/8080. Keep that
# inherited port, use its matching injected PORT, and avoid entrypoint writes.
ENTRYPOINT []

CMD ["sh", "-c", "set -eu; cap_rows=\"$(grep -Ec '^Cap(Inh|Prm|Eff|Bnd|Amb):[[:space:]]*0+$' /proc/self/status || true)\"; if [ \"$cap_rows\" != 5 ]; then echo 'CAP_DROP ALL is required' >&2; exit 1; fi; port=\"${PORT:?PORT must be configured}\"; backend_origin=\"${BACKEND_DEVELOPMENT_URL:?BACKEND_DEVELOPMENT_URL must be configured}\"; backend_origin=\"${backend_origin%/}\"; backend_origin=\"${backend_origin%/api}\"; case \"${backend_origin}\" in http://*|https://*) ;; *) echo 'BACKEND_DEVELOPMENT_URL must be an http(s) URL' >&2; exit 1 ;; esac; port_escaped=\"$(printf '%s' \"${port}\" | sed 's/[&|\\\\]/\\\\&/g')\"; backend_escaped=\"$(printf '%s' \"${backend_origin}\" | sed 's/[&|\\\\]/\\\\&/g')\"; mkdir -p /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp; sed -e \"s|__PORT__|${port_escaped}|g\" -e \"s|__BACKEND_ORIGIN__|${backend_escaped}|g\" /etc/nginx/frontend.template.conf > /tmp/frontend.conf; printf '%s\\n' 'pid /tmp/nginx.pid;' 'events {}' 'http {' '  include /etc/nginx/mime.types;' '  default_type application/octet-stream;' '  client_body_temp_path /tmp/client_temp;' '  proxy_temp_path /tmp/proxy_temp;' '  fastcgi_temp_path /tmp/fastcgi_temp;' '  uwsgi_temp_path /tmp/uwsgi_temp;' '  scgi_temp_path /tmp/scgi_temp;' '  access_log /dev/stdout;' '  error_log /dev/stderr;' '  include /tmp/frontend.conf;' '}' > /tmp/nginx.conf; exec nginx -c /tmp/nginx.conf -g 'daemon off;'"]
