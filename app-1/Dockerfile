FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

FROM nginx:1.27-alpine

COPY docker/nginx/frontend.conf /etc/nginx/frontend.template.conf
COPY --from=build /app/dist /usr/share/nginx/html

CMD ["sh", "-c", "set -eu; port=\"${PORT:?PORT must be configured}\"; mkdir -p /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp; sed \"s/__PORT__/${port}/\" /etc/nginx/frontend.template.conf > /tmp/frontend.conf; printf '%s\\n' 'pid /tmp/nginx.pid;' 'events {}' 'http {' '  include /etc/nginx/mime.types;' '  default_type application/octet-stream;' '  client_body_temp_path /tmp/client_temp;' '  proxy_temp_path /tmp/proxy_temp;' '  fastcgi_temp_path /tmp/fastcgi_temp;' '  uwsgi_temp_path /tmp/uwsgi_temp;' '  scgi_temp_path /tmp/scgi_temp;' '  access_log /dev/stdout;' '  error_log /dev/stderr;' '  include /tmp/frontend.conf;' '}' > /tmp/nginx.conf; exec nginx -c /tmp/nginx.conf -g 'daemon off;'"]
