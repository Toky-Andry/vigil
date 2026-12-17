# Contrôle de sécurité avant mise en ligne

## Vérification Supabase du 17 décembre 2026

Les 14 migrations de Vigil ont été appliquées en une transaction sur le projet dédié. Les 14 fichiers figurent dans `public.schema_migrations`. Les 15 tables ont RLS activée. Les rôles `anon` et `authenticated` n’ont de droits sur aucune de ces tables et ne peuvent exécuter aucune des deux fonctions internes. La migration 014 fixe aussi le chemin de recherche de ces fonctions.

Le conseiller de sécurité indique uniquement l’absence de politiques RLS sur les 15 tables. Ce choix réserve l’accès à l’API serveur. Un test SQL a vérifié la création de trois règles par utilisateur puis annulé les écritures. La connexion depuis Render et les parcours HTTP restent à tester.

## Périmètre initial

Date : 9 décembre 2026. Périmètre : API Fastify, site Next.js, agent Node, service Python, migrations PostgreSQL, Docker et configuration Render/Vercel/Supabase.

## Revue de l’API du 17 décembre 2026

- Deux envois simultanés pour le même serveur et le même horodatage reçoivent chacun une réponse HTTP 202. Seule la première insertion publie un événement et actualise `last_seen_at`. Le test vérifie aussi qu’un nouvel envoi du doublon laisse un serveur hors ligne.
- Les 13 migrations et les six suites de tests de l’API ont réussi sur PostgreSQL 16 en local. Le contrôle TypeScript a réussi et `npm audit --omit=dev` n’a signalé aucune vulnérabilité connue dans les dépendances de production de l’API.
- La démo Cloudflare utilise des données simulées. Les droits Supabase, la livraison des e-mails et les sessions entre domaines restent à vérifier sur l’environnement cible.

## Revue du 14 décembre 2026

- La connexion par mot de passe vérifie à nouveau le hachage sous verrou PostgreSQL avant de créer une session. Une réinitialisation concurrente invalide ainsi les connexions fondées sur l’ancien mot de passe.
- Sur 15 minutes, la connexion accepte 30 tentatives par IP et 5 par combinaison adresse e-mail et IP. La confirmation d’une réinitialisation accepte 10 tentatives par IP. Les requêtes réussies comptent également.
- Chaque durée dispose de 10 000 compteurs en mémoire par instance. À saturation, les nouvelles clés reçoivent une réponse 429 avec `Retry-After`. Les compteurs actifs conservent leur expiration.
- Les journaux de requêtes Fastify excluent la chaîne de requête. Les exceptions internes renvoient une erreur générique. Vérifier séparément les journaux des proxys et de l’hébergeur.
- Le contrôle `npm audit --omit=dev` du site, de l’API et de l’agent n’a signalé aucune vulnérabilité connue. Ce contrôle ne couvre ni les dépendances Python ni les images Docker.

## Verdict

Le socle est bon pour un petit projet : mots de passe hachés avec scrypt, jetons de session aléatoires et hachés, cookies `HttpOnly` et `Secure`, vérification d'e-mail, OAuth avec `state`, PKCE et `nonce`, validation Zod, requêtes SQL paramétrées, isolation par espace de travail, CORS avec liste d'origines et limite de corps de 16 Ko.

Vigil n'est pas « parfait » ou « le meilleur » sans conditions. Deux points peuvent bloquer la mise en ligne ou exposer les données. Ils sont décrits ci-dessous.

## Points bloquants

### 1. API Data de Supabase

Supabase expose le schéma `public` par son API REST. Si cette API reste active et que RLS est désactivé, la clé `anon` publique peut lire ou modifier les tables.

Action obligatoire, au choix :

- désactiver **Data API** dans Supabase : `Project Settings → API → Data API` ; ou
- appliquer toutes les migrations, dont `012_rls.sql` et `014_workspace_function_permissions.sql`.

La migration 014 retire les droits directs d’exécution des rôles `anon` et `authenticated` sur les deux fonctions internes. Après les 14 migrations, cette requête doit renvoyer deux lignes avec 15 tables, 15 protégées et aucun droit indiqué (`0`, `false`, `false`) sur un projet dédié sans autres tables publiques.

```sql
SELECT r.role_name, count(*) AS tables,
       count(*) FILTER (WHERE c.relrowsecurity) AS protegees,
       count(*) FILTER (WHERE has_table_privilege(r.role_name, c.oid,
         'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')) AS accessibles,
       has_function_privilege(r.role_name, 'public.seed_workspace_rules(uuid)', 'EXECUTE') AS seed,
       has_function_privilege(r.role_name, 'public.initialize_workspace()', 'EXECUTE') AS init
FROM (VALUES ('anon'::name), ('authenticated'::name)) AS r(role_name)
CROSS JOIN pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
GROUP BY r.role_name;
```

La migration active RLS sur toutes les tables et retire les droits des rôles `anon` et `authenticated`. L'API Vigil se connecte avec le rôle propriétaire, qui contourne RLS. Ne connectez pas l'API avec un rôle non propriétaire sans ajouter des politiques RLS.

