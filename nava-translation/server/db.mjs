import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const maxFileSize = 10 * 1024 * 1024
export const userFields = 'id, name, email, phone'
export const orderFields =
  'id, createdAt, fileName, direction, plan, notes, words, price, status, deliveryName'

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
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id),
      createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      fileName TEXT NOT NULL,
      source BLOB NOT NULL,
      direction TEXT NOT NULL CHECK (direction IN ('en-fa','fa-en')),
      plan TEXT NOT NULL CHECK (plan IN ('standard','professional','express')),
      notes TEXT NOT NULL,
      words INTEGER NOT NULL CHECK (words > 0),
      price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','in_progress','completed','cancelled')),
      deliveryName TEXT,
      delivery BLOB
    ) STRICT;
    CREATE INDEX IF NOT EXISTS user_orders ON orders(userId);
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
  return db
}

export function ticketThread(db, id) {
  const ticket = db.prepare('SELECT id, subject, createdAt, status FROM tickets WHERE id = ?').get(id)
  if (ticket) {
    ticket.messages = db
      .prepare('SELECT body, createdAt, role FROM messages WHERE ticketId = ? ORDER BY id')
      .all(id)
  }
  return ticket
}

export function postMessage(db, { userId, subject, ticketId, role, body }) {
  db.exec('BEGIN IMMEDIATE')
  try {
    if (subject) {
      ticketId = db
        .prepare('INSERT INTO tickets (userId, subject) VALUES (?, ?)')
        .run(userId, subject).lastInsertRowid
    }
    const status = role === 'customer' ? 'open' : 'answered'
    db.prepare('UPDATE tickets SET status = ? WHERE id = ?').run(status, ticketId)
    db.prepare('INSERT INTO messages (ticketId, role, body) VALUES (?, ?, ?)').run(ticketId, role, body)
    db.exec('COMMIT')
    return ticketThread(db, ticketId)
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}
