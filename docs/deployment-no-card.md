# Déployer Vigil

## Vitrine et démo sur Netlify

Importez le dépôt GitHub `Toky-Andry/vigil` depuis Netlify et sélectionnez la branche `main`. Le fichier [netlify.toml](../netlify.toml) définit le répertoire de base `apps/web`, la commande `npm run build`, la sortie `.next` et Node.js 24. Le mode portfolio redirige les pages de compte et de supervision vers la démo. Aucune clé de serveur ni variable de base de données n’est nécessaire.

Après publication, ouvrez `/`, `/en`, `/demo` et `/en/demo`. Vérifiez la redirection de `/login` et l’image de partage `/share`. Les métadonnées reprennent l’adresse fournie par Netlify. Pour choisir une autre adresse canonique, définissez `VIGIL_SITE_URL` avec l’origine HTTPS du site et relancez la compilation.

Pour reproduire ce mode en local dans une nouvelle fenêtre PowerShell, après installation des dépendances, exécutez les commandes suivantes.

```powershell
$env:VIGIL_PORTFOLIO = "true"
$env:VIGIL_SITE_URL = "http://localhost:3000"
npm.cmd --prefix apps/web run build
npm.cmd --prefix apps/web run start
```

Pour retrouver l’application complète, ouvrez une nouvelle fenêtre sans ces variables et relancez la compilation. Les sections suivantes concernent uniquement cette installation.

## Application et démo sur Cloudflare Workers

Cloudflare Workers sert la vitrine avec son plan gratuit (fichiers statiques illimités, 500 builds par mois). Le projet utilise l’adaptateur `@opennextjs/cloudflare` (version 1.21.0, compatible avec Next.js 16.4.6). La configuration se trouve dans `apps/web/wrangler.jsonc` et `apps/web/open-next.config.ts`.

1. Connectez-vous à Cloudflare avec Wrangler : `npx wrangler login` (à faire une fois sur votre PC).
2. Construisez et testez en local dans le moteur Cloudflare : `npm --prefix apps/web run cf:build`, puis `npm --prefix apps/web run cf:preview`. Ouvrez `http://127.0.0.1:8787`.
3. Déployez : `npm --prefix apps/web run cf:deploy`. Le site sera sur `https://vigil-web.<votre-sous-domaine>.workers.dev`.

Pour un déploiement automatique depuis GitHub : dans Cloudflare, ouvrez **Workers & Pages**, cliquez sur **Create**, puis **Import a repository**. Choisissez `Toky-Andry/vigil`, la branche `main`, le répertoire racine `apps/web`, la commande de build `npm run cf:build` et la commande de déploiement `npx wrangler deploy`.

La commande `cf:build` désactive le mode vitrine pour Cloudflare et compile le client avec l’origine publique de Vigil. Le Worker `apps/web/worker.mjs` relaie `/health`, `/api/v1/*` et `/ws` vers Render. Le navigateur utilise une seule origine pour le site, les cookies de session et les WebSockets. Les secrets PostgreSQL et le jeton interne restent sur Render. La commande `npm run build` seule conserve la vitrine par défaut.

Après publication, ouvrez `/`, `/en`, `/demo`, `/en/demo` et `/login`. Vérifiez que `/health` renvoie `{"status":"ok"}`, que `/api/v1/auth/me` répond 401 sans session et que `/ws` refuse les connexions anonymes avec un statut HTTP 401 depuis une origine autorisée. En cas de changement de domaine, adaptez `build-cloudflare.mjs` et les origines Render avant de reconstruire le site.

## Application complète

Cette approche utilise uniquement des offres gratuites sans carte :

- **Site web** : Vercel (Hobby, gratuit)
- **API Node/Fastify** : Render (Web Service gratuit, Docker)
- **Base PostgreSQL** : Supabase (Free, gratuit)
- **Agent** : reste sur la machine surveillée, comme en local
- **Détection Python** : soit sur votre PC, soit sur un hébergeur gratuit Docker

