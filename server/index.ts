import { createServer } from 'node:http'
import path from 'node:path'
import express from 'express'
import { creerApp } from './app.ts'
import { exec, un } from './db.ts'
import { hacher } from './securite.ts'
import { peupler } from './seed.ts'

const production = process.env.NODE_ENV === 'production'
const demo = process.env.DEMO ? process.env.DEMO === 'true' : !production

if (!un('SELECT 1 FROM utilisateurs')) {
  if (demo) {
    await peupler()
    console.log('Base vide : données de démonstration chargées.')
  } else {
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
    if (!ADMIN_EMAIL || (ADMIN_PASSWORD?.length ?? 0) < 12) {
      console.error('Base vide : définissez ADMIN_EMAIL et ADMIN_PASSWORD (12 caractères au moins) pour créer le premier administrateur.')
      process.exit(1)
    }
    exec("INSERT INTO utilisateurs (nom,email,mot_de_passe,role) VALUES ('Administrateur',?,?,'ADMIN')", ADMIN_EMAIL, await hacher(ADMIN_PASSWORD!))
    console.log(`Compte administrateur créé : ${ADMIN_EMAIL}`)
  }
}

const app = creerApp({ demo })
const port = Number(process.env.PORT ?? 3000)
const serveur = createServer(app)
if (production) {
  const dist = path.resolve('dist')
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(dist))
  app.use((_req, res) => { res.sendFile(path.join(dist, 'index.html')) })
} else {
  const { createServer: creerVite } = await import('vite')
  const vite = await creerVite({ server: { middlewareMode: true, hmr: { server: serveur } }, appType: 'spa' })
  app.use(vite.middlewares)
}
// En dernier : aucune requête ne doit arriver avant que l'interface soit en place.
serveur.listen(port, () => console.log(`Suivi DCSI : http://localhost:${port}`))
