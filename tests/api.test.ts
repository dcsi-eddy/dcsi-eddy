import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'

const dossier = mkdtempSync(path.join(tmpdir(), 'dcsi-'))
process.env.DATA_DIR = dossier
const { creerApp } = await import('../server/app.ts')
const { peupler, MDP_DEMO } = await import('../server/seed.ts')
const { db, exec, un, aujourdhui } = await import('../server/db.ts')

const serveur = creerApp().listen(0)
const base = () => `http://127.0.0.1:${(serveur.address() as AddressInfo).port}/api`
const cookies: Record<string, string> = {}

async function appel(qui: string | null, methode: string, chemin: string, corps?: unknown, entetes: Record<string, string> = {}) {
  const forme = corps instanceof FormData
  const r = await fetch(base() + chemin, {
    method: methode, body: corps === undefined ? undefined : forme ? corps : JSON.stringify(corps),
    headers: { 'X-Requested-With': 'dcsi', ...(forme || corps === undefined ? {} : { 'Content-Type': 'application/json' }), ...(qui ? { Cookie: cookies[qui] } : {}), ...entetes },
  })
  const type = r.headers.get('content-type') ?? ''
  return { statut: r.status, entetes: r.headers, corps: type.includes('json') ? await r.json() as any : Buffer.from(await r.arrayBuffer()) as any }
}
const activite = { titre: 'Essai', type: 'ACTIVITE', description: '', date_debut: '2026-01-05', date_fin: '2026-01-20', lieu: '', direction_id: 1, service_id: 1, responsable: 'X', priorite: 'NORMALE' }
const creer = async (qui: string, d = {}) => (await appel(qui, 'POST', '/activites', { ...activite, ...d })).corps.id as number
const agir = (qui: string, id: number, action: string, d = {}) => appel(qui, 'POST', `/activites/${id}/transition`, { action, ...d })

before(async () => {
  await peupler()
  for (const qui of ['admin', 'validateur', 'gestionnaire', 'lecteur']) {
    const r = await appel(null, 'POST', '/auth/connexion', { email: `${qui}@dcsi.example`, mot_de_passe: MDP_DEMO })
    assert.equal(r.statut, 200)
    assert.equal(r.corps.mot_de_passe, undefined)
    cookies[qui] = r.entetes.get('set-cookie')!.split(';')[0]
  }
})
after(() => { serveur.close(); serveur.closeAllConnections(); db.close(); rmSync(dossier, { recursive: true, force: true }) })

test('accès refusé sans session ou sans en-tête anti-CSRF', async () => {
  for (const c of ['/tableau-de-bord', '/activites', '/export/pdf', '/pieces/1', '/journal']) assert.equal((await appel(null, 'GET', c)).statut, 401, c)
  assert.equal((await appel('admin', 'POST', '/ministeres', { nom: 'A', sigle: 'A' }, { 'X-Requested-With': '' })).statut, 403)
})

test("les routes d'administration sont réservées à l'administrateur", async () => {
  for (const qui of ['validateur', 'gestionnaire', 'lecteur']) {
    for (const [m, c] of [['GET', '/utilisateurs'], ['GET', '/journal'], ['POST', '/ministeres'], ['DELETE', '/services/1'], ['PUT', '/notation/criteres'], ['POST', '/regles'], ['POST', '/utilisateurs']]) {
      assert.equal((await appel(qui, m, c, m === 'GET' ? undefined : {})).statut, 403, `${qui} ${m} ${c}`)
    }
  }
  assert.equal((await appel('admin', 'GET', '/journal')).statut, 200)
})

test('cycle de vie complet et séparation des rôles', async () => {
  const id = await creer('gestionnaire')
  assert.equal((await appel('lecteur', 'GET', `/activites/${id}`)).statut, 404)
  assert.equal((await agir('gestionnaire', id, 'valider')).statut, 403)
  assert.equal((await agir('validateur', id, 'valider')).statut, 409)
  assert.equal((await agir('gestionnaire', id, 'soumettre')).statut, 200)
  assert.equal((await appel('gestionnaire', 'PUT', `/activites/${id}`, activite)).statut, 409)
  assert.equal((await agir('validateur', id, 'rejeter')).statut, 400)
  assert.equal((await agir('validateur', id, 'rejeter', { motif: 'Incomplet' })).statut, 200)
  assert.equal((await agir('gestionnaire', id, 'soumettre')).statut, 200)
  assert.equal((await agir('validateur', id, 'valider')).statut, 200)
  assert.equal((await appel('lecteur', 'GET', `/activites/${id}`)).corps.en_retard, 1)
  assert.equal((await agir('gestionnaire', id, 'terminer', { date_realisation: '2099-01-01' })).statut, 400)
  assert.equal((await agir('gestionnaire', id, 'terminer', { date_realisation: '2026-01-18' })).statut, 200)
  assert.equal((await agir('gestionnaire', id, 'cloturer', { note_qualite: 100, note_impact: 100, commentaire: '' })).statut, 403)
  assert.equal((await agir('validateur', id, 'cloturer', { note_qualite: 101, note_impact: 1, commentaire: '' })).statut, 400)
  assert.equal((await agir('validateur', id, 'cloturer', { note_qualite: 80, note_impact: 70, commentaire: 'Bien' })).statut, 200)
  assert.equal((await appel('admin', 'PUT', `/activites/${id}`, activite)).statut, 409)
  const j = (await appel('admin', 'GET', '/journal?q=Essai')).corps.entrees.map((e: any) => e.action)
  assert.deepEqual(j, ['CLOTURER', 'TERMINER', 'VALIDER', 'SOUMETTRE', 'REJETER', 'SOUMETTRE', 'CREATION'])
})

