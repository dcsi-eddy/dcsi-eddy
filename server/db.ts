import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

export const DOSSIER = path.resolve(process.env.DATA_DIR ?? 'data')
export const PIECES = path.join(DOSSIER, 'pieces')
export const FICHIER = path.join(DOSSIER, 'dcsi.sqlite')

mkdirSync(PIECES, { recursive: true })
export const db = new DatabaseSync(FICHIER)
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS ministeres (
  id INTEGER PRIMARY KEY,
  nom TEXT NOT NULL UNIQUE,
  sigle TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS directions (
  id INTEGER PRIMARY KEY,
  ministere_id INTEGER NOT NULL REFERENCES ministeres(id) ON DELETE RESTRICT,
  nom TEXT NOT NULL,
  sigle TEXT NOT NULL,
  responsable TEXT NOT NULL DEFAULT '',
  UNIQUE (ministere_id, nom)
) STRICT;

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY,
  direction_id INTEGER NOT NULL REFERENCES directions(id) ON DELETE RESTRICT,
  nom TEXT NOT NULL,
  UNIQUE (direction_id, nom)
) STRICT;

CREATE TABLE IF NOT EXISTS utilisateurs (
  id INTEGER PRIMARY KEY,
  nom TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  mot_de_passe TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN','VALIDATEUR','GESTIONNAIRE','LECTEUR')),
  direction_id INTEGER REFERENCES directions(id) ON DELETE RESTRICT,
  actif INTEGER NOT NULL DEFAULT 1,
  CHECK (role <> 'GESTIONNAIRE' OR direction_id IS NOT NULL)
) STRICT;

CREATE TABLE IF NOT EXISTS sessions (
  jeton_hache TEXT PRIMARY KEY,
  utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  expire_le INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS activites (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  titre TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('ACTIVITE','SEMINAIRE','INTERVENTION','DEMANDE')),
  description TEXT NOT NULL DEFAULT '',
  date_debut TEXT NOT NULL,
  date_fin TEXT NOT NULL,
  lieu TEXT NOT NULL DEFAULT '',
  direction_id INTEGER NOT NULL REFERENCES directions(id) ON DELETE RESTRICT,
  service_id INTEGER REFERENCES services(id) ON DELETE RESTRICT,
  responsable TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'BROUILLON'
    CHECK (statut IN ('BROUILLON','SOUMISE','REJETEE','VALIDEE','EN_COURS','REALISEE','CLOTUREE')),
  priorite TEXT NOT NULL DEFAULT 'NORMALE' CHECK (priorite IN ('BASSE','NORMALE','HAUTE','CRITIQUE')),
  date_realisation TEXT,
  note_qualite INTEGER CHECK (note_qualite BETWEEN 0 AND 100),
  note_impact INTEGER CHECK (note_impact BETWEEN 0 AND 100),
  motif TEXT,
  commentaire TEXT,
  cree_par INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
  cree_le TEXT NOT NULL,
  modifie_le TEXT NOT NULL,
  CHECK (date_fin >= date_debut),
  CHECK (statut NOT IN ('REALISEE','CLOTUREE') OR date_realisation IS NOT NULL),
  CHECK (statut <> 'CLOTUREE' OR (note_qualite IS NOT NULL AND note_impact IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_activites_direction ON activites(direction_id, date_fin);
CREATE INDEX IF NOT EXISTS idx_activites_fin ON activites(date_fin);

CREATE TABLE IF NOT EXISTS pieces_jointes (
  id INTEGER PRIMARY KEY,
  activite_id INTEGER NOT NULL REFERENCES activites(id) ON DELETE CASCADE,
  nom TEXT NOT NULL,
  fichier TEXT NOT NULL UNIQUE,
  taille INTEGER NOT NULL,
  auteur TEXT NOT NULL,
  cree_le TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS criteres (
  code TEXT PRIMARY KEY,
  libelle TEXT NOT NULL,
  description TEXT NOT NULL,
  poids INTEGER NOT NULL CHECK (poids BETWEEN 0 AND 100),
  ordre INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS regles (
  id INTEGER PRIMARY KEY,
  libelle TEXT NOT NULL,
  sens TEXT NOT NULL CHECK (sens IN ('BONUS','MALUS')),
  indicateur TEXT NOT NULL,
  operateur TEXT NOT NULL CHECK (operateur IN ('>=','<=')),
  seuil REAL NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('FORFAIT','PAR_UNITE')),
  points REAL NOT NULL CHECK (points > 0),
  plafond REAL NOT NULL CHECK (plafond > 0),
  actif INTEGER NOT NULL DEFAULT 1
) STRICT;

CREATE TABLE IF NOT EXISTS journal (
  id INTEGER PRIMARY KEY,
  horodatage TEXT NOT NULL,
  utilisateur_id INTEGER,
  utilisateur TEXT NOT NULL,
  action TEXT NOT NULL,
  entite TEXT NOT NULL,
  entite_id TEXT,
  libelle TEXT NOT NULL,
  details TEXT,
  ip TEXT
) STRICT;
-- Le journal d'audit est en ajout seul, y compris pour l'application elle-même.
CREATE TRIGGER IF NOT EXISTS journal_pas_de_modification BEFORE UPDATE ON journal
  BEGIN SELECT RAISE(ABORT, 'Le journal est en ajout seul'); END;
CREATE TRIGGER IF NOT EXISTS journal_pas_de_suppression BEFORE DELETE ON journal
  BEGIN SELECT RAISE(ABORT, 'Le journal est en ajout seul'); END;
`)

// Barème par défaut : indispensable au calcul, donc créé avec le schéma.
if (!un('SELECT 1 FROM criteres')) {
  const c = db.prepare('INSERT INTO criteres VALUES (?,?,?,?,?)')
  c.run('realisation', 'Taux de réalisation', 'Part des activités échues effectivement réalisées', 40, 1)
  c.run('delais', 'Respect des délais', "Part des activités échues réalisées au plus tard à l'échéance", 20, 2)
  c.run('qualite', 'Qualité des livrables', 'Moyenne des notes de qualité attribuées à la clôture', 20, 3)
  c.run('impact', 'Impact', "Moyenne des notes d'impact attribuées à la clôture", 20, 4)
  const r = db.prepare('INSERT INTO regles (libelle,sens,indicateur,operateur,seuil,mode,points,plafond) VALUES (?,?,?,?,?,?,?,?)')
  r.run('Ponctualité exemplaire', 'BONUS', 'taux_delais', '>=', 85, 'FORFAIT', 3, 3)
  r.run('Excellence des livrables', 'BONUS', 'qualite', '>=', 85, 'FORFAIT', 2, 2)
  r.run('Accumulation de retards (au-delà de 2)', 'MALUS', 'en_retard', '>=', 2, 'PAR_UNITE', 1, 5)
  r.run('Dossiers rejetés à répétition', 'MALUS', 'rejetees', '>=', 3, 'FORFAIT', 2, 2)
}

export function tous<T = any>(sql: string, ...p: SQLInputValue[]) { return db.prepare(sql).all(...p) as T[] }
export function un<T = any>(sql: string, ...p: SQLInputValue[]) { return db.prepare(sql).get(...p) as T | undefined }
export function exec(sql: string, ...p: SQLInputValue[]) { return db.prepare(sql).run(...p) }

export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

const jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Libreville' })
/** Date du jour à Libreville, au format AAAA-MM-JJ. */
export const aujourdhui = () => jour.format(new Date())
export const maintenant = () => new Date().toISOString()
