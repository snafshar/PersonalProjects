import { setupRecovery } from './recovery.mjs'
import { setupOffers } from './offers.mjs'
import { setupData } from './data-admin.mjs'
import { setupMail } from './mail-queue.mjs'
import { setupTickets } from './tickets.mjs'
import { setupPayments } from './payments.mjs'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stepsFa, stepsEn, faqFa, faqEn } from '../shared/home.js'
import { upgradeCurrencyCopy } from './currency-content.mjs'
import { setupPlans } from './plan-schema.mjs'
import { upgradeEuroContent, updatePricingArticle } from './euro-content.mjs'
import { upgradeGlobalContent, upgradePaymentContent, upgradePlanContent } from './plan-content.mjs'
import { cents, turnaround, certificates, defaultLanguagePricing } from '../shared/rates.js'
import { aboutEn, aboutFa, rulesEn, rulesFa } from '../shared/content.js'

export const siteSettings = (db) =>
  JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get().data)
export const maxFileSize = 10 * 1024 * 1024
export const userFields =
  'id, name, email, phone, admin, consentVersion, consentAt, COALESCE(preferredLocale,mailLanguage) AS mailLanguage, emailAlerts'
export const orderFields =
  'id, userId, createdAt, fileName, direction, plan, notes, words, price, status, deliveryName, paymentStatus, paymentUrl, consentVersion, consentAt, estimatedHours, certificate, certificateId, certificateAt, hasSource, proposalId, revision, paymentReportedAt, paymentReport, paymentReference, paidAt, refundReference, refundedAt, paymentNote, paymentCurrency, paymentMethod, paymentMinor, paymentRate, acceptedAt, pausedAt, sourceName, targetName, purgedAt, baseCurrency, pricingSnapshot'

export const orderListFields =
  orderFields +
  ', (SELECT status FROM priceOffers WHERE orderId=orders.id ORDER BY id DESC LIMIT 1) AS offerStatus'

// Keep related changes and their audit entry atomic, including when a separate
// operator process is active. The callback must be synchronous.
export function write(db, operation) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = operation()
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

export function audit(db, actorId, action, target) {
  db.prepare('INSERT INTO audit (actorId, action, target) VALUES (?, ?, ?)').run(
    actorId,
    action,
    String(target),
  )
}

