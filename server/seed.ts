import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { Role, Statut, TypeActivite } from '../shared/types.ts'

export const COMPTES_DEMO: { nom: string; email: string; role: Role; direction?: number }[] = [
  { nom: 'Alma Démo', email: 'admin@dcsi.example', role: 'ADMIN' },
  { nom: 'Victor Démo', email: 'validateur@dcsi.example', role: 'VALIDATEUR' },
  { nom: 'Grâce Démo', email: 'gestionnaire@dcsi.example', role: 'GESTIONNAIRE', direction: 1 },
  { nom: 'Léon Démo', email: 'lecteur@dcsi.example', role: 'LECTEUR' },
]
export const MDP_DEMO = 'Demo-DCSI-2026'

// Organisation entièrement fictive.
const ORGANISATION = [
  ['Ministère des Horizons Numériques', 'MHN', [
    ["Direction Centrale des Systèmes d'Information", 'DCSI-MHN', ['Service Infrastructures et Réseaux', 'Service Études et Développement', 'Service Support aux Utilisateurs'], 0.95],
    ['Direction de la Transformation des Services', 'DTS', ['Service Dématérialisation', 'Service Conduite du Changement'], 0.84]]],
  ['Ministère des Savoirs et de la Jeunesse', 'MSJ', [
    ["Direction Centrale des Systèmes d'Information", 'DCSI-MSJ', ['Service Réseaux des Établissements', 'Service Applications Pédagogiques'], 0.78],
    ['Direction des Ressources Pédagogiques en Ligne', 'DRPL', ['Service Production', 'Service Diffusion'], 0.63]]],
  ['Ministère du Bien-être et des Soins', 'MBS', [
    ["Direction Centrale des Systèmes d'Information", 'DCSI-MBS', ['Service Dossier Patient', 'Service Infrastructures', 'Service Sécurité des Données'], 0.88],
    ['Direction des Données Sanitaires', 'DDS', ['Service Collecte', 'Service Analyses'], 0.7]]],
  ['Ministère des Territoires et des Forêts', 'MTF', [
    ["Direction Centrale des Systèmes d'Information", 'DCSI-MTF', ['Service Géomatique', 'Service Exploitation'], 0.56],
    ['Direction de la Cartographie Intégrée', 'DCI', ['Service Télédétection', 'Service Archives'], 0.74]]],
  ['Ministère du Budget Citoyen', 'MBC', [
    ["Direction Centrale des Systèmes d'Information", 'DCSI-MBC', ['Service Applications Financières', 'Service Sécurité', 'Service Exploitation'], 0.91],
    ['Direction des Téléprocédures', 'DTP', ['Service Guichet en Ligne', 'Service Assistance'], 0.67]]],
] as const

const MODELES: Record<TypeActivite, string[]> = {
  ACTIVITE: ['Déploiement du réseau intersites', 'Migration de la messagerie', 'Mise à jour du parc informatique', 'Plan de sauvegarde et de reprise', "Refonte de l'intranet", 'Audit de sécurité interne', 'Inventaire des licences logicielles', "Mise en service de l'annuaire unique", 'Numérisation des archives courantes', 'Supervision centralisée des serveurs'],
  SEMINAIRE: ['Séminaire sur la cybersécurité', 'Atelier gouvernance des données', "Formation à l'outil de gestion documentaire", 'Journée des référents numériques', 'Atelier accessibilité des services en ligne'],
  INTERVENTION: ['Remise en service du serveur de fichiers', 'Intervention sur la liaison fibre', 'Remplacement des onduleurs', "Correction d'une panne de téléphonie IP", 'Restauration de la base de données métier'],
  DEMANDE: ["Demande d'équipement de la salle de réunion", "Demande d'ouverture de comptes", 'Demande de développement du module de statistiques', "Demande d'interconnexion avec un partenaire", 'Demande de renouvellement de certificats'],
}
const LIEUX = ['Libreville', 'Port-Gentil', 'Franceville', 'Oyem', 'Lambaréné', 'Mouila', 'Tchibanga', 'À distance']
const NOMS = ['A. Mbourou', 'C. Ndong', 'E. Moussavou', 'F. Obiang', 'H. Nzamba', 'J. Ondo', 'L. Boussougou', 'M. Ogoula', 'P. Essono', 'S. Mabika']
const DESCRIPTIONS = {
  ACTIVITE: "Opération inscrite au plan d'action annuel. Livrables attendus : rapport de mise en œuvre et procès-verbal de recette.",
  SEMINAIRE: "Session destinée aux agents et référents numériques. Livrables attendus : support, liste d'émargement et synthèse des évaluations.",
  INTERVENTION: "Intervention technique demandée par un service utilisateur. Livrable attendu : fiche d'intervention signée.",
  DEMANDE: 'Demande formulée par un service bénéficiaire et instruite par la direction. Livrable attendu : compte rendu de traitement.',
}

