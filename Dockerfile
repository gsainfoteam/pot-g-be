FROM node:24.22.1-alpine AS builder

WORKDIR /app

COPY --from=oven/bun:1.4.2-alpine /usr/local/bin/bun /usr/local/bin/bun

COPY package.json bun.lock ./
COPY .npmrc .npmrc

RUN apk add --no-cache git

RUN --mount=type=secret,id=npm_token,env=NPM_TOKEN \
  bun install --frozen-lockfile

COPY admin/package.json admin/bun.lock ./admin/

RUN --mount=type=secret,id=npm_token,env=NPM_TOKEN \
  bun install --frozen-lockfile --cwd admin

COPY . .

RUN npm run build

# Vite bakes VITE_* vars into the bundle at build time, so they must be
# passed in as build args (see docker-compose.yml) rather than read from
# a runtime .env.
ARG VITE_IDP_AUTHORIZE_URL
ARG VITE_IDP_CLIENT_ID
ENV VITE_IDP_AUTHORIZE_URL=$VITE_IDP_AUTHORIZE_URL
ENV VITE_IDP_CLIENT_ID=$VITE_IDP_CLIENT_ID
RUN npm run build --prefix admin

FROM node:24.22.1-alpine AS production

RUN apk add --no-cache tzdata

WORKDIR /app

RUN addgroup -g 1001 -S nodejs
RUN adduser -S nestjs -u 1001

COPY --from=oven/bun:1.4.2-alpine /usr/local/bin/bun /usr/local/bin/bun

COPY package.json bun.lock ./
COPY .npmrc .npmrc

RUN --mount=type=secret,id=npm_token,env=NPM_TOKEN \
  bun install --frozen-lockfile --production

COPY --from=builder --chown=nestjs:nodejs /app/drizzle ./drizzle

COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist

COPY --from=builder --chown=nestjs:nodejs /app/admin/dist ./admin/dist

RUN mkdir -p /app/logs && chown -R nestjs:nodejs /app/logs

USER nestjs

EXPOSE 3000

CMD ["npm", "run", "start:prod"]