import type { Sqlite } from '../../src/persistence/open'
export function logicalDump(db: Sqlite) {
  const schema = db.prepare('SELECT name, type, sql FROM sqlite_schema ORDER BY name').all() as { name: string, type: string }[]
  const rows = schema.filter(s => s.type === 'table').map(({ name }) => {
    const pk = db.prepare('SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk').pluck().all(name)
    return db.prepare(`SELECT * FROM "${name}" ORDER BY ${pk.join(',') || 'rowid'}`).all()
  })
  return { schema, rows }
}
