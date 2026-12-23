export const date = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—')
export const dateHeure = (d: string) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Africa/Libreville' })
export const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n)}\u00a0%`)
export const note = (n: number | null) => (n === null ? '—' : n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
export const mois = (m: string, long = false) =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString('fr-FR', long ? { month: 'long', year: 'numeric' } : { month: 'short', year: '2-digit' })
export const taille = (o: number) => (o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`)
/** Date du jour à Libreville (AAAA-MM-JJ). */
export const aujourdhui = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Libreville' }).format(new Date())
