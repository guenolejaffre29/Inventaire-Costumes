FROM node:20-bookworm-slim AS build
# Prisma a besoin d'OpenSSL, absent de l'image slim.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
RUN npx prisma generate
RUN npm run build
RUN npm prune --omit=dev

FROM node:20-bookworm-slim
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
# Scripts d'exploitation (sauvegarde/restauration) : indispensables en production pour
# `docker compose exec backend npm run db:backup` et la reprise d'une sauvegarde.
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/package.json ./package.json
EXPOSE 3001
# Applique les migrations en attente avant de démarrer : sûr à ré-exécuter à chaque déploiement.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
