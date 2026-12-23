// Vocabulaire et types partagés entre le serveur et l'interface.

export const ROLES = {
  ADMIN: 'Administrateur',
  VALIDATEUR: 'Validateur',
  GESTIONNAIRE: 'Gestionnaire',
  LECTEUR: 'Lecteur',
} as const
export type Role = keyof typeof ROLES

export const TYPES = {
  ACTIVITE: 'Activité',
  SEMINAIRE: 'Séminaire',
  INTERVENTION: 'Intervention',
  DEMANDE: "Demande d'action",
} as const
export type TypeActivite = keyof typeof TYPES

export const STATUTS = {
  BROUILLON: 'Brouillon',
  SOUMISE: 'À valider',
  REJETEE: 'Rejetée',
  VALIDEE: 'Validée',
  EN_COURS: 'En cours',
  REALISEE: 'Réalisée',
  CLOTUREE: 'Clôturée',
} as const
export type Statut = keyof typeof STATUTS

/** Statuts visibles en consultation et comptés comme « prévus ». */
export const STATUTS_PUBLIES: Statut[] = ['VALIDEE', 'EN_COURS', 'REALISEE', 'CLOTUREE']

export const PRIORITES = {
  BASSE: 'Basse',
  NORMALE: 'Normale',
  HAUTE: 'Haute',
  CRITIQUE: 'Critique',
} as const
export type Priorite = keyof typeof PRIORITES

export type Action = 'soumettre' | 'valider' | 'rejeter' | 'demarrer' | 'terminer' | 'cloturer' | 'renvoyer'

export const TRANSITIONS: Record<Action, { libelle: string; de: Statut[]; vers: Statut; roles: Role[] }> = {
  soumettre: { libelle: 'Soumettre à validation', de: ['BROUILLON', 'REJETEE'], vers: 'SOUMISE', roles: ['ADMIN', 'GESTIONNAIRE'] },
  valider: { libelle: 'Valider', de: ['SOUMISE'], vers: 'VALIDEE', roles: ['ADMIN', 'VALIDATEUR'] },
  rejeter: { libelle: 'Rejeter', de: ['SOUMISE'], vers: 'REJETEE', roles: ['ADMIN', 'VALIDATEUR'] },
  demarrer: { libelle: 'Démarrer', de: ['VALIDEE'], vers: 'EN_COURS', roles: ['ADMIN', 'GESTIONNAIRE'] },
  terminer: { libelle: 'Déclarer réalisée', de: ['VALIDEE', 'EN_COURS'], vers: 'REALISEE', roles: ['ADMIN', 'GESTIONNAIRE'] },
  cloturer: { libelle: 'Évaluer et clôturer', de: ['REALISEE'], vers: 'CLOTUREE', roles: ['ADMIN', 'VALIDATEUR'] },
  renvoyer: { libelle: 'Renvoyer en cours', de: ['REALISEE'], vers: 'EN_COURS', roles: ['ADMIN', 'VALIDATEUR'] },
}

export interface Utilisateur {
  id: number
  nom: string
  email: string
  role: Role
  direction_id: number | null
  actif: number
}

export interface Ministere { id: number; nom: string; sigle: string }
export interface Direction { id: number; ministere_id: number; nom: string; sigle: string; responsable: string }
export interface Service { id: number; direction_id: number; nom: string }
export interface Referentiel { ministeres: Ministere[]; directions: Direction[]; services: Service[] }

export interface Activite {
  id: number
  reference: string
  titre: string
  type: TypeActivite
  description: string
  date_debut: string
  date_fin: string
  lieu: string
  direction_id: number
  service_id: number | null
  responsable: string
  statut: Statut
  priorite: Priorite
  date_realisation: string | null
  note_qualite: number | null
  note_impact: number | null
  motif: string | null
  commentaire: string | null
  direction_nom: string
  direction_sigle: string
  service_nom: string | null
  ministere_id: number
  ministere_nom: string
  ministere_sigle: string
  en_retard: number
}
export interface PieceJointe { id: number; nom: string; taille: number; cree_le: string; auteur: string }

export const CRITERES = ['realisation', 'delais', 'qualite', 'impact'] as const
export type CodeCritere = (typeof CRITERES)[number]
export interface Critere { code: CodeCritere; libelle: string; description: string; poids: number }

export const INDICATEURS = {
  taux_realisation: 'Taux de réalisation (%)',
  taux_delais: 'Respect des délais (%)',
  qualite: 'Qualité moyenne (/100)',
  impact: 'Impact moyen (/100)',
  realisees: 'Activités réalisées (nombre)',
  en_retard: 'Activités en retard (nombre)',
  rejetees: 'Activités rejetées (nombre)',
} as const
export type Indicateur = keyof typeof INDICATEURS

export interface Regle {
  id: number
  libelle: string
  sens: 'BONUS' | 'MALUS'
  indicateur: Indicateur
  operateur: '>=' | '<='
  seuil: number
  mode: 'FORFAIT' | 'PAR_UNITE'
  points: number
  plafond: number
  actif: number
}

export interface Stats {
  prevues: number
  realisees: number
  en_retard: number
  rejetees: number
  echues: number
  taux_execution: number | null
  taux_realisation: number | null
  taux_delais: number | null
  qualite: number | null
  impact: number | null
}
export interface Note {
  note: number | null
  base: number | null
  criteres: { code: CodeCritere; libelle: string; poids: number; valeur: number | null; points: number }[]
  ajustements: { libelle: string; points: number }[]
  /** Vrai si un critère n'a pas encore pu être évalué. */
  provisoire: boolean
}
export interface LigneClassement {
  rang: number | null
  direction_id: number
  direction: string
  sigle: string
  ministere: string
  ministere_sigle: string
  stats: Stats
  note: Note
}
export interface TableauDeBord {
  indicateurs: Stats
  mensuel: { mois: string; prevues: number; realisees: number }[]
  par_type: { type: TypeActivite; prevues: number; realisees: number }[]
  classement: LigneClassement[]
}
export interface Fiche {
  direction: Direction & { ministere: string }
  services: Service[]
  ligne: LigneClassement
  classees: number
  mensuel: TableauDeBord['mensuel']
  points_forts: string[]
  ameliorations: string[]
  historique: Activite[]
}
export interface EntreeJournal {
  id: number
  horodatage: string
  utilisateur: string
  action: string
  entite: string
  entite_id: string | null
  libelle: string
  details: string | null
  ip: string | null
}
