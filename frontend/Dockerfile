FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ .
RUN npm run build

# Caddy sert les fichiers statiques du frontend ET fait reverse-proxy vers le backend sur /api,
# avec HTTPS automatique en production (cf. docker/Caddyfile).
FROM caddy:2-alpine
COPY --from=build /app/dist /usr/share/caddy
COPY docker/Caddyfile /etc/caddy/Caddyfile
