FROM node:22-alpine
WORKDIR /app

# Le contexte Docker est la racine du dépôt : les migrations vivent dans
# infra/db, hors du dossier apps/api.
COPY apps/api/package*.json ./
RUN npm ci

COPY --chown=node:node apps/api ./
COPY --chown=node:node infra/db /infra/db

ENV NODE_ENV=production
USER node
EXPOSE 4000

# Applique les migrations SQL puis démarre l'API.
CMD ["sh", "-c", "npm run db:migrate && npm start"]
