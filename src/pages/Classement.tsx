import { Link } from 'react-router-dom'
import type { Critere, Regle, TableauDeBord } from '../../shared/types.ts'
import { useApi } from '../api.ts'
import { BarreFiltres, BoutonsExport, useFiltres } from '../filtres.tsx'
import * as f from '../format.ts'
import { Attente, Titre } from '../ui.tsx'

export const signe = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('fr-FR')}`

export function Classement() {
  const { requete } = useFiltres()
  const r = useApi<TableauDeBord>(`/tableau-de-bord${requete}`)
  const b = useApi<{ criteres: Critere[]; regles: Regle[] }>('/notation')
  return <>
    <Titre sous="Une note pour encourager les progrès, calculée sur les activités échues ou déjà réalisées." actions={<BoutonsExport requete={requete} />}>Classement des directions</Titre>
    <BarreFiltres />
    <Attente r={r}>{(d) => (
      <div className="carte overflow-x-auto">
        <table className="table">
          <thead><tr><th className="num">Rang</th><th>Direction</th><th className="num">Note</th><th className="num">Réalisation</th><th className="num">Délais</th><th className="num">Qualité</th><th className="num">Impact</th><th className="num">Bonus / malus</th><th className="num">En retard</th></tr></thead>
          <tbody>{d.classement.map((l) => {
            const aj = l.note.ajustements.reduce((t, a) => t + a.points, 0)
            return (
              <tr key={l.direction_id}>
                <td className="num font-semibold">{l.rang ?? '—'}</td>
                <td className="min-w-56"><Link className="lien" to={`/directions/${l.direction_id}${requete}`}>{l.sigle}</Link><span className="block text-xs text-gris">{l.direction}<br />{l.ministere}</span></td>
                <td className="num"><strong className="text-base">{f.note(l.note.note)}</strong>{l.note.note !== null && l.note.provisoire && <span className="block text-xs text-gris">provisoire</span>}</td>
                <td className="num">{f.pct(l.stats.taux_realisation)}</td><td className="num">{f.pct(l.stats.taux_delais)}</td>
                <td className="num">{f.note(l.stats.qualite)}</td><td className="num">{f.note(l.stats.impact)}</td>
                <td className="num" title={l.note.ajustements.map((a) => `${a.libelle} : ${signe(a.points)}`).join('\n')}>{aj ? signe(aj) : l.note.ajustements.length ? '0' : '—'}</td>
                <td className="num">{l.stats.en_retard}</td>
              </tr>
            )
          })}</tbody>
        </table>
      </div>
    )}</Attente>
    {b.donnees && (
      <section className="mt-6 max-w-3xl">
        <h2 className="mb-2">Comment la note est calculée</h2>
        <ul className="text-sm space-y-1.5">
          {b.donnees.criteres.map((c) => <li key={c.code}><strong className="tabular-nums inline-block w-12">{c.poids} %</strong><strong>{c.libelle}</strong> <span className="text-gris">: {c.description.toLowerCase()}.</span></li>)}
        </ul>
        <p className="text-sm text-gris mt-3">Des bonus et malus s'ajoutent à ce total, dans la limite de 0 à 100. Tant que la qualité et l'impact ne sont pas évalués, leur poids est réparti sur les autres critères et la note est provisoire. Le rang se rapporte toujours à l'ensemble des directions, même lorsque la liste est filtrée ; il n'est pas affiché pour un service isolé.</p>
      </section>
    )}
  </>
}
