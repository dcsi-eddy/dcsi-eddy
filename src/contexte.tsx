import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import type { Referentiel, Utilisateur } from '../shared/types.ts'
import { api, evenements, useApi } from './api.ts'

interface Session {
  utilisateur: Utilisateur | null
  definir: (u: Utilisateur | null) => void
  referentiel: Referentiel
  rechargerReferentiel: () => void
  notifier: (texte: string, erreur?: boolean) => void
}
const Contexte = createContext<Session>(null!)
export const useSession = () => useContext(Contexte)
const VIDE: Referentiel = { ministeres: [], directions: [], services: [] }

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [utilisateur, definir] = useState<Utilisateur | null | undefined>()
  const [panne, setPanne] = useState('')
  const [message, setMessage] = useState<{ texte: string; erreur: boolean; id: number } | null>(null)
  const ref = useApi<Referentiel>(utilisateur ? '/referentiel' : null)

  useEffect(() => {
    api<Utilisateur>('/auth/moi').then(definir).catch((e) => (e.statut === 401 ? definir(null) : setPanne(e.message)))
    const sortir = () => definir(null)
    evenements.addEventListener('deconnecte', sortir)
    return () => evenements.removeEventListener('deconnecte', sortir)
  }, [])
  useEffect(() => {
    if (!message || message.erreur) return
    const t = setTimeout(() => setMessage(null), 4500)
    return () => clearTimeout(t)
  }, [message])

  const notifier = useCallback((texte: string, erreur = false) => setMessage({ texte, erreur, id: Date.now() }), [])
  const valeur = useMemo(() => ({
    utilisateur: utilisateur ?? null, definir, referentiel: ref.donnees ?? VIDE, rechargerReferentiel: ref.recharger, notifier,
  }), [utilisateur, ref.donnees, ref.recharger, notifier])

  if (panne) return <p className="p-8" role="alert">{panne}</p>
  if (utilisateur === undefined) return <p className="p-8 text-gris">Chargement…</p>
  return (
    <Contexte value={valeur}>
      {children}
      <div aria-live="polite" className="fixed bottom-4 inset-x-4 sm:left-auto sm:w-96 z-50">
        {message && (
          <div key={message.id} className="carte shadow-lg p-3 flex items-start gap-3 text-sm">
            {message.erreur ? <CircleAlert className="size-5 text-red-700 shrink-0" /> : <CircleCheck className="size-5 text-foret-600 shrink-0" />}
            <p className="flex-1">{message.texte}</p>
            <button aria-label="Fermer le message" onClick={() => setMessage(null)}><X className="size-4 text-gris" /></button>
          </div>
        )}
      </div>
    </Contexte>
  )
}
