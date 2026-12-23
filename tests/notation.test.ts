import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Critere, Regle } from '../shared/types.ts'
import { calculerNote, calculerStats } from '../server/notation.ts'

const JOUR = '2026-06-15'
const criteres = ([['realisation', 40], ['delais', 20], ['qualite', 20], ['impact', 20]] as const)
  .map(([code, poids]) => ({ code, poids, libelle: code, description: '' })) as Critere[]
const a = (statut: any, date_fin: string, date_realisation: string | null = null, q: number | null = null, i: number | null = null) =>
  ({ statut, date_fin, date_realisation, note_qualite: q, note_impact: i })
const regle = (r: Partial<Regle>): Regle => ({ id: 1, libelle: 'r', sens: 'BONUS', indicateur: 'realisees', operateur: '>=', seuil: 0, mode: 'FORFAIT', points: 5, plafond: 5, actif: 1, ...r })

const jeu = [
  a('CLOTUREE', '2026-05-01', '2026-05-01', 80, 60),
  a('CLOTUREE', '2026-05-01', '2026-05-09', 60, 80),
  a('REALISEE', '2026-06-30', '2026-06-10'),
  a('EN_COURS', '2026-06-01'), // en retard
  a('EN_COURS', JOUR), // échéance aujourd'hui : pas encore en retard
  a('VALIDEE', '2026-09-01'),
  a('BROUILLON', '2026-05-01'), a('SOUMISE', '2026-05-01'), a('REJETEE', '2026-05-01'),
]

test('statistiques : prévues, réalisées, retard et base de notation', () => {
  const s = calculerStats(jeu, JOUR)
  assert.deepEqual([s.prevues, s.realisees, s.en_retard, s.echues, s.rejetees], [6, 3, 1, 4, 1])
  assert.equal(s.taux_execution, 50)
  assert.equal(s.taux_realisation, 75)
  assert.equal(s.taux_delais, 50)
  assert.deepEqual([s.qualite, s.impact], [70, 70])
})

test('note pondérée 40/20/20/20', () => {
  const n = calculerNote(calculerStats(jeu, JOUR), criteres, [])
  assert.equal(n.note, 75 * 0.4 + 50 * 0.2 + 70 * 0.2 + 70 * 0.2)
  assert.equal(n.provisoire, false)
})

test('critères non évalués : poids réparti et note provisoire', () => {
  const n = calculerNote(calculerStats([a('REALISEE', '2026-05-01', '2026-05-01'), a('EN_COURS', '2026-05-01')], JOUR), criteres, [])
  assert.equal(n.note, 50)
  assert.equal(n.provisoire, true)
})

test('aucune activité échue : pas de note', () => {
  assert.equal(calculerNote(calculerStats([a('VALIDEE', '2026-09-01')], JOUR), criteres, []).note, null)
})

test('bonus et malus : forfait, par unité, plafond, inactif, bornes', () => {
  const s = calculerStats(jeu, JOUR) // note de base 68
  const note = (...r: Partial<Regle>[]) => calculerNote(s, criteres, r.map(regle)).note
  assert.equal(note({ seuil: 3 }), 73)
  assert.equal(note({ seuil: 4 }), 68)
  assert.equal(note({ actif: 0 }), 68)
  assert.equal(note({ sens: 'MALUS', mode: 'PAR_UNITE', seuil: 1, points: 1.5 }), 65)
  assert.equal(note({ sens: 'MALUS', mode: 'PAR_UNITE', seuil: 0, points: 50, plafond: 5 }), 63)
  assert.equal(note({ points: 90 }), 100)
  assert.equal(note({ sens: 'MALUS', points: 90 }), 0)
})
