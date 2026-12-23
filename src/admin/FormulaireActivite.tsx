import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PRIORITES, TYPES, type Activite } from '../../shared/types.ts'
import { api, useApi } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { Attente, Champ, Formulaire, Options, Titre } from '../ui.tsx'

export function FormulaireActivite() {
  const { id } = useParams()
  const r = useApi<Activite>(id ? `/activites/${id}` : null)
  return <>
    <Titre sous={id ? undefined : "L'activité est enregistrée en brouillon ; vous pourrez joindre des fichiers puis la soumettre."}>{id ? "Modifier l'activité" : 'Nouvelle activité'}</Titre>
    {id ? <Attente r={r}>{(a) => <Corps a={a} />}</Attente> : <Corps />}
  </>
}

function Corps({ a }: { a?: Activite }) {
  const { utilisateur: u, referentiel: ref, notifier } = useSession()
  const naviguer = useNavigate()
  const limite = u!.role === 'GESTIONNAIRE'
  const [direction, setDirection] = useState(String(a?.direction_id ?? u!.direction_id ?? ''))
  const [service, setService] = useState(String(a?.service_id ?? ''))
  const choisie = ref.directions.find((d) => d.id === Number(direction))
  const [ministereChoisi, setMinistere] = useState('')
  const ministere = choisie ? String(choisie.ministere_id) : ministereChoisi
  const [debut, setDebut] = useState(a?.date_debut ?? '')
  return (
    <div className="carte p-5 max-w-3xl">
      <Formulaire libelle={a ? 'Enregistrer' : 'Créer le brouillon'} onAnnuler={() => naviguer(-1)} onEnvoi={async (d) => {
        const corps = { ...Object.fromEntries(d), direction_id: Number(direction), service_id: service ? Number(service) : null }
        const { id } = a ? (await api(`/activites/${a.id}`, 'PUT', corps), a) : await api<{ id: number }>('/activites', 'POST', corps)
        notifier(a ? 'Modifications enregistrées.' : 'Brouillon créé.')
        naviguer(`/admin/activites/${id}`, { replace: true })
      }}>{(e) => (
        <div className="grid sm:grid-cols-2 gap-4">
          <Champ className="sm:col-span-2" libelle="Titre" erreur={e.titre}><input name="titre" required maxLength={200} defaultValue={a?.titre} /></Champ>
          <Champ libelle="Type" erreur={e.type}><select name="type" defaultValue={a?.type ?? 'ACTIVITE'}><Options de={TYPES} /></select></Champ>
          <Champ libelle="Priorité" erreur={e.priorite}><select name="priorite" defaultValue={a?.priorite ?? 'NORMALE'}><Options de={PRIORITES} /></select></Champ>
          <Champ className="sm:col-span-2" libelle="Description" erreur={e.description} aide="Objectifs et livrables attendus"><textarea name="description" rows={5} maxLength={5000} defaultValue={a?.description} /></Champ>
          <Champ libelle="Date de début" erreur={e.date_debut}><input type="date" name="date_debut" required value={debut} onChange={(x) => setDebut(x.target.value)} /></Champ>
          <Champ libelle="Échéance" erreur={e.date_fin}><input type="date" name="date_fin" required min={debut} defaultValue={a?.date_fin} /></Champ>
          <Champ libelle="Ministère"><select required disabled={limite} value={ministere} onChange={(x) => { setMinistere(x.target.value); setDirection(''); setService('') }}>
            <option value="">Choisir…</option>{ref.ministeres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}</select></Champ>
          <Champ libelle="Direction" erreur={e.direction_id}><select required disabled={limite || !ministere} value={direction} onChange={(x) => { setMinistere(ministere); setDirection(x.target.value); setService('') }}>
            <option value="">Choisir…</option>{ref.directions.filter((d) => String(d.ministere_id) === ministere).map((d) => <option key={d.id} value={d.id}>{d.nom}</option>)}</select></Champ>
          <Champ libelle="Service (facultatif)" erreur={e.service_id}><select disabled={!direction} value={service} onChange={(x) => setService(x.target.value)}>
            <option value="">Toute la direction</option>{ref.services.filter((s) => String(s.direction_id) === direction).map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select></Champ>
          <Champ libelle="Responsable" erreur={e.responsable}><input name="responsable" required maxLength={120} defaultValue={a?.responsable} /></Champ>
          <Champ className="sm:col-span-2" libelle="Lieu" erreur={e.lieu}><input name="lieu" maxLength={200} defaultValue={a?.lieu} /></Champ>
        </div>
      )}</Formulaire>
    </div>
  )
}
