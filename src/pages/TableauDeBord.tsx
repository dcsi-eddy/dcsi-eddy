import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LigneClassement, TableauDeBord } from '../../shared/types.ts'
import { useApi } from '../api.ts'
import { BarreFiltres, BoutonsExport, useFiltres } from '../filtres.tsx'
import * as f from '../format.ts'
import { ComparaisonDirections, EvolutionMensuelle, RepartitionTypes } from '../graphiques.tsx'
import { Attente, Titre, Vide } from '../ui.tsx'

export function Tuile({ libelle, valeur, detail, alerte }: { libelle: string; valeur: ReactNode; detail?: ReactNode; alerte?: boolean }) {
  return (
    <div className="carte p-4">
      <p className="text-sm text-gris">{libelle}</p>
      <p className={`text-3xl font-semibold mt-1 ${alerte ? 'text-red-800' : ''}`}>{valeur}</p>
      {detail && <div className="text-xs text-gris mt-1.5">{detail}</div>}
    </div>
  )
}

export function Podium({ lignes, requete }: { lignes: LigneClassement[]; requete: string }) {
  const classees = lignes.filter((l) => l.note.note !== null)
  if (!classees.length) return <Vide>Aucune direction notée sur cette sélection.</Vide>
  return (
    <ol>
      {classees.slice(0, 5).map((l) => (
        <li key={l.direction_id} className="flex items-center gap-3 py-2.5 border-b border-trait last:border-0">
          <span className={`size-8 shrink-0 rounded-full inline-flex items-center justify-center text-sm font-semibold tabular-nums ${l.rang === 1 ? 'bg-[#fcd116] text-encre' : 'bg-foret-50 text-foret-900'}`}>{l.rang ?? '—'}</span>
          <span className="min-w-0 flex-1"><Link className="lien" to={`/directions/${l.direction_id}${requete}`}>{l.sigle}</Link><span className="block text-xs text-gris truncate">{l.ministere}</span></span>
          <strong className="tabular-nums">{f.note(l.note.note)}</strong>
        </li>
      ))}
    </ol>
  )
}

export function TableauDeBordPage() {
  const { requete, params } = useFiltres()
  const r = useApi<TableauDeBord>(`/tableau-de-bord${requete}`)
  const sep = requete ? '&' : '?'
  // La liste n'a pas de période implicite : on lui transmet celle du tableau de bord.
  const bornes = r.donnees && !params.get('du') && !params.get('au') && r.donnees.mensuel.length
    ? `&du=${r.donnees.mensuel[0].mois}-01` : ''
  return <>
    <Titre sous="Activités des DCSI, suivies par date d'échéance." actions={<BoutonsExport requete={requete} />}>Tableau de bord</Titre>
    <BarreFiltres />
    <Attente r={r}>{(d) => {
      const i = d.indicateurs
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <Tuile libelle="Activités prévues" valeur={i.prevues} detail={`dont ${i.prevues - i.echues} à venir`} />
            <Tuile libelle="Activités réalisées" valeur={i.realisees} detail={`${f.pct(i.taux_delais)} des échues livrées à temps`} />
            <Tuile libelle="Activités en retard" valeur={i.en_retard} alerte={i.en_retard > 0}
              detail={i.en_retard ? <Link className="lien" to={`/activites${requete}${sep}retard=1${bornes}`}>Voir la liste</Link> : 'Aucune échéance dépassée'} />
            <Tuile libelle="Taux d'exécution" valeur={f.pct(i.taux_execution)}
              detail={<div className="h-2 rounded-full bg-foret-100 overflow-hidden mt-2.5" aria-hidden><div className="h-full rounded-full bg-foret-600" style={{ width: `${i.taux_execution ?? 0}%` }} /></div>} />
          </div>
          {i.prevues === 0 ? <div className="carte"><Vide>Aucune activité validée ne correspond à ces filtres.</Vide></div> : <>
            <div className="grid lg:grid-cols-3 gap-4">
              <EvolutionMensuelle mensuel={d.mensuel} className="lg:col-span-2" />
              <RepartitionTypes types={d.par_type} />
            </div>
            <div className="grid lg:grid-cols-3 gap-4 items-start">
              <ComparaisonDirections classement={d.classement} recherche={requete} className="lg:col-span-2" />
              <section className="carte p-4">
                <div className="flex justify-between items-start"><div><h2>Classement</h2><p className="text-xs text-gris mt-0.5">Note d'encouragement sur 100</p></div>
                  <Link className="lien text-xs" to={`/classement${requete}`}>Classement complet</Link></div>
                <Podium lignes={d.classement} requete={requete} />
              </section>
            </div>
          </>}
        </div>
      )
    }}</Attente>
  </>
}
