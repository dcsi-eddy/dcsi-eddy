# Documentation

## 1. Circuit d'une activité

```
Brouillon ──soumettre──▶ À valider ──valider──▶ Validée ──démarrer──▶ En cours ──déclarer réalisée──▶ Réalisée ──évaluer──▶ Clôturée
    ▲                        │                     └───────────────déclarer réalisée──────────────────▶ │
    └── corriger ◀─ Rejetée ◀┘ (motif)                                    En cours ◀──renvoyer (motif)──┘
```

| Action | Gestionnaire (sa direction) | Validateur | Administrateur |
|---|:-:|:-:|:-:|
| Créer, soumettre, démarrer, déclarer réalisée, joindre des fichiers | ✓ | | ✓ |
| Modifier la fiche | brouillon ou rejetée | | tant que non clôturée |
| Supprimer | brouillon ou rejetée | | brouillon ou rejetée |
| Valider, rejeter, renvoyer, évaluer et clôturer | | ✓ | ✓ |

- « En retard » n'est pas un statut saisi : une activité validée ou en cours l'est automatiquement dès le lendemain de son échéance (heure de Libreville).
- Les échéances sont figées pour le gestionnaire après soumission. Les reporter demande l'administrateur, et le journal en garde la trace.
- Les brouillons, propositions en attente et rejets n'apparaissent pas en consultation.

## 2. Notation

Toutes les activités sont rattachées à une période par leur **date d'échéance**. La base de calcul est constituée des activités **échues ou déjà réalisées** : une activité à venir ne pénalise personne.

| Critère | Poids par défaut | Calcul |
|---|:-:|---|
| Taux de réalisation | 40 % | réalisées ÷ base |
| Respect des délais | 20 % | réalisées au plus tard à l'échéance ÷ base |
| Qualité des livrables | 20 % | moyenne des notes de qualité données à la clôture |
| Impact | 20 % | moyenne des notes d'impact données à la clôture |

`note = Σ (valeur × poids) + bonus − malus`, bornée entre 0 et 100.

- **Taux d'exécution** (tableau de bord) = réalisées ÷ prévues, activités à venir comprises. Il diffère donc du taux de réalisation utilisé pour la note.
- **Note provisoire** : si aucune activité n'est clôturée, le poids de la qualité et de l'impact est réparti sur les autres critères.
- **Pas de note** : aucune activité échue sur la période.
- **Rang** : toujours calculé parmi toutes les directions (période et type choisis), même si l'affichage est filtré. Aucun rang pour un service isolé. Les ex æquo partagent le même rang.

### Bonus et malus

Configurables dans *Administration › Notation*. Une règle porte sur un indicateur et s'applique soit en **points fixes** (seuil atteint), soit en **points par unité** au-delà du seuil, avec un plafond. Règles livrées, à ajuster :

| Règle | Effet |
|---|---|
| Ponctualité exemplaire | +3 si respect des délais ≥ 85 % |
| Excellence des livrables | +2 si qualité ≥ 85 |
| Accumulation de retards | −1 par activité en retard au-delà de 2 (5 au plus) |
| Dossiers rejetés à répétition | −2 à partir de 3 rejets |

Changer le barème recalcule aussi les périodes passées : les notes ne sont pas historisées. Exporter le classement avant une modification si l'ancien doit être conservé.

Les **points forts et points d'amélioration** des fiches sont produits automatiquement à partir des mêmes indicateurs (`analyser` dans `server/notation.ts`).

## 3. Modèle de données

```
ministeres 1─n directions 1─n services
                   │ 1            │ 1
                   n              n (facultatif)
                activites ────────┘        utilisateurs 1─n sessions
                   │ 1                          │ n─1 directions (gestionnaire)
                   n
             pieces_jointes        criteres     regles     journal
```

Le ministère d'une activité se déduit de sa direction. Les contraintes (clés étrangères, statuts, notes de 0 à 100, cohérence des dates) sont dans la base : voir `server/db.ts`.

## 4. API

Préfixe `/api`, JSON, session par cookie. Toute écriture exige l'en-tête `X-Requested-With: dcsi`. Erreurs : `{ "erreur": "…", "champs": { … } }`.

Filtres communs : `ministere`, `direction`, `service` (identifiants), `type`, `du`, `au` (AAAA-MM-JJ, sur l'échéance).

| Route | Accès |
|---|---|
| `POST /auth/connexion`, `POST /auth/deconnexion`, `GET /auth/moi`, `POST /auth/mot-de-passe` | tous |
| `GET /referentiel`, `GET /notation` | connecté |
| `GET /tableau-de-bord`, `GET /directions/:id/fiche`, `GET /export/pdf`, `GET /export/xlsx` | connecté ; 12 derniers mois par défaut |
| `GET /activites` (+ `statut`, `retard=1`, `q`, `page`, `gestion=1`), `GET /activites/:id` | connecté, selon visibilité |
| `POST /activites`, `PUT` et `DELETE /activites/:id` | gestionnaire, administrateur |
| `POST /activites/:id/transition` `{ action, … }` | selon l'action |
| `POST /activites/:id/pieces`, `DELETE /pieces/:id` | gestionnaire, administrateur |
| `GET /pieces/:id` | qui peut lire l'activité |
| `POST`, `PUT`, `DELETE` sur `/ministeres`, `/directions`, `/services`, `/regles` | administrateur |
| `PUT /notation/criteres`, `/utilisateurs`, `GET /journal` | administrateur |

## 5. Sécurité

- Mots de passe dérivés avec scrypt et un sel par compte ; 12 caractères au moins.
- Sessions de 8 heures, jeton aléatoire haché en base, cookie `HttpOnly` et `SameSite=Strict`.
- Blocage de 15 minutes après 5 échecs de connexion par compte et par adresse IP.
- Droits vérifiés sur le serveur à chaque requête ; l'interface ne fait que masquer.
- Journal d'audit en ajout seul, garanti par des déclencheurs dans la base. Une personne ayant accès au fichier de la base sur le serveur pourrait toutefois les retirer.

## 6. Organisation du code

| Dossier | Contenu |
|---|---|
| `shared/types.ts` | Vocabulaire, circuit de validation et types communs |
| `server/` | API : `app.ts` (routes), `activites.ts` (requêtes), `notation.ts` (calculs), `exports.ts`, `securite.ts`, `db.ts` (schéma), `seed.ts` (démonstration) |
| `src/` | Interface React : `pages/` (consultation), `admin/` (administration) |
| `tests/` | Tests de la notation et de l'API |
