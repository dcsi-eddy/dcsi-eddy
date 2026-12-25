export * from '../../src/api.ts'

/** Le cadre de la page interdit les téléchargements directs : on passe par la fonction prévue par l'hôte. */
export async function telecharger(chemin: string, nomParDefaut: string) {
  const r = await fetch(`/api${chemin}`, { headers: { 'X-Requested-With': 'dcsi' } })
  if (!r.ok) throw new Error((await r.json()).erreur)
  const nom = decodeURIComponent(/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? nomParDefaut)
  const data = await r.blob()
  const hote = await Promise.race([(window as any).claude?.use('downloads'), new Promise((ok) => setTimeout(ok, 8000))])
  if (!hote) throw new Error("Le téléchargement n'est pas disponible dans cette vue de la démonstration.")
  try { await hote.save({ filename: nom, data }) } catch { throw new Error('Téléchargement annulé ou refusé.') }
}
