# Managing Nava data

Open **Control panel → Database** as an administrator. Choose a collection, search by text or ID, and expand a record. **Manage** opens the corresponding workflow, such as Customers, Orders, Payments or Site settings. Use the record's download links for the original, translation or certificate. The interface supports English and Persian.

A signed-in administrator can browse records. Changing data or downloading a CSV or full backup requires the administrator's current password. If another user has changed a record, refresh and check it before retrying. Destructive actions also require typing the displayed action and record number. Check your retention policy first. Deletions affect the current database, and older backups may still contain the data.

## Common tasks

- **Accounts** lets staff create a customer without granting administrator access or recording consent. Confirm the address, use a unique password and hand it over privately. Manage profile and access in Customers. Suspend an account before deleting it. Administrator accounts and accounts with dependent history are protected. End another user's session from **Sign-in sessions**.
- **Custom proposals** lets staff offer a quote. Enter the agreement, languages, USD total, turnaround, target date in your local time, preferred currency and certificate requirement. The customer reviews the terms and accepts the current rules before an order is created. Assign a compatible payment link in Payments after confirming the settlement amount. A quote alone never collects payment.
- **Orders & files** supports permanent removal of source and delivery files, the certificate PDF, filenames, order notes and revised estimate explanations after closure. Linked proposal files are cleared too. The receipt, consent, proposal terms and price history remain. Delivery can no longer be changed. Only cancelled unpaid standalone orders without dependent history are eligible for record deletion.
- **Tickets** lets staff start a support thread for an active account. An optional order must belong to that customer. Close the ticket before deleting it or individual messages. Deleting a ticket removes the entire thread. **Contact inbox** supports adding an inquiry, editing its subject and status, and deleting it after resolution.
- **Blog articles** must be unpublished before deletion. **Email log** lets staff cancel queued notifications or remove finished entries. An email already being sent cannot be recalled here.
- Payment history, accepted terms, rules versions and activity logs have no direct row editor. Use the payment and refund workflows for reconciliation. The activity log records protected changes and export requests. When an eligible record with consent is deleted, its record ID, rules version and acceptance time remain in the activity log.

## Export and recovery

**Export CSV** downloads every matching row in the selected collection, including matches beyond the current page. The CSV excludes files, login secrets and provider URLs. It may still contain sensitive messages, contact information and payment references. Store it privately. Use an encrypted backup for disaster recovery.

1. Select **Encrypted backup** and enter a separate strong passphrase of at least 20 characters. Repeat it, enter your administrator password and type `BACKUP`. Store the downloaded `.nava` file and passphrase separately. Losing the passphrase makes recovery impossible. The backup includes private files, password verifiers and settlement records. Server environment variables and SMTP credentials require separate secure storage.
2. On a trusted host with Node.js 24.2 or newer, restore into a new private directory. Supply the passphrase from a protected file or pipe. The destination file must be absent.

   ```sh
   umask 077
   mkdir /private/recovery
   node server/restore-data.mjs /private/backup.nava /private/recovery/nava.sqlite < /private/passphrase-file
   ```

3. Recovery checks archive authentication, database integrity and foreign keys. It clears old sessions, disables notifications and skips emails that were queued or sending. The restored SQLite file contains plaintext data. Keep it on protected storage outside the public web directory.
4. Verify the recovered database in isolation. Reconcile activity since the backup, including orders, payment links, provider settlements and refunds. Stop the service and preserve a separate copy of the current data directory before switching `DATA_DIR` to the verified recovery directory. Confirm admin login and customer records before reopening access and enabling mail.
