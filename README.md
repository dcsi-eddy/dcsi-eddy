# Suivi DCSI

Application web de recensement et d'évaluation des activités des Directions Centrales des Systèmes d'Information (DCSI), organisées par ministère, direction et service.

- **Consultation** : tableau de bord, classement sur 100, fiche par direction, liste des activités, exports PDF et Excel.
- **Administration** : saisie et circuit de validation des activités, organisation, notation, utilisateurs, journal d'audit.

## Démarrer la démonstration

Prérequis : Node.js 22.13 ou plus récent. Aucune base de données à installer.

```bash
npm install
```

```bash
npm run dev
```

Ouvrir http://localhost:3000. Au premier lancement, la base est créée et remplie de données **entièrement fictives** (5 ministères, 10 directions, environ 360 activités datées autour du jour d'installation).

### Comptes de test

Mot de passe commun : `Demo-DCSI-2026`

| Rôle | Adresse | Droits |
|---|---|---|
| Administrateur | `admin@dcsi.example` | Tout, dont organisation, notation, comptes et journal |
| Validateur | `validateur@dcsi.example` | Valide, rejette, renvoie, évalue et clôture (toutes directions) |
| Gestionnaire | `gestionnaire@dcsi.example` | Crée et suit les activités de sa direction (DCSI-MHN) |
| Lecteur | `lecteur@dcsi.example` | Consultation et exports |

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Lance l'application en développement |
| `npm run build` puis `npm start` | Compile puis lance en production |
| `npm run build:demo` | Construit dans `dist-demo/` une démonstration sans serveur : l'API tourne dans le navigateur, sur une base en mémoire |
| `npm run verifier` | Contrôle des types et tests |
| `npm run seed` | **Efface toutes les données** et recharge la démonstration (refusé si `NODE_ENV=production`) |

## Mise en production

Sur une base vide, l'application crée un administrateur à partir de variables d'environnement ; aucune donnée ni aucun compte de démonstration n'est chargé.

```bash
npm ci && npm run build
```

```bash
ADMIN_EMAIL=vous@exemple.ga ADMIN_PASSWORD='mot de passe de 12 caractères ou plus' TRUST_PROXY=1 npm start
```

| Variable | Rôle | Défaut |
|---|---|---|
| `PORT` | Port d'écoute | `3000` |
| `DATA_DIR` | Dossier de la base et des pièces jointes | `./data` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Premier administrateur (base vide seulement) | |
| `TRUST_PROXY` | Nombre de mandataires inverses devant l'application, pour journaliser la bonne adresse IP | aucun |
| `COOKIE_SECURE` | Cookie de session réservé à HTTPS | `true` en production |
| `DEMO` | Charge la démonstration et affiche les comptes de test | `true` hors production |

À prévoir avant une ouverture réelle :

- placer l'application derrière un mandataire **HTTPS** ;
- démarrer sur un `DATA_DIR` neuf, jamais sur une base de démonstration ;
- **sauvegarder `DATA_DIR`** en entier, application arrêtée (ou avec la commande `.backup` de SQLite) ;
- faire analyser les pièces jointes par un antivirus : l'application filtre les extensions et la taille (10 Mo), pas le contenu.

La base SQLite convient à une instance unique. Pour plusieurs serveurs en parallèle, il faudrait migrer vers PostgreSQL ; tout l'accès aux données est dans `server/`.

Voir [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md) pour le guide d'utilisation, la notation, l'API et le modèle de données.