Vérifiez ensuite qu'une requête REST avec la clé `anon` ne renvoie aucune ligne de `users`, `servers` ou `metrics`.

### 2. Sessions sur Cloudflare et connexions entre domaines

Le Worker de Vigil relaie les requêtes HTTP de l’API et le flux WebSocket sur le domaine du site. Il transmet uniquement les cookies de session et de connexion OAuth de Vigil. Vérifier après chaque changement de domaine que le client appelle bien cette origine et que le WebSocket refuse les sessions anonymes avant ouverture.

Si le site Cloudflare `https://vigil-web.oneclic.workers.dev` appelle directement une API sur `*.onrender.com`, le navigateur traite le cookie de session comme un cookie tiers.

Le code de production utilise `SameSite=None; Secure` et le préfixe `__Host-`. Tester la connexion avec les cookies tiers bloqués, puis recharger la page et vérifier que la session et le flux en direct restent actifs.

Solution recommandée : utiliser un même domaine pour le site et l'API, par exemple :

- site : `vigil.example.com`
- API : `api.vigil.example.com`

Dans ce cas, les deux hôtes partagent le même domaine principal et le cookie reste un cookie de première partie. Une autre solution est de faire passer les requêtes HTTP de l'API par le domaine du site avec un proxy. Vérifiez aussi le WebSocket `/ws` après le déploiement.

Sans domaine commun, testez la connexion dans Chrome, Firefox et Safari. Un échec de connexion après le déploiement peut venir de ce point, pas du mot de passe.

## Corrections appliquées

- Cookie de session `__Host-vigil_session`, `HttpOnly`, `Secure`, `SameSite=None` en production.
- En-têtes de sécurité sur le site : CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP et CORP.
- En-têtes de sécurité et `Cache-Control: no-store` sur l'API.
- Contrôle de la configuration en production : origines HTTPS obligatoires, `DATABASE_URL` avec `sslmode` sécurisé.
- En production, les écritures du site et le flux WebSocket exigent un en-tête `Origin` exactement présent dans `CORS_ORIGINS`. Vérifiez que le proxy le transmet. Les routes agent et Python utilisent leurs clés dédiées et ne sont pas concernées.
- `trustProxy` activé derrière Render pour que les limites de débit utilisent l'adresse du client.
- Limite de débit sur l'ingestion : 600 requêtes par minute et par adresse IP, 120 par minute et par serveur.
- Taille maximale des messages WebSocket limitée à 1 Ko.
- Jeton de réinitialisation du mot de passe dans le fragment d'URL (`#token=...`), donc absent des journaux et du `Referer`.
- Migration RLS `012_rls.sql`.
- Image API exécutée avec l'utilisateur `node`, pas `root`.
- Image API sur Node 22, avec le contexte Docker à la racine pour copier `infra/db` et appliquer les migrations.
- Fichiers `.dockerignore` pour ne pas copier `.env` dans les images.
- Dépendance `cross-spawn` mise à jour par `overrides` dans `apps/web/package.json`.

## Vérifications à faire après le déploiement

1. `curl -I https://votre-api.onrender.com/health` : réponse 200 et en-têtes de sécurité.
2. Connexion, rechargement de la page, déconnexion, puis reconnexion.
3. Attendre une mesure de l'agent : le serveur passe en ligne et le WebSocket met à jour l'interface.
4. Mot de passe oublié : le lien doit contenir `#token=` et jamais `?token=`.
5. Tester l'API Data Supabase avec la clé `anon` : accès refusé.
6. Vérifier que Render reçoit bien `CORS_ORIGINS`, `VIGIL_WEB_ORIGIN`, `VIGIL_INTERNAL_TOKEN` et `DATABASE_URL`.
   Si seul le site Cloudflare actuel utilise l’API, définir les deux origines sur `https://vigil-web.oneclic.workers.dev` sans barre finale. Pour les confirmations par e-mail sur Render gratuit, ajouter `VIGIL_BREVO_API_KEY` et `VIGIL_MAIL_FROM` et tester la réception.
7. Vérifier que le service Python utilise le même `VIGIL_INTERNAL_TOKEN`.
8. Garder le jeton interne et les clés `vgl_live_...` hors des journaux, des captures et du dépôt.

## Limites connues

- Pas de MFA.
- Pas de journal d'audit des actions administrateur.
- Pas de WAF ni de protection DDoS dédiée.
- Limites de débit en mémoire : correctes avec une seule instance Render, à remplacer par Redis si vous scalez.
- scrypt utilise le coût par défaut de Node.js. Il est acceptable, mais Argon2id serait préférable à long terme.
- Pas de contrôle des mots de passe compromis.
- Pas de test de restauration de sauvegarde.
- La CSP est active en production ; vérifiez l'interface dans un navigateur après le premier déploiement.
- `npm audit` ne doit pas remplacer une mise à jour régulière des dépendances.
- Les 13 migrations, dont `012_rls.sql`, ont été exécutées le 14 décembre sur une base PostgreSQL 18 temporaire. Cette base locale ne reproduit pas les rôles Supabase. Vérifier leurs droits sur l’environnement cible avant publication.
