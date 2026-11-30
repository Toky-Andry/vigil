# Vigil

Vigil surveille des serveurs, collecte leurs métriques et signale les incidents avec des seuils fixes, EWMA et Isolation Forest.

## Prérequis

- Windows avec PowerShell, Node.js et npm
- Python 3.11 ou 3.12 pour le service d'anomalies
- Docker Desktop si PostgreSQL n'est pas déjà démarré

## Premier démarrage

Ouvrez PowerShell à la racine du dépôt (`D:\dev\vigil`). Les étapes d'installation ci-dessous sont à faire une seule fois.

1. Préparez les fichiers locaux :

   ```powershell
   Copy-Item .env.example .env
   Copy-Item apps\api\.env.example apps\api\.env
   Copy-Item apps\agent\.env.example apps\agent\.env
   ```

2. Si PostgreSQL n'est pas déjà en marche, démarrez-le :

   ```powershell
   docker compose --env-file .env -f infra/docker-compose.yml up -d
   docker ps
   ```

   Attendez que `vigil-db` soit `healthy`. Si votre base tourne déjà, ne relancez pas cette étape.

3. Sur une base vide uniquement, appliquez les scripts SQL dans l'ordre :

   ```powershell
   Get-Content infra\db\001_init.sql | docker exec -i vigil-db psql -U vigil -d vigil
   Get-Content infra\db\002_indexes.sql | docker exec -i vigil-db psql -U vigil -d vigil
   Get-Content infra\db\003_alerts.sql | docker exec -i vigil-db psql -U vigil -d vigil
   Get-Content infra\db\004_auth.sql | docker exec -i vigil-db psql -U vigil -d vigil
   Get-Content infra\db\005_workspaces.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
   ```

   Ne les rejouez pas sur une base qui contient déjà les tables Vigil.

   Pour passer d’une installation avec connexion (migration 004 déjà appliquée) aux espaces privés, arrêtez l’API, puis appliquez la migration suivante une seule fois avant de redémarrer :

   ```powershell
   Get-Content infra\db\005_workspaces.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
   ```

   Le compte le plus ancien devient propriétaire des serveurs, de leur historique et des règles existantes. Les autres comptes disposent chacun d’un espace personnel. Si l’installation contient déjà des serveurs et qu’aucun compte n’existe, créez d’abord le propriétaire avec la commande de l’étape 6.

4. Installez les dépendances Node, dans chaque dossier :

   ```powershell
   cd apps\api; npm install
   cd ..\agent; npm install
   cd ..\web; npm install
   cd ..\..
   ```

5. Créez l'environnement Python :

   ```powershell
   python -m venv services\anomaly\.venv
   & .\services\anomaly\.venv\Scripts\python.exe -m pip install -r .\services\anomaly\requirements.txt
   ```

6. Sur une installation neuve, ouvrez **Créer un compte** une fois l’API et le site démarrés. Pour créer le compte depuis le terminal, utilisez votre adresse e-mail et un mot de passe de 12 à 256 caractères.

   ```powershell
   $securePassword = Read-Host "Mot de passe administrateur" -AsSecureString
   $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
   try {
     $env:VIGIL_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
     npm --prefix apps/api run user:create -- admin@example.com
   } finally {
     Remove-Item Env:VIGIL_ADMIN_PASSWORD -ErrorAction SilentlyContinue
     [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
     $securePassword.Dispose()
   }
   ```

   Remplacez `admin@example.com` par votre adresse e-mail. La commande ne montre pas le mot de passe et ne le met pas dans l’historique PowerShell.

7. Créez une clé API pour chaque serveur. Si l’API et le site sont démarrés, connectez-vous et ouvrez **Servers → Ajouter un serveur**. Saisissez son nom et, si vous les connaissez, son adresse IP et son système. Vous pouvez aussi utiliser la commande suivante :

   ```powershell
   cd apps\api
   npm run server:create -- omen-dev 127.0.0.1 Windows admin@example.com
   ```

   Remplacez `admin@example.com` par l’adresse du propriétaire de l’espace. Copiez la clé `vgl...` affichée une seule fois dans `apps\agent\.env`, après `VIGIL_API_KEY=`. Ne la partagez pas et ne la commitez pas. Revenez ensuite à la racine : `cd ..\..`.

8. Générez un jeton interne aléatoire à partager entre l'API et le service Python :

   ```powershell
   $bytes = New-Object 'System.Byte[]' 32
   $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
   $rng.GetBytes($bytes)
   $token = [Convert]::ToBase64String($bytes)
   $rng.Dispose()
   $token
   ```

   Copiez la valeur affichée dans `apps\api\.env`, après `VIGIL_INTERNAL_TOKEN=`. Gardez-la secrète. Elle est différente de la clé `vgl...` de l'agent.

## Démarrer Vigil

Gardez les services ouverts dans quatre terminaux PowerShell. L'API, l'agent et le site nécessitent chacun leur terminal. Le service Python doit aussi tourner pour la détection adaptative.

