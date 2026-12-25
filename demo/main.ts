// Démonstration sans serveur : l'API réelle (server/) tourne dans la page, sur une base SQLite en mémoire.
Object.assign(globalThis, { Buffer: { from: (x: ArrayBuffer) => new Uint8Array(x), isBuffer: () => false } })

const { creerApp } = await import('../server/app.ts')
const { peupler } = await import('../server/seed.ts')
await peupler()
const app = creerApp({ demo: true }) as any
const reseau = globalThis.fetch.bind(globalThis)
globalThis.fetch = (url: any, init?: RequestInit) =>
  typeof url === 'string' && url.startsWith('/api/') ? app.traiter(url, init) : reseau(url, init)
await import('../src/main.tsx')
export {}
