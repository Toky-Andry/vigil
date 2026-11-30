# Interface web de Vigil

Depuis la racine du dépôt, lancez `npm --prefix apps/web run dev` et ouvrez <http://localhost:3000>. La page d’accueil publique se consulte avec le site seul. Elle reprend la maquette du projet et permet de sélectionner l’un des trois serveurs d’exemple pour afficher sa courbe. [Maquette d’accueil](../../docs/design/landing%20page.png)

Le bouton **Dashboard** en haut à droite ouvre `/dashboard`. Si la session a expiré ou que vous êtes déconnecté, Vigil vous dirige vers `/login`. Les pages de supervision utilisent l’API sur `http://localhost:4000` par défaut. Le guide principal décrit le démarrage de PostgreSQL, de l’API, de l’agent et du service de détection. [Installation de Vigil](../../README.md)

| Page | Usage |
| --- | --- |
| `/` | Présentation, démo interactive et exemples chiffrés de la maquette avec un lien vers les résultats mesurés |
| `/login` et `/register` | Connexion et création d’un espace personnel |
| `/invite` | Acceptation d’une invitation avec le compte destinataire |
| `/dashboard` | Vue d’ensemble de l’infrastructure |
| `/servers` | Gestion des serveurs et accès aux courbes de chaque agent |
| `/alerts` et `/incidents` | Consultation des alertes et de leur historique |
| `/methods` | Enregistrement et évaluation des essais |
| `/settings` | Règles de détection et gestion des membres de l’espace |

Pour vérifier la compilation de production, lancez `npm --prefix apps/web run build`.
