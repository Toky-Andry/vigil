# Détection d'anomalies Vigil

Service Python qui lit les métriques depuis l'API Vigil, entraîne deux détecteurs par serveur et renvoie les incidents à l'API. Il n'accède pas directement à PostgreSQL.

## Sur Render

Dans le conteneur de l’API, `RENDER=true` lance un processus Python après l’ouverture du port HTTP. Il utilise le jeton interne sur la boucle locale et un seul fil de calcul. Ne lancez pas un second détecteur sur la même API. Pour désactiver le processus, définissez `VIGIL_EMBEDDED_DETECTOR=false` puis redéployez.

Le champ `detector` de `/health` indique `running` après un cycle complet réussi dans les 60 dernières secondes et `pending` pendant le démarrage ou en cas de retard. Un processus qui quitte est relancé après 30 secondes. La disponibilité de l’API reste indépendante.

En veille, la détection s’interrompt. Au réveil, les modèles sont reconstruits à partir des 2 000 dernières mesures par serveur sur sept jours et les incidents ouverts sont repris. Les mesures historiques servent à l’apprentissage sans déclencher d’alertes rétroactives. EWMA nécessite 30 mesures et Isolation Forest au moins 100 mesures d’apprentissage. Le service convient à une démonstration sur quelques machines. La mémoire consommée augmente avec le nombre de serveurs.

## Installation locale (PowerShell)

Depuis `D:\dev\vigil` :

```powershell
python -m venv services\anomaly\.venv
services\anomaly\.venv\Scripts\python -m pip install -r services\anomaly\requirements.txt
```

Configurez le jeton interne dans `apps/api/.env` en suivant l’étape 8 du [README](../../README.md). Dans le terminal de l’API :

```powershell
cd apps\api
npm run dev
```

Dans un autre terminal, lancez le service Python. Il lit le jeton local dans le même fichier que l’API. Une variable d’environnement explicite a priorité.

```powershell
cd D:\dev\vigil
services\anomaly\.venv\Scripts\python services\anomaly\anomaly_service.py
```

La base et l'API doivent être disponibles. `VIGIL_API_URL` vaut par défaut `http://127.0.0.1:4000`. Le service charge au démarrage jusqu'à sept jours d'historique (20 000 mesures au maximum), puis interroge l'API toutes les dix secondes. Donnez au moins 30 mesures à chaque serveur pour EWMA et 100 pour Isolation Forest. Les variables `VIGIL_HISTORY_DAYS`, `VIGIL_POLL_SECONDS`, `VIGIL_WARMUP_POINTS`, `VIGIL_EWMA_ALPHA`, `VIGIL_EWMA_MIN_DELTA`, `VIGIL_IF_MIN_POINTS` et `VIGIL_IF_CONTAMINATION` permettent d'ajuster l'expérience.

## Détecteurs

- **EWMA** compare CPU, RAM et disque à une moyenne exponentielle et à la variation récente. Une alerte est ouverte si l'écart dépasse le maximum entre le plancher configuré (12 points de pourcentage par défaut) et quatre fois la variation observée. Elle se résout après trois mesures normales. Pour la mémoire et le disque, une baisse peut aussi ramener la consommation à un niveau normal antérieur. Si trois mesures consécutives restent dans une plage de quatre points et que leur moyenne correspond à au moins 12 des 120 dernières mesures d’apprentissage, EWMA reprend cette moyenne comme référence. La tolérance correspond au tiers du plancher configuré, soit quatre points par défaut.
- **Isolation Forest** apprend les combinaisons CPU/RAM/disque/charge/réseau sur les 2 000 mesures récentes. Il s'active après 100 points et réentraîne le modèle toutes les 30 nouvelles mesures. Une alerte système se résout après cinq mesures normales.

Ces paramètres sont des valeurs de départ pour l'étude, pas des seuils scientifiquement validés. Conservez le même jeu d'expériences quand vous comparez les méthodes. Après tout changement de réglage, indiquez-le dans le rapport.

## Enregistrer une expérience

