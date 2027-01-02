# Nava 2.3

Nava accepts document translation requests between any two languages. The default interface is English. The globe offers English, French, Italian, Spanish, Arabic, Russian, Simplified Chinese, Japanese, Hindi, Persian and German. Arabic and Persian use a right-to-left layout. Customers can estimate price and turnaround before registration, order a fixed plan or request a Custom quote, download their files and exchange support messages. The language switch changes the interface and reading direction independently of the selected translation direction.

![Nava homepage with the document estimate form between illustrations of Rome and Barcelona](docs/homepage.png)

[Mobile homepage preview](docs/homepage-mobile.png)

Staff manage translations through the same multilingual control panel. Customers pay through a link assigned by staff to their specific order. Staff verify the transaction with the payment provider and update its status manually. Nava can send transactional email through your SMTP provider. It does not collect card data, transfer funds, issue refunds or generate translations.

## Interface, documents and billing

The page URL selects the interface. The two document selectors start at Italian → Spanish on the homepage. The billing selector starts in euros. Select IRR only for a domestic order from Iran. The document language never determines residency or payment eligibility. Changes to the interface keep in-progress uploads, notes, language choices, payment preference and account location. Review consent again after a language change. An unfinished draft lives in that browser tab and is lost on a full reload.

English and Persian remain the publishing languages of the article editor and the two editable policy sources. The nine additional About and rules translations come from [shared/policies](shared/policies). The server and consent dialog only use these when the displayed source exactly matches the shipped wording. A changed policy immediately falls back to the new source. The English rules remain available below each reference translation. Have counsel review the wording and translations before relying on them for a jurisdiction. Publish updates to the applicable signed text through Site settings so version history and new-consent checks stay intact.

Interface copy lives in [shared/messages.js](shared/messages.js) and the separately loaded [staff dictionary](src/adminMessages.js). The order of translation columns is defined by `messageLocales`. Preserve placeholders when editing. Keep server-side authored payment replies, recovery emails and lifecycle messages in sync with interface changes. Persisted ticket messages, provider references and original customer content stay in their original language. The additive migration uses `users.preferredLocale` and `tickets.interfaceLocale` for new choices while retaining the previous English and Persian columns. Existing preferences and past documents are preserved.

## Language-based pricing

New plan prices and staff quotes use a **euro** base. Customers can propose an optional budget in their selected payment currency. Euro budgets are stored as cents and domestic budgets as whole rials. The two fields are independent and only the active one is submitted. The Standard, Professional, Express and Premium base prices start at €0.05, €0.08, €0.12 and €0.16 per readable source word. These are new euro prices. The update carries forward the numerical plan settings without assuming a market exchange rate.

In **Control panel → Site settings → Language pricing**, select the source and destination and adjust either percentage or set a special rate for just that direction. Use whole percentages from 25 to 500. A direction-specific override replaces both percentages, so 100% can be used to return one direction to the plan’s base rate. Editing the opposite direction is independent. A Custom project with a file shows the Standard reference for that pair while its actual quote is agreed separately.

| Default language group | Percentage when selected as source or target |
| --- | ---: |
| Chinese (including configured Chinese varieties), Japanese, Korean | 120% |
| Arabic (including configured Arabic varieties), Hebrew, Thai, Vietnamese | 110% |
| Unlisted languages and dialects | 125% |
| Other catalogue entries | 100% |

These are editable starting prices. For 1,000 Standard words, English to Persian costs €50, French to Japanese costs €60 and Japanese to Arabic costs €66. A 150% override for Japanese to Arabic sets that example to €75. The server counts the source again, applies the percentages to the entire order in integer arithmetic and rounds once to cents, half up, with a one-cent minimum for a nonempty order. Each submitted fixed-plan order stores the original calculation. Rate changes leave past orders intact. A stale price must be reviewed before submission.

## Version 2

