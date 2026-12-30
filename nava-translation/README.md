# Nava

Nava is a bilingual web app for ordering English–Persian document translations. Customers can get an estimate before registration, select a plan, submit an order, download the result and exchange support messages. The language switch changes the interface and reading direction independently of the selected translation direction.

![Nava homepage with the document estimate form between illustrations of London and Isfahan](docs/homepage.png)

Staff manage translations through the bilingual control panel. Customers pay through a link assigned by staff to their specific order. Staff verify the transaction with the payment provider and update its status manually. Nava does not collect card data, transfer funds, issue refunds, send emails or generate translations.

## Run locally

Use Linux with Node.js 24.2 or newer, npm, Python 3, Poppler's `pdftotext` and util-linux's `prlimit`. On Debian or Ubuntu, the document tools come from `python3 poppler-utils util-linux`.

From this directory, run

```sh
npm ci
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). Create an account with the Sign up button. There are no default users. After changing React code, run `npm run build` and restart the server. It serves the matching server-rendered HTML, browser bundle and API from one origin. Rates, articles and site content can be published from the control panel without a rebuild.

The server defaults to `HOST=0.0.0.0`, `PORT=3000` and `DATA_DIR=./data`. Use `HOST=127.0.0.1` for local-only access. The SQLite database includes accounts, session hashes, tickets, contact messages, blog drafts and both source and delivered documents. Keep the data directory private and outside the served `dist` directory.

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

- **Overview** shows active orders, payments recorded as paid, account and ticket counts, missing payment links and recent activity.
- **Orders** lets staff inspect order details and consent, download originals, change order status and upload or replace translations. Uploading a translation marks the order completed and makes it available to the customer.
- **Payments** lets staff paste a dedicated HTTPS link from their payment provider. Select the order, verify the amount and payee, and save the link. A customer who has already submitted the order can refresh **Payment details** or reopen it through **My orders**. Customers can request a link through a ticket while they wait. Opening a link does not mark the order paid. Mark payments or refunds only after verifying them externally. Remove or disable stale links with the provider.
- **Customers** manages profile data, roles, suspensions and session revocation. Administrator access includes all customer documents, links and tickets.
- **Tickets** supports replies and closing or reopening threads. **Activity** shows the last 500 audit entries. The searchable lists offer CSV export. Keep exported data private.
- **Blog** starts with four English and Persian articles. Select an article or create one. Save a draft in either language, then complete both versions to publish. The last published version stays visible while you edit. Add section headings with `## ` and separate paragraphs with blank lines. Long articles have a linked contents list. Preview the page and the search snippet before publishing. The slug becomes permanent on first publication. Unpublish an article to remove it from public pages, the sitemap and both feeds. Only private articles can be deleted.
- **Contact inbox** receives messages from the public [Contact us page](http://localhost:3000/contact). Guests complete a one-use CAPTCHA. Mark messages new, read or resolved. **Reply by email** opens the staff member's mail app. Send the reply there. A visitor's email address is self-reported, so use an authenticated ticket to discuss order details.
- **Site settings** manages branding, accent color, announcements, homepage copy, pricing, registration, ordering, contact details, search settings, About us and website rules. Edit both languages as needed and select **Review changes → Publish**. Desktop and mobile previews illustrate the homepage.

### Connect direct chats

Under **Site settings → Social links**, enter the business WhatsApp number with its international country code or paste a direct `https://wa.me/…` link. For Telegram, enter the business username, `@username` or `https://t.me/username`. Choose an account that can receive messages. Check both destinations on the homepage and the contact page.

The server normalizes both chat links, removes query strings and rejects sharing endpoints. Blank chat fields hide their buttons. Add a public contact email to offer a mail link on Contact us. The contact form works independently. Set the Instagram profile URL to replace the generic Instagram link.

### Search visibility and launch

English pages start at `/` and their right-to-left Persian equivalents at `/fa`. Each has its own server-rendered title, description, canonical URL, language alternatives, structured data and social link preview. Public routes include `/english-to-persian`, `/persian-to-english`, `/blog`, `/blog/<slug>`, `/contact`, `/about` and `/rules`. Readers can browse published articles with JavaScript disabled. Signing in, ordering and sending a message require JavaScript.

1. Deploy the application at the root of a public HTTPS domain with a persistent data volume. Serve the Node app for page requests. The Vite output alone is a template. Preserve the public Host header through the reverse proxy and redirect alternative hosts and plain HTTP to the preferred HTTPS domain.
2. In **Site settings → SEO**, save the public HTTPS address. Customize the English and Persian homepage titles and descriptions or keep the defaults. The article editor uses each translation's own title and description. Search engines may rewrite these snippets.
3. Check `/robots.txt` and `/sitemap.xml` on the public domain. The production hostname must match the saved domain. An empty domain, local requests, preview hosts and mismatched hosts keep indexing disabled. API responses and missing pages are also excluded. Crawling controls are separate from sign-in and data access controls.
4. To use Google Search Console's HTML tag method for a URL-prefix property, paste the public verification tag's content value into the SEO field and publish. Verify ownership in Search Console, submit `/sitemap.xml` and inspect representative English and Persian URLs. Recheck coverage and Core Web Vitals after launch. A sitemap helps discovery but cannot guarantee inclusion or ranking.

The sitemap contains both language versions of each public page and published article. The latest 30 articles appear in `/feed.xml` and `/fa/feed.xml`. Publication updates HTML, search metadata, feeds and the sitemap together. The server compresses public text responses, supports conditional requests, and caches versioned assets. Use `node tests/cards.mjs` after a build to recapture the bundled social preview artwork in Chromium if its design changes, then rebuild and restart.

### Authentication and consent

Sign-up and sign-in use a server-issued, single-use image CAPTCHA with an English audio alternative. Codes expire in five minutes and accept Latin, Persian and Arabic digits. Challenges and rate limits live in the server process. Use a shared challenge and rate-limiting store if scaling to multiple servers.

Registration and order submission require explicit agreement to the current rules. The server records the accepted version and timestamp, retains previous rule text and rejects stale submissions. Existing historical accounts and orders remain without consent records until a relevant new action occurs. Review the initial bilingual terms, cancellation policy, privacy information and disclaimers with a qualified local adviser before launch.

## Estimates and rates

A guest upload goes to the server for word counting. The server stores the document only when an authenticated customer submits an order. The browser keeps an unfinished draft in memory during sign-in. Refreshing the page clears that draft.

Files must be at most 10 MiB. The reader accepts UTF-8 TXT, the main text of DOCX documents and PDFs with extractable text. Scans require OCR beforehand. Text extraction can omit images, headers and some embedded content. Both the estimate and order endpoints count words and calculate prices on the server.

| Plan | Sample USD per source word | Service |
| --- | ---: | --- |
| Standard | $0.05 | Translation and proofreading |
| Professional | $0.08 | Specialist translation with independent review |
| Express | $0.12 | Professional service with priority scheduling |

Use **Site settings → Service & pricing** to update rates. Prices in [shared/rates.js](shared/rates.js) are initial defaults in US cents for new installations. Existing orders keep their submitted total.

## Optional server console for orders and tickets

Run the operator tool only from a trusted server shell with access to the same `DATA_DIR`. Anyone with this access can read customer documents. Replace the sample IDs and paths with actual values.

```sh
node server/operator.mjs orders
node server/operator.mjs source 1 /private/work/source.docx
node server/operator.mjs status 1 in_progress
node server/operator.mjs deliver 1 /private/work/translation.docx
```

The source command requires a new file path. Open untrusted uploads in an isolated environment. Delivery attaches a PDF, DOCX or TXT file and marks the order completed. Customers can refresh My orders and expand the order to download it.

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

The tests use isolated temporary databases. `npm test` rebuilds both bundles and checks the public HTML, metadata, feeds, sitemap, draft privacy, indexing rules, chat validation, access controls and server workflows. The browser suite uses Playwright Core with an installed Chromium executable. It covers Persian uploads, price changes, CAPTCHA, consent, account access, payment link assignment, customer checkout, delivery, profile updates, tickets, publication of bilingual homepage changes, guest inquiries, inbox actions, direct chat links, article navigation with and without JavaScript and responsive RTL layouts. The browser test injects deterministic CAPTCHA digits only into its own server.

## Before accepting customer documents

- Confirm prices, service commitments and your operator workflow. Establish a privacy policy, file retention schedule and secure deletion process.
- Put the service behind HTTPS, set `SECURE_COOKIES=1`, configure request limits for base64 uploads (at least 15 MiB per request), and apply rate limits at the network edge. The built-in limiter uses the socket peer address so reverse proxies can group many customers together.
- Passwords are salted and hashed with scrypt. Sessions use opaque HttpOnly, SameSite cookies and expire after 30 days. Email ownership verification and self-service password recovery are not included.
- Use encrypted storage and tested backups. The SQLite database does not encrypt documents itself. Keep document parsers updated and isolate untrusted file processing before public deployment.