Dans **Detection methods**, sélectionnez un serveur en ligne et un scénario. Cliquez sur **Démarrer l’essai** juste avant l’injection, puis sur **Terminer l’essai** au moment où elle prend fin. L’essai en cours reste accessible après rechargement du site. Un seul essai peut démarrer à la fois sur un serveur.

Pour les essais physiques du rapport, notez le matériel, les réglages, la charge réellement atteinte et l’heure de début et de fin. Attendez au moins 100 mesures normales avec les paramètres Python par défaut et la résolution des incidents précédents. Répétez chaque scénario au moins trois fois dans des conditions comparables, en gardant des périodes de fonctionnement normal entre les essais.

| Scénario | Injection sur le serveur de test | Observation |
| --- | --- | --- |
| CPU | Lancez une tâche de calcul bornée en durée. Maintenez la charge au-delà de la fenêtre CPU affichée sur le site pour tester le seuil fixe. | Pourcentage CPU et durée du dépassement. |
| RAM | Sur une VM de test à mémoire limitée, utilisez une tâche dont le budget mémoire est connu. Choisissez un seuil compatible avec ce budget. | Pourcentage de RAM pendant toute la fenêtre configurée. |
| Disque | Configurez `VIGIL_DISK_MOUNT` sur un petit volume de test dédié. Vérifiez le point de montage et le pourcentage dans Vigil avant d’y copier un fichier de taille connue. | Occupation du volume et durée au-dessus du seuil. Retirez le fichier après l’essai. |
| Agent interrompu | Après une mesure reçue, démarrez l’essai, arrêtez l’agent avec `Ctrl+C`, attendez 90 s, terminez l’essai et relancez l’agent. | Incident Heartbeat et retour en ligne après réception d’une nouvelle mesure. |

Pour piloter les mêmes essais en ligne de commande, ouvrez la fiche du serveur dans **Servers** et copiez son UUID à la fin de l’adresse `/servers/<uuid>`.

```powershell
$serverId = Read-Host "UUID du serveur"
$exp = & services\anomaly\.venv\Scripts\python services\anomaly\experiment.py start --server $serverId --scenario cpu | ConvertFrom-Json
$exp.id
```

Pour explorer la réponse à une pointe CPU de 45 secondes sur le PC de test, lancez cette charge bornée. Pour une comparaison avec les seuils fixes, choisissez une durée supérieure à la fenêtre CPU configurée.

```powershell
$jobs = 1..([Environment]::ProcessorCount) | ForEach-Object {
  Start-Job -ArgumentList 45 -ScriptBlock {
    param($Seconds)
    $until = [DateTime]::UtcNow.AddSeconds($Seconds)
    $x = 1.0
    while ([DateTime]::UtcNow -lt $until) { $x = [Math]::Sqrt($x + 12345) }
  }
}
Wait-Job $jobs | Out-Null
Remove-Job $jobs
```

Pendant la charge, l'incident `EWMA / cpu_pct` devrait apparaître dans la page Alertes; l'Isolation Forest peut aussi signaler une combinaison inhabituelle. Puis fermez l'expérience avec l'UUID affiché :

```powershell
services\anomaly\.venv\Scripts\python services\anomaly\experiment.py end --id $exp.id
```

Scénarios acceptés : `cpu`, `memory`, `disk`, `agent_offline`, `other`. Pour `agent_offline`, gardez l'expérience ouverte entre l'arrêt et le redémarrage de l'agent. Limitez les charges et surveillez la machine : ce dépôt n'exécute pas lui-même de commande destructive ou de remplissage de disque.

## Calculer les résultats

Après plusieurs expériences terminées :

```powershell
services\anomaly\.venv\Scripts\python services\anomaly\evaluate.py
services\anomaly\.venv\Scripts\python services\anomaly\evaluate.py --format json
```

Le site et la commande utilisent le même calcul. Une ouverture d’incident est attribuée à un essai terminé du même serveur dont la fenêtre contient cette ouverture. Les seuils fixes et EWMA doivent aussi correspondre à la métrique injectée. Isolation Forest produit un signal système multivarié. Heartbeat est évalué sur les interruptions d’agent. Les essais historiques `other` restent visibles et sont exclus des scores. Si deux essais compatibles se chevauchent, l’ouverture est attribuée au début le plus récent.

