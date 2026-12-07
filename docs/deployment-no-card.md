# Mise en ligne gratuite sans carte bancaire

Cette approche utilise uniquement des offres gratuites sans carte :

- **Site web** : Vercel (Hobby, gratuit)
- **API Node/Fastify** : Render (Web Service gratuit, Docker)
- **Base PostgreSQL** : Neon (Free Tier, gratuit)
- **Agent** : reste sur la machine surveillée, comme en local
- **Détection Python** : soit sur votre PC, soit sur un hébergeur gratuit Docker

Limites à connaître : Render met un service gratuit en veille après 15 minutes sans trafic HTTP ; Neon suspend le calcul après inactivité mais conserve les données. Un ping régulier (UptimeRobot gratuit) garde l'API réveillée. Le démarrage à froid peut prendre quelques secondes.

## 1. Base de données Neon

1. Créez un compte sur Neon sans carte bancaire.
2. Créez un projet `vigil` et une base `vigil`.
3. Copiez la chaîne `DATABASE_URL` (avec `sslmode=require`).
4. Appliquez les migrations SQL de `infra/db` dans l'ordre avec `psql` ou l'éditeur SQL Neon.

## Remarque importante sur Neon

Neon Free donne 100 CU-heures de calcul par mois. Vigil écrit des métriques toutes les 10 secondes, donc la base reste active presque tout le temps. Le quota peut donc être dépassé avant la fin du mois.

Pour une surveillance continue, **Supabase Free** est souvent plus adapté : 500 Mo de base, pas de quota de calcul en CU-heures, et mise en veille seulement après 7 jours sans activité. Utilisez la même chaîne PostgreSQL dans `DATABASE_URL`.

## 2. API sur Render

1. Créez un compte Render sans carte.
2. Nouveau **Web Service** depuis ce dépôt, ou utilisez `render.yaml`.
3. Répertoire racine : `apps/api` ; Dockerfile : `apps/api/Dockerfile`.
4. Variables d'environnement :
   - `DATABASE_URL` : chaîne Neon
   - `HOST=0.0.0.0`
   - `CORS_ORIGINS=https://votre-site.vercel.app`
   - `VIGIL_WEB_ORIGIN=https://votre-site.vercel.app`
   - `VIGIL_INTERNAL_TOKEN` : jeton aléatoire de 32 caractères minimum
   - `VIGIL_METRICS_RETENTION_DAYS=30`
5. Render injecte `PORT` automatiquement. L'API écoute dessus.
6. Vérifiez `https://votre-api.onrender.com/health`.

Le démarrage applique les migrations SQL avant de lancer l'API.

## 3. Site web sur Vercel

1. Importez le dépôt dans Vercel.
2. Répertoire racine : `apps/web`.
3. Variable d'environnement :
   - `NEXT_PUBLIC_API_URL=https://votre-api.onrender.com`
4. Déployez.

## 4. Agent

Sur la machine surveillée, modifiez `apps/agent/.env` :

```dotenv
VIGIL_API_URL=https://votre-api.onrender.com
VIGIL_API_KEY=colle_ta_cle_ici
VIGIL_INTERVAL_S=10
```

Puis démarrez l'agent. Les mesures sont envoyées à l'API cloud.

## 5. Détection Python

Option simple : lancez le service sur votre PC en pointant vers l'API cloud :

```powershell
$env:VIGIL_API_URL = "https://votre-api.onrender.com"
& .\services\anomaly\.venv\Scripts\python.exe .\services\anomaly\anomaly_service.py
```

Option cloud : utilisez un hébergeur Docker gratuit (Koyeb, PythonAnywhere) avec `services/anomaly/Dockerfile`. Le service doit recevoir le même `VIGIL_INTERNAL_TOKEN`.

## 6. Garder l'API réveillée

Créez un moniteur gratuit (UptimeRobot) qui appelle `https://votre-api.onrender.com/health` toutes les 5 minutes. Cela évite la mise en veille Render.

## 7. E-mail de confirmation

Pour l'inscription et la confirmation par e-mail, configurez un relais SMTP gratuit (Brevo, Mailjet, SMTP2GO) et renseignez dans Render :

```dotenv
VIGIL_SMTP_URL=smtps://user:password@smtp.example.com:465
VIGIL_MAIL_FROM="Vigil <no-reply@example.com>"
```

## OAuth (facultatif)

Si vous activez Google ou GitHub, mettez à jour les URI de retour vers `https://votre-api.onrender.com/api/v1/auth/.../callback` et l'origine du site vers `https://votre-site.vercel.app`.

## Limites de cette pile

- Démarrage à froid de Render et Neon.
- 0,5 Go de données sur Neon Free.
- Render Free met le service en veille sans trafic.
- L'agent et la détection Python dépendent de votre PC si vous ne les hébergez pas.
