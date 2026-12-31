import { readFileSync } from 'node:fs'
import { recoverBackup } from './data-backup.mjs'

// Read the passphrase from a pipe or protected file, never the command line.
const [, , source, target] = process.argv
if (!source || !target || process.stdin.isTTY) {
  console.error('Usage: node server/restore-data.mjs backup.nava NEW/nava.sqlite < passphrase-file')
  process.exitCode = 1
} else {
  try {
    const secret = readFileSync(0, 'utf8').replace(/\r?\n$/, '')
    await recoverBackup(source, target, secret)
    console.log(
      'Recovered and verified. Old sessions were cleared and notifications disabled. Reconcile payments before reopening the service.',
    )
  } catch (error) {
    console.error(
      error.code === 'EEXIST'
        ? 'Destination exists. Choose a new path.'
        : 'Recovery failed. Check the archive, passphrase and destination.',
    )
    process.exitCode = 1
  }
}
