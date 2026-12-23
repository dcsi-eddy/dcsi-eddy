import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { ROLES, type Role, type Utilisateur } from '../../shared/types.ts'
import { api, useApi } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { Attente, Champ, Formulaire, Modale, Options, Titre } from '../ui.tsx'

const DROITS: Record<Role, string> = {
  ADMIN: 'Tous les droits, dont organisation, notation, comptes et journal',
  VALIDATEUR: 'Valide, rejette, évalue et clôture les activités de toutes les directions',
  GESTIONNAIRE: 'Crée et suit les activités de sa direction',
  LECTEUR: 'Consultation et exports uniquement',
}

export function Utilisateurs() {
  const r = useApi<(Utilisateur & { direction_nom: string | null })[]>('/utilisateurs')
  const [edition, setEdition] = useState<Partial<Utilisateur> | null>(null)
  return <>
    <Titre actions={<button className="btn btn-primaire" onClick={() => setEdition({})}><Plus className="size-4" />Nouvel utilisateur</button>}>Utilisateurs</Titre>
    <Attente r={r}>{(l) => <div className="carte overflow-x-auto"><table className="table"><thead><tr><th>Nom</th><th>Adresse électronique</th><th>Rôle</th><th>Direction</th><th>Compte</th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{l.map((u) => <tr key={u.id} className={u.actif ? '' : 'text-gris'}><td className="font-medium">{u.nom}</td><td>{u.email}</td><td>{ROLES[u.role]}</td><td>{u.direction_nom ?? '—'}</td><td>{u.actif ? 'Actif' : 'Désactivé'}</td>
        <td className="num py-0.5!"><button className="btn-icone" aria-label={`Modifier ${u.nom}`} onClick={() => setEdition(u)}><Pencil className="size-4" /></button></td></tr>)}</tbody></table></div>}</Attente>
    {edition && <Edition u={edition} onFermer={() => setEdition(null)} onFait={() => { setEdition(null); r.recharger() }} />}
  </>
}

function Edition({ u, onFermer, onFait }: { u: Partial<Utilisateur>; onFermer: () => void; onFait: () => void }) {
  const { referentiel, notifier } = useSession()
  const [role, setRole] = useState<Role>(u.role ?? 'GESTIONNAIRE')
  return <Modale titre={u.id ? "Modifier l'utilisateur" : 'Nouvel utilisateur'} onFermer={onFermer}>
    <Formulaire libelle="Enregistrer" onAnnuler={onFermer} onEnvoi={async (d) => {
      const c: any = Object.fromEntries(d)
      await api(`/utilisateurs${u.id ? `/${u.id}` : ''}`, u.id ? 'PUT' : 'POST', { ...c, direction_id: c.direction_id ? Number(c.direction_id) : null, actif: c.actif ? 1 : 0 })
      notifier('Utilisateur enregistré.'); onFait()
    }}>{(e) => <div className="space-y-4">
      <Champ libelle="Nom" erreur={e.nom}><input name="nom" required maxLength={120} defaultValue={u.nom} autoComplete="off" /></Champ>
      <Champ libelle="Adresse électronique" erreur={e.email}><input type="email" name="email" required defaultValue={u.email} autoComplete="off" /></Champ>
      <Champ libelle="Rôle" aide={DROITS[role]}><select name="role" value={role} onChange={(x) => setRole(x.target.value as Role)}><Options de={ROLES} /></select></Champ>
      {role === 'GESTIONNAIRE' && <Champ libelle="Direction" erreur={e.direction_id}><select name="direction_id" required defaultValue={u.direction_id ?? ''}><option value="">Choisir…</option>{referentiel.directions.map((d) => <option key={d.id} value={d.id}>{d.sigle} – {d.nom}</option>)}</select></Champ>}
      <Champ libelle={u.id ? 'Nouveau mot de passe (facultatif)' : 'Mot de passe provisoire'} erreur={e.mot_de_passe} aide="12 caractères au moins"><input type="password" name="mot_de_passe" minLength={12} required={!u.id} autoComplete="new-password" /></Champ>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="actif" defaultChecked={u.actif !== 0} className="size-4" />Compte actif</label>
    </div>}</Formulaire></Modale>
}
