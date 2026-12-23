import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import type { Role, Utilisateur } from '../shared/types.ts'
import { exec, maintenant, un } from './db.ts'

declare global {
  namespace Express {
    interface Request { utilisateur?: Utilisateur }
  }
}

export class Erreur extends Error {
  statut: number
  constructor(statut: number, message: string) {
    super(message)
    this.statut = statut
  }
}

const deriver = (mdp: string, sel: Buffer) =>
  new Promise<Buffer>((ok, ko) =>
    scrypt(mdp.normalize('NFKC'), sel, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k))))

export async function hacher(mdp: string) {
  const sel = randomBytes(16)
  return `${sel.toString('hex')}:${(await deriver(mdp, sel)).toString('hex')}`
}

const LEURRE = `${'0'.repeat(32)}:${'0'.repeat(128)}`
/** Sans empreinte, le calcul a tout de même lieu : le temps de réponse ne révèle pas l'existence du compte. */
export async function verifier(mdp: string, empreinte: string | undefined) {
  const [sel, cle] = (empreinte ?? LEURRE).split(':').map((h) => Buffer.from(h, 'hex'))
  return timingSafeEqual(await deriver(mdp, sel), cle) && !!empreinte
}

const DUREE = 8 * 3600 * 1000
const COOKIE = 'dcsi_session'
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
export const cookieSecurise = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === 'true'
  : process.env.NODE_ENV === 'production'
const options = { httpOnly: true, sameSite: 'strict', secure: cookieSecurise, path: '/' } as const

export function ouvrirSession(res: Response, id: number) {
  const jeton = randomBytes(32).toString('base64url')
  exec('DELETE FROM sessions WHERE expire_le < ?', Date.now())
  exec('INSERT INTO sessions VALUES (?,?,?)', sha(jeton), id, Date.now() + DUREE)
  res.cookie(COOKIE, jeton, { ...options, maxAge: DUREE })
}

const lireJeton = (req: Request) =>
  req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)

export function fermerSession(req: Request, res: Response) {
  const j = lireJeton(req)
  if (j) exec('DELETE FROM sessions WHERE jeton_hache = ?', sha(j))
  res.clearCookie(COOKIE, options)
}

export function identifier(req: Request, _res: Response, next: NextFunction) {
  const j = lireJeton(req)
  if (j) {
    req.utilisateur = un<Utilisateur>(
      `SELECT u.id, u.nom, u.email, u.role, u.direction_id, u.actif FROM sessions s
       JOIN utilisateurs u ON u.id = s.utilisateur_id
       WHERE s.jeton_hache = ? AND s.expire_le > ? AND u.actif = 1`, sha(j), Date.now())
  }
  next()
}

export function connecte(req: Request, _res: Response, next: NextFunction) {
  if (!req.utilisateur) throw new Erreur(401, 'Veuillez vous connecter.')
  next()
}

export const reserve = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!roles.includes(req.utilisateur!.role)) throw new Erreur(403, "Votre rôle n'autorise pas cette action.")
  next()
}

/** Complète SameSite=Strict : un formulaire d'un autre site ne peut pas poser cet en-tête. */
export function antiCsrf(req: Request, _res: Response, next: NextFunction) {
  if (!['GET', 'HEAD'].includes(req.method) && req.get('X-Requested-With') !== 'dcsi') throw new Erreur(403, 'Requête refusée.')
  next()
}

const echecs = new Map<string, { n: number; jusqua: number }>()
const FENETRE = 15 * 60 * 1000
export const tentatives = {
  controler(cle: string) {
    const e = echecs.get(cle)
    if (e && e.jusqua < Date.now()) echecs.delete(cle)
    else if (e && e.n >= 5) throw new Erreur(429, 'Trop de tentatives. Réessayez dans 15 minutes.')
  },
  echec(cle: string) {
    if (echecs.size > 10_000) for (const [k, v] of echecs) if (v.jusqua < Date.now()) echecs.delete(k)
    echecs.set(cle, { n: (echecs.get(cle)?.n ?? 0) + 1, jusqua: Date.now() + FENETRE })
  },
  succes(cle: string) { echecs.delete(cle) },
}

export function journaliser(req: Request, action: string, entite: string, id: number | string | null, libelle: string, details?: unknown) {
  const u = req.utilisateur
  exec(
    'INSERT INTO journal (horodatage,utilisateur_id,utilisateur,action,entite,entite_id,libelle,details,ip) VALUES (?,?,?,?,?,?,?,?,?)',
    maintenant(), u?.id ?? null, u ? `${u.nom} (${u.email})` : 'Anonyme', action, entite,
    id === null ? null : String(id), libelle, details === undefined ? null : JSON.stringify(details), req.ip ?? null)
}

/** Champs modifiés, sous la forme { champ: [avant, après] }. */
export function differences(avant: Record<string, any>, apres: Record<string, any>) {
  return Object.fromEntries(Object.keys(apres).filter((k) => avant[k] !== apres[k]).map((k) => [k, [avant[k], apres[k]]]))
}
