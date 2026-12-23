import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { TYPES, type LigneClassement, type TableauDeBord } from '../shared/types.ts'
import * as f from './format.ts'

const SERIES = [
  { cle: 'prevues', nom: 'Prévues', couleur: 'var(--color-serie-1)' },
  { cle: 'realisees', nom: 'Réalisées', couleur: 'var(--color-serie-2)' },
] as const

const Legende = () => (
  <ul className="flex gap-4 text-xs text-gris">
    {SERIES.map((s) => <li key={s.cle} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.couleur }} />{s.nom}</li>)}
  </ul>
)

/** Carte de graphique avec bascule vers les mêmes données en tableau. */
export function CarteGraphique({ titre, sous, legende, outils, tableau, children, className = '' }: {
  titre: string; sous?: string; legende?: boolean; outils?: ReactNode; tableau: ReactNode; children: ReactNode; className?: string
}) {
  const [vue, setVue] = useState(false)
  return (
    <section className={`carte p-4 flex flex-col ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-3">
        <div><h2>{titre}</h2>{sous && <p className="text-xs text-gris mt-0.5">{sous}</p>}</div>
        <div className="flex items-center gap-3">
          {outils}
          <button className="text-xs lien min-h-8" aria-pressed={vue} onClick={() => setVue(!vue)}>{vue ? 'Voir le graphique' : 'Voir le tableau'}</button>
        </div>
      </div>
      {legende && !vue && <div className="mb-2"><Legende /></div>}
      {vue ? <div className="overflow-auto max-h-96">{tableau}</div> : children}
    </section>
  )
}

function Infobulle({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="carte shadow-md px-3 py-2 text-xs">
      <p className="font-medium mb-1 first-letter:uppercase">{f.mois(label, true)}</p>
      {SERIES.map((s) => (
        <p key={s.cle} className="flex items-center gap-2"><span className="w-3 h-0.5" style={{ background: s.couleur }} /><strong className="tabular-nums">{d[s.cle]}</strong><span className="text-gris">{s.nom}</span></p>
      ))}
    </div>
  )
}

export function EvolutionMensuelle({ mensuel, className }: { mensuel: TableauDeBord['mensuel']; className?: string }) {
  return (
    <CarteGraphique className={className} titre="Évolution mensuelle" sous="Activités par mois d'échéance" legende
      tableau={<table className="table"><thead><tr><th>Mois</th><th className="num">Prévues</th><th className="num">Réalisées</th></tr></thead>
        <tbody>{mensuel.map((m) => <tr key={m.mois}><td>{f.mois(m.mois, true)}</td><td className="num">{m.prevues}</td><td className="num">{m.realisees}</td></tr>)}</tbody></table>}>
      <div className="flex-1 min-h-64 relative" role="img" aria-label="Courbes des activités prévues et réalisées par mois ; valeurs disponibles en vue tableau">
        <div className="absolute inset-0"><ResponsiveContainer width="100%" height="100%">
          <LineChart data={mensuel} margin={{ top: 8, right: 12, bottom: 0, left: -20 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#e4e9e6" />
            <XAxis dataKey="mois" tickFormatter={(m) => f.mois(m)} tick={{ fontSize: 12, fill: '#56625d' }} tickLine={false} axisLine={{ stroke: '#b9c4be' }} minTickGap={6} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#56625d' }} tickLine={false} axisLine={false} />
            <Tooltip content={<Infobulle />} cursor={{ stroke: '#b9c4be' }} isAnimationActive={false} />
            {SERIES.map((s) => <Line key={s.cle} dataKey={s.cle} type="linear" stroke={s.couleur} strokeWidth={2} isAnimationActive={false}
              dot={mensuel.length < 3 ? { r: 4, fill: s.couleur } : false} activeDot={{ r: 5, fill: s.couleur, stroke: '#fff', strokeWidth: 2 }} />)}
          </LineChart>
        </ResponsiveContainer></div>
      </div>
    </CarteGraphique>
  )
}

export function RepartitionTypes({ types, className }: { types: TableauDeBord['par_type']; className?: string }) {
  const max = Math.max(1, ...types.map((t) => t.prevues))
  const total = types.reduce((s, t) => s + t.prevues, 0)
  return (
    <CarteGraphique className={className} titre="Répartition par type" sous="Nombre d'activités sur la période" legende
      tableau={<table className="table"><thead><tr><th>Type</th><th className="num">Prévues</th><th className="num">Part</th><th className="num">Réalisées</th></tr></thead>
        <tbody>{types.map((t) => <tr key={t.type}><td>{TYPES[t.type]}</td><td className="num">{t.prevues}</td><td className="num">{f.pct(total ? 100 * t.prevues / total : null)}</td><td className="num">{t.realisees}</td></tr>)}</tbody></table>}>
      <ul className="flex-1 flex flex-col justify-around gap-4">
        {types.map((t) => (
          <li key={t.type} title={`${TYPES[t.type]} : ${t.prevues} prévues, ${t.realisees} réalisées`}>
            <p className="text-sm mb-1.5">{TYPES[t.type]} <span className="text-gris">· {f.pct(total ? 100 * t.prevues / total : null)}</span></p>
            <div className="space-y-0.5">
              {SERIES.map((s) => (
                <div key={s.cle} className="flex items-center gap-2">
                  <div className="flex-1"><div className="h-2.5 rounded-r-sm" style={{ width: `${100 * t[s.cle] / max}%`, background: s.couleur }} /></div>
                  <span className="text-xs tabular-nums w-8 text-right">{t[s.cle]}</span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </CarteGraphique>
  )
}

const MESURES = {
  note: { nom: "Note d'encouragement", lire: (l: LigneClassement) => l.note.note, fmt: f.note },
  realisation: { nom: 'Taux de réalisation', lire: (l: LigneClassement) => l.stats.taux_realisation, fmt: f.pct },
  delais: { nom: 'Respect des délais', lire: (l: LigneClassement) => l.stats.taux_delais, fmt: f.pct },
  qualite: { nom: 'Qualité', lire: (l: LigneClassement) => l.stats.qualite, fmt: f.note },
  impact: { nom: 'Impact', lire: (l: LigneClassement) => l.stats.impact, fmt: f.note },
}

export function ComparaisonDirections({ classement, recherche, className }: { classement: LigneClassement[]; recherche: string; className?: string }) {
  const [m, setM] = useState<keyof typeof MESURES>('note')
  const mesure = MESURES[m]
  const lignes = [...classement].sort((a, b) => (mesure.lire(b) ?? -1) - (mesure.lire(a) ?? -1))
  return (
    <CarteGraphique className={className} titre="Comparaison entre directions" sous={`${mesure.nom}, sur 100`}
      outils={<select aria-label="Mesure comparée" className="champ w-auto! min-h-8! py-1!" value={m} onChange={(e) => setM(e.target.value as any)}>
        {Object.entries(MESURES).map(([k, v]) => <option key={k} value={k}>{v.nom}</option>)}</select>}
      tableau={<table className="table"><thead><tr><th>Direction</th>{Object.values(MESURES).map((x) => <th key={x.nom} className="num">{x.nom}</th>)}</tr></thead>
        <tbody>{lignes.map((l) => <tr key={l.direction_id}><td>{l.sigle}</td>{Object.values(MESURES).map((x) => <td key={x.nom} className="num">{x.fmt(x.lire(l))}</td>)}</tr>)}</tbody></table>}>
      <ul className="space-y-1">
        {lignes.map((l) => {
          const v = mesure.lire(l)
          return (
            <li key={l.direction_id}>
              <Link to={`/directions/${l.direction_id}${recherche}`} title={`${l.direction} (${l.ministere}) : ${mesure.fmt(v)}`}
                className="grid grid-cols-[6rem_1fr_2.75rem] items-center gap-2 py-1.5 rounded hover:bg-foret-50 text-sm">
                <span className="truncate">{l.sigle}</span>
                <span className="block border-l border-[#b9c4be]"><span className="block h-4 rounded-r" style={{ width: `${v ?? 0}%`, background: 'var(--color-serie-1)' }} /></span>
                <span className="text-right tabular-nums font-medium">{mesure.fmt(v)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </CarteGraphique>
  )
}
