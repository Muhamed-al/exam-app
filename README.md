# SmartPark — Réservation de places de parking (Node.js + MySQL)

Application de l'examen TP AWS **SmartPark** : choix d'une date, d'une zone et d'une place sur le plan du parking, réservations stockées dans **MySQL (Amazon RDS)**.

## Démarrage

```bash
npm install
npm start          # écoute sur le port 80 (variable PORT pour changer, ex. PORT=3000 npm start)
```

Le port 80 correspond au Target Group de l'examen (HTTP 80). Le User Data lance `npm start` en root, ce qui autorise ce port.

## Base de données

Sur l'instance (Session Manager), renseigner `config.js` :

```js
host: '[DATABASE-ENDPOINT]',   // endpoint RDS
port: 3306,
user: '[USERNAME]',
password: '[PASSWORD]',
```

Puis lancer la migration, qui **crée automatiquement la base** `smartpark_db` (si elle n'existe pas), les tables, et **charge les données** (3 zones, 36 places) :

```bash
npm run init-db
```

La commande peut être relancée sans erreur ni doublon. **Pas besoin de redémarrer l'application** : elle recharge `config.js` automatiquement dès qu'il est modifié.

> L'Auto Scaling Group lance 2 instances : `config.js` doit être renseigné sur **chacune** d'elles (sinon l'une des deux répond « Base de données non configurée » derrière l'ALB).

## Points utiles pour le déploiement AWS

| Élément | Valeur |
|---|---|
| Port de l'application | **80** (Target Group HTTP 80, SG des instances : TCP 80 depuis le SG de l'ALB) |
| Health check du Target Group | `GET /` → 200 (ne dépend pas de la base) |
| Instance qui a répondu | pied de page de l'appli, `GET /api/info` ou en-tête `X-Served-By` |
| Port MySQL | 3306 (SG RDS : TCP 3306 depuis le SG des instances) |

Le pied de page affiche aussi l'état de la base (`non configurée`, `connectée` ou l'erreur), ce qui permet de vérifier rapidement `config.js` et le Security Group RDS.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/zones` | Zones du parking et tarif journée |
| GET | `/api/places?date=AAAA-MM-JJ` | Places et leur disponibilité à cette date |
| GET | `/api/reservations` | 12 dernières réservations |
| POST | `/api/reservations` | Réserver (`place_id`, `date`, `nom`, `immatriculation`, `email`) |
| GET | `/api/info` | Instance et état de la base |

Une place ne peut être réservée qu'une fois par jour (contrainte `UNIQUE` en base, réponse 409 sinon).