- Search by the current interface language, English, Persian, native name or language code. The [catalogue](shared/languages.js) includes 346 languages and variants. Customers can type an unlisted language or dialect on either side. **Site settings → Languages** controls the catalogue and unlisted requests. Check actual availability before committing to a job. Existing orders keep their languages if the selection later changes.
- The cream homepage pairs the two languages with illustrated postage stamps. There are 32 landmark illustrations, some shared by regional variants. Other languages get a globe stamp with their name and initial. Blog articles stay in the standalone journal.
- Document counts use Unicode word segmentation. Changing the source after upload refreshes the count, price and time. The server independently checks the file and terms when the customer submits.
- The rules explain that AI may be used for up to 100% of translation unless the customer limits or prohibits it in the notes. Read those instructions before accepting work or assigning a payment link. The ordering application does not send documents to an AI service. The translation team is responsible for respecting the agreed limits.
- If the scope, AI limits or language pair change the estimate, use **Orders → Propose a different price or delivery time**. Enter the full revised price in the displayed base currency, hours and reason. Customers review the latest offer in **Payment details**. An open or declined revision pauses checkout. Acceptance records the current rules version and updates the total. Only then can staff assign a payment link. For Custom, agree on the scope and price in **Custom proposals**.
- **Control panel → Database** supports record search, record creation, protected editing and deletion, scoped CSV downloads and encrypted recovery copies. See [data management and recovery](docs/database.md).

### Upgrading from a previous version

The `nava-v1`, `nava-v2`, `nava-v2.1` and `nava-v2.2` tags preserve earlier releases. Before upgrading, stop writes and take a verified SQLite snapshot with the SQLite backup API or the CLI's `.backup` command. Keep it outside the repository and web root. Try the upgrade on a private copy first. Install dependencies, run the build, then start with the correct `DATA_DIR`. The migration checks foreign keys before committing, expands language storage, preserves user roles, existing orders and historical consent, and adds a new bilingual rules version. Review any customized copy and confirm site settings, administrator access, order history and file downloads before opening to traffic.

To roll back, stop the service, preserve the current database separately, then use the previous release with a copy of the pre-upgrade snapshot in a clean data directory. Reconcile any activity after the snapshot, including provider transactions and payment links. Use a matching snapshot for the older version.

## Run locally

Use Linux with Node.js 24.2 or newer, npm, Python 3, Poppler's `pdftotext` and util-linux's `prlimit`. The multilingual certificate renderer uses the system Python, GdkPixbuf, SVG loader and fonts with coverage for the requested scripts. On Debian or Ubuntu, install `python3 python3-gi gir1.2-gdkpixbuf-2.0 librsvg2-common fonts-noto-core fonts-noto-cjk poppler-utils util-linux`. Add fonts for any other scripts you serve.

From this directory, run

