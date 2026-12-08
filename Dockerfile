# syntax=docker/dockerfile:1

FROM node:26-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS builder
WORKDIR /app
# Node 25 起不再自带 corepack，按 packageManager 字段的版本安装 pnpm
RUN npm install -g pnpm@10.33.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    DATABASE_URL=file:/app/data/maillm.db \
    MAILLM_DATA_DIR=/app/data

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

# 安装与 standalone 中 playwright-core 同版本的 Chromium headless shell 及其系统依赖（AI 浏览器退订）
RUN node node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/cli.js install --with-deps --only-shell chromium \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/data && chown node:node /app/data

USER node
VOLUME /app/data
EXPOSE 3000
CMD ["node", "server.js"]
