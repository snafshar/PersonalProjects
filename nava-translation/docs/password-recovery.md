# Password recovery

Under **Sign in → Forgot password?**, enter the account email address and complete the security challenge. If eligible, the account receives a single-use code in its preferred email language. Enter the latest code in the recovery form with a new password of 12 to 128 characters. If the dialog was closed, choose **I already have a code**. The code expires after ten minutes.

A successful reset ends all sessions for that account and sends a security notice. Sign in again with the new password. Never share a password or recovery code with anyone, including support. If an unexpected reset notice arrives, contact support immediately using the website.

## Operator setup

1. Configure authenticated SMTP using the [mail settings](../README.md#email-notifications), including a single sender address in `MAIL_FROM`. Serve the application over HTTPS and set `SECURE_COOKIES=1`.
2. Set `MAIL_SITE_URL` to the canonical HTTPS origin on the server. Recovery ignores the request host and the editable SEO address. Set secrets in the server environment or a secret manager and keep them out of source control.
3. Independently verify administrative identities and ownership of their account mailboxes. Registration records a self-reported address. List only approved administrator mailboxes in `RECOVERY_ADMIN_EMAILS`, separated by commas. An absent or empty list disables all administrator email recovery. Ordinary customer recovery remains available. Remove obsolete entries when changing staff roles or mailboxes.
4. Restart the server. Check **Control panel → Email notifications** for the configuration status. Confirm delivery with a controlled mailbox before launch. The operational order and ticket switches and per-user alert preferences do not disable security emails. A configuration check cannot determine inbox delivery.

If the SMTP or origin settings are missing, the recovery form directs users to support. The server never displays a code to staff or provides a fallback password. If the mailbox is inaccessible or privileged recovery is disabled, verify the account owner's identity independently before any administrative intervention.

## Controls and operations

- Requests require a fresh CAPTCHA. Unknown, suspended, throttled and ineligible accounts receive the same public request response as eligible accounts. Delivery is asynchronous. Mail provider errors are logged without message content and invalidate the code. Request another code after the cooldown.
- The server allows one request per eligible account per minute, up to three in an hour. A code is invalid after five unsuccessful guesses, ten minutes, a replacement code, or a change to the account email, password, role or suspension state. The account request limit also applies by connection address. Use trusted ingress controls to limit distributed abuse and avoid logging request bodies.
- Each code uses 80 random bits. Only a digest and expiry, rate and attempt information are kept in the database. Codes do not appear in URLs, notification queues, activity logs or table exports. Restoring an encrypted backup clears pending recovery records and sessions.
- Reset completion rechecks eligibility and the code under a database write lock, writes a fresh salted scrypt verifier and revokes sessions in one transaction. Two simultaneous submissions cannot both succeed.
- Run `npm run build`, then `node --test server/recovery.test.mjs` and `node tests/recovery.mjs` to exercise temporary accounts and a mock mailer. The browser test requires Chromium.
