import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { parseProject, serialize } from '../src/model.ts'

export class Conflict extends Error {
  constructor() {
    super('Version or preview changed. Read get_workflow before editing again.')
  }
}
export const maxBytes = 5 * 1024 * 1024
function encode(graph) {
  const data = serialize(graph)
  if (Buffer.byteLength(data) > maxBytes) throw new Error('Project exceeds 5 MB.')
  return data
}
export class Workspace {
  constructor(path) {
    mkdirSync(path, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(join(path, 'workflows.sqlite'))
    this.db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS workflows (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL,
      draft_id TEXT, draft TEXT, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT, version INTEGER, data TEXT NOT NULL, PRIMARY KEY (id, version)
    );
    CREATE TRIGGER IF NOT EXISTS snapshot BEFORE UPDATE OF version ON workflows
    BEGIN
      INSERT INTO versions VALUES(old.id, old.version, old.data);
    END;`)
  }
  list() {
    return this.db
      .prepare(
        "SELECT id AS workflow_id, json_extract(data,'$.name') AS name,version, draft_id, updated FROM workflows ORDER BY updated DESC, rowid DESC",
      )
      .all()
  }
  read(id) {
    const row = this.db.prepare('SELECT * FROM workflows WHERE id=?').get(id)
    if (!row) throw new Error('Unknown workflow')
    return row
  }
  create(graph) {
    const id = randomUUID()
    this.db.prepare('INSERT INTO workflows(id,version,data) VALUES(?,1,?)').run(id, encode(graph))
    return this.read(id)
  }
  history(row, version) {
    if (version === row.version) return parseProject(row.data)
    const entry = this.db.prepare('SELECT data FROM versions WHERE id=? AND version=?').get(row.id, version)
    if (!entry) throw new Error('Unknown version. Use 1 through ' + row.version)
    return parseProject(entry.data)
  }
  // Compare both tokens in the write itself, even across simultaneous stdio clients.
  replace(id, version, draftId, action, graph) {
    const data = graph && encode(graph)
    let result
    if (action === 'save' && draftId == null) {
      result = this.db
        .prepare(
          `UPDATE workflows SET data=?,version=version+1,updated=CURRENT_TIMESTAMP
      WHERE id=? AND version=? AND draft_id IS NULL`,
        )
        .run(data, id, version)
    } else if (action === 'stage') {
      result = this.db
        .prepare(
          `UPDATE workflows SET draft_id=?,draft=?,updated=CURRENT_TIMESTAMP
      WHERE id=? AND version=? AND draft_id IS ?`,
        )
        .run(data ? randomUUID() : null, data ?? null, id, version, draftId ?? null)
    } else if (draftId && ['accept', 'discard'].includes(action)) {
      const promote = action === 'accept' ? 'data=draft, version=version+1,' : ''
      result = this.db
        .prepare(
          `UPDATE workflows SET ${promote} draft=NULL,draft_id=NULL,updated=CURRENT_TIMESTAMP
      WHERE id=? AND version=? AND draft_id=?`,
        )
        .run(id, version, draftId)
    }
    if (!result?.changes) throw new Conflict()
    return this.read(id)
  }
  stage(row, graph) {
    return this.replace(row.id, row.version, row.draft_id, 'stage', encode(graph) === row.data ? null : graph)
  }
}
