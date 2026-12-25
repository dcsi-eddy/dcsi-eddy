// @ts-expect-error sql.js n'est pas typé
import initSqlJs from 'sql.js/dist/sql-asm.js'

const SQL = await initSqlJs()
function erreur(e: any): never { throw Object.assign(new Error(e.message), { code: 'ERR_SQLITE_ERROR' }) }

/** Sous-ensemble de node:sqlite utilisé par server/db.ts. */
export class DatabaseSync {
  base = new SQL.Database()
  exec(sql: string) { try { this.base.exec(sql) } catch (e) { erreur(e) } }
  prepare(sql: string) {
    const lire = (p: unknown[], max: number) => {
      const lignes: any[] = []
      let s: any
      try {
        s = this.base.prepare(sql)
        s.bind(p)
        while (lignes.length < max && s.step()) lignes.push(s.getAsObject())
        return lignes
      } catch (e) { return erreur(e) } finally { s?.free() }
    }
    return {
      all: (...p: unknown[]) => lire(p, Infinity),
      get: (...p: unknown[]) => lire(p, 1)[0],
      run: (...p: unknown[]) => { lire(p, Infinity); return { lastInsertRowid: this.base.exec('SELECT last_insert_rowid()')[0].values[0][0] } },
    }
  }
}
