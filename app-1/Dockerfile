FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

FROM nginx:1.27-alpine

COPY docker/nginx/frontend.conf /etc/nginx/frontend.template.conf
COPY --from=build /app/dist /usr/share/nginx/html

CMD ["sh", "-c", "set -eu; port=\"${PORT:?PORT must be configured}\"; sed \"s/__PORT__/${port}/\" /etc/nginx/frontend.template.conf > /tmp/frontend.conf; printf '%s\\n' 'pid /tmp/nginx.pid;' 'events {}' 'http {' '  include /etc/nginx/mime.types;' '  default_type application/octet-stream;' '  access_log /dev/stdout;' '  error_log /dev/stderr;' '  include /tmp/frontend.conf;' '}' > /tmp/nginx.conf; exec nginx -c /tmp/nginx.conf -g 'daemon off;'"]