// Upgrades existing customer databases without inventing consent for old records.
function migrate(db) {
  const consent = { consentVersion: 'INTEGER', consentAt: 'TEXT' }
  const columns = {
    users: {
      ...consent,
      mailLanguage: "TEXT NOT NULL DEFAULT 'en' CHECK(mailLanguage IN ('en','fa'))",
      // Keep the old constrained column readable by earlier releases. NULL means
      // that the original English or Persian preference is authoritative.
      preferredLocale: 'TEXT',
      emailAlerts: 'INTEGER NOT NULL DEFAULT 1 CHECK(emailAlerts IN (0,1))',
      admin: 'INTEGER NOT NULL DEFAULT 0 CHECK(admin IN (0, 1))',
      suspended: 'INTEGER NOT NULL DEFAULT 0 CHECK(suspended IN (0, 1))',
    },
    orders: {
      ...consent,
      paymentStatus:
        "TEXT NOT NULL DEFAULT 'unpaid' CHECK(paymentStatus IN ('unpaid','paid','refunded'))",
      paymentUrl: 'TEXT',
    },
  }
  for (const [table, additions] of Object.entries(columns)) {
    const names = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((row) => row.name)
    if (!names.length) continue
    for (const [name, type] of Object.entries(additions)) {
      if (!names.includes(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`)
    }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK(id=1),
      data TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS rulesHistory (
      version INTEGER PRIMARY KEY,
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      rulesEn TEXT NOT NULL,
      rulesFa TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY,
      actorId INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ) STRICT;
  `)
  setupPlans(db)
  // V2 stored prices and Custom quotes as USD. Keep their original unit even
  // if an unassigned order now needs an individual euro settlement quote.
  for (const table of ['orders', 'proposals']) {
    const cols = new Set(
      db
        .prepare('PRAGMA table_info(' + table + ')')
        .all()
        .map((row) => row.name),
    )
    if (!cols.has('baseCurrency'))
      db.exec(
        `ALTER TABLE ${table} ADD COLUMN baseCurrency TEXT NOT NULL DEFAULT 'USD' CHECK(baseCurrency IN ('EUR','USD'))`,
      )
    if (!cols.has('priorPaymentCurrency'))
      db.exec('ALTER TABLE ' + table + ' ADD COLUMN priorPaymentCurrency TEXT')
    if (table === 'proposals' && !cols.has('budgetRials'))
      db.exec(
        'ALTER TABLE proposals ADD COLUMN budgetRials INTEGER CHECK(budgetRials IS NULL OR (budgetRials BETWEEN 1 AND 9007199254740991 AND budgetCents IS NULL))',
      )
    if (table === 'orders' && !cols.has('pricingSnapshot'))
      db.exec('ALTER TABLE orders ADD COLUMN pricingSnapshot TEXT')
  }
  setupTickets(db)
  setupPayments(db)
  setupMail(db)
  setupOffers(db)
  setupData(db)
  setupRecovery(db)
  const defaults = {
    globalVersion: 1,
    disabledLanguages: [],
    allowUnlisted: true,
    euroVersion: 1,
    budgetVersion: 1,
    baseCurrency: 'EUR',
    languagePricing: defaultLanguagePricing,
    currencies: { EUR: '1', IRR: null },
    legacyCurrencies: { USD: '1', EUR: null },
    currencyVersion: 1,
    plansVersion: 1,
    turnaround,
    certificates,
    stepsFa,
    stepsEn,
    faqFa,
    faqEn,
    cents,
    contactEmail: '',
    siteUrl: '',
    siteTitleEn: '',
    siteTitleFa: '',
    siteDescriptionEn: '',
    siteDescriptionFa: '',
    searchVerification: '',
    whatsapp: '',
    telegram: '',
    instagram: '',
    aboutEn,
    aboutFa,
    rulesEn,
    rulesFa,
    rulesVersion: 1,
    ordersOpen: true,
    signupOpen: true,
    bannerEn: '',
    bannerFa: '',
    brand: 'Nava',
    accent: '#315eea',
    taglineEn: 'Choose two languages and upload a document for a price and delivery estimate.',
    taglineFa:
      'زبان‌های مبدأ و مقصد را انتخاب کنید و برای برآورد هزینه و زمان تحویل، فایل خود را بارگذاری کنید.',
    showPrices: true,
    revision: 1,
  }
  const row = db.prepare('SELECT data FROM settings WHERE id = 1').get()
  if (!row) {
    db.prepare('INSERT INTO settings (id,data) VALUES (1,?)').run(JSON.stringify(defaults))
    db.prepare('INSERT INTO rulesHistory (version,rulesEn,rulesFa) VALUES (1,?,?)').run(rulesEn, rulesFa)
  } else {
    const saved = JSON.parse(row.data)
    const settings = { ...defaults, ...saved, cents: { ...cents, ...saved.cents } }
    if (
      !saved.plansVersion ||
      !saved.currencyVersion ||
      !saved.globalVersion ||
      !saved.euroVersion ||
      !saved.budgetVersion
    ) {
      if (!saved.plansVersion) upgradePlanContent(settings, defaults)
      if (!saved.currencyVersion) upgradePaymentContent(settings)
      if (!saved.globalVersion) upgradeGlobalContent(settings, defaults)
      if (!saved.euroVersion) {
        settings.legacyCurrencies = { EUR: null, ...(saved.currencies || { USD: '1' }) }
        settings.currencies = defaults.currencies
        settings.baseCurrency = 'EUR'
        settings.euroVersion = 1
        upgradeEuroContent(settings, defaults)
        updatePricingArticle(db)
        // No arithmetic conversion, no reassignment of an existing payment
        // link or charge. Only the checkout route on still unquoted bills changes.
        db.exec(`
          UPDATE orders SET priorPaymentCurrency=paymentCurrency,paymentCurrency='EUR',revision=revision+1
          WHERE baseCurrency='USD' AND paymentCurrency NOT IN ('EUR','IRR')
          AND status='submitted' AND paymentStatus='unpaid' AND paymentUrl IS NULL
          AND paymentMinor IS NULL AND paymentReportedAt IS NULL AND purgedAt IS NULL;
          UPDATE proposals SET priorPaymentCurrency=paymentCurrency,paymentCurrency='EUR',revision=revision+1
          WHERE baseCurrency='USD' AND paymentCurrency NOT IN ('EUR','IRR') AND status IN ('pending','quoted');
        `)
      }
      if (!saved.budgetVersion) upgradeCurrencyCopy(settings)
      settings.revision++
      settings.rulesVersion++
      db.prepare('INSERT INTO rulesHistory (version,rulesEn,rulesFa) VALUES (?,?,?)').run(
        settings.rulesVersion,
        settings.rulesEn,
        settings.rulesFa,
      )
      audit(
        db,
        null,
        !saved.budgetVersion && saved.euroVersion
          ? 'Currency and proposal budget policy upgrade'
          : !saved.euroVersion
            ? 'Euro checkout and language pricing upgrade'
            : !saved.globalVersion
              ? 'Multilingual service and AI policy upgrade'
              : !saved.currencyVersion
                ? 'Payment and notification policy upgrade'
                : 'Plan and policy upgrade',
        'Rules v' + settings.rulesVersion,
      )
    }
    if (
      !saved.plansVersion ||
      !saved.euroVersion ||
      Object.keys(defaults).some((key) => !Object.hasOwn(saved, key))
    ) {
      db.prepare('UPDATE settings SET data = ? WHERE id = 1').run(JSON.stringify(settings))
    }
  }
}

export function openDatabase(
  directory = process.env.DATA_DIR || fileURLToPath(new URL('../data', import.meta.url)),
) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(directory, 'nava.sqlite'), { timeout: 5000 })
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      salt BLOB NOT NULL,
      passwordHash BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      tokenHash TEXT PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expiresAt INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS expiry ON sessions(expiresAt);
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed'))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS user_tickets ON tickets(userId);
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      role TEXT NOT NULL CHECK (role IN ('support','customer')),
      body TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ticket_messages ON messages(ticketId);
  `)
  // Rebuild referenced SQLite tables in one transaction. Validate all links
  // before committing, then enforce constraints on every normal operation.
  db.exec('PRAGMA foreign_keys=OFF')
  try {
    write(db, () => {
      migrate(db)
      if (db.prepare('PRAGMA foreign_key_check').get())
        throw Error('Database upgrade failed referential integrity checks.')
    })
  } finally {
    db.exec('PRAGMA foreign_keys=ON')
  }
  return db
}
