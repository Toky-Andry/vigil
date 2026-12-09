# Vigil

Vigil surveille des serveurs, collecte leurs métriques et signale les incidents avec des seuils fixes, EWMA et Isolation Forest.

Le cahier des charges décrit le périmètre de Vigil, les critères de validation et le protocole d’évaluation. [Cahier des charges](docs/cahier-des-charges.md)

Avant une mise en ligne, suivez le [contrôle de sécurité](docs/security-checklist.md).

Si Vigil tourne déjà, suivez le [parcours du premier serveur](#créer-un-compte-et-ajouter-son-premier-serveur) ou les étapes pour [inviter un collègue](#partager-un-espace).

## Prérequis

- Windows avec PowerShell, Node.js 22.9 ou plus récent, et npm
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
   docker compose --env-file .env -f infra/docker-compose.yml --profile mail up -d
   docker ps
   ```

   Attendez que `vigil-db` soit `healthy`. Si votre base tourne déjà, ne relancez pas cette étape.

3. Sur une base vide uniquement, appliquez les scripts SQL dans l'ordre :

   ```powershell
   npm --prefix apps/api run db:migrate
   ```

   Le migrateur applique les fichiers de `infra/db` dans l'ordre, enregistre chaque migration dans `schema_migrations` et refuse de les rejouer. Sur une base existante qui contient déjà les tables Vigil, marquez-les comme appliquées sans les rejouer :

   ```powershell
   npm --prefix apps/api run db:migrate -- --baseline
   ```

   Ne les rejouez pas sur une base qui contient déjà les tables Vigil.

   Pour passer d’une installation avec connexion (migration 004 déjà appliquée) aux espaces privés, arrêtez l’API, puis appliquez la migration suivante une seule fois avant de redémarrer :

   ```powershell
   Get-Content infra\db\005_workspaces.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
   ```

   Le compte le plus ancien devient propriétaire des serveurs, de leur historique et des règles existantes. Les autres comptes disposent chacun d’un espace personnel. Si l’installation contient déjà des serveurs et qu’aucun compte n’existe, créez d’abord le propriétaire avec la commande de l’étape 6.

   Si la migration 005 est déjà appliquée, passez à la migration 006 pour la confirmation par e-mail. Les comptes existants conservent leurs données et doivent confirmer une fois leur adresse. Pour Google ou GitHub, appliquez ensuite les migrations 007 et 008 dans cet ordre.

   La migration 009 est nécessaire au démarrage de l’API. Sur une installation existante, appliquez-la avant de redémarrer l’API.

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

6. Vous pouvez créer votre compte sur le site après son démarrage, ou depuis le terminal avec votre adresse e-mail et un mot de passe de 12 à 256 caractères.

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

7. Chaque serveur reçoit sa propre clé d’agent. Vous pouvez le créer depuis le site en suivant le parcours illustré plus bas, ou depuis le terminal.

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

Pour créer un compte ou tester une invitation, démarrez PostgreSQL, puis l’API et le site (terminaux 1 et 4 ci-dessous). Une fois la clé du premier serveur configurée, lancez l’agent dans le terminal 2 pour collecter les mesures. Le service Python du terminal 3 assure la détection adaptative.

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
L’accueil public propose une démo de télémétrie simulée. Cliquez sur **Try the live demo**, choisissez un serveur et utilisez **Demo replay** pour rejouer sa courbe. Si vous avez déjà un compte, **Dashboard** ouvre votre tableau de bord après connexion. La session dure sept jours. Le bouton **Se déconnecter** en haut à droite la ferme pour tous les onglets qui la partagent. En production (`NODE_ENV=production`), servez le site et l’API en HTTPS pour que le navigateur envoie le cookie de session.

## Créer un compte et ajouter son premier serveur

Depuis l’accueil, cliquez sur **Créer un compte**. Saisissez votre adresse e-mail et un mot de passe de 12 à 256 caractères, puis cliquez sur **Créer mon compte**. Ouvrez le lien de confirmation dans le navigateur où vous venez de vous inscrire et cliquez sur **Confirmer mon adresse**. Vous pouvez ensuite ouvrir votre espace personnel, qui contient les règles CPU, RAM et disque par défaut. Pour un compte existant, connectez-vous puis cliquez sur **Renvoyer le lien** si la confirmation est demandée.

En local, le bouton **Ouvrir Mailpit** mène à la boîte de test qui reçoit les messages quand le profil Docker `mail` est démarré. Utilisez `http://localhost:3000` pour l’inscription et l’ouverture du lien. Le lien expire 30 minutes après l’envoi. Si vous changez de navigateur ou de fenêtre privée, connectez-vous et demandez un nouveau lien depuis cette session. [Boîte de test Mailpit](http://localhost:8025)

En production, configurez dans `apps/api/.env` l’origine HTTPS du site (`VIGIL_WEB_ORIGIN`), le relais SMTP (`VIGIL_SMTP_URL`) et l’expéditeur autorisé (`VIGIL_MAIL_FROM`). Utilisez un domaine ou une adresse d’expédition validés par le fournisseur de messagerie.

<img src="docs/captures/inscription.png" width="400" alt="Formulaire d’inscription de Vigil avec les champs adresse e-mail et mot de passe, puis le bouton Créer mon compte.">

Dans le tableau de bord, cliquez sur **Ajouter mon premier serveur**. Donnez-lui un nom reconnaissable, par exemple `web-01`. L’adresse IP et le système sont facultatifs. Cliquez sur **Créer le serveur**.

![Formulaire Nouveau serveur rempli pour web-01, avec une adresse IP d’exemple et le système Ubuntu Server.](docs/captures/premier-serveur.png)

Copiez la clé API affichée avant de cliquer sur **Terminé**. Sur la machine à superviser, collez-la dans `apps/agent/.env`, à la ligne `VIGIL_API_KEY=`. Démarrez l’agent ou redémarrez-le si vous avez changé sa clé. Dans **Servers**, le serveur passe en ligne dès que l’API reçoit ses premières mesures. Cliquez sur son nom pour ouvrir ses courbes.

## Activer la connexion Google

Dans Google Cloud, configurez l’écran de consentement de Vigil dans **Google Auth Platform**. Créez ensuite un client OAuth de type **Application Web** et ajoutez `http://localhost:4000/api/v1/auth/google/callback` aux **URI de redirection autorisés**. Dans une configuration qui utilise une audience de test, ajoutez vos comptes de test si la console le demande. [Configuration Google Auth Platform](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

Sur une base existante qui possède déjà la migration 006, appliquez les migrations 007 à 009 avant de redémarrer l’API. La migration 008 conserve les associations Google et les prépare à cohabiter avec GitHub.

```powershell
Get-Content .\infra\db\007_google_auth.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
Get-Content .\infra\db\008_github_auth.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
Get-Content .\infra\db\009_account_deletion.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
```

Renseignez les variables suivantes dans `apps/api/.env`.

```dotenv
VIGIL_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
VIGIL_GOOGLE_CLIENT_SECRET=your-client-secret
VIGIL_GOOGLE_REDIRECT_URI=http://localhost:4000/api/v1/auth/google/callback
VIGIL_WEB_ORIGIN=http://localhost:3000
```

Après le redémarrage de l’API, ouvrez le site sur `http://localhost:3000`. Un nouveau compte peut utiliser **Continuer avec Google** sur la page de connexion ou d’inscription. Pour une adresse que Google confirme en tant que fournisseur de messagerie, l’accès est immédiat. Si Google ne fait pas autorité sur cette adresse, Vigil envoie son propre lien de confirmation.

Si votre adresse est déjà utilisée par un compte Vigil, connectez-vous avec votre mot de passe. Dans **Settings → Mon compte**, cliquez sur **Associer mon compte Google** et choisissez le compte Google qui correspond à votre adresse vérifiée. Les prochaines connexions Google ouvriront le même espace Vigil. Les invitations en cours reprennent après la connexion ou la confirmation de l’e-mail.

En production, utilisez un client OAuth distinct, l’origine HTTPS du site et l’URI de retour HTTPS de l’API. Gardez le secret du client dans l’environnement de l’API.

## Activer la connexion GitHub

Dans GitHub, ouvrez **Settings → Developer settings → OAuth Apps → New OAuth App**. Pour un test local, donnez à l’application le nom **Vigil local**, indiquez `http://localhost:3000` comme **Homepage URL** et saisissez `http://localhost:4000/api/v1/auth/github/callback` dans **Authorization callback URL**. [Créer une application OAuth GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)

Si la migration 007 est déjà appliquée, arrêtez l’API et appliquez les migrations 008 et 009.

```powershell
Get-Content .\infra\db\008_github_auth.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
Get-Content .\infra\db\009_account_deletion.sql | docker exec -i vigil-db psql -v ON_ERROR_STOP=1 -U vigil -d vigil
```

Ajoutez ces variables à `apps/api/.env`, puis redémarrez l’API.

```dotenv
VIGIL_GITHUB_CLIENT_ID=your-github-client-id
VIGIL_GITHUB_CLIENT_SECRET=your-github-client-secret
VIGIL_GITHUB_REDIRECT_URI=http://localhost:4000/api/v1/auth/github/callback
```

Le bouton **Continuer avec GitHub** apparaît sur les pages de connexion et d’inscription. GitHub peut transmettre les adresses privées avec l’autorisation `user:email`. Vigil demande sa propre confirmation si l’adresse reçue est non vérifiée. Si GitHub ne transmet aucune adresse utilisable, Vigil propose le formulaire d’inscription par e-mail et conserve l’invitation en cours. [Accès aux adresses GitHub](https://docs.github.com/en/rest/users/emails#list-email-addresses-for-the-authenticated-user)

Pour rattacher GitHub à un compte existant, connectez-vous d’abord à Vigil, puis ouvrez **Settings → Mon compte → Associer mon compte GitHub**. Une des adresses vérifiées par GitHub doit correspondre à l’adresse vérifiée dans Vigil. En production, créez une application OAuth pour l’URL publique HTTPS.

## Partager un espace

**Depuis le compte propriétaire**, ouvrez **Settings → Membres**, saisissez l’adresse e-mail du collègue et cliquez sur **Créer un lien d’invitation**. Cliquez sur **Copier le lien** et transmettez-le au destinataire. Il est valable sept jours, pour une seule acceptation. Remplacer le lien pour la même adresse désactive le précédent.

![Section Membres des paramètres avec l’adresse du collègue et le bouton Créer un lien d’invitation.](docs/captures/inviter-un-collegue.png)

**Depuis le compte du collègue**, ouvrez le lien. Choisissez **Se connecter** ou **Créer un compte** avec l’adresse invitée. Si nécessaire, confirmez votre e-mail dans le même navigateur puis cliquez sur **Reprendre l’invitation**. Vérifiez l’adresse affichée et cliquez sur **Accepter l’invitation**.

<img src="docs/captures/accepter-invitation.png" width="400" alt="Le destinataire retrouve son adresse e-mail sur la page Rejoindre un espace et peut accepter l’invitation.">

Pour essayer les deux rôles sur le même PC, gardez le propriétaire connecté dans sa fenêtre habituelle et ouvrez le lien dans une fenêtre privée (sous Windows, **Ctrl + Maj + N** dans Chrome ou Edge). Si Vigil affiche « Vous avez envoyé cette invitation », vous êtes encore connecté avec le compte propriétaire.

Après acceptation, le collègue voit les serveurs de l’espace partagé. Le sélecteur en haut du tableau de bord lui permet de revenir à **Mon espace**. Les membres peuvent gérer les serveurs, les règles et les expériences de l’espace actif. Dans **Settings → Membres**, le propriétaire peut annuler une invitation en attente ou retirer l’accès d’un membre.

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

## Agent en service (Linux)

Sur un hôte Linux, l’agent peut tourner comme service systemd. Exemple de fichier `/etc/systemd/system/vigil-agent.service` :

```ini
[Unit]
Description=Vigil agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/vigil/apps/agent
EnvironmentFile=/opt/vigil/apps/agent/.env
ExecStart=/usr/bin/npm run start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Activez-le avec `sudo systemctl daemon-reload && sudo systemctl enable --now vigil-agent`. Les journaux sont accessibles via `journalctl -u vigil-agent -f`.

## Fichiers locaux et secrets

Les fichiers `.env`, les clés d'agent et le jeton interne sont locaux et ignorés par Git. Ne faites pas `git add -f` sur ces fichiers. `.env.example` contient des exemples, pas des secrets réels.
