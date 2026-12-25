import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import type { Utilisateur } from '../../shared/types.ts'
import { api } from '../../src/api.ts'
import { useSession } from '../../src/contexte.tsx'
import { Bande, Marque } from '../../src/miseenpage.tsx'

const PROFILS = [
  ['admin', 'Administrateur', 'Tous les droits : organisation, notation, comptes et journal'],
  ['validateur', 'Validateur', 'Valide, rejette, évalue et clôture les activités'],
  ['gestionnaire', 'Gestionnaire', 'Crée et suit les activités de sa direction'],
  ['lecteur', 'Lecteur', 'Consulte le tableau de bord, le classement et les fiches'],
]

export function Connexion() {
  const { utilisateur, definir, notifier } = useSession()
  const [attente, setAttente] = useState(false)
  if (utilisateur) return <Navigate to="/" replace />
  const entrer = async (c: string) => {
    setAttente(true)
    try { definir(await api<Utilisateur>('/auth/connexion', 'POST', { email: `${c}@dcsi.example`, mot_de_passe: '-' })) } catch (e) { notifier((e as Error).message, true); setAttente(false) }
  }
  return (
    <div className="min-h-dvh grid content-start sm:content-center justify-items-center sm:p-6">
      <div className="w-full sm:max-w-lg bg-white sm:border border-trait sm:rounded-lg overflow-hidden">
        <div className="bg-foret-800 text-white px-6 py-5"><Marque /></div>
        <Bande />
        <div className="p-6">
          <h1 className="text-xl!">Choisissez un profil</h1>
          <p className="text-sm text-gris mt-1 mb-4">Démonstration : organisations, personnes et chiffres sont fictifs. Vos modifications disparaissent au rechargement de la page.</p>
          <div className="grid gap-2">
            {PROFILS.map(([c, nom, aide]) => (
              <button key={c} disabled={attente} onClick={() => entrer(c)} className="text-left rounded-md border border-trait px-4 py-3 hover:bg-foret-50 disabled:opacity-50">
                <strong className="block font-medium">{nom}</strong><span className="text-sm text-gris">{aide}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
