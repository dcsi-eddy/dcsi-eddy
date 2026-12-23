import { useEffect, useState } from 'react'
import type { EntreeJournal } from '../../shared/types.ts'
import { useApi } from '../api.ts'
import { dateHeure } from '../format.ts'
import { Attente, Champ, Pagination, Titre, Vide } from '../ui.tsx'

const ACTIONS: Record<string, string> = {
  CONNEXION: 'Connexion', ECHEC_CONNEXION: 'Échec de connexion', DECONNEXION: 'Déconnexion', CREATION: 'Création', MODIFICATION: 'Modification',
  SUPPRESSION: 'Suppression', EXPORT: 'Export', SOUMETTRE: 'Soumission', VALIDER: 'Validation', REJETER: 'Rejet', DEMARRER: 'Démarrage',
  TERMINER: 'Réalisation', CLOTURER: 'Clôture', RENVOYER: 'Renvoi en cours',
}

export function Journal() {
  const [saisie, setSaisie] = useState('')
  const [etat, setEtat] = useState({ q: '', page: 1 })
  useEffect(() => { const t = setTimeout(() => setEtat((e) => (e.q === saisie ? e : { q: saisie, page: 1 })), 300); return () => clearTimeout(t) }, [saisie])
  const r = useApi<{ total: number; page: number; taille: number; entrees: EntreeJournal[] }>(`/journal?${new URLSearchParams({ q: etat.q, page: String(etat.page) })}`)
  return <>
    <Titre sous="Chaque connexion, export et modification est enregistré. Les entrées ne peuvent être ni modifiées ni supprimées.">Journal d'audit</Titre>
    <Champ className="max-w-md mb-4" libelle="Rechercher"><input type="search" placeholder="Utilisateur, référence, élément" value={saisie} onChange={(e) => setSaisie(e.target.value)} /></Champ>
    <Attente r={r}>{(d) => <div className="carte overflow-hidden">{d.entrees.length ? <div className="overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Élément</th></tr></thead>
      <tbody>{d.entrees.map((e) => <tr key={e.id}><td className="whitespace-nowrap tabular-nums">{dateHeure(e.horodatage)}</td><td>{e.utilisateur}{e.ip && <span className="block text-xs text-gris">{e.ip}</span>}</td>
        <td className="whitespace-nowrap">{ACTIONS[e.action] ?? e.action}</td><td className="min-w-64"><span className="text-gris">{e.entite} ·</span> {e.libelle}
          {e.details && e.details !== '{}' && <details className="mt-1 text-xs"><summary className="text-foret-700">Détails</summary><pre className="whitespace-pre-wrap break-words bg-plan rounded p-2 mt-1">{JSON.stringify(JSON.parse(e.details), null, 1)}</pre></details>}</td></tr>)}</tbody></table></div> : <Vide>Aucune entrée.</Vide>}
      <Pagination page={d.page} total={d.total} taille={d.taille} onPage={(page) => setEtat({ ...etat, page })} /></div>}</Attente>
  </>
}
