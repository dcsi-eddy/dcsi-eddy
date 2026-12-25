// Construit la démonstration sans serveur (voir demo/main.ts) : npm run build:demo
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

const ici = (f: string) => path.resolve('demo/navigateur', f)
const MODULES: Record<string, string> = {
  'node:sqlite': 'sqlite.ts', 'node:fs': 'systeme.ts', 'node:fs/promises': 'systeme.ts', 'node:path': 'systeme.ts', 'node:crypto': 'systeme.ts',
  express: 'express.ts', multer: 'multer.ts', helmet: 'helmet.ts',
}
const icone = `data:image/svg+xml;base64,${readFileSync('public/icone.svg').toString('base64')}`

const remplacements: Plugin = {
  name: 'demo-navigateur',
  enforce: 'pre',
  resolveId(source, importateur = '') {
    const du = (d: string) => importateur.startsWith(path.resolve(d) + path.sep)
    if (du('server')) {
      if (MODULES[source]) return ici(MODULES[source])
      if (source === './securite.ts') return ici('securite.ts')
    }
    if (du('src')) {
      if (/^\.\.?\/api\.ts$/.test(source)) return ici('api.ts')
      if (source === './pages/Connexion.tsx') return ici('Connexion.tsx')
      if (source === 'react-router-dom' && importateur.endsWith('main.tsx')) return ici('routeur.ts')
    }
  },
  transform: (code, id) => (id.endsWith('miseenpage.tsx') ? code.replace('/icone.svg', icone) : undefined),
}

/** Place la page à la racine du dossier, avec des chemins relatifs. */
const aplatir: Plugin = {
  name: 'demo-aplatir',
  closeBundle() {
    const html = readFileSync('dist-demo/demo/index.html', 'utf8').replaceAll('../assets/', './assets/').replaceAll(' crossorigin', '')
    writeFileSync('dist-demo/demo/index.html', html)
    renameSync('dist-demo/demo/index.html', 'dist-demo/index.html')
    rmSync('dist-demo/demo', { recursive: true })
  },
}

export default defineConfig({
  plugins: [remplacements, react(), tailwindcss(), aplatir],
  base: './',
  publicDir: false,
  define: { 'process.env.DATA_DIR': '"demo"', 'process.env.TRUST_PROXY': '""', 'process.argv': '[]' },
  build: { outDir: 'dist-demo', target: 'es2022', chunkSizeWarningLimit: 6000, rollupOptions: { input: 'demo/index.html' } },
})