Le rappel divise le nombre d’essais détectés par le nombre d’essais applicables à la méthode. Le délai part du début déclaré et s’arrête au premier incident attribué. La précision divise les ouvertures attribuées par toutes les ouvertures de cette méthode entre le début du premier essai applicable et la fin du dernier sur chaque serveur. Le taux d’incidents non attribués utilise la somme de ces durées en jours-serveur. Sur une machine réelle, une alerte non attribuée peut correspondre à une autre panne. Une précision sans incident ou un délai sans détection apparaît sous forme de tiret.

## Rejouer la campagne synthétique

Depuis la racine avec PostgreSQL démarré et les dépendances API et Python installées, lancez :

```powershell
npm --prefix apps/api run experiment:replay
```

La commande copie les règles actives dans un schéma PostgreSQL temporaire, y rejoue les mesures avec l’horloge simulée, affiche les résultats JSON puis supprime ce schéma. Elle exécute le moteur de seuils et Heartbeat de l’API ainsi que les détecteurs Python de Vigil. Les résultats du site restent ceux des essais enregistrés sur les serveurs réels.

Trois séries pseudo-aléatoires (graines 41, 42 et 43) représentent trois serveurs. Chaque série commence avec 120 mesures normales aux paramètres par défaut. Toutes les 10 s, on génère une mesure. Le CPU normal varie entre 9 et 24 %, la RAM entre 63 et 67 % et le disque entre 39 et 39,2 %. Pendant chaque injection de charge, la seule métrique ciblée monte entre 94 et 98 %. Les fenêtres CPU et RAM durent 370 s, la fenêtre disque 670 s et l’arrêt d’agent 90 s. Les débuts des scénarios suivants sont espacés de 180 s de la fin du précédent. Le délai utilise l’horloge simulée, avec mesure et évaluation au même instant.

La campagne actuelle exécute huit scénarios sur chacun des trois serveurs, soit 24 essais. Les neuf surcharges CPU, mémoire et disque servent au calcul du rappel et du délai des seuils fixes, d’EWMA et d’Isolation Forest. Les trois interruptions servent au calcul des scores de Heartbeat. Les douze essais complémentaires couvrent une hausse progressive de la mémoire, une dérive du disque, du bruit et une variation cyclique. Un score `null` indique que le scénario est exclu du calcul pour cette méthode.

Le champ `recoveries` compte pour chaque méthode les incidents ouverts et résolus sur toute la simulation, y compris les périodes entre les essais. Une méthode peut ouvrir plusieurs incidents pendant un même essai. Les chiffres historiques ci-dessous correspondent à la campagne initiale de 12 essais.

### Résultats du 30 novembre 2026

Règles du site lors de l’exécution : CPU > 85 % sur 310 s, RAM > 90 % sur 300 s et disque > 90 % sur 600 s. Les trois méthodes ont détecté chacun des trois essais de chaque charge. Heartbeat a détecté les trois interruptions.

| Méthode | Essais détectés | Délai moyen | Incidents attribués / observés |
| --- | ---: | ---: | ---: |
| Seuils fixes | 9/9 | 403,3 s | 9/9 |
| EWMA | 9/9 | 0 s (première mesure injectée) | 9/9 |
| Isolation Forest | 9/9 | 102,2 s | 21/25 |
| Heartbeat | 3/3 | 70 s | 3/3 |

Plusieurs incidents système peuvent s’ouvrir au cours du même essai. Les fenêtres de cette simulation totalisent peu de temps d’observation et les charges sont franches. La latence réseau, le décalage du cycle Python et les fluctuations de charge du second PC seront mesurés lors des essais physiques.

Tests unitaires : `services\anomaly\.venv\Scripts\python -m unittest discover -s services\anomaly`.

## Sécurité

Configurez le même `VIGIL_INTERNAL_TOKEN` de 32 caractères minimum pour l'API Node et le service Python. Gardez-le secret et ne le commitez pas. Les routes internes sont refusées si le jeton n'est pas configuré.
