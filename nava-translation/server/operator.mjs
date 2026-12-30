import { basename } from 'node:path'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { maxFileSize, openDatabase, orderFields, postMessage, ticketThread } from './db.mjs'

const help = `Nava operator console

Use the same DATA_DIR as the server. Run node server/operator.mjs with one command.

  orders                       List orders and customer contact information
  source ID NEW_PATH           Save a source document to a new file
  status ID STATUS             Set submitted, in_progress or cancelled
  deliver ID TRANSLATED_PATH   Attach a PDF, DOCX or TXT file and mark completed
  tickets                      List support tickets
  thread ID                    Read a support conversation
  reply ID "MESSAGE"           Answer a ticket (or pipe a message via stdin)
  close ID                     Close a ticket

Use order IDs for documents and ticket IDs for support. Uploaded files are untrusted.
Review them with isolated, up-to-date software. Protect downloaded documents.`

function run(db, command, id, arg) {
  if (command === 'orders') {
    return db
      .prepare(
        `SELECT orders.${orderFields}, users.name, users.email, users.phone
      FROM orders JOIN users ON orders.userId = users.id ORDER BY orders.id DESC`,
      )
      .all()
  }
  if (command === 'tickets') {
    return db
      .prepare(
        `SELECT tickets.id, createdAt, subject, status, users.name, users.email
      FROM tickets JOIN users ON tickets.userId = users.id ORDER BY tickets.id DESC`,
      )
      .all()
  }
  if (!id || !/^[1-9]\d*$/.test(id)) throw new Error('Provide a numeric ID. See --help.')
  if (['source', 'status', 'deliver'].includes(command)) {
    const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(id)
    if (!order) throw new Error('Order not found.')
    if (command === 'source') {
      if (!arg) throw new Error('Provide a destination file path.')
      const { source } = db.prepare('SELECT source FROM orders WHERE id = ?').get(id)
      writeFileSync(arg, source, { flag: 'wx', mode: 0o600 })
      return { id: order.id, saved: arg }
    }
    if (command === 'status') {
      if (!['submitted', 'in_progress', 'cancelled'].includes(arg))
        throw new Error('Invalid order status. See --help.')
      const updated = db
        .prepare(
          `UPDATE orders SET status = ? WHERE id = ? AND delivery IS NULL RETURNING ${orderFields}`,
        )
        .get(arg, id)
      if (!updated) throw new Error('This order has already been delivered.')
      return updated
    }
    if (!arg || !/\.(pdf|docx|txt)$/i.test(arg)) throw new Error('Provide a PDF, DOCX or TXT file.')
    const file = statSync(arg)
    if (!file.isFile() || !file.size || file.size > maxFileSize)
      throw new Error('Choose a non-empty file up to 10 MB.')
    return db
      .prepare(
        `UPDATE orders SET status = 'completed', deliveryName = ?, delivery = ?
      WHERE id = ? RETURNING ${orderFields}`,
      )
      .get(basename(arg), readFileSync(arg), id)
  }
  if (['thread', 'reply', 'close'].includes(command)) {
    const thread = ticketThread(db, id)
    if (!thread) throw new Error('Ticket not found.')
    if (command === 'thread') return thread
    if (command === 'reply') {
      const body = (arg ?? (process.stdin.isTTY ? '' : readFileSync(0, 'utf8'))).trim()
      if (!body || body.length > 4000 || body.includes('\0'))
        throw new Error('Provide a message with 1 to 4000 characters.')
      return postMessage(db, { ticketId: id, role: 'support', body })
    }
    db.prepare("UPDATE tickets SET status = 'closed' WHERE id = ?").run(id)
    return ticketThread(db, id)
  }
  throw new Error('Unknown command. See --help.')
}

const args = process.argv.slice(2)
if (!args.length || args[0] === '--help') {
  console.log(help)
} else {
  const db = openDatabase()
  try {
    if (args.length > 3) throw new Error('Too many arguments. See --help.')
    console.log(JSON.stringify(run(db, ...args), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  } finally {
    db.close()
  }
}
