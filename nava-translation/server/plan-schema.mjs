// Called inside the database migration transaction. An accepted quote creates
// one order. Until then a proposal has no order or payment fields.
export function setupPlans(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS proposals (
      id INTEGER PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('en-fa','fa-en')),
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
      consentVersion INTEGER NOT NULL,
      consentAt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','quoted','accepted','declined')),
      revision INTEGER NOT NULL DEFAULT 1,
      quoteCents INTEGER,
      quoteHours INTEGER,
      quoteCertificate INTEGER,
      quoteNotes TEXT,
      reviewedAt TEXT,
      reviewerId INTEGER REFERENCES users(id),
      acceptedAt TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS customer_proposals ON proposals(userId);
  `)
  const old = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='orders'").get()
  if (old && db.prepare("SELECT 1 FROM pragma_table_info('orders') WHERE name='estimatedHours'").get())
    return
  // SQLite cannot extend a CHECK in place. Copy the complete old records by
  // column name, keeping historical prices, consent, links, files and IDs.
  db.exec(`
    CREATE TABLE orders_next (
      id INTEGER PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      fileName TEXT NOT NULL,
      source BLOB,
      hasSource INTEGER GENERATED ALWAYS AS (source IS NOT NULL) VIRTUAL,
      direction TEXT NOT NULL CHECK (direction IN ('en-fa','fa-en')),
      plan TEXT NOT NULL CHECK (plan IN ('standard','professional','express','premium','custom')),
      notes TEXT NOT NULL,
      words INTEGER NOT NULL CHECK ((words>0 AND source IS NOT NULL) OR (plan='custom' AND words=0 AND source IS NULL)),
      price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','in_progress','completed','cancelled')),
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
      CHECK ((plan='custom') = (proposalId IS NOT NULL))
    ) STRICT
  `)
  if (old) {
    const columns =
      'id,userId,createdAt,fileName,source,direction,plan,notes,words,price,status,deliveryName,delivery,consentVersion,consentAt,paymentStatus,paymentUrl'
    db.exec(`INSERT INTO orders_next(${columns}) SELECT ${columns} FROM orders;
             DROP TABLE orders;`)
  }
  db.exec(`ALTER TABLE orders_next RENAME TO orders;
           CREATE INDEX user_orders ON orders(userId);`)
}
