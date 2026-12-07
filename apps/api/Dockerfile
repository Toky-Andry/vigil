FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ENV NODE_ENV=production
EXPOSE 4000

# Applique les migrations SQL puis démarre l'API.
CMD ["sh", "-c", "npm run db:migrate && npm start"]