Limites à connaître : Render met un service gratuit en veille après 15 minutes sans trafic HTTP ; Supabase met un projet en pause après 7 jours sans activité. Un ping régulier (UptimeRobot gratuit) garde l'API réveillée. Le démarrage à froid peut prendre quelques secondes.

Lisez le [contrôle de sécurité](security-checklist.md) avant la mise en ligne. Deux points peuvent bloquer : l'API Data de Supabase et le cookie entre deux domaines différents.

## 1. Base de données Supabase

1. Créez un compte sur Supabase sans carte bancaire.
2. Créez un projet dédié `vigil`. La migration 012 modifie les droits sur toutes les tables et séquences du schéma `public`. Ne l’appliquez pas dans un projet partagé.
3. Conservez l’URL du pooler en mode session avec le nom de base fourni et `sslmode=require` dans le secret serveur `DATABASE_URL`. Ne la publiez jamais dans le frontend.
4. Désactivez **Data API** si vous ne l’utilisez pas. Vigil se connecte directement à PostgreSQL.
5. Utilisez le migrateur de l’API comme indiqué dans le [guide de démarrage](../README.md). Sur une base neuve, appliquez tous les scripts dans l’ordre, y compris 012 pour les tables et 014 pour les fonctions internes. Sur une base déjà migrée manuellement, confirmez le dernier script appliqué avant le démarrage automatique.

## Remarque sur Neon

Neon Free donne 100 CU-heures de calcul par mois. Vigil écrit des métriques toutes les 10 secondes, donc la base reste active presque tout le temps. Le quota peut donc être dépassé avant la fin du mois. Supabase Free donne 500 Mo et ne facture pas de CU-heures, mais met le projet en pause après 7 jours sans activité.

## 2. API sur Render

1. Connectez Render au dépôt GitHub de Vigil.
2. Choisissez **New → Blueprint** sur la branche `main`. Le fichier `render.yaml` définit un service gratuit à Francfort, dans la même région que la base Vigil. Renseignez uniquement `DATABASE_URL` dans Render. Le jeton interne est généré automatiquement. Conservez-le pour le service Python.
3. Contexte Docker : racine du dépôt (`.`) ; Dockerfile : `apps/api/Dockerfile`. Le contexte racine est nécessaire pour copier `infra/db` dans l'image.
4. Pour une création manuelle sans Blueprint, configurez les variables suivantes dans Render.
   - `DATABASE_URL` : chaîne PostgreSQL Supabase, avec `sslmode=require`
   - `HOST=0.0.0.0`
   - `CORS_ORIGINS=https://vigil-web.oneclic.workers.dev`
   - `VIGIL_WEB_ORIGIN=https://vigil-web.oneclic.workers.dev`
   - `VIGIL_INTERNAL_TOKEN` : jeton aléatoire de 32 caractères minimum
   - `VIGIL_METRICS_RETENTION_DAYS=30`
5. Render injecte `PORT` automatiquement. L'API écoute dessus.
6. Vérifiez `https://votre-api.onrender.com/health`.

Le démarrage applique les migrations SQL avant de lancer l'API.

Pour le pooler partagé Supabase, le migrateur et l’API utilisent `sslmode=verify-full` avec le [certificat racine public de Supabase](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt) livré dans `apps/api/supabase-ca.crt`. Prévoir son renouvellement avant le 26 avril 2031 ou lors de la rotation de l’autorité de certification.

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