test("un gestionnaire n'agit que sur sa direction", async () => {
  assert.equal((await appel('gestionnaire', 'POST', '/activites', { ...activite, direction_id: 2, service_id: null })).statut, 403)
  assert.equal((await appel('gestionnaire', 'POST', '/activites', { ...activite, service_id: 4 })).statut, 400)
  const id = await creer('admin', { direction_id: 2, service_id: null })
  assert.equal((await appel('gestionnaire', 'GET', `/activites/${id}`)).statut, 404)
  await agir('admin', id, 'soumettre'); await agir('admin', id, 'valider')
  assert.equal((await appel('gestionnaire', 'GET', `/activites/${id}`)).statut, 200)
  assert.equal((await agir('gestionnaire', id, 'demarrer')).statut, 403)
  const l = (await appel('gestionnaire', 'GET', '/activites?gestion=1')).corps
  assert.ok(l.activites.length && l.activites.every((a: any) => a.direction_id === 1))
  const lect = (await appel('lecteur', 'GET', '/activites?gestion=1&statut=BROUILLON')).corps
  assert.equal(lect.total, 0)
})

test('pièces jointes : dépôt, accents, droits, formats', async () => {
  const id = await creer('gestionnaire')
  const d = (nom: string) => { const f = new FormData(); f.append('fichier', new Blob(['contenu']), nom); return f }
  assert.equal((await appel('gestionnaire', 'POST', `/activites/${id}/pieces`, d('a.exe'))).statut, 400)
  assert.equal((await appel('lecteur', 'POST', `/activites/${id}/pieces`, d('a.pdf'))).statut, 403)
  assert.equal((await appel('gestionnaire', 'POST', `/activites/${id}/pieces`, d('Procès-verbal été.pdf'))).statut, 201)
  const p = (await appel('gestionnaire', 'GET', `/activites/${id}`)).corps.pieces[0]
  assert.equal(p.nom, 'Procès-verbal été.pdf')
  assert.equal((await appel('lecteur', 'GET', `/pieces/${p.id}`)).statut, 404)
  const t = await appel('gestionnaire', 'GET', `/pieces/${p.id}`)
  assert.equal(t.corps.toString(), 'contenu')
  assert.match(t.entetes.get('content-disposition')!, /^attachment/)
  assert.equal((await appel('gestionnaire', 'DELETE', `/activites/${id}`)).statut, 200)
})

test('tableau de bord : cohérence des totaux et filtres', async () => {
  const t = (await appel('lecteur', 'GET', '/tableau-de-bord')).corps
  const somme = (l: any[], k: string) => l.reduce((s, x) => s + x[k], 0)
  assert.equal(t.classement.length, 10)
  assert.equal(somme(t.mensuel, 'prevues'), t.indicateurs.prevues)
  assert.equal(somme(t.par_type, 'realisees'), t.indicateurs.realisees)
  assert.equal(somme(t.classement.map((l: any) => l.stats), 'en_retard'), t.indicateurs.en_retard)
  assert.equal(t.mensuel.length, 12)
  const d = (await appel('lecteur', 'GET', '/tableau-de-bord?direction=3')).corps
  assert.deepEqual(d.classement.map((l: any) => l.direction_id), [3])
  assert.equal(d.indicateurs.prevues, t.classement.find((l: any) => l.direction_id === 3).stats.prevues)
  // Le rang reste celui de l'ensemble des directions, même filtré ; aucun rang pour un service isolé.
  assert.deepEqual(d.classement[0], t.classement.find((l: any) => l.direction_id === 3))
  const s = (await appel('lecteur', 'GET', '/tableau-de-bord?direction=1&service=1')).corps
  assert.equal(s.classement.length, 1)
  assert.equal(s.classement[0].rang, null)
  assert.equal(s.classement[0].stats.prevues, s.indicateurs.prevues)
  assert.equal((await appel('lecteur', 'GET', '/tableau-de-bord?du=2026-12-01&au=2026-01-01')).statut, 400)
  assert.equal((await appel('lecteur', 'GET', '/tableau-de-bord?du=2026-02-31')).statut, 400)
  const f = (await appel('lecteur', 'GET', '/directions/3/fiche')).corps
  assert.equal(f.historique.length, d.indicateurs.prevues)
  assert.ok(f.ameliorations.length)
})

