import { z } from 'zod'
import type { Request } from 'express'
import type { Activite, Critere, Fiche, LigneClassement, Regle, TableauDeBord, Utilisateur } from '../shared/types.ts'
import { STATUTS, STATUTS_PUBLIES, TYPES } from '../shared/types.ts'
import { aujourdhui, tous, un } from './db.ts'
import { analyser, calculerStats, classer, parMois, parType, type DirectionClassable } from './notation.ts'
import { Erreur } from './securite.ts'

export const dateIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide')
  .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Date invalide')
const vide = (v: unknown) => (v === '' ? undefined : v)
const idOpt = z.preprocess(vide, z.coerce.number().int().positive().optional())

const schemaFiltres = z.object({
  ministere: idOpt, direction: idOpt, service: idOpt,
  type: z.preprocess(vide, z.enum(Object.keys(TYPES) as [keyof typeof TYPES]).optional()),
  statut: z.preprocess(vide, z.enum(Object.keys(STATUTS) as [keyof typeof STATUTS]).optional()),
  retard: z.preprocess(vide, z.literal('1').optional()),
  q: z.preprocess(vide, z.string().trim().max(100).optional()),
  du: z.preprocess(vide, dateIso.optional()),
  au: z.preprocess(vide, dateIso.optional()),
})
export type Filtres = z.infer<typeof schemaFiltres>

/** Fenêtre par défaut : douze mois glissants, mois en cours inclus. */
export function periodeParDefaut() {
  const [a, m] = aujourdhui().split('-').map(Number)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  return { du: iso(new Date(Date.UTC(a, m - 12, 1))), au: iso(new Date(Date.UTC(a, m, 0))) }
}

export function lireFiltres(req: Request, avecPeriode: true): Filtres & { du: string; au: string }
export function lireFiltres(req: Request, avecPeriode: false): Filtres
export function lireFiltres(req: Request, avecPeriode: boolean) {
  const f = schemaFiltres.parse(req.query)
  const r = avecPeriode ? { ...f, du: f.du ?? periodeParDefaut().du, au: f.au ?? periodeParDefaut().au } : f
  if (r.du && r.au && r.du > r.au) throw new Erreur(400, 'La date de début de période doit précéder la date de fin.')
  return r
}

const SOURCE = `FROM activites a
  JOIN directions d ON d.id = a.direction_id
  JOIN ministeres m ON m.id = d.ministere_id
  LEFT JOIN services s ON s.id = a.service_id`
const RETARD = `(a.statut IN ('VALIDEE','EN_COURS') AND a.date_fin < ?)`
const CHAMPS = `a.id, a.reference, a.titre, a.type, a.description, a.date_debut, a.date_fin, a.lieu,
  a.direction_id, a.service_id, a.responsable, a.statut, a.priorite, a.date_realisation,
  a.note_qualite, a.note_impact, a.motif, a.commentaire,
  d.nom AS direction_nom, d.sigle AS direction_sigle, s.nom AS service_nom,
  m.id AS ministere_id, m.nom AS ministere_nom, m.sigle AS ministere_sigle, ${RETARD} AS en_retard`

