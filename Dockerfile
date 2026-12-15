FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS node

FROM node AS build
# pnpm runs the native package's node-gyp install even with a bundled prebuild.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
COPY tools/checks/package.json tools/checks/
RUN npm install -g "$(node -p "require('./package.json').packageManager")" && pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm --filter @crema/server deploy --legacy --prod /app/server

FROM node
ENV NODE_ENV=production DATA_DIR=/data
RUN mkdir /data && chown node:node /data \
    && printf '%s\n' '#!/bin/sh' 'exec node /app/server/dist/cli.js "$@"' > /usr/local/bin/crema \
    && chmod +x /usr/local/bin/crema
WORKDIR /app
COPY --from=build /app/server ./server
RUN chmod 0644 server/dist/migrations/*.sql
COPY --from=build /workspace/apps/web/dist ./web
USER node
EXPOSE 3000
CMD ["node", "/app/server/dist/main.js"]
