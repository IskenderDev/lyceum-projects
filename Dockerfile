# Образ приложения: Next.js и Chromium для выгрузки в PDF.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
# Chromium и шрифты с кириллицей для выгрузки в PDF
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-dejavu-core fonts-liberation ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    CHROMIUM_PATH=/usr/bin/chromium \
    STORAGE_DIR=/data/storage \
    PORT=3000
COPY --from=build /app ./
RUN mkdir -p /data/storage
EXPOSE 3000
# Перед запуском применяются миграции базы
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