test('exports PDF et Excel', async () => {
  const pdf = await appel('lecteur', 'GET', '/export/pdf')
  assert.equal(pdf.corps.subarray(0, 5).toString(), '%PDF-')
  const x = await appel('lecteur', 'GET', '/export/xlsx?ministere=1')
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(x.corps)
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Synthèse', 'Classement', 'Activités'])
  assert.equal(wb.getWorksheet('Classement')!.rowCount, 3)
  const n = (await appel('lecteur', 'GET', '/tableau-de-bord?ministere=1')).corps.indicateurs.prevues
  assert.equal(wb.getWorksheet('Activités')!.rowCount, n + 1)
})

test('notation : pondération à 100 % et effet immédiat', async () => {
  const p = (...v: number[]) => ['realisation', 'delais', 'qualite', 'impact'].map((code, i) => ({ code, poids: v[i] }))
  assert.equal((await appel('admin', 'PUT', '/notation/criteres', p(40, 20, 20, 10))).statut, 400)
  assert.equal((await appel('admin', 'PUT', '/notation/criteres', p(100, 0, 0, 0))).statut, 200)
  const l = (await appel('lecteur', 'GET', '/tableau-de-bord')).corps.classement[0]
  assert.equal(l.note.base, Math.round(l.stats.taux_realisation * 10) / 10)
  await appel('admin', 'PUT', '/notation/criteres', p(40, 20, 20, 20))
})

test('organisation : création, doublon, suppression protégée', async () => {
  assert.equal((await appel('admin', 'POST', '/ministeres', { nom: 'Nouveau', sigle: 'N' })).statut, 201)
  assert.equal((await appel('admin', 'POST', '/ministeres', { nom: 'Nouveau', sigle: 'N' })).statut, 409)
  assert.equal((await appel('admin', 'DELETE', '/ministeres/1')).statut, 409)
  assert.equal((await appel('admin', 'POST', '/services', { nom: 'S', direction_id: 9999 })).statut, 409)
  assert.equal((await appel('admin', 'PUT', '/services/1', { nom: 'Déplacé', direction_id: 2 })).statut, 409)
})

test('le journal est en ajout seul', () => {
  assert.throws(() => exec("UPDATE journal SET action = 'x'"), /ajout seul/)
  assert.throws(() => exec('DELETE FROM journal'), /ajout seul/)
  assert.ok(un('SELECT 1 FROM journal'))
})

test('comptes : désactivation immédiate, garde-fou, limitation des tentatives', async () => {
  const nouveau = { nom: 'Test', email: 'test@dcsi.example', role: 'LECTEUR', direction_id: null, actif: 1, mot_de_passe: 'motdepasse-long' }
  assert.equal((await appel('admin', 'POST', '/utilisateurs', { ...nouveau, mot_de_passe: 'court' })).statut, 400)
  assert.equal((await appel('admin', 'POST', '/utilisateurs', { ...nouveau, role: 'GESTIONNAIRE' })).statut, 400)
  const { id } = (await appel('admin', 'POST', '/utilisateurs', nouveau)).corps
  const c = await appel(null, 'POST', '/auth/connexion', { email: 'TEST@dcsi.example', mot_de_passe: nouveau.mot_de_passe })
  cookies.test = c.entetes.get('set-cookie')!.split(';')[0]
  assert.equal((await appel('test', 'GET', '/auth/moi')).statut, 200)
  const { mot_de_passe: _, ...sans } = nouveau
  assert.equal((await appel('admin', 'PUT', `/utilisateurs/${id}`, { ...sans, actif: 0 })).statut, 200)
  assert.equal((await appel('test', 'GET', '/auth/moi')).statut, 401)
  assert.equal((await appel('admin', 'PUT', '/utilisateurs/1', { ...sans, email: 'admin@dcsi.example' })).statut, 409)
  const essais = await Promise.all(Array.from({ length: 6 }, () => appel(null, 'POST', '/auth/connexion', { email: 'admin@dcsi.example', mot_de_passe: 'faux' })))
  assert.deepEqual(essais.map((e) => e.statut).sort(), [401, 401, 401, 401, 401, 429])
})

test("date du jour au format ISO", () => assert.match(aujourdhui(), /^\d{4}-\d{2}-\d{2}$/))