function conditions(f: Filtres) {
  const c: string[] = ['1=1']
  const p: (string | number)[] = []
  const et = (sql: string, ...v: (string | number)[]) => { c.push(sql); p.push(...v) }
  if (f.ministere) et('d.ministere_id = ?', f.ministere)
  if (f.direction) et('a.direction_id = ?', f.direction)
  if (f.service) et('a.service_id = ?', f.service)
  if (f.type) et('a.type = ?', f.type)
  if (f.statut) et('a.statut = ?', f.statut)
  if (f.retard) et(RETARD, aujourdhui())
  if (f.du) et('a.date_fin >= ?', f.du)
  if (f.au) et('a.date_fin <= ?', f.au)
  if (f.q) {
    const m = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`
    et(`(a.titre LIKE ? ESCAPE '\\' OR a.reference LIKE ? ESCAPE '\\' OR a.responsable LIKE ? ESCAPE '\\')`, m, m, m)
  }
  return { c, p }
}

const PUBLIEES = `a.statut IN (${STATUTS_PUBLIES.map((s) => `'${s}'`).join(',')})`

/** Droits de lecture : un lecteur ne voit que les activités validées ; un gestionnaire voit en plus tout ce qui relève de sa direction. */
function visibilite(u: Utilisateur, gestion: boolean) {
  if (u.role === 'ADMIN' || u.role === 'VALIDATEUR') return gestion ? '1=1' : PUBLIEES
  if (u.role === 'GESTIONNAIRE') return gestion ? `a.direction_id = ${Number(u.direction_id)}` : PUBLIEES
  return PUBLIEES
}

export function lister(f: Filtres, u: Utilisateur, gestion: boolean, page: number, taille: number) {
  const { c, p } = conditions(f)
  const ou = [...c, visibilite(u, gestion)].join(' AND ')
  const total = un<{ n: number }>(`SELECT count(*) n ${SOURCE} WHERE ${ou}`, ...p)!.n
  const activites = tous<Activite>(
    `SELECT ${CHAMPS} ${SOURCE} WHERE ${ou} ORDER BY a.date_fin DESC, a.id DESC LIMIT ? OFFSET ?`,
    aujourdhui(), ...p, taille, (page - 1) * taille)
  return { total, page, taille, activites }
}

export function trouver(id: number, u: Utilisateur): Activite {
  const a = un<Activite>(`SELECT ${CHAMPS} ${SOURCE} WHERE a.id = ?`, aujourdhui(), id)
  const visible = a && (['ADMIN', 'VALIDATEUR'].includes(u.role) || STATUTS_PUBLIES.includes(a.statut)
    || (u.role === 'GESTIONNAIRE' && u.direction_id === a.direction_id))
  if (!visible) throw new Erreur(404, 'Activité introuvable.')
  return a
}

export const charger = (f: Filtres) => {
  const { c, p } = conditions(f)
  return tous<Activite>(`SELECT ${CHAMPS} ${SOURCE} WHERE ${c.join(' AND ')} ORDER BY a.date_fin DESC, a.id DESC`, aujourdhui(), ...p)
}

export const bareme = () => ({
  criteres: tous<Critere>('SELECT code, libelle, description, poids FROM criteres ORDER BY ordre'),
  regles: tous<Regle>('SELECT * FROM regles ORDER BY sens, id'),
})

function directionsClassables(f: Filtres) {
  return tous<DirectionClassable & { ministere_id: number }>(`SELECT d.id, d.nom, d.sigle, d.ministere_id, m.nom AS ministere, m.sigle AS ministere_sigle
    FROM directions d JOIN ministeres m ON m.id = d.ministere_id`)
    .filter((d) => (!f.ministere || d.ministere_id === f.ministere) && (!f.direction || d.id === f.direction)
      && (!f.service || !!un('SELECT 1 FROM services WHERE id = ? AND direction_id = ?', f.service, d.id)))
}

export function tableauDeBord(f: Filtres & { du: string; au: string }): TableauDeBord {
  const jour = aujourdhui()
  // Statut, retard et recherche ne filtrent que les listes : appliqués ici, ils fausseraient les taux.
  const activites = charger({ ...f, statut: undefined, retard: undefined, q: undefined })
  const { criteres, regles } = bareme()
  let classement: LigneClassement[]
  if (f.service) {
    // La note d'un seul service n'est pas comparable à celle de directions entières : pas de rang.
    classement = classer(directionsClassables(f), activites, jour, criteres, regles).map((l) => ({ ...l, rang: null }))
  } else {
    // Le rang se rapporte toujours à l'ensemble des directions, même si l'affichage est filtré.
    const retenues = new Set(directionsClassables(f).map((d) => d.id))
    const ensemble = f.ministere || f.direction ? charger({ du: f.du, au: f.au, type: f.type }) : activites
    classement = classer(directionsClassables({}), ensemble, jour, criteres, regles).filter((l) => retenues.has(l.direction_id))
  }
  return {
    indicateurs: calculerStats(activites, jour),
    mensuel: parMois(activites, f.du, f.au),
    par_type: parType(activites),
    classement,
  }
}

export function fiche(id: number, periode: { du: string; au: string }): Fiche {
  const direction = un<Fiche['direction']>(
    'SELECT d.*, m.nom AS ministere FROM directions d JOIN ministeres m ON m.id = d.ministere_id WHERE d.id = ?', id)
  if (!direction) throw new Erreur(404, 'Direction introuvable.')
  const general = tableauDeBord({ du: periode.du, au: periode.au })
  const ligne = general.classement.find((l: LigneClassement) => l.direction_id === id)!
  const activites = charger({ direction: id, du: periode.du, au: periode.au })
  return {
    direction,
    services: tous('SELECT * FROM services WHERE direction_id = ? ORDER BY nom', id),
    ligne,
    classees: general.classement.filter((l) => l.rang !== null).length,
    mensuel: parMois(activites, periode.du, periode.au),
    ...analyser(ligne.stats),
    historique: activites.filter((a) => STATUTS_PUBLIES.includes(a.statut)),
  }
}
