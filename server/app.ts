import { randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import path from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import helmet from 'helmet'
import multer from 'multer'
import { z } from 'zod'
import type { Action, Utilisateur } from '../shared/types.ts'
import { CRITERES, INDICATEURS, PRIORITES, ROLES, STATUTS, STATUTS_PUBLIES, TRANSITIONS, TYPES } from '../shared/types.ts'
import { aujourdhui, exec, maintenant, PIECES, tous, transaction, un } from './db.ts'
import { bareme, charger, dateIso, fiche, lireFiltres, lister, tableauDeBord, trouver, type Filtres } from './activites.ts'
import { excel, pdf } from './exports.ts'
import {
  antiCsrf, connecte, cookieSecurise, differences, Erreur, fermerSession, hacher, identifier, journaliser, ouvrirSession, reserve, tentatives, verifier,
} from './securite.ts'

const texte = (max: number) => z.string().trim().max(max, `${max} caractères au maximum`)
const requis = (max: number) => texte(max).min(1, 'Champ obligatoire')
const cles = <T extends object>(o: T) => z.enum(Object.keys(o) as [Extract<keyof T, string>])
const id = z.number().int().positive()
const mdp = z.string().min(12, 'Le mot de passe doit compter au moins 12 caractères').max(128)
const idDe = (req: Request) => {
  const n = Number(req.params.id)
  if (!Number.isSafeInteger(n) || n < 1) throw new Erreur(404, 'Élément introuvable.')
  return n
}

export function creerApp({ demo = false } = {}) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY)
  app.use(helmet({
    contentSecurityPolicy: process.env.NODE_ENV === 'production'
      ? { directives: { upgradeInsecureRequests: cookieSecurise ? [] : null } }
      : false,
    strictTransportSecurity: cookieSecurise,
  }))

  const api = express.Router()
  app.use('/api', api)
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  api.use(antiCsrf, express.json({ limit: '200kb' }), identifier)

  // --- Authentification -------------------------------------------------
  api.get('/config', (_req, res) => { res.json({ demo }) })

  api.post('/auth/connexion', async (req, res) => {
    const c = z.object({ email: z.string().trim().max(200), mot_de_passe: z.string().max(128) }).parse(req.body)
    const cle = `${req.ip}|${c.email.toLowerCase()}`
    tentatives.controler(cle)
    // Compté avant la vérification (asynchrone) pour que des essais simultanés ne contournent pas la limite.
    tentatives.echec(cle)
    const u = un<Utilisateur & { mot_de_passe: string }>('SELECT * FROM utilisateurs WHERE email = ? AND actif = 1', c.email)
    if (!(await verifier(c.mot_de_passe, u?.mot_de_passe))) {
      journaliser(req, 'ECHEC_CONNEXION', 'session', null, `Tentative refusée pour ${c.email}`)
      throw new Erreur(401, 'Adresse électronique ou mot de passe incorrect.')
    }
    tentatives.succes(cle)
    const { mot_de_passe: _, ...profil } = u!
    ouvrirSession(res, profil.id)
    req.utilisateur = profil
    journaliser(req, 'CONNEXION', 'session', null, 'Ouverture de session')
    res.json(profil)
  })

  api.use(connecte)
  api.get('/auth/moi', (req, res) => { res.json(req.utilisateur) })
  api.post('/auth/deconnexion', (req, res) => {
    fermerSession(req, res)
    journaliser(req, 'DECONNEXION', 'session', null, 'Fermeture de session')
    res.json({ ok: true })
  })
  api.post('/auth/mot-de-passe', async (req, res) => {
    const c = z.object({ actuel: z.string().max(128), nouveau: mdp }).parse(req.body)
    const u = req.utilisateur!
    const cle = `mdp|${u.id}`
    tentatives.controler(cle)
    tentatives.echec(cle)
    const e = un<{ mot_de_passe: string }>('SELECT mot_de_passe FROM utilisateurs WHERE id = ?', u.id)!.mot_de_passe
    if (!(await verifier(c.actuel, e))) throw new Erreur(400, 'Mot de passe actuel incorrect.')
    tentatives.succes(cle)
    const h = await hacher(c.nouveau)
    transaction(() => {
      exec('UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', h, u.id)
      exec('DELETE FROM sessions WHERE utilisateur_id = ?', u.id)
      journaliser(req, 'MODIFICATION', 'utilisateur', u.id, 'Changement de son mot de passe')
    })
    ouvrirSession(res, u.id)
    res.json({ ok: true })
  })

  // --- Référentiel ------------------------------------------------------
  api.get('/referentiel', (_req, res) => {
    res.json({
      ministeres: tous('SELECT * FROM ministeres ORDER BY nom'),
      directions: tous('SELECT * FROM directions ORDER BY nom'),
      services: tous('SELECT * FROM services ORDER BY nom'),
    })
  })

  const admin = reserve('ADMIN')
  /** CRUD générique ; `table` et les colonnes viennent du code, jamais de la requête. */
  function crud(table: string, entite: string, schema: z.ZodObject) {
    const colonnes = Object.keys(schema.shape)
    const lire = (n: number) => {
      const l = un(`SELECT * FROM ${table} WHERE id = ?`, n)
      if (!l) throw new Erreur(404, 'Élément introuvable.')
      return l
    }
    const nom = (l: any) => l.nom ?? l.libelle
    api.post(`/${table}`, admin, (req, res) => {
      const c = schema.parse(req.body) as any
      const cree = transaction(() => {
        const r = exec(`INSERT INTO ${table} (${colonnes}) VALUES (${colonnes.map(() => '?')})`, ...colonnes.map((k) => c[k]))
        journaliser(req, 'CREATION', entite, Number(r.lastInsertRowid), nom(c), c)
        return Number(r.lastInsertRowid)
      })
      res.status(201).json({ id: cree })
    })
    api.put(`/${table}/:id`, admin, (req, res) => {
      const n = idDe(req)
      const c = schema.parse(req.body) as any
      transaction(() => {
        const avant = lire(n)
        // Déplacer un service utilisé laisserait ses activités rattachées à une autre direction.
        if (table === 'services' && avant.direction_id !== c.direction_id && un('SELECT 1 FROM activites WHERE service_id = ?', n)) {
          throw new Erreur(409, 'Ce service a déjà des activités : il ne peut pas changer de direction.')
        }
        exec(`UPDATE ${table} SET ${colonnes.map((k) => `${k} = ?`)} WHERE id = ?`, ...colonnes.map((k) => c[k]), n)
        journaliser(req, 'MODIFICATION', entite, n, nom(c), differences(avant, c))
      })
      res.json({ ok: true })
    })
    api.delete(`/${table}/:id`, admin, (req, res) => {
      const n = idDe(req)
      transaction(() => {
        const avant = lire(n)
        exec(`DELETE FROM ${table} WHERE id = ?`, n)
        journaliser(req, 'SUPPRESSION', entite, n, nom(avant), avant)
      })
      res.json({ ok: true })
    })
  }
  crud('ministeres', 'ministère', z.object({ nom: requis(200), sigle: requis(20) }))
  crud('directions', 'direction', z.object({ ministere_id: id, nom: requis(200), sigle: requis(20), responsable: texte(120) }))
  crud('services', 'service', z.object({ direction_id: id, nom: requis(200) }))

  // --- Notation ---------------------------------------------------------
  api.get('/notation', (_req, res) => { res.json(bareme()) })
  api.put('/notation/criteres', admin, (req, res) => {
    const c = z.array(z.object({ code: z.enum(CRITERES), poids: z.number().int().min(0).max(100) })).length(4).parse(req.body)
    if (new Set(c.map((x) => x.code)).size !== 4) throw new Erreur(400, 'Chaque critère doit apparaître une fois.')
    if (c.reduce((t, x) => t + x.poids, 0) !== 100) throw new Erreur(400, 'La somme des pondérations doit être égale à 100 %.')
    transaction(() => {
      const avant = Object.fromEntries(bareme().criteres.map((x) => [x.code, x.poids]))
      for (const x of c) exec('UPDATE criteres SET poids = ? WHERE code = ?', x.poids, x.code)
      journaliser(req, 'MODIFICATION', 'notation', null, 'Pondération des critères', differences(avant, Object.fromEntries(c.map((x) => [x.code, x.poids]))))
    })
    res.json({ ok: true })
  })
  crud('regles', 'règle de notation', z.object({
    libelle: requis(120), sens: z.enum(['BONUS', 'MALUS']), indicateur: cles(INDICATEURS), operateur: z.enum(['>=', '<=']),
    seuil: z.number().min(0).max(10_000), mode: z.enum(['FORFAIT', 'PAR_UNITE']),
    points: z.number().positive().max(100), plafond: z.number().positive().max(100), actif: z.number().int().min(0).max(1),
  }))

  // --- Consultation -----------------------------------------------------
  api.get('/tableau-de-bord', (req, res) => { res.json(tableauDeBord(lireFiltres(req, true))) })
  api.get('/directions/:id/fiche', (req, res) => { res.json(fiche(idDe(req), lireFiltres(req, true))) })

  function perimetre(f: Filtres) {
    const nom = (t: string, n?: number) => (n ? un<{ nom: string }>(`SELECT nom FROM ${t} WHERE id = ?`, n)?.nom : undefined)
    return [nom('ministeres', f.ministere), nom('directions', f.direction), nom('services', f.service), f.type && TYPES[f.type]]
      .filter(Boolean).join(' / ') || 'Ensemble des ministères et directions'
  }
  api.get('/export/:format', async (req, res) => {
    const format = req.params.format
    if (format !== 'pdf' && format !== 'xlsx') throw new Erreur(404, 'Format inconnu.')
    const brut = lireFiltres(req, true)
    const f = { ...brut, statut: undefined, retard: undefined, q: undefined }
    const r = {
      tdb: tableauDeBord(f), activites: charger(f).filter((a) => STATUTS_PUBLIES.includes(a.statut)),
      perimetre: perimetre(f), du: f.du, au: f.au, edite: aujourdhui(),
    }
    const contenu = format === 'pdf' ? pdf(r) : await excel(r)
    journaliser(req, 'EXPORT', 'rapport', null, `Export ${format.toUpperCase()} : ${r.perimetre}`, { du: f.du, au: f.au })
    res.type(format).attachment(`suivi-dcsi_${f.du}_${f.au}.${format}`).send(contenu)
  })

  // --- Activités --------------------------------------------------------
  const schemaActivite = z.object({
    titre: requis(200), type: cles(TYPES), description: texte(5000), date_debut: dateIso, date_fin: dateIso, lieu: texte(200),
    direction_id: id, service_id: id.nullable(), responsable: requis(120), priorite: cles(PRIORITES),
  }).refine((a) => a.date_fin >= a.date_debut, { path: ['date_fin'], message: "L'échéance doit suivre la date de début" })

  function controlerRattachement(c: { direction_id: number; service_id: number | null }, u: Utilisateur) {
    if (u.role === 'GESTIONNAIRE' && c.direction_id !== u.direction_id) throw new Erreur(403, 'Vous ne pouvez gérer que les activités de votre direction.')
    if (c.service_id && !un('SELECT 1 FROM services WHERE id = ? AND direction_id = ?', c.service_id, c.direction_id)) {
      throw new Erreur(400, "Ce service n'appartient pas à la direction choisie.")
    }
  }
  const redacteur = reserve('ADMIN', 'GESTIONNAIRE')
  /** Activité modifiable par l'appelant : le gestionnaire n'agit que sur sa direction. */
  function pourGestion(req: Request) {
    const a = trouver(idDe(req), req.utilisateur!)
    if (req.utilisateur!.role === 'GESTIONNAIRE' && a.direction_id !== req.utilisateur!.direction_id) {
      throw new Erreur(403, 'Vous ne pouvez gérer que les activités de votre direction.')
    }
    return a
  }

  api.get('/activites', (req, res) => {
    const page = z.coerce.number().int().min(1).max(100_000).catch(1).parse(req.query.page)
    res.json(lister(lireFiltres(req, false), req.utilisateur!, req.query.gestion === '1', page, 20))
  })
  api.get('/activites/:id', (req, res) => {
    const a = trouver(idDe(req), req.utilisateur!)
    res.json({ ...a, pieces: tous('SELECT id, nom, taille, cree_le, auteur FROM pieces_jointes WHERE activite_id = ? ORDER BY id', a.id) })
  })
  const COLONNES = ['titre', 'type', 'description', 'date_debut', 'date_fin', 'lieu', 'direction_id', 'service_id', 'responsable', 'priorite'] as const
  api.post('/activites', redacteur, (req, res) => {
    const c = schemaActivite.parse(req.body)
    controlerRattachement(c, req.utilisateur!)
    const cree = transaction(() => {
      const annee = c.date_debut.slice(0, 4)
      const n = un<{ n: number }>(`SELECT coalesce(max(CAST(substr(reference, 10) AS INTEGER)), 0) + 1 AS n FROM activites WHERE reference LIKE ?`, `ACT-${annee}-%`)!.n
      const reference = `ACT-${annee}-${String(n).padStart(4, '0')}`
      const r = exec(`INSERT INTO activites (reference, ${COLONNES}, cree_par, cree_le, modifie_le) VALUES (?, ${COLONNES.map(() => '?')}, ?, ?, ?)`,
        reference, ...COLONNES.map((k) => c[k]), req.utilisateur!.id, maintenant(), maintenant())
      journaliser(req, 'CREATION', 'activité', Number(r.lastInsertRowid), `${reference} - ${c.titre}`)
      return Number(r.lastInsertRowid)
    })
    res.status(201).json({ id: cree })
  })
  api.put('/activites/:id', redacteur, (req, res) => {
    const c = schemaActivite.parse(req.body)
    transaction(() => {
      const a = pourGestion(req)
      controlerRattachement(c, req.utilisateur!)
      if (a.statut === 'CLOTUREE') throw new Erreur(409, "Une activité clôturée n'est plus modifiable.")
      if (req.utilisateur!.role !== 'ADMIN' && !['BROUILLON', 'REJETEE'].includes(a.statut)) {
        throw new Erreur(409, "Après soumission, seul l'administrateur peut modifier la fiche.")
      }
      exec(`UPDATE activites SET ${COLONNES.map((k) => `${k} = ?`)}, modifie_le = ? WHERE id = ?`, ...COLONNES.map((k) => c[k]), maintenant(), a.id)
      journaliser(req, 'MODIFICATION', 'activité', a.id, `${a.reference} - ${c.titre}`, differences(a, c))
    })
    res.json({ ok: true })
  })
  api.delete('/activites/:id', redacteur, async (req, res) => {
    const fichiers = transaction(() => {
      const a = pourGestion(req)
      if (!['BROUILLON', 'REJETEE'].includes(a.statut)) throw new Erreur(409, 'Seul un brouillon ou une activité rejetée peut être supprimé.')
      const f = tous<{ fichier: string }>('SELECT fichier FROM pieces_jointes WHERE activite_id = ?', a.id)
      exec('DELETE FROM activites WHERE id = ?', a.id)
      journaliser(req, 'SUPPRESSION', 'activité', a.id, `${a.reference} - ${a.titre}`)
      return f
    })
    await Promise.allSettled(fichiers.map((f) => unlink(path.join(PIECES, f.fichier))))
    res.json({ ok: true })
  })

  const note = z.number().int().min(0).max(100)
  api.post('/activites/:id/transition', (req, res) => {
    const { action } = z.object({ action: cles(TRANSITIONS) }).parse(req.body) as { action: Action }
    const t = TRANSITIONS[action]
    if (!t.roles.includes(req.utilisateur!.role)) throw new Erreur(403, "Votre rôle n'autorise pas cette action.")
    transaction(() => {
      const a = pourGestion(req)
      if (!t.de.includes(a.statut)) throw new Erreur(409, `Action impossible : l'activité est au statut « ${STATUTS[a.statut]} ».`)
      const maj: Record<string, string | number | null> = { statut: t.vers }
      if (action === 'rejeter' || action === 'renvoyer') {
        maj.motif = z.object({ motif: requis(1000) }).parse(req.body).motif
        if (action === 'renvoyer') maj.date_realisation = null
      } else if (action === 'terminer') {
        const d = z.object({ date_realisation: dateIso }).parse(req.body).date_realisation
        if (d > aujourdhui()) throw new Erreur(400, 'La date de réalisation ne peut pas être dans le futur.')
        if (d < a.date_debut) throw new Erreur(400, "La date de réalisation ne peut pas précéder le début de l'activité.")
        maj.date_realisation = d
        maj.motif = null
      } else if (action === 'cloturer') {
        Object.assign(maj, z.object({ note_qualite: note, note_impact: note, commentaire: texte(2000) }).parse(req.body))
      } else if (action === 'soumettre') maj.motif = null
      const k = Object.keys(maj)
      exec(`UPDATE activites SET ${k.map((x) => `${x} = ?`)}, modifie_le = ? WHERE id = ?`, ...Object.values(maj), maintenant(), a.id)
      journaliser(req, action.toUpperCase(), 'activité', a.id, `${a.reference} - ${a.titre}`, differences(a, maj))
    })
    res.json({ ok: true })
  })

  // --- Pièces jointes ---------------------------------------------------
  const EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.csv', '.txt', '.png', '.jpg', '.jpeg', '.zip']
  const televersement = multer({
    storage: multer.diskStorage({ destination: PIECES, filename: (_r, _f, cb) => cb(null, randomUUID()) }),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    defParamCharset: 'utf8',
    fileFilter: (_r, f, cb) => {
      if (EXTENSIONS.includes(path.extname(f.originalname).toLowerCase())) cb(null, true)
      else cb(new Erreur(400, `Format non accepté. Formats autorisés : ${EXTENSIONS.join(', ')}`))
    },
  }).single('fichier')
  const piecesModifiables = (req: Request, _res: Response, next: NextFunction) => {
    if (pourGestion(req).statut === 'CLOTUREE') throw new Erreur(409, "L'activité est clôturée.")
    next()
  }
  api.post('/activites/:id/pieces', redacteur, piecesModifiables, televersement, (req, res) => {
    const f = req.file
    if (!f) throw new Erreur(400, 'Aucun fichier reçu.')
    const nom = path.basename(f.originalname).slice(-200)
    transaction(() => {
      const r = exec('INSERT INTO pieces_jointes (activite_id,nom,fichier,taille,auteur,cree_le) VALUES (?,?,?,?,?,?)',
        idDe(req), nom, f.filename, f.size, req.utilisateur!.nom, maintenant())
      journaliser(req, 'CREATION', 'pièce jointe', Number(r.lastInsertRowid), nom, { activite: idDe(req) })
    })
    res.status(201).json({ ok: true })
  })
  const piece = (req: Request) => {
    const p = un<{ id: number; activite_id: number; nom: string; fichier: string }>('SELECT * FROM pieces_jointes WHERE id = ?', idDe(req))
    if (!p) throw new Erreur(404, 'Pièce jointe introuvable.')
    return { p, a: trouver(p.activite_id, req.utilisateur!) }
  }
  api.get('/pieces/:id', (req, res) => {
    const { p } = piece(req)
    res.type('application/octet-stream').download(path.join(PIECES, p.fichier), p.nom)
  })
  api.delete('/pieces/:id', redacteur, async (req, res) => {
    const { p, a } = piece(req)
    if (req.utilisateur!.role === 'GESTIONNAIRE' && a.direction_id !== req.utilisateur!.direction_id) throw new Erreur(403, 'Vous ne pouvez gérer que les activités de votre direction.')
    if (a.statut === 'CLOTUREE') throw new Erreur(409, "L'activité est clôturée.")
    transaction(() => {
      exec('DELETE FROM pieces_jointes WHERE id = ?', p.id)
      journaliser(req, 'SUPPRESSION', 'pièce jointe', p.id, p.nom, { activite: a.id })
    })
    await unlink(path.join(PIECES, p.fichier)).catch(() => {})
    res.json({ ok: true })
  })

  // --- Utilisateurs -----------------------------------------------------
  const schemaUtilisateur = z.object({
    nom: requis(120), email: z.email('Adresse électronique invalide').max(200), role: cles(ROLES), direction_id: id.nullable(), actif: z.number().int().min(0).max(1),
  }).refine((u) => u.role !== 'GESTIONNAIRE' || u.direction_id, { path: ['direction_id'], message: 'Un gestionnaire doit être rattaché à une direction' })
  api.get('/utilisateurs', admin, (_req, res) => {
    res.json(tous(`SELECT u.id, u.nom, u.email, u.role, u.direction_id, u.actif, d.nom AS direction_nom
      FROM utilisateurs u LEFT JOIN directions d ON d.id = u.direction_id ORDER BY u.nom`))
  })
  api.post('/utilisateurs', admin, async (req, res) => {
    const c = schemaUtilisateur.parse(req.body)
    const h = await hacher(mdp.parse(req.body.mot_de_passe, { path: ['mot_de_passe'] } as any))
    const n = transaction(() => {
      const r = exec('INSERT INTO utilisateurs (nom,email,mot_de_passe,role,direction_id,actif) VALUES (?,?,?,?,?,?)', c.nom, c.email, h, c.role, c.direction_id, c.actif)
      journaliser(req, 'CREATION', 'utilisateur', Number(r.lastInsertRowid), c.nom, c)
      return Number(r.lastInsertRowid)
    })
    res.status(201).json({ id: n })
  })
  api.put('/utilisateurs/:id', admin, async (req, res) => {
    const n = idDe(req)
    const c = schemaUtilisateur.parse(req.body)
    const nouveau = req.body.mot_de_passe ? await hacher(mdp.parse(req.body.mot_de_passe)) : null
    if (n === req.utilisateur!.id && (c.role !== 'ADMIN' || !c.actif)) throw new Erreur(409, 'Vous ne pouvez pas retirer vos propres droits.')
    transaction(() => {
      const avant = un('SELECT * FROM utilisateurs WHERE id = ?', n)
      if (!avant) throw new Erreur(404, 'Utilisateur introuvable.')
      exec('UPDATE utilisateurs SET nom=?, email=?, role=?, direction_id=?, actif=? WHERE id=?', c.nom, c.email, c.role, c.direction_id, c.actif, n)
      if (nouveau) exec('UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', nouveau, n)
      if ((nouveau && n !== req.utilisateur!.id) || !c.actif) exec('DELETE FROM sessions WHERE utilisateur_id = ?', n)
      journaliser(req, 'MODIFICATION', 'utilisateur', n, c.nom, { ...differences(avant, c), ...(nouveau && { mot_de_passe: 'réinitialisé' }) })
    })
    res.json({ ok: true })
  })

  // --- Journal d'audit --------------------------------------------------
  api.get('/journal', admin, (req, res) => {
    const f = z.object({ page: z.coerce.number().int().min(1).max(100_000).catch(1), q: z.string().max(100).catch('') }).parse(req.query)
    const m = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`
    const ou = `WHERE utilisateur LIKE ?1 ESCAPE '\\' OR action LIKE ?1 ESCAPE '\\' OR entite LIKE ?1 ESCAPE '\\' OR libelle LIKE ?1 ESCAPE '\\'`
    res.json({
      total: un(`SELECT count(*) n FROM journal ${ou}`, m).n, page: f.page, taille: 30,
      entrees: tous(`SELECT * FROM journal ${ou} ORDER BY id DESC LIMIT 30 OFFSET ?2`, m, (f.page - 1) * 30),
    })
  })

  api.use(() => { throw new Erreur(404, 'Ressource introuvable.') })
  api.use((e: any, _req: Request, res: Response, _next: NextFunction) => {
    if (e instanceof z.ZodError) {
      const champs = Object.fromEntries(e.issues.map((i) => [i.path.join('.') || '_', i.message]))
      return void res.status(400).json({ erreur: 'Certains champs sont invalides.', champs })
    }
    if (e instanceof Erreur) return void res.status(e.statut).json({ erreur: e.message })
    if (e instanceof multer.MulterError) return void res.status(400).json({ erreur: e.code === 'LIMIT_FILE_SIZE' ? 'Fichier trop volumineux (10 Mo au maximum).' : 'Envoi du fichier invalide.' })
    if (e?.code === 'ERR_SQLITE_ERROR' && /UNIQUE/.test(e.message)) return void res.status(409).json({ erreur: 'Un élément identique existe déjà.' })
    if (e?.code === 'ERR_SQLITE_ERROR' && /FOREIGN KEY/.test(e.message)) return void res.status(409).json({ erreur: 'Opération impossible : des éléments y sont rattachés, ou le rattachement choisi est inexistant.' })
    if (e?.status >= 400 && e.status < 500) return void res.status(e.status).json({ erreur: 'Requête invalide.' })
    console.error(e)
    res.status(500).json({ erreur: 'Erreur interne. Réessayez ou contactez un administrateur.' })
  })
  return app
}
