FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

FROM nginx:1.27-alpine

COPY docker/nginx/frontend.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

CMD ["sh", "-c", "sed -i \"s/__PORT__/${PORT:?PORT must be configured}/\" /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'"]
