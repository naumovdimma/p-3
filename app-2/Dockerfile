# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS development

ENV HOME=/tmp/project-home
ENV NODE_ENV=development

WORKDIR /app

RUN corepack enable

USER 65532:65532

CMD ["sh", "-c", "pnpm install --ignore-scripts --store-dir /tmp/pnpm-store && exec pnpm run dev"]

FROM node:22-alpine AS production

ENV COREPACK_HOME=/opt/corepack
ENV NODE_ENV=production

WORKDIR /app

RUN mkdir -p "$COREPACK_HOME" \
  && corepack enable \
  && corepack prepare pnpm@11.7.0 --activate \
  && chmod -R a=rX "$COREPACK_HOME"

COPY package.json ./

RUN pnpm install --prod --ignore-scripts --no-frozen-lockfile

COPY --chown=65532:65532 . .

USER 65532:65532

CMD ["pnpm", "run", "dev"]
