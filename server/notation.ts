import type { Activite, Critere, LigneClassement, Note, Regle, Stats, TableauDeBord, TypeActivite } from '../shared/types.ts'
import { STATUTS_PUBLIES, TYPES } from '../shared/types.ts'

type Mesurable = Pick<Activite, 'statut' | 'date_fin' | 'date_realisation' | 'note_qualite' | 'note_impact'>

const realisee = (a: Mesurable) => a.statut === 'REALISEE' || a.statut === 'CLOTUREE'
const pct = (n: number, d: number) => (d ? (100 * n) / d : null)
const moyenne = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null)
const arrondi = (n: number) => Math.round(n * 10) / 10

/**
 * Agrège un ensemble d'activités.
 * Les activités non échues comptent dans « prévues » mais pas dans la base de
 * notation (« échues ») : on ne pénalise pas une direction pour un travail à venir.
 */
export function calculerStats(activites: Mesurable[], jour: string): Stats {
  const publiees = activites.filter((a) => STATUTS_PUBLIES.includes(a.statut))
  const faites = publiees.filter(realisee)
  const echues = publiees.filter((a) => realisee(a) || a.date_fin < jour)
  const aTemps = faites.filter((a) => a.date_realisation! <= a.date_fin)
  const evaluees = publiees.filter((a) => a.statut === 'CLOTUREE')
  return {
    prevues: publiees.length,
    realisees: faites.length,
    en_retard: echues.length - faites.length,
    rejetees: activites.filter((a) => a.statut === 'REJETEE').length,
    echues: echues.length,
    taux_execution: pct(faites.length, publiees.length),
    taux_realisation: pct(faites.length, echues.length),
    taux_delais: pct(aTemps.length, echues.length),
    qualite: moyenne(evaluees.map((a) => a.note_qualite!)),
    impact: moyenne(evaluees.map((a) => a.note_impact!)),
  }
}

function pointsRegle(r: Regle, valeur: number | null) {
  if (valeur === null) return 0
  let points: number
  if (r.mode === 'FORFAIT') {
    points = (r.operateur === '>=' ? valeur >= r.seuil : valeur <= r.seuil) ? r.points : 0
  } else {
    const ecart = r.operateur === '>=' ? valeur - r.seuil : r.seuil - valeur
    points = Math.min(r.plafond, Math.max(0, ecart) * r.points)
  }
  return arrondi(r.sens === 'BONUS' ? points : -points)
}

/**
 * Note d'encouragement sur 100. Un critère sans donnée (aucune activité
 * clôturée) est neutralisé : son poids est réparti sur les autres et la note
 * est signalée comme provisoire.
 */
export function calculerNote(s: Stats, criteres: Critere[], regles: Regle[]): Note {
  const valeurs = { realisation: s.taux_realisation, delais: s.taux_delais, qualite: s.qualite, impact: s.impact }
  const disponibles = criteres.filter((c) => valeurs[c.code] !== null)
  const total = disponibles.reduce((t, c) => t + c.poids, 0)
  const lignes = criteres.map((c) => {
    const valeur = valeurs[c.code]
    return { code: c.code, libelle: c.libelle, poids: c.poids, valeur, points: valeur === null || !total ? 0 : (valeur * c.poids) / total }
  })
  if (!s.echues || !total) return { note: null, base: null, criteres: lignes, ajustements: [], provisoire: true }
  const base = lignes.reduce((t, l) => t + l.points, 0)
  const ajustements = regles
    .filter((r) => r.actif)
    .map((r) => ({ libelle: r.libelle, points: pointsRegle(r, s[r.indicateur]) }))
    .filter((a) => a.points !== 0)
  const note = base + ajustements.reduce((t, a) => t + a.points, 0)
  return {
    note: arrondi(Math.min(100, Math.max(0, note))),
    base: arrondi(base),
    criteres: lignes.map((l) => ({ ...l, points: arrondi(l.points) })),
    ajustements,
    provisoire: criteres.some((c) => c.poids > 0 && valeurs[c.code] === null),
  }
}

export interface DirectionClassable { id: number; nom: string; sigle: string; ministere: string; ministere_sigle: string }