**Terminal 1 — API Node** (l'API lit `apps/api/.env`) :

```powershell
cd D:\dev\vigil\apps\api
npm run dev
```

Attendez `Server listening at http://127.0.0.1:4000`.

**Terminal 2 — agent** :

```powershell
cd D:\dev\vigil\apps\agent
npm run dev
```

Les lignes `ok cpu=... ram=... disk=...` confirment l'envoi des mesures.

**Terminal 3 — détection Python** :

```powershell
cd D:\dev\vigil
$env:VIGIL_API_URL = "http://127.0.0.1:4000"
& .\services\anomaly\.venv\Scripts\python.exe .\services\anomaly\anomaly_service.py
```

En local, le service lit le jeton interne dans `apps/api/.env`. Une variable d’environnement `VIGIL_INTERNAL_TOKEN` définie explicitement a priorité.

**Terminal 4 — site web** :

```powershell
cd D:\dev\vigil\apps\web
npm run dev
```

Ouvrez <http://localhost:3000>. Les pages Overview, Servers, Alerts, Incidents et Detection methods utilisent les données de l'API sur le port 4000.
L’accueil public présente Vigil et propose une démo de télémétrie simulée. Cliquez sur **Try the live demo**, choisissez un serveur et utilisez **Demo replay** pour rejouer sa courbe. Le bouton **Dashboard** en haut à droite ouvre `/dashboard`. Le bouton **Créer un compte** ouvre `/register` et crée un espace personnel avec les règles CPU, RAM et disque par défaut. La session dure sept jours. Le bouton **Se déconnecter** en haut à droite la ferme pour tous les onglets qui la partagent. En production (`NODE_ENV=production`), servez le site et l’API en HTTPS pour que le navigateur envoie le cookie de session.

## Partager un espace

Dans **Settings → Membres**, saisissez l’adresse e-mail du collègue et cliquez sur **Créer un lien d’invitation**. Copiez le lien et transmettez-le directement au destinataire. Il est valable sept jours, pour une seule acceptation. Générer un nouveau lien pour la même adresse remplace le précédent.

Le collègue ouvre le lien, se connecte ou crée son compte avec l’adresse invitée, puis clique sur **Accepter l’invitation**. Le sélecteur en haut du tableau de bord lui permet de passer de son espace personnel à l’espace partagé. Les membres peuvent gérer les serveurs, les règles et les expériences de l’espace actif. Le propriétaire gère les invitations et peut retirer l’accès dans **Settings → Membres**.

## Vérifier le fonctionnement

Dans un autre terminal PowerShell, vérifiez que l’API répond.

```powershell
Invoke-RestMethod http://127.0.0.1:4000/health
```

La commande renvoie `status: ok`. Connectez-vous au site et ouvrez **Servers**. Le serveur doit passer à `online` après l’envoi des mesures. La route `GET /api/v1/servers` exige une session et renvoie HTTP 401 si elle est appelée sans cookie. Ouvrez **Detection methods** pour voir le résumé des expériences déjà enregistrées. Les chiffres restent provisoires tant qu’il y a peu d’expériences.

Dans **Settings**, modifiez le seuil en pourcentage, la durée en secondes et la sévérité d’une règle CPU, RAM ou disque, puis cliquez sur **Enregistrer** dans sa fiche. Après rechargement, les valeurs enregistrées restent affichées. Le moteur relit les règles à chaque cycle de dix secondes. Les incidents déjà enregistrés conservent leur sévérité historique.

Dans **Servers**, le bouton **Révoquer** permet de bloquer la clé de l’agent après confirmation. Le serveur reste dans cette liste avec le statut **Révoqué** et sa date de révocation. Cliquez sur son nom pour consulter les mesures déjà reçues.

Pour effacer un serveur et son historique, ouvrez **Servers**, cliquez sur **Supprimer** dans la colonne **Actions** de sa ligne, vérifiez son nom puis cliquez sur **Supprimer définitivement**. Cette action efface sa fiche, sa clé API, ses mesures, ses incidents et ses expériences.

## Tests et expériences

Pour tester la fermeture des sessions HTTP et WebSocket, définissez `VIGIL_TEST_DATABASE_URL` vers une base PostgreSQL de test contenant les migrations Vigil. À la racine, lancez `npm --prefix apps/api run test:auth`. Le test crée puis supprime son propre utilisateur.

Avec cette même variable, `npm --prefix apps/api run test:settings` vérifie l’enregistrement des règles et leur effet sur les nouveaux incidents dans un schéma temporaire.

`npm --prefix apps/api run test:servers` utilise également `VIGIL_TEST_DATABASE_URL` pour tester la création d’un serveur, l’envoi d’une mesure, la révocation et la consultation de son historique.

La commande `npm --prefix apps/api run test:workspaces` vérifie la migration, l’isolation entre deux comptes, les invitations, le retrait et le flux en direct dans un schéma temporaire.

Tests unitaires Python :

```powershell
cd D:\dev\vigil
& .\services\anomaly\.venv\Scripts\python.exe -m unittest discover -s services\anomaly
```

Dans **Detection methods**, choisissez le serveur et le scénario, puis cliquez sur **Démarrer l’essai** juste avant l’injection. Cliquez sur **Terminer l’essai** à la fin de l’injection. Le tableau compte les détections CPU, RAM et disque pour les trois méthodes, et les interruptions d’agent pour Heartbeat.

Pour rejouer douze essais synthétiques dans un schéma PostgreSQL temporaire, lancez `npm --prefix apps/api run experiment:replay`. Si plusieurs comptes existent, ajoutez `-- adresse@exemple.com` pour choisir les règles à utiliser. Le protocole, les résultats mesurés et les commandes d’export figurent dans le [guide des expériences](services/anomaly/README.md).

## Fichiers locaux et secrets

Les fichiers `.env`, les clés d'agent et le jeton interne sont locaux et ignorés par Git. Ne faites pas `git add -f` sur ces fichiers. `.env.example` contient des exemples, pas des secrets réels.
