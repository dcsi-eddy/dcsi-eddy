// Démonstration : session en mémoire, aucun mot de passe demandé ni conservé.
// Seules l'authentification et la limitation des essais changent ; les droits par rôle restent ceux de server/app.ts.
import type { Role, Utilisateur } from '../../shared/types.ts'
import { exec, maintenant, un } from '../../server/db.ts'

export class Erreur extends Error {
  statut: number
  constructor(statut: number, message: string) { super(message); this.statut = statut }
}
let session: number | null = null
export const cookieSecurise = true
export const hacher = async (m: string) => {
  if (m !== 'Demo-DCSI-2026') throw new Erreur(400, 'Les mots de passe sont désactivés dans cette démonstration : utilisez les quatre profils fournis.')
  return 'demonstration'
}
export const verifier = async (_m: string, empreinte?: string) => !!empreinte
export const ouvrirSession = (_res: unknown, id: number) => { session = id }
export const fermerSession = () => { session = null }
export const antiCsrf = () => {}
export const tentatives = { controler() {}, echec() {}, succes() {} }
export const identifier = (req: any) => {
  if (session) req.utilisateur = un<Utilisateur>('SELECT id, nom, email, role, direction_id, actif FROM utilisateurs WHERE id = ? AND actif = 1', session)
}
export const connecte = (req: any) => { if (!req.utilisateur) throw new Erreur(401, 'Veuillez choisir un profil.') }
export const reserve = (...roles: Role[]) => (req: any) => {
  if (!roles.includes(req.utilisateur.role)) throw new Erreur(403, "Votre rôle n'autorise pas cette action.")
}
export function journaliser(req: any, action: string, entite: string, id: number | string | null, libelle: string, details?: unknown) {
  const u = req.utilisateur
  exec('INSERT INTO journal (horodatage,utilisateur_id,utilisateur,action,entite,entite_id,libelle,details,ip) VALUES (?,?,?,?,?,?,?,?,?)',
    maintenant(), u?.id ?? null, u ? `${u.nom} (${u.email})` : 'Anonyme', action, entite, id === null ? null : String(id), libelle,
    details === undefined ? null : JSON.stringify(details), null)
}
export function differences(avant: Record<string, any>, apres: Record<string, any>) {
  return Object.fromEntries(Object.keys(apres).filter((k) => avant[k] !== apres[k]).map((k) => [k, [avant[k], apres[k]]]))
}
