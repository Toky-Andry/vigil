# Cahier des charges — Vigil

**Projet de Master 1 · Supervision de serveurs et détection d’anomalies**

## 1. Contexte et objectifs

Une hausse progressive de la consommation de mémoire ou de l’utilisation du disque peut passer inaperçue tant qu’aucun seuil fixe n’est franchi. À l’inverse, un pic ponctuel peut déclencher une alerte alors qu’il correspond à une activité habituelle du serveur.

Vigil collecte les métriques des machines supervisées, les affiche dans une interface web et enregistre les incidents détectés. Le projet de M1 vise à comparer trois méthodes sur un même protocole expérimental : les seuils fixes, la moyenne mobile exponentielle (EWMA) et Isolation Forest. Un mécanisme distinct, Heartbeat, signale les interruptions d’envoi de l’agent.

## 2. Utilisateurs

- **Visiteur** — consulte la page d’accueil et peut rejouer une démonstration sur des métriques simulées.
- **Propriétaire d’un espace** — crée un compte, supervise ses serveurs et invite des collaborateurs. Il peut annuler une invitation ou retirer un accès.
- **Membre invité** — rejoint l’espace partagé et peut y gérer les serveurs, les règles d’alerte et les expériences. Son espace personnel reste accessible depuis le sélecteur d’espace.

## 3. Exigences fonctionnelles

| Fonction | Comportement attendu |
| --- | --- |
| Authentification et accès | Permettre l’inscription, la connexion et la déconnexion. L’API réserve les données d’un espace à son propriétaire et à ses membres. Le lien d’invitation est valide sept jours, utilisable une seule fois et associé à l’adresse e-mail invitée. |
| Gestion des serveurs | Créer un serveur depuis le site avec un nom obligatoire. L’adresse IP et le système sont facultatifs. Afficher la clé d’agent une seule fois. La révocation bloque les nouveaux envois et conserve l’historique. La suppression définitive, avec confirmation, efface la fiche, les mesures, les incidents et les expériences du serveur. |
| Collecte des métriques | Échantillonner par défaut toutes les dix secondes l’utilisation du CPU, de la RAM et du disque ainsi que le trafic réseau. Ajouter la charge système quand elle est disponible. Authentifier chaque agent par sa propre clé et stocker les mesures horodatées dans PostgreSQL. |
| Consultation | Afficher l’état et le dernier contact des serveurs, les dernières mesures et les courbes sur 1 h, 6 h, 24 h ou 7 jours. Consulter les alertes actives, rechercher et filtrer l’historique des incidents, puis ouvrir un incident pour voir son contexte. |
| Règles configurables | Modifier depuis le site le seuil, la durée et la sévérité d’une règle CPU, RAM ou disque. Conserver la configuration après rechargement et l’appliquer au prochain cycle de détection. |
| Détection | Évaluer les règles fixes sur les mesures d’une fenêtre temporelle avec une couverture minimale. Détecter les écarts à la référence récente avec EWMA et les combinaisons inhabituelles de métriques avec Isolation Forest. Déclencher un incident Heartbeat après plus de 60 secondes sans mesure, puis le résoudre lorsque les envois reprennent. |
| Évaluation | Enregistrer les heures de début et de fin d’un essai de surcharge CPU, de pression mémoire, de remplissage du disque ou d’arrêt de l’agent. Présenter les résultats par scénario et par méthode dans **Detection methods**. |

## 4. Architecture et contraintes techniques

| Composant | Technologie et rôle |
| --- | --- |
| Agent | Node.js et TypeScript. Collecte les métriques sur la machine surveillée et les envoie à l’API par HTTP. |
| API | Fastify et TypeScript. Vérifie les accès, reçoit les mesures, évalue les seuils fixes et Heartbeat, et transmet les mises à jour au site via WebSocket. |
| Base de données | PostgreSQL. Conserve les comptes, les espaces, les serveurs, les mesures, les règles, les incidents et les expériences. |
| Service d’anomalies | Python. Lit les métriques et remonte les anomalies via l’API interne protégée par un jeton dédié. |
| Interface web | Next.js et Tailwind CSS. Fournit l’accueil public, les formulaires de connexion et le tableau de bord adapté aux écrans d’ordinateur et de téléphone. |

Les mots de passe, clés d’agents et jetons restent confidentiels. Les fichiers d’environnement contenant ces valeurs restent hors du dépôt Git. Pour une mise en ligne, le site et l’API doivent être accessibles en HTTPS et la base de données doit rester sur le réseau privé de l’hôte. [Guide d’installation](../README.md)

## 5. Critères de validation

| Parcours | Résultat observable |
| --- | --- |
| Inscription et partage | Un nouveau compte ouvre un espace personnel vide. Un second compte rejoint l’espace partagé avec une invitation qui lui est destinée. Après retrait de l’accès, il ne peut plus consulter l’espace partagé. |
| Collecte et historique | Après le démarrage de l’agent avec une clé valide, le serveur passe en ligne et de nouveaux points apparaissent dans ses courbes. Après révocation, les nouveaux envois sont refusés et les anciennes mesures restent consultables. |
| Règle d’alerte fixe | Les réglages persistent après rechargement. Un dépassement maintenu pendant la fenêtre définie, avec assez de mesures, déclenche un incident avec la sévérité enregistrée. |
| Interruption de l’agent | L’arrêt de l’agent pendant 90 secondes déclenche un incident Heartbeat. La reprise de la collecte ramène le serveur en ligne et permet la résolution de l’incident. |
| Évaluation | La page **Detection methods** présente, sur les essais terminés, le rappel, la précision, le délai moyen et le taux d’incidents non attribués selon le protocole documenté. |
| Consultation sur mobile | Sur un écran de 320 px, les pages restent utilisables sans défilement horizontal global. Les tableaux larges peuvent défiler dans leur propre cadre. |
| Mise en ligne, si retenue | Depuis un autre réseau, un utilisateur peut ouvrir le site en HTTPS, se connecter et consulter les métriques envoyées par un agent. |

## 6. Protocole du rapport de M1

Comparer les seuils fixes, EWMA et Isolation Forest sur les mêmes essais CPU, RAM et disque. Évaluer Heartbeat sur les arrêts d’agent. Avant les essais sur une machine de test, collecter au moins 100 mesures normales avec les paramètres Python par défaut. Répéter chaque scénario au moins trois fois et laisser les incidents précédents se résoudre entre les essais. Consigner le matériel, les réglages, les heures d’injection et la charge réellement atteinte.

Une première campagne de **12 essais synthétiques** est déjà documentée. Les résultats de cette campagne et ceux des futurs essais sur une machine de test seront présentés avec leurs conditions respectives, en précisant notamment que l’horloge de la simulation est contrôlée. [Protocole détaillé et résultats synthétiques](../services/anomaly/README.md#résultats-du-30-novembre-2026)

## 7. Livrables et étapes restantes

- **Application et documentation** — code source de Vigil, scripts de base de données et guide de démarrage. [Dépôt et guide](../README.md)
- **Rapport de M1** — architecture, description des méthodes, protocole, captures du tableau de bord, résultats et discussion des limites.
- **Validation en conditions réelles** — recueillir les métriques d’une machine de test et réaliser les quatre scénarios. Le déploiement public envisagé peut regrouper les services et un premier agent sur une VM Linux. Le Lenovo reste une option pour démontrer la supervision d’une deuxième machine.
- **Évolutions possibles** — notifications Telegram et génération de résumés d’incidents. L’interface actuelle présente les alertes et le détail des incidents.