Render gratuit [bloque les ports SMTP 25, 465 et 587](https://render.com/docs/free). Le transport SMTP reste disponible en local. Pour utiliser [l’API HTTPS de Brevo](https://developers.brevo.com/docs/send-a-transactional-email) sur Render, validez un expéditeur dans Brevo et générez une clé API. Ajoutez ensemble les deux variables suivantes dans **Environment** du service API. Gardez la clé hors de Git, de Cloudflare et des captures. Laissez `VIGIL_SMTP_URL` absente.

```dotenv
VIGIL_BREVO_API_KEY=<clé API Brevo>
VIGIL_MAIL_FROM=expediteur-verifie@example.com
```

## OAuth (facultatif)

Utilisez `https://vigil-web.oneclic.workers.dev` comme origine du site. Le navigateur reçoit un cookie temporaire sur ce domaine au début de chaque connexion. Le retour du fournisseur doit donc passer par ce même domaine.

| Fournisseur | Retour à inscrire chez le fournisseur et dans Render |
| --- | --- |
| [Google Cloud](https://console.cloud.google.com/auth/clients) | `VIGIL_GOOGLE_REDIRECT_URI=https://vigil-web.oneclic.workers.dev/api/v1/auth/google/callback` |
| [GitHub OAuth Apps](https://github.com/settings/developers) | `VIGIL_GITHUB_REDIRECT_URI=https://vigil-web.oneclic.workers.dev/api/v1/auth/github/callback` |

Pour chaque fournisseur, enregistrez en une opération sur Render l’URI, l’identifiant client et le secret client avec le même préfixe (`VIGIL_GOOGLE_` ou `VIGIL_GITHUB_`) et les suffixes `REDIRECT_URI`, `CLIENT_ID` et `CLIENT_SECRET`. Utilisez une application GitHub dédiée à la production pour conserver le retour local. Vérifiez ensuite `/api/v1/auth/google/status` ou `/api/v1/auth/github/status`, puis testez une connexion complète.

## Limites de cette pile

- Démarrage à froid de Render et Supabase.
- 500 Mo de données sur Supabase Free.
- Render Free met le service en veille sans trafic.
- L'agent et la détection Python dépendent de votre PC si vous ne les hébergez pas.
- Avec les domaines gratuits `*.vercel.app` et `*.onrender.com`, le cookie de session est un cookie tiers. Utilisez un domaine commun (`vigil.example.com` et `api.vigil.example.com`) pour une connexion fiable dans tous les navigateurs.
## Disponibilité de la démo et alertes

Les pages `/demo` et `/en/demo` simulent les incidents dans le navigateur. Elles dépendent de l’hébergement web, mais restent utilisables pendant une panne de l’API ou de PostgreSQL. L’accueil complet appelle `/health` en arrière-plan au premier affichage visible, au plus une fois par onglet en cinq minutes si le stockage de session est disponible. Le mode vitrine ignore cet appel.

Cloudflare vérifie l’API et PostgreSQL à 00 h 17, 06 h 17, 12 h 17 et 18 h 17 UTC. Quatre minutes plus tard, le [workflow de disponibilité](https://github.com/Toky-Andry/vigil/actions/workflows/availability.yml) est planifié pour contrôler les deux démos, la disponibilité de leurs scripts initiaux et le statut de la base et du détecteur. En cas de panne, il effectue jusqu’à trois essais. Les horaires GitHub peuvent subir un retard.

Pour recevoir les échecs par e-mail, le responsable du workflow planifié doit activer les [notifications GitHub Actions](https://github.com/settings/notifications) et choisir les échecs uniquement. Ces notifications sont indépendantes des alertes serveur de Vigil. Aucun secret Brevo ou PostgreSQL n’est nécessaire. Sur un dépôt public, vérifier que le workflow reste activé après 60 jours sans activité du dépôt. Il est limité au dépôt public d’origine et utilise un exécuteur Linux standard.

Ces contrôles ne garantissent pas une disponibilité continue. Si Supabase a suspendu le projet gratuit, le restaurer depuis son tableau de bord, puis vérifier `/health`. Pour tester le parcours sans API, bloquer les requêtes vers `/api/v1/*` et `/health` dans le navigateur et lancer une simulation depuis la page de connexion.
