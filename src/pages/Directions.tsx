import { Link, useParams } from 'react-router-dom'
import { ArrowUpRight, ThumbsUp, Target } from 'lucide-react'
import { TYPES, type Fiche, type TableauDeBord } from '../../shared/types.ts'
import { useApi } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { BarreFiltres, BoutonsExport, useFiltres } from '../filtres.tsx'
import * as f from '../format.ts'
import { EvolutionMensuelle } from '../graphiques.tsx'
import { Attente, BadgeStatut, Titre, Vide } from '../ui.tsx'
import { signe } from './Classement.tsx'
import { Tuile } from './TableauDeBord.tsx'

export function Directions() {
  const { referentiel: r } = useSession()
  const { requete } = useFiltres()
  const t = useApi<TableauDeBord>('/tableau-de-bord')
  const lignes = new Map(t.donnees?.classement.map((l) => [l.direction_id, l]))
  return <>
    <Titre sous="Notes calculées sur les 12 derniers mois.">Directions</Titre>
    <div className="space-y-6">
      {r.ministeres.map((m) => (
        <section key={m.id}>
          <h2 className="mb-2">{m.nom} <span className="text-gris font-normal">({m.sigle})</span></h2>
          <ul className="carte divide-y divide-trait">
            {r.directions.filter((d) => d.ministere_id === m.id).map((d) => {
              const l = lignes.get(d.id)
              return (
                <li key={d.id}><Link to={`/directions/${d.id}${requete}`} className="flex items-center gap-4 p-3 hover:bg-foret-50">
                  <span className="flex-1 min-w-0"><strong className="font-medium">{d.nom}</strong><span className="block text-xs text-gris">{r.services.filter((s) => s.direction_id === d.id).map((s) => s.nom).join(' · ') || 'Aucun service'}</span></span>
                  <span className="text-right text-sm tabular-nums"><strong>{f.note(l?.note.note ?? null)}</strong><span className="text-gris"> / 100</span><span className="block text-xs text-gris">{l ? `${l.stats.prevues} activités` : ''}</span></span>
                  <ArrowUpRight className="size-4 text-gris" aria-hidden />
                </Link></li>
              )
            })}
            {!r.directions.some((d) => d.ministere_id === m.id) && <li className="p-3 text-sm text-gris">Aucune direction enregistrée.</li>}
          </ul>
        </section>
      ))}
    </div>
  </>
}

export function FicheDirection() {
  const { id } = useParams()
  const { params } = useFiltres()
  const p = new URLSearchParams()
  for (const k of ['du', 'au']) if (params.get(k)) p.set(k, params.get(k)!)
  const q = p.size ? `?${p}` : ''
  const r = useApi<Fiche>(`/directions/${id}/fiche${q}`)
  return <Attente r={r}>{(d) => {
    const { stats: s, note: n, rang } = d.ligne
    return <>
      <Titre sous={<>{d.direction.ministere}{d.direction.responsable && ` · Responsable : ${d.direction.responsable}`}</>}
        actions={<BoutonsExport requete={`?direction=${id}${p.size ? `&${p}` : ''}`} />}>{d.direction.nom} <span className="text-gris font-normal">({d.direction.sigle})</span></Titre>
      <BarreFiltres seulementPeriode />
      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <section className="carte p-5">
          <h2>Note d'encouragement</h2>
          <p className="mt-2"><span className="text-5xl font-semibold">{f.note(n.note)}</span><span className="text-gris"> / 100</span></p>
          <p className="text-sm text-gris mt-1">{rang ? `${rang}${rang === 1 ? 're' : 'e'} sur ${d.classees} directions classées` : 'Non classée sur la période'}{n.note !== null && n.provisoire && ' · note provisoire'}</p>
        </section>
        <section className="carte p-5 lg:col-span-2">
          <h2 className="mb-3">Détail de la note</h2>
          <ul className="space-y-2.5">
            {n.criteres.map((c) => (
              <li key={c.code} className="grid grid-cols-[1fr_auto] sm:grid-cols-[13rem_1fr_7.5rem] gap-x-3 gap-y-1 items-center text-sm">
                <span>{c.libelle} <span className="text-gris">({c.poids} %)</span></span>
                <span className="order-last sm:order-none col-span-2 sm:col-span-1 h-2.5 rounded-full bg-[#dbe8f8] overflow-hidden"><span className="block h-full rounded-full bg-serie-1" style={{ width: `${c.valeur ?? 0}%` }} /></span>
                <span className="text-right tabular-nums">{c.valeur === null ? <span className="text-gris">non évalué</span> : <>{Math.round(c.valeur)}/100 <span className="text-gris">→ {f.note(c.points)}</span></>}</span>
              </li>
            ))}
            {n.ajustements.map((a) => <li key={a.libelle} className="flex justify-between text-sm border-t border-trait pt-2"><span>{a.points > 0 ? 'Bonus' : 'Malus'} : {a.libelle}</span><strong className="tabular-nums">{signe(a.points)}</strong></li>)}
          </ul>
        </section>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        <Tuile libelle="Prévues" valeur={s.prevues} /><Tuile libelle="Réalisées" valeur={s.realisees} />
        <Tuile libelle="En retard" valeur={s.en_retard} alerte={s.en_retard > 0} /><Tuile libelle="Taux d'exécution" valeur={f.pct(s.taux_execution)} />
      </div>
      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        <EvolutionMensuelle mensuel={d.mensuel} />
        <section className="carte p-5 space-y-5">
          {d.points_forts.length > 0 && <div><h2 className="flex items-center gap-2 mb-2"><ThumbsUp className="size-4 text-foret-600" aria-hidden />Points forts</h2>
            <ul className="list-disc pl-5 text-sm space-y-1.5">{d.points_forts.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          <div><h2 className="flex items-center gap-2 mb-2"><Target className="size-4 text-amber-700" aria-hidden />Points d'amélioration</h2>
            <ul className="list-disc pl-5 text-sm space-y-1.5">{d.ameliorations.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </section>
      </div>
      <section className="carte overflow-hidden">
        <div className="flex justify-between items-center p-4 border-b border-trait"><h2>Historique des activités</h2><Link className="lien text-sm" to={`/activites?direction=${id}${p.size ? `&${p}` : ''}`}>Rechercher dans la liste</Link></div>
        {d.historique.length ? <div className="overflow-auto max-h-[32rem]"><table className="table">
          <thead className="sticky top-0 bg-white"><tr><th>Activité</th><th>Type</th><th>Échéance</th><th>Réalisation</th><th>Statut</th><th className="num">Qualité</th><th className="num">Impact</th></tr></thead>
          <tbody>{d.historique.map((a) => <tr key={a.id}>
            <td className="min-w-56"><Link className="lien" to={`/activites/${a.id}`}>{a.titre}</Link><span className="block text-xs text-gris">{a.reference}{a.service_nom && ` · ${a.service_nom}`}</span></td>
            <td className="whitespace-nowrap">{TYPES[a.type]}</td><td className="tabular-nums">{f.date(a.date_fin)}</td><td className="tabular-nums">{f.date(a.date_realisation)}</td>
            <td><BadgeStatut a={a} /></td><td className="num">{a.note_qualite ?? '—'}</td><td className="num">{a.note_impact ?? '—'}</td></tr>)}</tbody>
        </table></div> : <Vide>Aucune activité validée sur cette période.</Vide>}
      </section>
    </>
  }}</Attente>
}