export function classer(directions: DirectionClassable[], activites: Activite[], jour: string, criteres: Critere[], regles: Regle[]) {
  const groupes = Map.groupBy(activites, (a) => a.direction_id)
  const lignes: LigneClassement[] = directions.map((d) => {
    const stats = calculerStats(groupes.get(d.id) ?? [], jour)
    return {
      rang: null, direction_id: d.id, direction: d.nom, sigle: d.sigle,
      ministere: d.ministere, ministere_sigle: d.ministere_sigle,
      stats, note: calculerNote(stats, criteres, regles),
    }
  })
  lignes.sort((a, b) => (b.note.note ?? -1) - (a.note.note ?? -1) || a.direction.localeCompare(b.direction, 'fr'))
  // Ex æquo : même rang.
  lignes.forEach((l, i) => {
    if (l.note.note === null) return
    l.rang = i > 0 && lignes[i - 1].note.note === l.note.note ? lignes[i - 1].rang : i + 1
  })
  return lignes
}

/** Pour chaque mois d'échéance : activités prévues, et parmi elles celles réalisées à ce jour. */
export function parMois(activites: Activite[], du: string, au: string): TableauDeBord['mensuel'] {
  const mois: TableauDeBord['mensuel'] = []
  let [a, m] = du.split('-').map(Number)
  const fin = au.slice(0, 7)
  for (;;) {
    const cle = `${a}-${String(m).padStart(2, '0')}`
    if (cle > fin || mois.length >= 120) break
    mois.push({ mois: cle, prevues: 0, realisees: 0 })
    if (++m > 12) { m = 1; a++ }
  }
  const index = new Map(mois.map((x) => [x.mois, x]))
  for (const x of activites) {
    const c = STATUTS_PUBLIES.includes(x.statut) ? index.get(x.date_fin.slice(0, 7)) : undefined
    if (!c) continue
    c.prevues++
    if (realisee(x)) c.realisees++
  }
  return mois
}

export function parType(activites: Activite[]): TableauDeBord['par_type'] {
  return (Object.keys(TYPES) as TypeActivite[]).map((type) => {
    const l = activites.filter((a) => a.type === type && STATUTS_PUBLIES.includes(a.statut))
    return { type, prevues: l.length, realisees: l.filter(realisee).length }
  })
}

export function analyser(s: Stats): { points_forts: string[]; ameliorations: string[] } {
  const forts: string[] = []
  const axes: string[] = []
  const f = (n: number) => `${Math.round(n)} %`
  const pl = (n: number, sing: string, plur: string) => `${n} ${n > 1 ? plur : sing}`
  if (!s.echues) return { points_forts: [], ameliorations: ["Aucune activité échue sur la période : la note sera calculée dès la première échéance."] }

  if (s.en_retard) axes.push(`Traiter en priorité ${pl(s.en_retard, 'activité en retard', 'activités en retard')}, ou en réviser la planification avec le validateur.`)
  if (s.taux_realisation! >= 85) forts.push(`Très bon taux de réalisation : ${f(s.taux_realisation!)} des activités échues.`)
  else if (s.taux_realisation! < 70) axes.push(`Relever le taux de réalisation (${f(s.taux_realisation!)}) : programmer moins d'activités à la fois et suivre leur avancement chaque mois.`)
  if (s.taux_delais! >= 80) forts.push(`Échéances bien tenues : ${f(s.taux_delais!)} des activités échues livrées à temps.`)
  else if (s.taux_delais! < 65) axes.push(`Améliorer le respect des délais (${f(s.taux_delais!)}) : prévoir une marge et alerter dès le premier glissement.`)
  if (s.qualite === null) axes.push('Faire évaluer les activités réalisées : aucune note de qualité ou d\'impact sur la période.')
  else {
    if (s.qualite >= 80) forts.push(`Livrables de qualité : ${Math.round(s.qualite)}/100 en moyenne.`)
    else if (s.qualite < 70) axes.push(`Renforcer la qualité des livrables (${Math.round(s.qualite)}/100) : relecture croisée et modèles types avant remise.`)
    if (s.impact! >= 80) forts.push(`Impact reconnu : ${Math.round(s.impact!)}/100 en moyenne.`)
    else if (s.impact! < 70) axes.push(`Accroître l'impact (${Math.round(s.impact!)}/100) : fixer un résultat mesurable pour les usagers dès la planification.`)
  }
  if (s.rejetees) axes.push(`Mieux préparer les dossiers : ${pl(s.rejetees, 'proposition rejetée', 'propositions rejetées')} sur la période.`)
  if (!axes.length) axes.push('Aucun point critique : maintenir le rythme et partager les bonnes pratiques avec les autres directions.')
  return { points_forts: forts, ameliorations: axes }
}
