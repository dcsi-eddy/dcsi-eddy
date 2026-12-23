import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { Utilisateur } from '../../shared/types.ts'
import { api, useApi } from '../api.ts'
import { useSession } from '../contexte.tsx'
import { Bande, Marque } from '../miseenpage.tsx'
import { Champ, Formulaire } from '../ui.tsx'

const DEMO = [['Administrateur', 'admin'], ['Validateur', 'validateur'], ['Gestionnaire', 'gestionnaire'], ['Lecteur', 'lecteur']]

export function Connexion() {
  const { utilisateur, definir } = useSession()
  const lieu = useLocation()
  const config = useApi<{ demo: boolean }>('/config')
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  if (utilisateur) return <Navigate to={lieu.state?.de ?? '/'} replace />
  return (
    <div className="min-h-dvh grid content-start sm:content-center justify-items-center sm:p-6">
      <div className="w-full sm:max-w-md bg-white sm:border border-trait sm:rounded-lg overflow-hidden">
        <div className="bg-foret-800 text-white px-6 py-5"><Marque /></div>
        <Bande />
        <div className="p-6">
          <h1 className="text-xl! mb-4">Connexion</h1>
          <Formulaire libelle="Se connecter" onEnvoi={async () => definir(await api<Utilisateur>('/auth/connexion', 'POST', { email, mot_de_passe: mdp }))}>
            {() => <div className="space-y-4">
              <Champ libelle="Adresse électronique"><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Champ>
              <Champ libelle="Mot de passe"><input type="password" autoComplete="current-password" required value={mdp} onChange={(e) => setMdp(e.target.value)} /></Champ>
            </div>}
          </Formulaire>
          {config.donnees?.demo && (
            <div className="mt-6 pt-5 border-t border-trait">
              <p className="text-sm text-gris mb-3">Démonstration, données fictives. Choisir un profil remplit le formulaire :</p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO.map(([nom, c]) => <button key={c} className="btn" onClick={() => { setEmail(`${c}@dcsi.example`); setMdp('Demo-DCSI-2026') }}>{nom}</button>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
