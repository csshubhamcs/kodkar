# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --prefer-offline --no-audit --no-fund

COPY . .

# Server-side calls (Next.js rewrites /api/*). Service name on the shared network.
ARG BACKEND_URL=http://kodkar-dsl:7070
# Baked into the browser bundle at BUILD time. Left EMPTY on purpose: the client
# then opens its WebSocket on the page's own origin (/ws), which the Ingress or
# reverse proxy routes to the backend. One domain, no rebuild to change hosts.
# Set it only if the API lives on a separate public domain.
ARG NEXT_PUBLIC_KODKAR_API_URL=
ENV BACKEND_URL=${BACKEND_URL} \
    NEXT_PUBLIC_KODKAR_API_URL=${NEXT_PUBLIC_KODKAR_API_URL}

RUN npm run build

FROM node:22-alpine
WORKDIR /app

RUN apk add --no-cache wget \
 && addgroup -S -g 1001 app \
 && adduser  -S -u 1001 -G app app

COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static    ./.next/static
COPY --from=build --chown=app:app /app/public          ./public

# ARG does not cross build stages — re-declare it for the runtime default.
# Overridden at runtime by compose / the k8s Deployment env.
ARG BACKEND_URL=http://kodkar-dsl:7070
ENV BACKEND_URL=${BACKEND_URL} \
    HOSTNAME=0.0.0.0 \
    PORT=7001 \
    NODE_ENV=production

USER app
EXPOSE 7001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost:7001/ || exit 1

CMD ["node", "server.js"]
