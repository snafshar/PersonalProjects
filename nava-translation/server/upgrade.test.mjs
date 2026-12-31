import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openDatabase } from './db.mjs'
import { planRulesEn, planRulesFa } from '../shared/content.js'

test('the upgrade preserves old files, access, consent, staff edits and history across restarts', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nava-upgrade-'))
  let db = openDatabase(directory)
  t.after(() => {
    if (db.isOpen) db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  // Reproduce a previous installation with a restrictive three-plan CHECK.
  db.exec(`
    DROP TABLE orders;
    DROP TABLE proposals;
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY, userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL, fileName TEXT NOT NULL, source BLOB NOT NULL,
      direction TEXT NOT NULL CHECK (direction IN ('en-fa','fa-en')),
      plan TEXT NOT NULL CHECK (plan IN ('standard','professional','express')),
      notes TEXT NOT NULL, words INTEGER NOT NULL CHECK (words>0),
      price REAL NOT NULL, status TEXT NOT NULL, deliveryName TEXT, delivery BLOB,
      consentVersion INTEGER, consentAt TEXT, paymentStatus TEXT NOT NULL, paymentUrl TEXT
    ) STRICT;
    CREATE INDEX user_orders ON orders(userId);
    INSERT INTO users(id,name,email,salt,passwordHash,admin,consentVersion,consentAt)
    VALUES(7,'Coordinator','staff@example.org',X'FF',X'AA',1,1,'2025-01-03');
    INSERT INTO sessions VALUES('fixture',7,2000000000000);
    INSERT INTO orders VALUES (21,7,'2025-03-01','draft.txt',X'414243','fa-en','express','Keep title',
      4,0.44,'completed','translation.txt',X'23456789',2,'2025-03-01','paid','https://example.org/21');
    INSERT INTO rulesHistory(version,rulesEn,rulesFa) VALUES (2,'Existing conditions','شرایط قبلی');
  `)
  const settings = () => JSON.parse(db.prepare('SELECT data FROM settings').get().data)
  const saved = settings()
  delete saved.turnaround
  delete saved.certificates
  delete saved.plansVersion
  Object.assign(saved, {
    revision: 17,
    rulesVersion: 2,
    rulesEn: 'Existing conditions',
    rulesFa: 'شرایط قبلی',
    aboutEn: 'Our staff introduction',
    ordersOpen: false,
    contactEmail: 'office@example.org',
    cents: { standard: 6, professional: 9, express: 11 },
    faqEn: [['Is my file safe?', 'Use your account.']],
  })
  db.prepare('UPDATE settings SET data=?').run(JSON.stringify(saved))
  const original = db.prepare('SELECT * FROM orders').get()
  const snapshot = () =>
    ['users', 'sessions', 'rulesHistory WHERE version<=2'].map((table) =>
      db.prepare('SELECT * FROM ' + table).all(),
    )
  const history = snapshot()
  for (let i = 0; i < 2; i++) {
    db.close()
    db = openDatabase(directory)
    const next = settings()
    assert.equal(next.revision, 18)
    assert.equal(next.rulesVersion, 3)
    assert.equal(next.rulesEn, saved.rulesEn + '\n\n' + planRulesEn)
    assert.equal(next.rulesFa, saved.rulesFa + '\n\n' + planRulesFa)
    assert.deepEqual(next.cents, { ...saved.cents, premium: 16 })
    assert.equal(next.certificates.express, true)
    assert.equal(next.turnaround.standard.minimumHours, 24)
    assert.deepEqual(next.faqEn[0], saved.faqEn[0])
    for (const key of ['aboutEn', 'ordersOpen', 'contactEmail']) assert.equal(next[key], saved[key])
    assert.deepEqual(snapshot(), history)
    assert.equal(db.prepare('SELECT count(*) AS n FROM rulesHistory').get().n, 3)
    assert.equal(db.prepare('SELECT count(*) AS n FROM audit').get().n, 1)
    assert.deepEqual(
      db.prepare('SELECT ' + Object.keys(original).join(',') + ' FROM orders').get(),
      original,
    )
    const order = db.prepare('SELECT * FROM orders').get()
    assert.equal(order.certificate, 0)
    assert.equal(order.estimatedHours, null)
    assert.equal(order.hasSource, 1)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  }
  db.exec(`INSERT INTO orders(userId,fileName,source,direction,plan,notes,words,price)
           VALUES (7,'note.txt',X'41','en-fa','premium','',1,0.16)`)
})
