import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import type { Role } from '../shared/types.ts'
import './style.css'
import { FournisseurSession, useSession } from './contexte.tsx'
import { MiseEnPageAdmin, MiseEnPageConsultation } from './miseenpage.tsx'
import { Connexion } from './pages/Connexion.tsx'
import { TableauDeBordPage } from './pages/TableauDeBord.tsx'
import { Classement } from './pages/Classement.tsx'
import { Directions, FicheDirection } from './pages/Directions.tsx'
import { FicheActivite, ListeActivites } from './pages/Activites.tsx'
import { FormulaireActivite } from './admin/FormulaireActivite.tsx'
import { Organisation } from './admin/Organisation.tsx'
import { Notation } from './admin/Notation.tsx'
import { Utilisateurs } from './admin/Utilisateurs.tsx'
import { Journal } from './admin/Journal.tsx'

function Protege({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { utilisateur } = useSession()
  const lieu = useLocation()
  if (!utilisateur) return <Navigate to="/connexion" state={{ de: lieu.pathname + lieu.search }} replace />
  if (roles && !roles.includes(utilisateur.role)) return <Navigate to="/" replace />
  return children
}
const Introuvable = () => <div className="p-8"><h1>Page introuvable</h1><a className="lien" href="/">Retour au tableau de bord</a></div>
const admin = (e: ReactNode) => <Protege roles={['ADMIN']}>{e}</Protege>

const routeur = createBrowserRouter([{
  element: <FournisseurSession><Outlet /></FournisseurSession>,
  children: [
    { path: '/connexion', element: <Connexion /> },
    { element: <Protege><MiseEnPageConsultation /></Protege>, children: [
      { path: '/', element: <TableauDeBordPage /> },
      { path: '/classement', element: <Classement /> },
      { path: '/directions', element: <Directions /> },
      { path: '/directions/:id', element: <FicheDirection /> },
      { path: '/activites', element: <ListeActivites /> },
      { path: '/activites/:id', element: <FicheActivite /> },
      { path: '*', element: <Introuvable /> },
    ] },
    { path: '/admin', element: <Protege roles={['ADMIN', 'VALIDATEUR', 'GESTIONNAIRE']}><MiseEnPageAdmin /></Protege>, children: [
      { index: true, element: <Navigate to="activites" replace /> },
      { path: 'activites', element: <ListeActivites gestion /> },
      { path: 'activites/nouvelle', element: <Protege roles={['ADMIN', 'GESTIONNAIRE']}><FormulaireActivite /></Protege> },
      { path: 'activites/:id', element: <FicheActivite gestion /> },
      { path: 'activites/:id/modifier', element: <Protege roles={['ADMIN', 'GESTIONNAIRE']}><FormulaireActivite /></Protege> },
      { path: 'organisation', element: admin(<Organisation />) },
      { path: 'notation', element: admin(<Notation />) },
      { path: 'utilisateurs', element: admin(<Utilisateurs />) },
      { path: 'journal', element: admin(<Journal />) },
      { path: '*', element: <Introuvable /> },
    ] },
  ],
}])

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={routeur} /></StrictMode>)