```sh
npm ci
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). Create an account with the Sign up button. There are no default users. After changing React code, run `npm run build` and restart the server. It serves the matching server-rendered HTML, browser bundle and API from one origin. Rates, articles and site content can be published from the control panel without a rebuild.

The server defaults to `HOST=0.0.0.0`, `PORT=3000` and `DATA_DIR=./data`. Use `HOST=127.0.0.1` for local-only access. The SQLite database includes accounts, session hashes, tickets, contact messages, blog drafts, proposals, quotes, source and delivered documents, and certificates. Keep the data directory private and outside the served `dist` directory.

### Docker

```sh
docker build -t nava-translation .
docker run --name nava -p 127.0.0.1:3000:3000 -v nava-data:/data nava-translation
```

The named volume persists the database. For console commands in a running container, prefix the Node command with `docker exec nava`. File paths refer to the container filesystem.

## Set up the control panel

![Control panel with illustrative test data](docs/control-panel.png)

1. Register the account that will administer this installation. The app does not grant administrator permissions automatically. Existing account and document data are migrated when the server starts.
2. From a trusted server shell, run `node server/operator.mjs users`. Verify the account owner's identity independently. Registration email addresses are self-reported.
3. Run `node server/operator.mjs grant-admin ID` with that verified numeric ID, using the same `DATA_DIR` as the server. This revokes all current sessions for the promoted user.
4. Sign in again and select **My account → Control panel** or visit [the local dashboard](http://localhost:3000/#account/admin). Use `revoke-admin ID` to remove administrator access. The last active administrator cannot be demoted.

### Daily operations

- **Overview** shows active orders, paid totals by currency, account and ticket counts, missing payment links and recent activity.
- **Orders** lets staff inspect order details and consent, download originals, change order status and upload or replace translations. Uploading a translation marks the order completed and makes it available to the customer.
- **Custom proposals** lets staff review private requests, download an attached document, decline a request or send and revise a quote. Enter the total in the proposal’s base currency (EUR for new proposals) and the expected turnaround in hours. Confirm the scope and whether a certificate is included. Customers can review the latest quote under **My account → Custom proposals**. Acceptance creates one order and opens its payment page. A request without an attachment can be quoted on scope alone. Arrange a secure transfer of the required documents before starting work.
- **Payments** lists orders awaiting a link or verification and records full payments and refunds. Follow the [payment workflow](#payments-and-reconciliation) below.
- **Customers** manages profile data, roles, suspensions and session revocation. Administrator access includes all customer documents, links and tickets.
- **Tickets** shows the shared staff inbox, priority, unread counts, related orders and conversations. Staff can answer, close or reopen a thread. Customers can close a resolved issue or reopen it with a new reply. Ticket content stays inside the account. A notification can direct recipients to the private thread.
- **Activity** shows the last 500 audit entries. The searchable lists offer CSV export. Keep exported data private.
- **Blog** starts with fourteen articles in English and Persian. The ten new guides cover ecommerce, AI translation checks, certification, app localization, OCR privacy, subtitles, word counting, academic transcripts, multilingual SEO and invoices. Installation preserves edited articles and existing drafts. Unpublishing or deleting an article also removes it from related reading suggestions. Select an article or create one. Save a draft in either language, then complete both versions to publish. The last published version stays visible while you edit. Add section headings with `## ` and separate paragraphs with blank lines. Long articles have a linked contents list. Preview the page and the search snippet before publishing. The slug becomes permanent on first publication. Unpublish an article to remove it from public pages, the sitemap and both feeds. Only private articles can be deleted.
- **Contact inbox** receives messages from the public [Contact us page](http://localhost:3000/contact). Guests complete a one-use CAPTCHA. Mark messages new, read or resolved. **Reply by email** opens the staff member's mail app. Send the reply there. A visitor's email address is self-reported, so use an authenticated ticket to discuss order details.
- **Site settings** manages branding, accent color, announcements, homepage copy, pricing, registration, ordering, contact details, search settings, About us and website rules. Edit both languages as needed and select **Review changes → Publish**. Desktop and mobile previews illustrate the homepage.

### Euro and Iran domestic checkout

The default payment currency is EUR. Customers ordering from Iran choose Iranian rial (IRR) in the payment currency selector. Estimates, plan comparisons, budget fields and payment help follow this choice. Translation direction, website language and IP address do not choose a payment method. The choice is locked to the order. For an incorrect selection, contact support before payment, cancel the unpaid order and resubmit it with the correct location.

1. **Outside Iran** the full total is payable in EUR. Where supported, create a PayPal invoice billed in EUR for the exact order amount. Use a single-use HTTPS payment link that only the intended payer should receive. Another compatible euro payment provider can also be used. Never paste an account home page, personal transfer page or open-amount link.
2. **Orders from Iran** use a compatible domestic provider in whole Iranian rials. Confirm availability, applicable requirements and domestic bank-card support before assigning a link. PayPal is excluded from this route. Review the unit carefully. Ten rials equal one toman. If the provider accepts only whole tomans, the rial total must divide by ten exactly.
3. In **Site settings → Currencies**, leave the rial rate empty for an individual quote or enter the current number of rials per euro. An empty rate never generates a conversion. Enter the exact rial total in Payments when assigning the link. A published rate converts the euro total to the nearest whole rial, half up. Disabling domestic checkout blocks new link assignment and redirects but allows inquiries, verification and refunds.
4. Rate updates leave a linked amount intact. To requote, first revoke the old link with the provider and remove it from Nava, then use a fresh link. Prices and currency preferences alone cannot initiate payment.

Earlier orders and proposals retain their USD base amounts. The upgrade keeps issued links and historical payments in their original currencies. An open order without a link or payment and a pending proposal outside Iran move to EUR settlement. The former preference is stored in `priorPaymentCurrency`. For any unlinked legacy order staff must quote an exact EUR or domestic IRR amount against the historical USD price. Review it with the customer before collecting payment. Historic rates never serve as rates per euro. The new rules create a new consent version without changing historical acceptance.

### Payments and reconciliation

1. On a submitted order, use **Accept order** when the team can undertake the work. Check the order number, customer, base price and exact settlement amount, currency and method. Create a dedicated, single-use HTTPS payment link with your payment provider. In **Payments**, select that order, paste the link and choose **Save changes**. Verify the destination carefully. Nava cannot check the amount configured on an external checkout page.
2. The customer uses **My orders → Payment details**. **Request payment link** opens one private support thread for that order. Assigning the link closes that request and leaves a notice in the conversation. Replies after closure reopen the conversation as an ordinary payment question. Keep links out of ticket messages.
3. **Pay now** checks the signed-in order owner, current order version and payment state before redirecting. The provider handles payment. A customer who has paid can select **I already paid** and send a transaction reference. This pauses checkout while staff review it. Never request card details, passwords or one-time codes.
4. Check the transaction directly with the provider. Match the customer, order, currency, amount and final settlement status. Choose **Confirm payment**, enter the exact amount and unique provider transaction ID, check the verification box and confirm. Opening checkout or reporting a transaction cannot mark the order paid. Work and file delivery require recorded payment.
5. For an unmatched report, check for pending or duplicate charges before choosing **Unable to verify**. Explain the issue in the customer-visible field. This permits checkout again if the currency remains enabled. Use a private ticket to investigate discrepancies. Staff can replace or remove an unpaid link outside review. Disable old links and sessions at the provider as well, including on cancellation.
6. Issue any refund with the provider first. To record a completed full refund, choose **Record full refund** and verify the full amount and distinct refund reference. This cancels undelivered work. Previous deliveries remain available. Payment and refund entries are final. Customers can review the history and print their receipt in **Payment details**.

This integration supports one full payment and one full refund in the assigned currency per order, without provider API keys, webhooks or automatic settlement. Partial payments, partial refunds and chargebacks need manual investigation and separate reconciliation. Store provider references securely. The built-in checks cannot independently establish whether funds moved. Keep backups private.

**Reporting** groups paid totals by settlement currency and omits refunded orders from active receipts. Exported `price` uses `baseCurrency`. A fixed order’s `pricingSnapshot` captures the original base cents, language factors, per-word price and euro total in cents. `paymentMinor` is the exact locked integer in the currency identified by `paymentCurrency`. EUR uses cents and IRR uses whole rials. Historical records retain the precision of their payment currency. A blank `paymentMinor` means no amount has been locked. The payment timeline retains prior terms after a link is removed. The database upgrade preserves older links, records historical USD balances in cents and adds a bilingual rules version without retroactive acceptance. Back up the database first and review custom terms for consistency.

### Email notifications

The application starts with sending switched off. **Control panel → Email notifications** provides customer and staff previews in all eleven interface languages before connection. No API keys or SMTP credentials are stored in the control panel. Configure the server privately through its environment or secret manager and restart it.

| Variable | Required configuration |
| --- | --- |
| `SMTP_HOST` | Authenticated SMTP server hostname |
| `SMTP_PORT` | Defaults to 587 with required STARTTLS. Port 465 uses implicit TLS. Other ports require STARTTLS. |
| `SMTP_USER`, `SMTP_PASS` | Provider login and secret, available only to the server process |
| `MAIL_FROM` | A single approved sender mailbox without a display name |
| `MAIL_SITE_URL` | Trusted HTTPS origin for account links, with no path, credentials or query. Defaults to the configured public site URL. |

Verify your sender domain and provider policies, including SPF, DKIM and DMARC. Check that the account URL is reachable by intended recipients. Use **Send test email** to test your own authenticated administrator mailbox, inspect the delivery log, and enable notifications and the desired event groups. Existing events are never replayed on initial activation. The contact inbox still uses a staff email client for direct replies to guests.

- Customers and active admins can change their email language and turn alerts off under **Personal information**. Existing accounts default to English. New accounts start in the sign-up language. An admin who also owns an order receives a single customer message for that event.
- Events include order receipt and staff acceptance, progress, pauses, cancellation, reopening, delivery and replacements, revised estimates and responses, payment links, reports, reviews, verification and refunds, Custom proposals and quotes, and ticket updates. Buttons lead to authenticated pages. Email excludes uploaded files, notes, payment URLs, amounts, provider references and ticket bodies. Verify account email ownership independently before enabling sensitive communications.
- SQLite queues events in the same transaction as the change. The running web process checks the queue every five seconds, revalidates account access and suppresses obsolete checkout invitations. It retries transient failures after 1, 5, 30 and 120 minutes. Each message keeps its ID across attempts. An interrupted send can be retried after a three-minute lease. SMTP acceptance cannot guarantee inbox delivery or exactly-once receipt if the connection drops. Investigate failures before using **Retry**. A stopped or sleeping server sends only when running again.
- The control panel shows masked recipients and the latest 100 records. The queue stores references, delivery metadata, a masked address and an address fingerprint. Apply your retention policy to the database and its backups. Never commit environment files or customer data.

### Support inbox

Customers can open a ticket from a specific order or from **Support tickets → New ticket**. Choose a category, related order when relevant, and priority. Both customer and staff views support search and status filters. A staff reply normally sets the ticket to **Answered**. A customer reply returns it to **Open**. Opening a conversation marks that revision read for the viewer. Staff share read state. A newer message prevents a stale reply or status update from overwriting the thread. Review the latest conversation before resubmitting a draft.

The database upgrade keeps previous conversation text and order balances. It associates an earlier built-in link request only when its original wording, open state, single customer message and order owner all match. Older payments keep their existing status without inventing transaction references or dates.

### Connect direct chats

Under **Site settings → Social links**, enter the business WhatsApp number with its international country code or paste a direct `https://wa.me/…` link. For Telegram, enter the business username, `@username` or `https://t.me/username`. Choose an account that can receive messages. Check both destinations on the homepage and the contact page.

The server normalizes both chat links, removes query strings and rejects sharing endpoints. Blank chat fields hide their buttons. Add a public contact email to offer a mail link on Contact us. The contact form works independently. Set the Instagram profile URL to replace the generic Instagram link.

### Search visibility and launch

English starts at `/`. The additional interface paths are `/fr`, `/it`, `/es`, `/ar`, `/ru`, `/zh`, `/ja`, `/hi`, `/fa` and `/de`. Chinese pages declare `zh-Hans`. Home, About and Contact have localized server-rendered titles, descriptions, canonical URLs, language alternatives, structured data and social previews. The journal and legacy language guides retain the languages of the published articles. Extra interface variants of these pages and the reference translations of the rules have an English canonical URL and stay out of the index. Public routes include `/english-to-persian`, `/persian-to-english`, `/blog`, `/blog/<slug>`, `/contact`, `/about` and `/rules`. Readers can browse published articles with JavaScript disabled. Signing in, ordering and sending a message require JavaScript.

1. Deploy the application at the root of a public HTTPS domain with a persistent data volume. Serve the Node app for page requests. The Vite output alone is a template. Preserve the public Host header through the reverse proxy and redirect alternative hosts and plain HTTP to the preferred HTTPS domain.
2. In **Site settings → SEO**, save the public HTTPS address. Customize the English and Persian homepage titles and descriptions or keep the defaults. The article editor uses each translation's own title and description. Search engines may rewrite these snippets.
3. Check `/robots.txt` and `/sitemap.xml` on the public domain. The production hostname must match the saved domain. An empty domain, local requests, preview hosts and mismatched hosts keep indexing disabled. API responses and missing pages are also excluded. Crawling controls are separate from sign-in and data access controls.
4. To use Google Search Console's HTML tag method for a URL-prefix property, paste the public verification tag's content value into the SEO field and publish. Verify ownership in Search Console, submit `/sitemap.xml` and inspect representative English and Persian URLs. Recheck coverage and Core Web Vitals after launch. A sitemap helps discovery but cannot guarantee inclusion or ranking.

The sitemap lists all eleven versions of Home, About and Contact, plus the English and Persian articles, rules and language guides. The latest 30 articles appear in `/feed.xml` and `/fa/feed.xml`. Publication updates HTML, search metadata, feeds and the sitemap together. The server compresses public text responses, supports conditional requests, and caches versioned assets. Use `node tests/cards.mjs` after a build to recapture the bundled social preview artwork in Chromium if its design changes, then rebuild and restart.

### Authentication and consent

[Password recovery](docs/password-recovery.md) uses one-time email codes that expire in ten minutes. Configure SMTP and an explicit `MAIL_SITE_URL` for security messages, independently of order notifications. Only allow independently verified administrator addresses in `RECOVERY_ADMIN_EMAILS`. Security codes are never sent through the notification queue. Successful resets revoke prior sessions.

Sign-up and sign-in use a server-issued, single-use image CAPTCHA with an English audio alternative. Codes expire in five minutes and accept Latin, Persian and Arabic digits. Challenges and rate limits live in the server process. Use a shared challenge and rate-limiting store if scaling to multiple servers.

Registration, fixed-plan orders, Custom proposals and quote acceptance each require explicit agreement to the current rules. The server records the accepted version and timestamp, retains previous rule text and rejects stale submissions. The upgrade preserves earlier consent records and leaves any missing historical consent blank. Review the initial bilingual terms, cancellation policy, privacy information and disclaimers with a qualified local adviser before launch.

## Plans and turnaround

Guest uploads go to the server for counting. A document is stored when a signed-in customer submits an order or a proposal. The browser keeps an unfinished draft in memory during sign-in. Refreshing the page clears that draft.

Files must be at most 10 MiB. The reader accepts UTF-8 TXT, the main text of DOCX documents and PDFs with extractable text. Scans require OCR beforehand. Text extraction can omit images, headers and some embedded content. The server recounts the submitted file and checks the selected terms before placing an order.

| Plan | Base EUR per source word | Minimum hours | Words per 24 hours | Service | Nava certificate |
| --- | ---: | ---: | ---: | --- | --- |
| Standard | €0.05 | 24 | 2,000 | Translation and proofreading | No |
| Professional | €0.08 | 36 | 1,500 | Specialist translation and independent review | Yes |
| Express | €0.12 | 8 | 3,000 | Specialist and reviewer with priority scheduling | Yes |
| Premium | €0.16 | 48 | 1,200 | Specialist review and a project terminology glossary | Yes |
| Custom | Per quote | Per quote | Per quote | Urgent or organizational requests | Per quote |

The homepage starts with Italian to Spanish and the Standard plan. The globe changes the interface without changing the order, currency or translation languages. The two older service URLs still open their specific directions. The price uses the readable word count and the rate for that plan and language pair. Estimated hours are the greater of the minimum and the word count multiplied by 24 and divided by daily capacity, rounded up. Time starts when payment is confirmed and all files and instructions have arrived. Confirm fixed deadlines separately. With an attachment, Custom shows a Standard reference while staff assess the project. A customer’s budget and requested deadline are proposals.

Use **Site settings → Service & pricing** to adjust rates, minimum hours, daily capacity and certificate availability. Defaults live in [shared/rates.js](shared/rates.js). Submitted orders retain their agreed terms. Back up the SQLite database before upgrading. The first start upgrades the three-plan schema in a transaction, retains existing rates and adds a version of both languages of the rules. Staff-edited rules receive the new clauses as an addendum. Review any earlier custom wording for consistency.

### Delivery and certificates

For Premium, include the glossary in the translated file. When staff deliver an eligible translation through Orders or the operator console, Nava creates a bilingual PDF and stores it with the delivery. The customer and authorized administrators can download it from the order. Replacing the translation issues a new reference. Each PDF identifies the delivered bytes with a SHA-256 digest. Pre-upgrade orders keep their original terms without a retroactive certificate.

The certificate documents Nava’s translation service. It carries no sworn, governmental or notarial authority. Ask customers to check their recipient’s requirements before ordering. The template uses the bundled fonts and logo. To rebuild it after design changes, run `node tests/certificate-template.mjs` with Chromium installed and rerun the tests. Production delivery requires no browser.

## Optional server console for orders and tickets

Run the operator tool only from a trusted server shell with access to the same `DATA_DIR`. Anyone with this access can read customer documents. Replace the sample IDs and paths with actual values.

```sh
node server/operator.mjs orders
node server/operator.mjs source 1 /private/work/source.docx
node server/operator.mjs status 1 in_progress
node server/operator.mjs deliver 1 /private/work/translation.docx
```

The source command requires a new file path. Open untrusted uploads in an isolated environment. After staff verify payment in the control panel, delivery attaches a PDF, DOCX or TXT file and marks the order completed. Customers can refresh My orders and expand the order to download it.

```sh
node server/operator.mjs tickets
node server/operator.mjs thread 1
node server/operator.mjs reply 1 "Your translation is ready in My orders."
node server/operator.mjs close 1
```

Customers can reopen a closed ticket by replying. Use `node server/operator.mjs --help` for the full command list.

## Tests

```sh
npm test
CHROMIUM=/usr/bin/chromium npm run test:browser
```

The tests use isolated temporary databases. `npm test` rebuilds both bundles and checks the public HTML, metadata, feeds, sitemap, draft privacy, indexing rules, chat validation, access controls and server workflows. The locale tests check message completeness, placeholder consistency, translated policy matches, and alternate language links. The browser suite uses Playwright Core with an installed Chromium executable. It covers all five plans, Persian uploads, price and time changes, proposal review and acceptance, private certificates, CAPTCHA, consent, account access, payment link assignment, private checkout redirects, EUR, IRR and historical settlement test cases, payment verification, full refunds, simulated email delivery and retries, delivery, profile updates, ticket replies and reopening, publication of bilingual homepage changes, guest inquiries, inbox actions, direct chat links, article navigation with and without JavaScript and responsive RTL layouts. The browser test injects deterministic CAPTCHA digits only into its own server. Additional scenarios cover all eleven interfaces on mobile, language switches during checkout, localized payment tickets, multilingual language search, unlisted pairs, source changes, language availability, customer approval of revised charges, stale terms, database actions and protected downloads. Test mailers and example payment links keep the suite independent of external providers.

## Before accepting customer documents

- Confirm prices, service commitments and your operator workflow. Establish a privacy policy, file retention schedule and secure deletion process.
- Put the service behind HTTPS, set `SECURE_COOKIES=1`, configure request limits for base64 uploads (at least 15 MiB per request), and apply rate limits at the network edge. The built-in limiter uses the socket peer address so reverse proxies can group many customers together.
- Passwords are salted and hashed with scrypt. Sessions use opaque HttpOnly, SameSite cookies and expire after 30 days. Email addresses are self-reported at registration. Follow the [password recovery setup](docs/password-recovery.md) to enable email reset codes.
- Use encrypted storage and tested backups. The SQLite database does not encrypt documents itself. Keep document parsers updated and isolate untrusted file processing before public deployment.
