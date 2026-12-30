# Nava

Nava is a bilingual web app for ordering English–Persian document translations. Customers can get an estimate before registration, select a plan, submit an order, download the result and exchange support messages. The language switch changes the interface and reading direction independently of the selected translation direction.

![Nava homepage with the document estimate form between illustrations of London and Isfahan](docs/homepage.png)

A human operator fulfills orders using the server console. The app does not generate translations, collect payments or send email.

## Run locally

Use Linux with Node.js 24.2 or newer, npm, Python 3, Poppler's `pdftotext` and util-linux's `prlimit`. On Debian or Ubuntu, the document tools come from `python3 poppler-utils util-linux`.

From this directory, run

```sh
npm ci
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). Create an account with the Sign up button. There are no default users. After changing React code or prices, rebuild the frontend and restart the Node server.

The server serves the Vite build and the API from the same origin. It defaults to `HOST=0.0.0.0`, `PORT=3000` and `DATA_DIR=./data`. Use `HOST=127.0.0.1` for local-only access. The SQLite database includes accounts, session hashes, tickets and both source and delivered documents. Keep the data directory private and outside the served `dist` directory.

### Docker

```sh
docker build -t nava-translation .
docker run --name nava -p 127.0.0.1:3000:3000 -v nava-data:/data nava-translation
```

The named volume persists the database. For console commands in a running container, prefix the Node command with `docker exec nava`. File paths refer to the container filesystem.

## Estimates and rates

A guest upload goes to the server for word counting. The server stores the document only when an authenticated customer submits an order. The browser keeps an unfinished draft in memory during sign-in. Refreshing the page clears that draft.

Files must be at most 10 MiB. The reader accepts UTF-8 TXT, the main text of DOCX documents and PDFs with extractable text. Scans require OCR beforehand. Text extraction can omit images, headers and some embedded content. Both the estimate and order endpoints count words and calculate prices on the server.

| Plan | Sample USD per source word | Service |
| --- | ---: | --- |
| Standard | $0.05 | Translation and proofreading |
| Professional | $0.08 | Specialist translation with independent review |
| Express | $0.12 | Professional service with priority scheduling |

Configure the rates in [shared/rates.js](shared/rates.js) in whole US cents. The example price assertions in the tests should change with the rates.

## Fulfill orders and answer tickets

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
npm run build
CHROMIUM=/usr/bin/chromium npm run test:browser
```

The tests use isolated temporary databases. The browser suite uses Playwright Core with an installed Chromium executable. It covers a Persian upload, price changes, sign-up, checkout, fulfillment, downloads, profile updates, tickets, sign-in, session persistence and responsive RTL layouts.

## Before accepting customer documents

- Confirm prices, service commitments and your operator workflow. Establish a privacy policy, file retention schedule and secure deletion process.
- Put the service behind HTTPS, set `SECURE_COOKIES=1`, configure request limits for base64 uploads (at least 15 MiB per request), and apply rate limits at the network edge. The built-in limiter uses the socket peer address so reverse proxies can group many customers together.
- Passwords are salted and hashed with scrypt. Sessions use opaque HttpOnly, SameSite cookies and expire after 30 days. Email ownership verification and self-service password recovery are not included.
- Use encrypted storage and tested backups. The SQLite database does not encrypt documents itself. Keep document parsers updated and isolate untrusted file processing before public deployment.
