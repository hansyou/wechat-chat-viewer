# 构建阶段
FROM node:22-alpine AS build
# 换源：corepack 下载 pnpm、pnpm 装包都走 npmmirror（可通过 --build-arg 覆盖）
ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV npm_config_registry=${NPM_REGISTRY} \
    COREPACK_NPM_REGISTRY=${NPM_REGISTRY}
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile || pnpm install
COPY . .
RUN pnpm build

# 运行阶段
FROM node:22-alpine
RUN apk add --no-cache unzip
# 换源同构建阶段（生产阶段也会跑 pnpm install --prod）
ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV npm_config_registry=${NPM_REGISTRY} \
    COREPACK_NPM_REGISTRY=${NPM_REGISTRY}
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app
ENV NODE_ENV=production \
    PORT=9610 \
    DATA_DIR=/app/data/records
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --prod --frozen-lockfile || pnpm install --prod
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/web/dist web/dist
EXPOSE 9610
CMD ["pnpm", "--filter", "server", "start"]
