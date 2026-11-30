# Interface web de Vigil

Depuis la racine du dépôt, lancez `npm --prefix apps/web run dev` et ouvrez <http://localhost:3000>. La page d’accueil publique se consulte avec le site seul. Elle reprend la maquette du projet et permet de sélectionner l’un des trois serveurs d’exemple pour afficher sa courbe. [Maquette d’accueil](../../docs/design/landing%20page.png)

Le lien **Dashboard** en pied de page ouvre `/dashboard`. Les pages de supervision utilisent la session administrateur et l’API sur `http://localhost:4000` par défaut. Le guide principal décrit le démarrage de PostgreSQL, de l’API, de l’agent et du service de détection. [Installation de Vigil](../../README.md)

| Page | Usage |
| --- | --- |
| `/` | Présentation, démo interactive et exemples chiffrés de la maquette avec un lien vers les résultats mesurés |
| `/login` | Connexion administrateur |
| `/dashboard` | Vue d’ensemble de l’infrastructure |
| `/servers` | Gestion des serveurs et accès aux courbes de chaque agent |
| `/alerts` et `/incidents` | Consultation des alertes et de leur historique |
| `/methods` | Enregistrement et évaluation des essais |
| `/settings` | Modification des règles de détection |

Pour vérifier la compilation de production, lancez `npm --prefix apps/web run build`.
