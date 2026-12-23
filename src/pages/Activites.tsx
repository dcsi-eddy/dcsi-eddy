import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react'
import { PRIORITES, STATUTS, STATUTS_PUBLIES, TRANSITIONS, TYPES, type Action, type Activite, type PieceJointe } from '../../shared/types.ts'
import { api, telecharger, useApi } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { useFiltres } from '../filtres.tsx'
import * as f from '../format.ts'
import { Attente, BadgeStatut, Champ, Confirmation, couleurPriorite, Formulaire, Modale, Options, Pagination, PanneauFiltres, Titre, Vide } from '../ui.tsx'

interface Page { total: number; page: number; taille: number; activites: Activite[] }

export function ListeActivites({ gestion = false }: { gestion?: boolean }) {
  const { utilisateur: u, referentiel: ref } = useSession()
  const { params, changer } = useFiltres()
  const v = (k: string) => params.get(k) ?? ''
  const [q, setQ] = useState(v('q'))
  useEffect(() => {
    if (q === v('q')) return
    const t = setTimeout(() => changer({ q }), 300)
    return () => clearTimeout(t)
  }, [q])
  const p = new URLSearchParams(params)
  if (gestion) p.set('gestion', '1')
  const r = useApi<Page>(`/activites?${p}`)
  const redacteur = u!.role === 'ADMIN' || u!.role === 'GESTIONNAIRE'
  const limitee = gestion && u!.role === 'GESTIONNAIRE'
  const base = gestion ? '/admin/activites' : '/activites'
  const directions = ref.directions.filter((d) => !v('ministere') || d.ministere_id === Number(v('ministere')))
  const services = ref.services.filter((s) => s.direction_id === (limitee ? u!.direction_id : Number(v('direction'))))
  const statuts = Object.fromEntries(Object.entries(STATUTS).filter(([k]) => gestion || STATUTS_PUBLIES.includes(k as any)))
  return <>
    <Titre sous={limitee ? `Direction : ${ref.directions.find((d) => d.id === u!.direction_id)?.nom ?? ''}` : undefined}
      actions={gestion && redacteur && <Link to="/admin/activites/nouvelle" className="btn btn-primaire"><Plus className="size-4" />Nouvelle activité</Link>}>{gestion ? 'Gestion des activités' : 'Activités'}</Titre>
    <PanneauFiltres grille="sm:grid sm:grid-cols-2 lg:grid-cols-4">
      <Champ libelle="Rechercher"><input type="search" placeholder="Titre, référence, responsable" value={q} onChange={(e) => setQ(e.target.value)} /></Champ>
      <Champ libelle="Statut"><select value={v('retard') ? 'RETARD' : v('statut')} onChange={(e) => changer(e.target.value === 'RETARD' ? { statut: '', retard: '1' } : { statut: e.target.value, retard: '' })}>
        <option value="">Tous</option><Options de={statuts} /><option value="RETARD">En retard</option></select></Champ>
      <Champ libelle="Type"><select value={v('type')} onChange={(e) => changer({ type: e.target.value })}><option value="">Tous</option><Options de={TYPES} /></select></Champ>
      {!limitee && <>
        <Champ libelle="Ministère"><select value={v('ministere')} onChange={(e) => changer({ ministere: e.target.value, direction: '', service: '' })}><option value="">Tous</option>{ref.ministeres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}</select></Champ>
        <Champ libelle="Direction"><select value={v('direction')} onChange={(e) => changer({ direction: e.target.value, service: '' })}><option value="">Toutes</option>{directions.map((d) => <option key={d.id} value={d.id}>{d.sigle} – {d.nom}</option>)}</select></Champ>
      </>}
      <Champ libelle="Service"><select value={v('service')} disabled={!limitee && !v('direction')} className="disabled:bg-plan" onChange={(e) => changer({ service: e.target.value })}><option value="">Tous</option>{services.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select></Champ>
      <Champ libelle="Échéance du"><input type="date" value={v('du')} max={v('au') || undefined} onChange={(e) => changer({ du: e.target.value })} /></Champ>
      <Champ libelle="Échéance au"><input type="date" value={v('au')} min={v('du') || undefined} onChange={(e) => changer({ au: e.target.value })} /></Champ>
    </PanneauFiltres>
    <Attente r={r}>{(d) => (
      <div className="carte overflow-hidden">
        {d.activites.length ? <div className="overflow-x-auto"><table className="table">
          <thead><tr><th>Activité</th><th>Type</th><th>Direction</th><th>Responsable</th><th>Priorité</th><th>Échéance</th><th>Statut</th></tr></thead>
          <tbody>{d.activites.map((a) => <tr key={a.id}>
            <td className="min-w-60"><Link className="lien" to={`${base}/${a.id}`}>{a.titre}</Link><span className="block text-xs text-gris">{a.reference}{a.service_nom && ` · ${a.service_nom}`}</span></td>
            <td className="whitespace-nowrap">{TYPES[a.type]}</td><td className="whitespace-nowrap" title={`${a.direction_nom}, ${a.ministere_nom}`}>{a.direction_sigle}</td>
            <td className="whitespace-nowrap">{a.responsable}</td><td className={couleurPriorite[a.priorite]}>{PRIORITES[a.priorite]}</td>
            <td className="tabular-nums">{f.date(a.date_fin)}</td><td><BadgeStatut a={a} /></td></tr>)}</tbody>
        </table></div> : <Vide>Aucune activité ne correspond à ces critères.</Vide>}
        <Pagination {...d} onPage={(n) => changer({ page: String(n) })} />
      </div>
    )}</Attente>
  </>
}

const Info = ({ nom, children }: { nom: string; children: ReactNode }) => <div><dt className="text-xs text-gris">{nom}</dt><dd className="mt-0.5">{children || '—'}</dd></div>

export function FicheActivite({ gestion = false }: { gestion?: boolean }) {
  const { id } = useParams()
  const { utilisateur: u, notifier } = useSession()
  const naviguer = useNavigate()
  const r = useApi<Activite & { pieces: PieceJointe[] }>(`/activites/${id}`)
  const [action, setAction] = useState<Action | 'supprimer' | null>(null)
  const [piece, setPiece] = useState<PieceJointe | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const executer = async (a: Action, corps: object = {}) => {
    await api(`/activites/${id}/transition`, 'POST', { action: a, ...corps })
    setAction(null)
    notifier('Activité mise à jour.')
    r.recharger()
  }
  const joindre = async (e: ChangeEvent<HTMLInputElement>) => {
    const champ = e.target
    const fichier = champ.files?.[0]
    if (!fichier) return
    const d = new FormData()
    d.append('fichier', fichier)
    setEnvoi(true)
    try { await api(`/activites/${id}/pieces`, 'POST', d); notifier('Fichier ajouté.'); r.recharger() } catch (x) { notifier((x as Error).message, true) } finally { setEnvoi(false); champ.value = '' }
  }

  return <Attente r={r}>{(a) => {
    const role = u!.role
    const mienne = role === 'ADMIN' || role === 'VALIDATEUR' || (role === 'GESTIONNAIRE' && u!.direction_id === a.direction_id)
    const redacteur = gestion && mienne && role !== 'VALIDATEUR'
    const brouillon = a.statut === 'BROUILLON' || a.statut === 'REJETEE'
    const modifiable = redacteur && a.statut !== 'CLOTUREE' && (role === 'ADMIN' || brouillon)
    const actions = gestion && mienne ? (Object.keys(TRANSITIONS) as Action[]).filter((k) => TRANSITIONS[k].de.includes(a.statut) && TRANSITIONS[k].roles.includes(role)) : []
    const simple = (k: Action) => ['soumettre', 'valider', 'demarrer'].includes(k)
    return <>
      <button className="lien text-sm inline-flex items-center gap-1 mb-3 min-h-8" onClick={() => (window.history.state?.idx > 0 ? naviguer(-1) : naviguer(gestion ? '/admin/activites' : '/activites'))}><ArrowLeft className="size-4" />Retour</button>
      <Titre sous={<span className="inline-flex flex-wrap items-center gap-2">{a.reference} · {TYPES[a.type]} <BadgeStatut a={a} /></span>} actions={<>
        {modifiable && <Link className="btn" to="modifier" relative="path"><Pencil className="size-4" />Modifier</Link>}
        {redacteur && brouillon && <button className="btn btn-danger" onClick={() => setAction('supprimer')}><Trash2 className="size-4" />Supprimer</button>}
        {actions.map((k, i) => <button key={k} className={`btn ${k === 'rejeter' ? 'btn-danger' : i === 0 ? 'btn-primaire' : ''}`}
          onClick={() => (simple(k) ? executer(k).catch((e) => notifier(e.message, true)) : setAction(k))}>{TRANSITIONS[k].libelle}</button>)}
      </>}>{a.titre}</Titre>
      {a.motif && <div className="rounded-md bg-amber-50 text-amber-950 border border-amber-200 px-4 py-3 mb-4 text-sm"><strong>{a.statut === 'REJETEE' ? 'Motif du rejet' : 'Motif du renvoi'} :</strong> {a.motif}</div>}
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <section className="carte p-5 lg:col-span-2">
          <h2 className="mb-2">Description</h2>
          <p className="whitespace-pre-wrap max-w-prose mb-5">{a.description || 'Aucune description.'}</p>
          <dl className="grid sm:grid-cols-2 gap-4 text-sm border-t border-trait pt-4">
            <Info nom="Ministère">{a.ministere_nom}</Info>
            <Info nom="Direction"><Link className="lien" to={`/directions/${a.direction_id}`}>{a.direction_nom}</Link></Info>
            <Info nom="Service">{a.service_nom}</Info><Info nom="Responsable">{a.responsable}</Info>
            <Info nom="Lieu">{a.lieu}</Info><Info nom="Priorité"><span className={couleurPriorite[a.priorite]}>{PRIORITES[a.priorite]}</span></Info>
            <Info nom="Début">{f.date(a.date_debut)}</Info><Info nom="Échéance">{f.date(a.date_fin)}</Info>
            {a.date_realisation && <Info nom="Réalisation">{f.date(a.date_realisation)}{a.date_realisation > a.date_fin ? ' (hors délai)' : ' (dans les délais)'}</Info>}
          </dl>
        </section>
        <div className="space-y-4">
          {a.statut === 'CLOTUREE' && <section className="carte p-5"><h2 className="mb-3">Évaluation</h2>
            <dl className="grid grid-cols-2 gap-4"><Info nom="Qualité des livrables"><strong className="text-xl">{a.note_qualite}</strong>/100</Info><Info nom="Impact"><strong className="text-xl">{a.note_impact}</strong>/100</Info></dl>
            {a.commentaire && <p className="text-sm mt-3 whitespace-pre-wrap">{a.commentaire}</p>}</section>}
          <section className="carte p-5">
            <h2 className="mb-2">Pièces jointes</h2>
            {a.pieces.length ? <ul className="divide-y divide-trait">{a.pieces.map((x) => <li key={x.id} className="flex items-center gap-1 py-1 text-sm">
              <span className="flex-1 min-w-0"><span className="block truncate" title={x.nom}>{x.nom}</span><span className="text-xs text-gris">{f.taille(x.taille)} · {f.date(x.cree_le)}</span></span>
              <button className="btn-icone" aria-label={`Télécharger ${x.nom}`} onClick={() => telecharger(`/pieces/${x.id}`, x.nom).catch((e) => notifier(e.message, true))}><Download className="size-4" /></button>
              {redacteur && a.statut !== 'CLOTUREE' && <button className="btn-icone" aria-label={`Supprimer ${x.nom}`} onClick={() => setPiece(x)}><Trash2 className="size-4" /></button>}
            </li>)}</ul> : <p className="text-sm text-gris">Aucun fichier.</p>}
            {redacteur && a.statut !== 'CLOTUREE' && <label className="btn mt-3 cursor-pointer focus-within:outline-2 focus-within:outline-serie-1"><Paperclip className="size-4" />{envoi ? 'Envoi…' : 'Joindre un fichier'}<input type="file" className="sr-only" disabled={envoi} onChange={joindre} /></label>}
          </section>
        </div>
      </div>
      {piece && <Confirmation titre="Supprimer le fichier" libelle="Supprimer" onFermer={() => setPiece(null)} onConfirmer={async () => { await api(`/pieces/${piece.id}`, 'DELETE'); setPiece(null); r.recharger() }}>« {piece.nom} » sera définitivement supprimé.</Confirmation>}
      {action === 'supprimer' && <Confirmation titre="Supprimer l'activité" libelle="Supprimer" onFermer={() => setAction(null)} onConfirmer={async () => { await api(`/activites/${id}`, 'DELETE'); notifier('Activité supprimée.'); naviguer('/admin/activites') }}>« {a.titre} » et ses pièces jointes seront définitivement supprimées.</Confirmation>}
      {(action === 'rejeter' || action === 'renvoyer') && <Modale titre={TRANSITIONS[action].libelle} onFermer={() => setAction(null)}>
        <Formulaire libelle={TRANSITIONS[action].libelle} danger={action === 'rejeter'} onAnnuler={() => setAction(null)} onEnvoi={(d) => executer(action, { motif: d.get('motif') })}>
          {(e) => <Champ libelle="Motif" erreur={e.motif} aide="Visible par la direction concernée"><textarea name="motif" rows={4} required maxLength={1000} /></Champ>}</Formulaire></Modale>}
      {action === 'terminer' && <Modale titre="Déclarer l'activité réalisée" onFermer={() => setAction(null)}>
        <Formulaire libelle="Enregistrer" onAnnuler={() => setAction(null)} onEnvoi={(d) => executer('terminer', { date_realisation: d.get('date_realisation') })}>
          {(e) => <Champ libelle="Date de réalisation" erreur={e.date_realisation} aide={`Échéance : ${f.date(a.date_fin)}`}><input type="date" name="date_realisation" required defaultValue={f.aujourdhui()} max={f.aujourdhui()} min={a.date_debut} /></Champ>}</Formulaire></Modale>}
      {action === 'cloturer' && <Modale titre="Évaluer et clôturer" onFermer={() => setAction(null)}>
        <Formulaire libelle="Clôturer" onAnnuler={() => setAction(null)} onEnvoi={(d) => executer('cloturer', { note_qualite: Number(d.get('note_qualite')), note_impact: Number(d.get('note_impact')), commentaire: d.get('commentaire') })}>
          {(e) => <div className="space-y-4"><p className="text-sm text-gris">La clôture est définitive : la fiche ne sera plus modifiable.</p>
            <div className="grid grid-cols-2 gap-4">
              <Champ libelle="Qualité (/100)" erreur={e.note_qualite}><input type="number" name="note_qualite" min={0} max={100} step={1} required /></Champ>
              <Champ libelle="Impact (/100)" erreur={e.note_impact}><input type="number" name="note_impact" min={0} max={100} step={1} required /></Champ></div>
            <Champ libelle="Commentaire" erreur={e.commentaire}><textarea name="commentaire" rows={3} maxLength={2000} /></Champ></div>}</Formulaire></Modale>}
    </>
  }}</Attente>
}
