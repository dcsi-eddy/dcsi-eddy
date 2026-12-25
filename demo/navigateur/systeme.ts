// Remplace node:fs, node:fs/promises, node:path et node:crypto ; les pièces jointes restent en mémoire.
export const fichiers = new Map<string, Blob>()
const basename = (p: string) => p.split(/[\\/]/).pop()!
export const unlink = async (p: string) => { fichiers.delete(basename(p)) }
export const mkdirSync = () => {}
export const existsSync = () => false
export const rmSync = () => {}
export const randomUUID = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (o) => o.toString(16).padStart(2, '0')).join('')
export default {
  basename,
  join: (...p: string[]) => p.join('/'),
  resolve: (p: string) => p,
  extname: (p: string) => /\.[^./\\]+$/.exec(p)?.[0] ?? '',
}
