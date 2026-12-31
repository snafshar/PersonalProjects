// SQLite stores one lowercase catalogue ID on each side of the dash. "other"
// carries a separately validated label, never a placeholder on a certificate.
const pairColumns = `
      direction TEXT NOT NULL CHECK(
        length(direction) BETWEEN 5 AND 35 AND direction GLOB '??*-??*'
        AND direction NOT GLOB '*[^a-z0-9_-]*' AND direction NOT GLOB '*-*-*'
        AND (direction='other-other' OR
          substr(direction,1,instr(direction,'-')-1)<>substr(direction,instr(direction,'-')+1))
      ),
      sourceName TEXT NOT NULL DEFAULT '' CHECK(
        CASE WHEN direction LIKE 'other-%' THEN length(sourceName) BETWEEN 1 AND 40 ELSE sourceName='' END
      ),
      targetName TEXT NOT NULL DEFAULT '' CHECK(
        CASE WHEN direction LIKE '%-other' THEN length(targetName) BETWEEN 1 AND 40 ELSE targetName='' END
        AND (direction<>'other-other' OR targetName<>sourceName COLLATE NOCASE)
      )`

const proposals = `
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL,
      ${pairColumns},
      requestType TEXT NOT NULL CHECK(requestType IN ('urgent','organization','other')),
      organization TEXT NOT NULL,
      scope TEXT NOT NULL,
      deadline TEXT NOT NULL,
      timeZone TEXT NOT NULL,
      budgetCents INTEGER,
      certificate INTEGER NOT NULL CHECK(certificate IN (0,1)),
      notes TEXT NOT NULL,
      fileName TEXT,
      source BLOB,
      words INTEGER NOT NULL,
      referencePrice REAL,
      referenceHours INTEGER,
      consentVersion INTEGER,
      consentAt TEXT,
      staffOrigin INTEGER NOT NULL DEFAULT 0 CHECK(staffOrigin IN (0,1)),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','quoted','accepted','declined')),
      revision INTEGER NOT NULL DEFAULT 1,
      quoteCents INTEGER,
      quoteHours INTEGER,
      quoteCertificate INTEGER,
      quoteNotes TEXT,
      reviewedAt TEXT,
      reviewerId INTEGER REFERENCES users(id),
      acceptedAt TEXT,
      CHECK ((staffOrigin=1 AND consentVersion IS NULL AND consentAt IS NULL) OR
        (staffOrigin=0 AND consentVersion IS NOT NULL AND consentAt IS NOT NULL))`

const orders = `
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      fileName TEXT NOT NULL,
      source BLOB,
      hasSource INTEGER GENERATED ALWAYS AS (source IS NOT NULL) VIRTUAL,
      ${pairColumns},
      plan TEXT NOT NULL CHECK (plan IN ('standard','professional','express','premium','custom')),
      notes TEXT NOT NULL,
      words INTEGER NOT NULL CHECK (
        (words>0 AND source IS NOT NULL) OR (plan='custom' AND words=0 AND source IS NULL)
        OR (purgedAt IS NOT NULL AND source IS NULL AND words>=0)
      ),
      price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','in_progress','completed','cancelled')),
      purgedAt TEXT CHECK (purgedAt IS NULL OR (status IN ('cancelled','completed') AND
        source IS NULL AND delivery IS NULL AND certificatePdf IS NULL)),
      deliveryName TEXT,
      delivery BLOB,
      consentVersion INTEGER,
      consentAt TEXT,
      paymentStatus TEXT NOT NULL DEFAULT 'unpaid' CHECK(paymentStatus IN ('unpaid','paid','refunded')),
      paymentUrl TEXT,
      estimatedHours INTEGER,
      certificate INTEGER NOT NULL DEFAULT 0 CHECK(certificate IN (0,1)),
      certificateId TEXT UNIQUE,
      certificateAt TEXT,
      certificatePdf BLOB,
      proposalId INTEGER UNIQUE REFERENCES proposals(id),
      CHECK ((plan='custom') = (proposalId IS NOT NULL))`

function columns(db, table) {
  // Exclude the virtual hasSource column. SQLite recomputes it on insert.
  return db.prepare(`PRAGMA table_info(${table})`).all()
}
const identifier = (name) => '"' + name.replaceAll('"', '""') + '"'

// Run under the migration transaction with foreign keys disabled on this
// connection only. Recheck all foreign keys before committing the upgrade.
function upgrade(db, table, definition) {
  const before = columns(db, table)
  if (!before.length) {
    db.exec(`CREATE TABLE ${table} (${definition}) STRICT`)
    return
  }
  if (before.some((c) => c.name === (table === 'orders' ? 'purgedAt' : 'staffOrigin'))) return
  const related = db
    .prepare(
      "SELECT sql FROM sqlite_schema WHERE tbl_name=? AND type IN ('trigger','index') AND sql IS NOT NULL",
    )
    .all(table)
  const next = table + '_next'
  db.exec(`CREATE TABLE ${next} (${definition}) STRICT`)
  const names = new Set(columns(db, next).map((c) => c.name))
  // Payment migrations are additive and run after this one. Carry forward
  // precisely the fields already present, so legacy backfills still execute.
  for (const column of before) {
    if (names.has(column.name)) continue
    const { name, type, notnull, dflt_value } = column
    const defaultSql = dflt_value === null ? '' : ' DEFAULT ' + dflt_value
    db.exec(
      `ALTER TABLE ${next} ADD COLUMN ${identifier(name)} ${type}${notnull ? ' NOT NULL' : ''}${defaultSql}`,
    )
  }
  const fields = before.map((c) => identifier(c.name)).join(',')
  db.exec(`INSERT INTO ${next}(${fields}) SELECT ${fields} FROM ${table};
    DROP TABLE ${table};
    ALTER TABLE ${next} RENAME TO ${table};`)
  for (const { sql } of related) db.exec(sql)
}

export function setupPlans(db) {
  upgrade(db, 'proposals', proposals)
  upgrade(db, 'orders', orders)
  db.exec(`
    CREATE INDEX IF NOT EXISTS customer_proposals ON proposals(userId);
    CREATE INDEX IF NOT EXISTS user_orders ON orders(userId);
  `)
}
