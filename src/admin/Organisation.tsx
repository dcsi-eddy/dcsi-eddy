import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { Champ, Confirmation, Formulaire, Modale, Titre, Vide } from '../ui.tsx'

type Table = 'ministeres' | 'directions' | 'services'
interface Edition { table: Table; ligne?: any; parent?: number }
const NOMS: Record<Table, string> = { ministeres: 'le ministère', directions: 'la direction', services: 'le service' }

export function Organisation() {
  const { referentiel: r, rechargerReferentiel, notifier } = useSession()
  const [edition, setEdition] = useState<Edition | null>(null)
  const [suppression, setSuppression] = useState<Edition | null>(null)
  const boutons = (table: Table, ligne: any) => <span className="flex shrink-0">
    <button className="btn-icone" aria-label={`Modifier ${ligne.nom}`} onClick={() => setEdition({ table, ligne })}><Pencil className="size-4" /></button>
    <button className="btn-icone" aria-label={`Supprimer ${ligne.nom}`} onClick={() => setSuppression({ table, ligne })}><Trash2 className="size-4" /></button></span>
  const ajouter = (table: Table, parent: number, texte: string) => <button className="lien text-sm inline-flex items-center gap-1 min-h-9" onClick={() => setEdition({ table, parent })}><Plus className="size-4" />{texte}</button>
  const { table, ligne, parent } = edition ?? {}
  return <>
    <Titre actions={<button className="btn btn-primaire" onClick={() => setEdition({ table: 'ministeres' })}><Plus className="size-4" />Nouveau ministère</button>}>Organisation</Titre>
    <div className="space-y-4">
      {!r.ministeres.length && <div className="carte"><Vide>Commencez par créer un ministère.</Vide></div>}
      {r.ministeres.map((m) => (
        <section key={m.id} className="carte">
          <div className="flex items-center gap-2 pl-4 pr-2 py-2 border-b border-trait bg-foret-50/60"><h2 className="flex-1">{m.nom} <span className="text-gris font-normal">({m.sigle})</span></h2>{boutons('ministeres', m)}</div>
          <div className="divide-y divide-trait">
            {r.directions.filter((d) => d.ministere_id === m.id).map((d) => (
              <div key={d.id} className="pl-4 pr-2 py-2">
                <div className="flex items-center gap-2"><p className="flex-1"><strong className="font-medium">{d.nom}</strong> <span className="text-gris">({d.sigle})</span>{d.responsable && <span className="text-sm text-gris block">Responsable : {d.responsable}</span>}</p>{boutons('directions', d)}</div>
                <ul className="ml-1 pl-4 border-l border-trait text-sm">
                  {r.services.filter((s) => s.direction_id === d.id).map((s) => <li key={s.id} className="flex items-center"><span className="flex-1">{s.nom}</span>{boutons('services', s)}</li>)}
                  <li>{ajouter('services', d.id, 'Ajouter un service')}</li>
                </ul>
              </div>
            ))}
            <div className="px-4 py-1.5">{ajouter('directions', m.id, 'Ajouter une direction')}</div>
          </div>
        </section>
      ))}
    </div>
    {table && <Modale titre={`${ligne ? 'Modifier' : 'Ajouter'} ${NOMS[table].replace(/^le /, ligne ? 'le ' : 'un ').replace(/^la /, ligne ? 'la ' : 'une ')}`} onFermer={() => setEdition(null)}>
      <Formulaire libelle="Enregistrer" onAnnuler={() => setEdition(null)} onEnvoi={async (d) => {
        const corps: any = Object.fromEntries(d)
        for (const k of ['ministere_id', 'direction_id']) if (corps[k]) corps[k] = Number(corps[k])
        await api(`/${table}${ligne ? `/${ligne.id}` : ''}`, ligne ? 'PUT' : 'POST', corps)
        setEdition(null); rechargerReferentiel(); notifier('Organisation mise à jour.')
      }}>{(e) => <div className="space-y-4">
        <Champ libelle="Nom" erreur={e.nom}><input name="nom" required maxLength={200} defaultValue={ligne?.nom} /></Champ>
        {table !== 'services' && <Champ libelle="Sigle" erreur={e.sigle}><input name="sigle" required maxLength={20} defaultValue={ligne?.sigle} /></Champ>}
        {table === 'directions' && <><Champ libelle="Ministère" erreur={e.ministere_id}><select name="ministere_id" defaultValue={ligne?.ministere_id ?? parent}>{r.ministeres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}</select></Champ>
          <Champ libelle="Responsable (facultatif)" erreur={e.responsable}><input name="responsable" maxLength={120} defaultValue={ligne?.responsable} /></Champ></>}
        {table === 'services' && <Champ libelle="Direction" erreur={e.direction_id}><select name="direction_id" defaultValue={ligne?.direction_id ?? parent}>{r.directions.map((d) => <option key={d.id} value={d.id}>{d.sigle} – {d.nom}</option>)}</select></Champ>}
      </div>}</Formulaire></Modale>}
    {suppression && <Confirmation titre={`Supprimer ${NOMS[suppression.table]}`} libelle="Supprimer" onFermer={() => setSuppression(null)} onConfirmer={async () => {
      await api(`/${suppression.table}/${suppression.ligne.id}`, 'DELETE'); setSuppression(null); rechargerReferentiel(); notifier('Élément supprimé.')
    }}>« {suppression.ligne.nom} » sera supprimé. L'opération est refusée si des éléments y sont rattachés.</Confirmation>}
  </>
}
