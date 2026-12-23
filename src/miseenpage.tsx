import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Building2, ChartColumn, ClipboardList, KeyRound, LayoutDashboard, LogOut, Menu, ScrollText, SlidersHorizontal, Trophy, Users, X, type LucideIcon } from 'lucide-react'
import { ROLES } from '../shared/types.ts'
import { api } from './api.ts'
import { useSession } from './contexte.tsx'
import { useFiltres } from './filtres.tsx'
import { Champ, Formulaire, Modale } from './ui.tsx'

export const Bande = () => <div aria-hidden className="h-1 flex *:flex-1"><i className="bg-[#009e60]" /><i className="bg-[#fcd116]" /><i className="bg-[#3a75c4]" /></div>
export const Marque = () => (
  <span className="flex items-center gap-2.5"><img src="/icone.svg" alt="" className="size-8 rounded-md ring-1 ring-white/25" />
    <span className="leading-tight"><strong className="block">Suivi DCSI</strong><span className="block text-xs text-white/75">Activités et évaluation</span></span></span>
)

function Entete({ menu, surMenu }: { menu: boolean; surMenu: () => void }) {
  const { utilisateur: u, definir, notifier } = useSession()
  const [mdp, setMdp] = useState(false)
  const naviguer = useNavigate()
  const admin = useLocation().pathname.startsWith('/admin')
  const sortir = async () => {
    try { await api('/auth/deconnexion', 'POST'); definir(null); naviguer('/connexion') } catch (e) { notifier((e as Error).message, true) }
  }
  const onglet = (actif: boolean) => `px-3 min-h-9 inline-flex items-center rounded text-sm font-medium ${actif ? 'bg-white text-foret-900' : 'text-white hover:bg-white/10'}`
  return (
    <header className="bg-foret-800 text-white">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:text-encre focus:p-2">Aller au contenu</a>
      <div className="max-w-screen-2xl mx-auto px-4 lg:px-6 min-h-16 flex items-center gap-3">
        <button className="lg:hidden size-10 inline-flex items-center justify-center -ml-2" aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menu} onClick={surMenu}>{menu ? <X /> : <Menu />}</button>
        <Link to="/"><Marque /></Link>
        {u!.role !== 'LECTEUR' && (
          <nav aria-label="Interface" className="hidden sm:flex ml-4 p-0.5 gap-0.5 rounded-md bg-foret-900/60">
            <Link to="/" className={onglet(!admin)} aria-current={!admin || undefined}>Consultation</Link>
            <Link to="/admin" className={onglet(admin)} aria-current={admin || undefined}>Administration</Link>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1">
          <span className="hidden md:block text-right text-sm leading-tight mr-2">{u!.nom}<span className="block text-xs text-white/75">{ROLES[u!.role]}</span></span>
          <button className="size-10 inline-flex items-center justify-center rounded hover:bg-white/10" title="Changer mon mot de passe" aria-label="Changer mon mot de passe" onClick={() => setMdp(true)}><KeyRound className="size-5" /></button>
          <button className="size-10 inline-flex items-center justify-center rounded hover:bg-white/10" title="Se déconnecter" aria-label="Se déconnecter" onClick={sortir}><LogOut className="size-5" /></button>
        </div>
      </div>
      <Bande />
      {mdp && <Modale titre="Changer mon mot de passe" onFermer={() => setMdp(false)}>
        <Formulaire libelle="Enregistrer" onAnnuler={() => setMdp(false)} onEnvoi={async (f) => {
          await api('/auth/mot-de-passe', 'POST', Object.fromEntries(f)); setMdp(false); notifier('Mot de passe modifié.')
        }}>{(e) => <div className="space-y-4">
          <Champ libelle="Mot de passe actuel"><input name="actuel" type="password" autoComplete="current-password" required /></Champ>
          <Champ libelle="Nouveau mot de passe" erreur={e.nouveau} aide="12 caractères au moins"><input name="nouveau" type="password" autoComplete="new-password" minLength={12} required /></Champ>
        </div>}</Formulaire>
      </Modale>}
    </header>
  )
}

type Lien = [string, string, LucideIcon]
function Cadre({ liens, suffixe = '' }: { liens: Lien[]; suffixe?: string }) {
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  const { utilisateur } = useSession()
  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [pathname])
  const autre: Lien = pathname.startsWith('/admin') ? ['/', 'Consultation', LayoutDashboard] : ['/admin', 'Administration', SlidersHorizontal]
  const classe = (actif: boolean) => `flex items-center gap-2.5 px-3 min-h-10 rounded-md text-sm font-medium ${actif ? 'bg-foret-100 text-foret-900' : 'text-gris hover:bg-foret-50 hover:text-encre'}`
  return (
    <div className="min-h-dvh flex flex-col">
      <Entete menu={menu} surMenu={() => setMenu(!menu)} />
      <div className="flex-1 w-full max-w-screen-2xl mx-auto lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <nav aria-label="Navigation principale" className={`${menu ? 'block' : 'hidden'} lg:block bg-white lg:border-r border-b lg:border-b-0 border-trait p-3`}>
          <ul className="space-y-1 lg:sticky lg:top-3">
            {liens.map(([vers, nom, Icone]) => <li key={vers}><NavLink to={vers + suffixe} end={vers === '/'} className={({ isActive }) => classe(isActive)}><Icone className="size-[1.125rem]" aria-hidden />{nom}</NavLink></li>)}
            {utilisateur!.role !== 'LECTEUR' && <li className="sm:hidden border-t border-trait pt-1"><Link to={autre[0]} className={classe(false)}><SlidersHorizontal className="size-[1.125rem]" aria-hidden />{autre[1]}</Link></li>}
          </ul>
        </nav>
        <main id="contenu" className="p-4 lg:p-6 min-w-0"><Outlet /></main>
      </div>
    </div>
  )
}

export function MiseEnPageConsultation() {
  const { requete } = useFiltres()
  return <Cadre suffixe={requete} liens={[['/', 'Tableau de bord', ChartColumn], ['/classement', 'Classement', Trophy], ['/directions', 'Directions', Building2], ['/activites', 'Activités', ClipboardList]]} />
}
export function MiseEnPageAdmin() {
  const { utilisateur } = useSession()
  return <Cadre liens={[['/admin/activites', 'Activités', ClipboardList], ...(utilisateur!.role === 'ADMIN' ? [
    ['/admin/organisation', 'Organisation', Building2], ['/admin/notation', 'Notation', SlidersHorizontal], ['/admin/utilisateurs', 'Utilisateurs', Users], ['/admin/journal', "Journal d'audit", ScrollText]] as Lien[] : [])]} />
}
