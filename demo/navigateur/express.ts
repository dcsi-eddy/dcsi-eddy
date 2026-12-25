import { fichiers } from './systeme.ts'

type Fn = (...a: any[]) => any
interface Etape { methode?: string; motif: RegExp; noms: string[]; fn: Fn }
const TYPES: Record<string, string> = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }

/** Sous-ensemble d'Express utilisé par server/app.ts. */
function Router(): any {
  const etapes: Etape[] = []
  const r: any = {}
  for (const m of ['get', 'post', 'put', 'delete']) {
    r[m] = (chemin: string, ...fns: Fn[]) => {
      const noms: string[] = []
      const motif = new RegExp(`^${chemin.replace(/:(\w+)/g, (_, n) => { noms.push(n); return '([^/]+)' })}$`)
      for (const fn of fns) etapes.push({ methode: m.toUpperCase(), motif, noms, fn })
    }
  }
  r.use = (...fns: Fn[]) => { for (const fn of fns) etapes.push({ motif: /^/, noms: [], fn }) }
  r.traiter = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url.replace(/^\/api/, ''), 'http://demo')
    const methode = init.method ?? 'GET'
    const entetes = new Headers(init.headers)
    const req: any = {
      method: methode, ip: null, query: Object.fromEntries(u.searchParams), get: (n: string) => entetes.get(n) ?? undefined,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : {}, formulaire: init.body, params: {},
    }
    let reponse: Response | undefined
    let statut = 200
    const h = new Headers()
    const envoyer = (corps: BodyInit) => { reponse = new Response(corps, { status: statut, headers: h }) }
    const nomme = (n: string) => h.set('Content-Disposition', `attachment; filename="${encodeURIComponent(n)}"`)
    const res: any = {
      status: (s: number) => { statut = s; return res }, set: (k: string, v: string) => { h.set(k, v); return res },
      json: (x: unknown) => { h.set('Content-Type', 'application/json'); envoyer(JSON.stringify(x)) },
      type: (t: string) => { h.set('Content-Type', TYPES[t] ?? t); return res },
      attachment: (n: string) => { nomme(n); return res }, send: envoyer,
      download: (p: string, n: string) => { nomme(n); envoyer(fichiers.get(p.split('/').pop()!)!) },
    }
    let echec: unknown
    for (const e of etapes) {
      if (reponse) break
      const m = e.motif.exec(u.pathname)
      if (!m || (e.methode && e.methode !== methode) || (e.fn.length === 4) !== (echec !== undefined)) continue
      if (e.methode) req.params = Object.fromEntries(e.noms.map((n, i) => [n, m[i + 1]]))
      try {
        if (echec !== undefined) await e.fn(echec, req, res, () => {})
        else await e.fn(req, res, (x?: unknown) => { if (x) throw x })
      } catch (x) { echec = x }
    }
    return reponse ?? new Response('{}', { status: 500 })
  }
  return r
}

export default function express() {
  let api: any
  return { disable() {}, set() {}, use: (...a: any[]) => { if (a[0] === '/api') api = a[1] }, traiter: (u: string, i?: RequestInit) => api.traiter(u, i) }
}
express.Router = Router
express.json = () => () => {}
