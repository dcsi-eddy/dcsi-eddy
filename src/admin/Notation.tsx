import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { INDICATEURS, type CodeCritere, type Critere, type Regle } from '../../shared/types.ts'
import { api, useApi } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { Attente, Champ, Confirmation, Formulaire, Modale, Options, Titre, Vide } from '../ui.tsx'

const n = (x: number) => x.toLocaleString('fr-FR')
const decrire = (r: Regle) => r.mode === 'FORFAIT'
  ? `${n(r.points)} pt si ${INDICATEURS[r.indicateur]} ${r.operateur === '>=' ? '≥' : '≤'} ${n(r.seuil)}`
  : `${n(r.points)} pt par unité ${r.operateur === '>=' ? 'au-dessus' : 'en dessous'} de ${n(r.seuil)} (${INDICATEURS[r.indicateur]}), ${n(r.plafond)} pt au plus`

export function Notation() {
  const r = useApi<{ criteres: Critere[]; regles: Regle[] }>('/notation')
  const { notifier } = useSession()
  const [edition, setEdition] = useState<Partial<Regle> | null>(null)
  const [suppression, setSuppression] = useState<Regle | null>(null)
  return <>
    <Titre sous="Toute modification recalcule immédiatement les notes, y compris celles des périodes passées.">Critères de notation</Titre>
    <Attente r={r}>{(d) => <div className="space-y-6 max-w-4xl">
      <Ponderation criteres={d.criteres} surEnregistrement={r.recharger} />
      <section className="carte">
        <div className="flex items-center justify-between p-4 border-b border-trait"><h2>Bonus et malus</h2><button className="btn" onClick={() => setEdition({})}><Plus className="size-4" />Ajouter une règle</button></div>
        {d.regles.length ? <ul className="divide-y divide-trait">{d.regles.map((x) => <li key={x.id} className="flex items-center gap-3 pl-4 pr-2 py-2.5">
          <span className={`text-xs font-medium rounded px-1.5 py-0.5 ${x.sens === 'BONUS' ? 'bg-foret-50 text-foret-800' : 'bg-red-50 text-red-800'}`}>{x.sens === 'BONUS' ? 'Bonus' : 'Malus'}</span>
          <span className={`flex-1 min-w-0 ${x.actif ? '' : 'text-gris'}`}>{x.libelle}{!x.actif && ' (désactivée)'}<span className="block text-sm text-gris">{decrire(x)}</span></span>
          <button className="btn-icone" aria-label={`Modifier ${x.libelle}`} onClick={() => setEdition(x)}><Pencil className="size-4" /></button>
          <button className="btn-icone" aria-label={`Supprimer ${x.libelle}`} onClick={() => setSuppression(x)}><Trash2 className="size-4" /></button></li>)}</ul> : <Vide>Aucune règle : la note repose uniquement sur les critères.</Vide>}
      </section>
    </div>}</Attente>
    {edition && <Regles regle={edition} onFermer={() => setEdition(null)} onFait={() => { setEdition(null); r.recharger(); notifier('Règle enregistrée.') }} />}
    {suppression && <Confirmation titre="Supprimer la règle" libelle="Supprimer" onFermer={() => setSuppression(null)} onConfirmer={async () => { await api(`/regles/${suppression.id}`, 'DELETE'); setSuppression(null); r.recharger() }}>« {suppression.libelle} » ne sera plus appliquée. Pour la suspendre seulement, désactivez-la.</Confirmation>}
  </>
}

function Ponderation({ criteres, surEnregistrement }: { criteres: Critere[]; surEnregistrement: () => void }) {
  const { notifier } = useSession()
  const [poids, setPoids] = useState(Object.fromEntries(criteres.map((c) => [c.code, String(c.poids)])) as Record<CodeCritere, string>)
  const total = Object.values(poids).reduce((t, p) => t + Number(p), 0)
  return (
    <section className="carte p-4">
      <h2 className="mb-3">Pondération</h2>
      <Formulaire libelle="Enregistrer la pondération" onEnvoi={async () => {
        await api('/notation/criteres', 'PUT', criteres.map((c) => ({ code: c.code, poids: Number(poids[c.code]) })))
        notifier('Pondération enregistrée.'); surEnregistrement()
      }}>{() => <>
        <div className="grid sm:grid-cols-2 gap-4">{criteres.map((c) => <Champ key={c.code} libelle={`${c.libelle} (%)`} aide={c.description}>
          <input type="number" min={0} max={100} step={1} required value={poids[c.code]} onChange={(e) => setPoids({ ...poids, [c.code]: e.target.value })} /></Champ>)}</div>
        <p className={`mt-4 text-sm font-medium ${total === 100 ? '' : 'text-red-800'}`} role="status">Total : {total} %{total !== 100 && ' (doit être égal à 100 %)'}</p>
      </>}</Formulaire>
    </section>
  )
}

function Regles({ regle: r, onFermer, onFait }: { regle: Partial<Regle>; onFermer: () => void; onFait: () => void }) {
  const [mode, setMode] = useState(r.mode ?? 'FORFAIT')
  return <Modale titre={r.id ? 'Modifier la règle' : 'Ajouter une règle'} onFermer={onFermer}>
    <Formulaire libelle="Enregistrer" onAnnuler={onFermer} onEnvoi={async (d) => {
      const c: any = Object.fromEntries(d)
      const points = Number(c.points)
      await api(`/regles${r.id ? `/${r.id}` : ''}`, r.id ? 'PUT' : 'POST', { ...c, seuil: Number(c.seuil), points, plafond: mode === 'FORFAIT' ? points : Number(c.plafond), actif: c.actif ? 1 : 0 })
      onFait()
    }}>{(e) => <div className="grid grid-cols-2 gap-4">
      <Champ className="col-span-2" libelle="Libellé" erreur={e.libelle}><input name="libelle" required maxLength={120} defaultValue={r.libelle} /></Champ>
      <Champ libelle="Sens"><select name="sens" defaultValue={r.sens}><option value="BONUS">Bonus</option><option value="MALUS">Malus</option></select></Champ>
      <Champ libelle="Calcul"><select name="mode" value={mode} onChange={(x) => setMode(x.target.value as any)}><option value="FORFAIT">Points fixes</option><option value="PAR_UNITE">Points par unité</option></select></Champ>
      <Champ className="col-span-2" libelle="Indicateur"><select name="indicateur" defaultValue={r.indicateur}><Options de={INDICATEURS} /></select></Champ>
      <Champ libelle="Condition"><select name="operateur" defaultValue={r.operateur}><option value=">=">{mode === 'FORFAIT' ? 'Au moins' : 'Au-dessus de'}</option><option value="<=">{mode === 'FORFAIT' ? 'Au plus' : 'En dessous de'}</option></select></Champ>
      <Champ libelle="Seuil" erreur={e.seuil}><input type="number" name="seuil" min={0} step="any" required defaultValue={r.seuil} /></Champ>
      <Champ libelle={mode === 'FORFAIT' ? 'Points' : 'Points par unité'} erreur={e.points}><input type="number" name="points" min={0.1} max={100} step="0.1" required defaultValue={r.points} /></Champ>
      {mode === 'PAR_UNITE' && <Champ libelle="Plafond (points)" erreur={e.plafond}><input type="number" name="plafond" min={0.1} max={100} step="0.1" required defaultValue={r.plafond} /></Champ>}
      <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="actif" defaultChecked={r.actif !== 0} className="size-4" />Règle active</label>
    </div>}</Formulaire></Modale>
}
