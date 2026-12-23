import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileSpreadsheet, FileText, RotateCcw } from 'lucide-react'
import { TYPES } from '../shared/types.ts'
import { telecharger } from './api.ts'
import { useSession } from './contexte.tsx'
import { aujourdhui } from './format.ts'
import { Champ, Options, PanneauFiltres } from './ui.tsx'

const CLES = ['ministere', 'direction', 'service', 'type', 'du', 'au'] as const

/** Filtres conservés dans l'adresse : partageables et communs à toutes les pages de consultation. */
export function useFiltres() {
  const [params, setParams] = useSearchParams()
  const requete = useMemo(() => {
    const p = new URLSearchParams()
    for (const k of CLES) { const v = params.get(k); if (v) p.set(k, v) }
    return p.size ? `?${p}` : ''
  }, [params])
  const changer = useCallback((maj: Record<string, string>) => setParams((p) => {
    const n = new URLSearchParams(p)
    n.delete('page')
    for (const [k, v] of Object.entries(maj)) v ? n.set(k, v) : n.delete(k)
    return n
  }, { replace: true }), [setParams])
  return { params, requete, changer }
}

const iso = (a: number, m: number, j: number) => new Date(Date.UTC(a, m, j)).toISOString().slice(0, 10)
function periodes() {
  const [a, m] = aujourdhui().split('-').map(Number)
  const t = Math.floor((m - 1) / 3) * 3
  return {
    '12m': { nom: '12 derniers mois', du: '', au: '' },
    annee: { nom: `Année ${a}`, du: iso(a, 0, 1), au: iso(a, 11, 31) },
    precedente: { nom: `Année ${a - 1}`, du: iso(a - 1, 0, 1), au: iso(a - 1, 11, 31) },
    trimestre: { nom: 'Trimestre en cours', du: iso(a, t, 1), au: iso(a, t + 3, 0) },
    mois: { nom: 'Mois en cours', du: iso(a, m - 1, 1), au: iso(a, m, 0) },
  }
}

export function BarreFiltres({ seulementPeriode }: { seulementPeriode?: boolean }) {
  const { params, changer } = useFiltres()
  const { referentiel: r } = useSession()
  const v = (k: string) => params.get(k) ?? ''
  const p = periodes()
  const [perso, setPerso] = useState(false)
  const trouvee = Object.entries(p).find(([, x]) => x.du === v('du') && x.au === v('au'))?.[0]
  const periode = perso || !trouvee ? 'perso' : trouvee
  const directions = r.directions.filter((d) => !v('ministere') || d.ministere_id === Number(v('ministere')))
  const services = r.services.filter((s) => s.direction_id === Number(v('direction')))
  const actifs = (seulementPeriode ? ['du', 'au'] : CLES).some((k) => v(k)) || perso
  return (
    <PanneauFiltres grille={seulementPeriode ? 'sm:flex sm:flex-wrap sm:items-end sm:*:min-w-52' : 'sm:grid sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end lg:*:flex-1 lg:*:min-w-40'}>
      {!seulementPeriode && <>
        <Champ libelle="Ministère"><select value={v('ministere')} onChange={(e) => changer({ ministere: e.target.value, direction: '', service: '' })}>
          <option value="">Tous</option>{r.ministeres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}</select></Champ>
        <Champ libelle="Direction"><select value={v('direction')} onChange={(e) => changer({ direction: e.target.value, service: '' })}>
          <option value="">Toutes</option>{directions.map((d) => <option key={d.id} value={d.id}>{d.sigle} – {d.nom}</option>)}</select></Champ>
        <Champ libelle="Service"><select value={v('service')} disabled={!v('direction')} className="disabled:bg-plan disabled:text-gris" onChange={(e) => changer({ service: e.target.value })}>
          <option value="">{v('direction') ? 'Tous' : 'Choisir une direction'}</option>{services.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select></Champ>
        <Champ libelle="Type"><select value={v('type')} onChange={(e) => changer({ type: e.target.value })}><option value="">Tous</option><Options de={TYPES} /></select></Champ>
      </>}
      <Champ libelle="Période"><select value={periode} onChange={(e) => {
        const k = e.target.value
        setPerso(k === 'perso')
        if (k !== 'perso') { const x = p[k as keyof typeof p]; changer({ du: x.du, au: x.au }) }
      }}>{Object.entries(p).map(([k, x]) => <option key={k} value={k}>{x.nom}</option>)}<option value="perso">Personnalisée</option></select></Champ>
      {periode === 'perso' && <>
        <Champ libelle="Du"><input type="date" value={v('du')} max={v('au') || undefined} onChange={(e) => changer({ du: e.target.value })} /></Champ>
        <Champ libelle="Au"><input type="date" value={v('au')} min={v('du') || undefined} onChange={(e) => changer({ au: e.target.value })} /></Champ>
      </>}
      {actifs && <button className="btn lg:flex-none! lg:min-w-0!" onClick={() => { setPerso(false); changer(Object.fromEntries(CLES.map((k) => [k, '']))) }}><RotateCcw className="size-4" />Réinitialiser</button>}
    </PanneauFiltres>
  )
}

export function BoutonsExport({ requete }: { requete: string }) {
  const { notifier } = useSession()
  const [encours, setEncours] = useState('')
  const exporter = async (f: string) => {
    setEncours(f)
    try { await telecharger(`/export/${f}${requete}`, `suivi-dcsi.${f}`) } catch (e) { notifier((e as Error).message, true) } finally { setEncours('') }
  }
  return <>
    <button className="btn" disabled={!!encours} onClick={() => exporter('pdf')}><FileText className="size-4" />{encours === 'pdf' ? 'Préparation…' : 'PDF'}</button>
    <button className="btn" disabled={!!encours} onClick={() => exporter('xlsx')}><FileSpreadsheet className="size-4" />{encours === 'xlsx' ? 'Préparation…' : 'Excel'}</button>
  </>
}