export async function peupler() {
  const { aujourdhui, exec, maintenant, transaction } = await import('./db.ts')
  const { hacher } = await import('./securite.ts')
  const motsDePasse = await Promise.all(COMPTES_DEMO.map(() => hacher(MDP_DEMO)))

  let graine = 20260115 // tirage pseudo-aléatoire reproductible (mulberry32)
  const alea = () => {
    let t = (graine += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const entier = (a: number, b: number) => a + Math.floor(alea() * (b - a + 1))
  const choix = <T>(l: readonly T[]) => l[Math.floor(alea() * l.length)]
  const jour = aujourdhui()
  const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10)
  const min = (a: string, b: string) => (a < b ? a : b)

  transaction(() => {
    const lignes: { debut: string; valeurs: any[] }[] = []
    let dir = 0
    let srv = 0
    ORGANISATION.forEach(([nom, sigle, directions], i) => {
      exec('INSERT INTO ministeres VALUES (?,?,?)', i + 1, nom, sigle)
      for (const [dn, ds, services, niveau] of directions) {
        dir++
        exec('INSERT INTO directions VALUES (?,?,?,?,?)', dir, i + 1, dn, ds, choix(NOMS))
        const ids = services.map((s) => { exec('INSERT INTO services VALUES (?,?,?)', ++srv, dir, s); return srv })
        for (let k = 0, n = entier(30, 42); k < n; k++) {
          const tirage = alea()
          const type: TypeActivite = tirage < 0.42 ? 'ACTIVITE' : tirage < 0.6 ? 'SEMINAIRE' : tirage < 0.84 ? 'INTERVENTION' : 'DEMANDE'
          const fin = plus(jour, entier(-450, 75))
          const debut = plus(fin, -(type === 'SEMINAIRE' ? entier(0, 3) : type === 'INTERVENTION' ? entier(0, 10) : entier(15, 60)))
          let statut: Statut
          let realise: string | null = null
          if (fin < jour) {
            const age = (Date.parse(jour) - Date.parse(fin)) / 86_400_000
            if (alea() < 0.035) statut = 'REJETEE'
            else if (alea() < niveau + (age > 150 ? 0.08 : 0)) {
              realise = min(jour, plus(fin, alea() < niveau - 0.04 ? -entier(0, 4) : entier(2, 25)))
              if (realise < debut) realise = debut
              statut = age > 25 || alea() < 0.4 ? 'CLOTUREE' : 'REALISEE'
            } else statut = 'EN_COURS'
          } else if (debut <= jour) statut = alea() < 0.75 ? 'EN_COURS' : 'VALIDEE'
          else statut = choix(['VALIDEE', 'VALIDEE', 'SOUMISE', 'BROUILLON'] as const)
          const evaluer = () => Math.max(35, Math.min(98, Math.round(48 + niveau * 40 + entier(-12, 12))))
          const clos = statut === 'CLOTUREE'
          lignes.push({ debut, valeurs: [
            `${choix(MODELES[type])}`, type, DESCRIPTIONS[type], debut, fin, choix(LIEUX), dir, choix(ids), choix(NOMS), statut,
            choix(['BASSE', 'NORMALE', 'NORMALE', 'HAUTE', 'CRITIQUE']), realise, clos ? evaluer() : null, clos ? evaluer() : null,
            statut === 'REJETEE' ? 'Budget non précisé et livrables à détailler.' : null, clos ? 'Livrables reçus et vérifiés.' : null]})
        }
      }
    })
    const compteur: Record<string, number> = {}
    lignes.sort((a, b) => a.debut.localeCompare(b.debut)).forEach(({ debut, valeurs }) => {
      const an = debut.slice(0, 4)
      compteur[an] = (compteur[an] ?? 0) + 1
      exec(`INSERT INTO activites (reference,titre,type,description,date_debut,date_fin,lieu,direction_id,service_id,responsable,statut,priorite,
        date_realisation,note_qualite,note_impact,motif,commentaire,cree_le,modifie_le) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      `ACT-${an}-${String(compteur[an]).padStart(4, '0')}`, ...valeurs, maintenant(), maintenant())
    })
    COMPTES_DEMO.forEach((c, i) => exec('INSERT INTO utilisateurs (nom,email,mot_de_passe,role,direction_id) VALUES (?,?,?,?,?)', c.nom, c.email, motsDePasse[i], c.role, c.direction ?? null))
    exec('INSERT INTO journal (horodatage,utilisateur,action,entite,libelle) VALUES (?,?,?,?,?)', maintenant(), 'Système', 'CREATION', 'base', `Chargement des données de démonstration (${lignes.length} activités)`)
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const dossier = path.resolve(process.env.DATA_DIR ?? 'data')
  const fichier = path.join(dossier, 'dcsi.sqlite')
  if (existsSync(fichier)) {
    if (!process.argv.includes('--reset') || process.env.NODE_ENV === 'production') {
      console.error(`Refus : ${fichier} existe déjà. Ce script efface toutes les données et ne s'exécute pas en production.`)
      process.exit(1)
    }
    for (const s of ['', '-wal', '-shm']) rmSync(fichier + s, { force: true })
    rmSync(path.join(dossier, 'pieces'), { recursive: true, force: true })
  }
  await peupler()
  console.log(`Données de démonstration chargées dans ${fichier}`)
}
