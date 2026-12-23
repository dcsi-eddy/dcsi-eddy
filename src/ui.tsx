import { cloneElement, useEffect, useId, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from 'react'
import { Archive, Ban, ChevronLeft, ChevronRight, CircleCheck, CircleCheckBig, CircleDashed, Clock, Hourglass, ListFilter, Play, X, type LucideIcon } from 'lucide-react'
import { STATUTS, type Activite, type Priorite, type Statut } from '../shared/types.ts'
import { ErreurApi } from './api.ts'

export function Titre({ children, sous, actions }: { children: ReactNode; sous?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1>{children}</h1>
        {sous && <p className="text-gris mt-1 max-w-prose">{sous}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

const ASPECT: Record<Statut, [LucideIcon, string]> = {
  BROUILLON: [CircleDashed, 'bg-stone-100 text-stone-700'],
  SOUMISE: [Hourglass, 'bg-amber-50 text-amber-900'],
  REJETEE: [Ban, 'bg-red-50 text-red-800'],
  VALIDEE: [CircleCheck, 'bg-sky-50 text-sky-900'],
  EN_COURS: [Play, 'bg-blue-50 text-blue-900'],
  REALISEE: [CircleCheckBig, 'bg-foret-50 text-foret-800'],
  CLOTUREE: [Archive, 'bg-foret-100 text-foret-900'],
}
const pastille = 'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap'
export function BadgeStatut({ a }: { a: Pick<Activite, 'statut' | 'en_retard'> }) {
  const [Icone, c] = ASPECT[a.statut]
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`${pastille} ${c}`}><Icone className="size-3.5" aria-hidden />{STATUTS[a.statut]}</span>
      {!!a.en_retard && <span className={`${pastille} bg-red-50 text-red-800`}><Clock className="size-3.5" aria-hidden />En retard</span>}
    </span>
  )
}
export const couleurPriorite: Record<Priorite, string> = {
  BASSE: 'text-gris', NORMALE: '', HAUTE: 'font-medium text-amber-800', CRITIQUE: 'font-semibold text-red-800',
}

/** Affiche erreur, premier chargement, puis le contenu (atténué pendant un rechargement). */
export function Attente<T>({ r, children }: { r: { donnees?: T; erreur?: string; charge: boolean; recharger: () => void }; children: (d: T) => ReactNode }) {
  if (r.erreur) return (
    <div role="alert" className="carte p-6">
      <p className="mb-3">{r.erreur}</p>
      <button className="btn" onClick={r.recharger}>Réessayer</button>
    </div>
  )
  if (r.donnees === undefined) return <div className="carte p-6 text-gris" role="status">Chargement…</div>
  return <div aria-busy={r.charge} className={r.charge ? 'opacity-60 transition-opacity' : 'transition-opacity'}>{children(r.donnees)}</div>
}

export function Vide({ children }: { children: ReactNode }) {
  return <p className="p-8 text-center text-gris">{children}</p>
}

export function Champ({ libelle, erreur, aide, className = '', children }: { libelle: string; erreur?: string; aide?: string; className?: string; children: ReactElement<any> }) {
  const id = useId()
  const message = erreur ?? aide
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium mb-1">{libelle}</label>
      {cloneElement(children, { id, 'aria-invalid': erreur ? true : undefined, 'aria-describedby': message ? `${id}-m` : undefined, className: `champ ${children.props.className ?? ''}` })}
      {message && <p id={`${id}-m`} className={`text-xs mt-1 ${erreur ? 'text-red-800' : 'text-gris'}`}>{message}</p>}
    </div>
  )
}

/** Panneau de filtres, replié par défaut sur petit écran. */
export function PanneauFiltres({ grille, children }: { grille: string; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div className="carte p-3 mb-5" role="search" aria-label="Filtres">
      <button type="button" className="sm:hidden w-full min-h-8 flex items-center gap-2 text-sm font-medium" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
        <ListFilter className="size-4" />{ouvert ? 'Masquer les filtres' : 'Filtrer'}</button>
      <div className={`${ouvert ? 'grid mt-3' : 'hidden'} sm:mt-0 gap-3 ${grille}`}>{children}</div>
    </div>
  )
}

export function Options({ de }: { de: Record<string, string> }) {
  return <>{Object.entries(de).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</>
}

export function Modale({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onFermer} aria-labelledby={id} className="m-auto w-[min(34rem,calc(100vw-2rem))] max-h-[90dvh] rounded-lg bg-white text-encre p-5 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <h2 id={id} className="text-lg">{titre}</h2>
        <button type="button" className="btn-icone -mr-2" aria-label="Fermer" onClick={() => ref.current?.close()}><X className="size-5" /></button>
      </div>
      {children}
    </dialog>
  )
}

/** Formulaire qui gère l'envoi, l'erreur générale et les erreurs par champ. */
export function Formulaire({ onEnvoi, libelle, onAnnuler, danger, children }: {
  onEnvoi: (f: FormData) => Promise<unknown>; libelle: string; onAnnuler?: () => void; danger?: boolean
  children?: (champs: Record<string, string>) => ReactNode
}) {
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<ErreurApi | null>(null)
  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    try {
      await onEnvoi(new FormData(e.currentTarget))
    } catch (x) {
      setErreur(x instanceof ErreurApi ? x : new ErreurApi(0, String(x)))
    } finally {
      setEnvoi(false)
    }
  }
  return (
    <form onSubmit={envoyer}>
      {children?.(erreur?.champs ?? {})}
      {erreur && <p role="alert" className="mt-4 rounded-md bg-red-50 text-red-900 text-sm px-3 py-2">{erreur.message}</p>}
      <div className="flex justify-end gap-2 mt-5">
        {onAnnuler && <button type="button" className="btn" onClick={onAnnuler}>Annuler</button>}
        <button className={`btn ${danger ? 'btn-danger' : 'btn-primaire'}`} disabled={envoi}>{envoi ? 'Envoi…' : libelle}</button>
      </div>
    </form>
  )
}

export function Confirmation({ titre, children, libelle, onConfirmer, onFermer }: { titre: string; children: ReactNode; libelle: string; onConfirmer: () => Promise<unknown>; onFermer: () => void }) {
  return (
    <Modale titre={titre} onFermer={onFermer}>
      <div className="text-sm">{children}</div>
      <Formulaire onEnvoi={onConfirmer} libelle={libelle} onAnnuler={onFermer} danger />
    </Modale>
  )
}

export function Pagination({ page, total, taille, onPage }: { page: number; total: number; taille: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / taille))
  if (!total) return null
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 border-t border-trait text-sm text-gris">
      <span>{(page - 1) * taille + 1}–{Math.min(total, page * taille)} sur {total}</span>
      <span className="flex items-center gap-1">
        <button className="btn-icone" aria-label="Page précédente" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="size-5" /></button>
        Page {page} / {pages}
        <button className="btn-icone" aria-label="Page suivante" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight className="size-5" /></button>
      </span>
    </div>
  )
}
