import { useCallback, useEffect, useState } from 'react'

export class ErreurApi extends Error {
  statut: number
  champs: Record<string, string>
  constructor(statut: number, message: string, champs: Record<string, string> = {}) {
    super(message)
    this.statut = statut
    this.champs = champs
  }
}

export const evenements = new EventTarget()

async function requete(chemin: string, init: RequestInit = {}) {
  let r: Response
  try {
    r = await fetch(`/api${chemin}`, { ...init, headers: { 'X-Requested-With': 'dcsi', ...init.headers } })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ErreurApi(0, 'Serveur injoignable. Vérifiez votre connexion puis réessayez.')
  }
  if (!r.ok) {
    const c = await r.json().catch(() => ({}))
    if (r.status === 401 && chemin !== '/auth/connexion') evenements.dispatchEvent(new Event('deconnecte'))
    throw new ErreurApi(r.status, c.erreur ?? `Erreur ${r.status}`, c.champs)
  }
  return r
}

export async function api<T = unknown>(chemin: string, methode = 'GET', corps?: unknown, signal?: AbortSignal): Promise<T> {
  const fichier = corps instanceof FormData
  const r = await requete(chemin, {
    method: methode, signal,
    body: corps === undefined ? undefined : fichier ? corps : JSON.stringify(corps),
    headers: corps === undefined || fichier ? {} : { 'Content-Type': 'application/json' },
  })
  return r.json()
}

export async function telecharger(chemin: string, nomParDefaut: string) {
  const r = await requete(chemin)
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? nomParDefaut
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Lecture d'une ressource ; conserve les données précédentes pendant un rechargement. */
export function useApi<T>(chemin: string | null) {
  const [etat, setEtat] = useState<{ donnees?: T; erreur?: string; charge: boolean }>({ charge: !!chemin })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!chemin) return
    const c = new AbortController()
    setEtat((e) => ({ donnees: e.donnees, charge: true }))
    api<T>(chemin, 'GET', undefined, c.signal)
      .then((donnees) => setEtat({ donnees, charge: false }))
      .catch((e) => { if (!c.signal.aborted) setEtat({ erreur: e.message, charge: false }) })
    return () => c.abort()
  }, [chemin, version])
  return { ...etat, recharger: useCallback(() => setVersion((v) => v + 1), []) }
}
