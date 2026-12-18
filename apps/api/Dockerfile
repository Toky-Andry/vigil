FROM node:22-bookworm-slim
COPY services/anomaly/requirements-detector.txt /tmp/
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv ca-certificates tini \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/detector \
    && /opt/detector/bin/pip install --only-binary=:all: --no-cache-dir -r /tmp/requirements-detector.txt \
    && /opt/detector/bin/python -c "from sklearn.ensemble import IsolationForest"
COPY services/anomaly/anomaly_service.py services/anomaly/local_config.py /opt/detector/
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
ENTRYPOINT ["tini", "-g", "--"]
CMD ["sh", "-c", "npm run db:migrate && exec node --import tsx src/server.ts"]
