# Nuked

Use Node 22.18+ and Chrome. Run `npm ci`, `npm run build`, then `npm start`. Open [the local workspace](http://localhost:4174/#/workspace). The server is loopback only. A static preview or Vite alone does not provide sign-in. This is a local development build. Do not expose it publicly.

## Verification

Run `npm test`, then `node tests/auth.mjs` for an isolated virtual authenticator on port 4176. With the actual server running, run `node tests/browser.mjs`. Provider test responses are synthetic. Run `node --env-file=.env tests/google-preflight.mjs` to check that Google displays the Nuked sign-in page in a fresh browser. Only a live consent flow can verify the token exchange. [Google setup](GOOGLE-SETUP.md) is needed for a YouTube check. Mastodon registers an app on mastodon.social only after the user requests it. App credentials are memory-only for this server run. No refresh tokens are retained. Review provider permissions after disconnect or errors.

## Storage

Guest review is ephemeral. Use Create passkey **before** importing. The server stores a random account ID, credential ID, public key and counter in private/login.sqlite. Back up or protect this database appropriately. A missing credential or database prevents recovery. Signed-in sessions expire after five minutes idle or thirty minutes total. Background polling does not extend them. Guest imports clear after five minutes idle. Device sleep and OS lock cannot be reliably detected by this browser app.

Save up to five optional IndexedDB snapshots per passkey account using a unique passphrase. Web Crypto derives an AES-GCM key with PBKDF2-SHA256, 600,000 iterations and random salt. The key is not stored. An encrypted snapshot includes imported history, labels, review receipts and cases. Changes require another save. Reset clears the open view. Erase copy removes the stored snapshot. Expiry is seven days after intake. Expired snapshots are rejected and cleanup runs while the app is open. No guarantees about browser backups or secure physical erasure. Downloads contain identifiers in plaintext.

## Scope

Reddit CSVs must come from your own account. File ownership is self-attested. No provider writes, autonomous action, AI inference, inbox scans, automatic monitoring or outbound request delivery. Case status is self-reported. After Mastodon profile verification, the server can fetch public posts for that profile on request. Photo previews and Mastodon decisions stay in memory. YouTube access is session-only. Connecting checks a single channel. My uploads and Liked videos each read up to 25 records per page, rechecking the channel before each request. The server retains the access token in memory until disconnect, expiry or sign-out. YouTube results and decisions are excluded from vault snapshots and exports. Production needs verified provider behavior, operator policies, independent security and accessibility review, HTTPS deployment, stronger recovery and session lifecycle controls, and the safety gates in the plan.

## Review workflows

- Search within filtered Reddit records by remembered words. Ranking runs locally and never changes labels. Guided review uses groups of up to 50 across the full Review list. A later export can show changes by ID. Missing records do not prove deletion.
- Track requests, download drafts and create calendar reminders. Sending and importing are manual.
- Review up to 24 local JPEG or PNG photos from one album. Album protection overrides individual decisions until released. Export decisions before leaving photo review. The report uses selection order.

## Design and evidence

The working hypothesis is that people want to locate a particular old item, protect meaningful exceptions and know which decisions remain. Validate with observed user sessions. The short home page separates orientation from the actual review. Five results per page, expandable text, persistent session state across routes, and reduced motion support limit distraction. Avoid automatic selections.

- [Redact filtering](https://redact.dev/blog/redact-youtube-bulk-delete) informed scope filters. [DeleteMe reports](https://joindeleteme.com/example-report.pdf) informed separation of decisions from evidence.
- [Reddit export request](https://support.reddithelp.com/hc/en-us/articles/360043048352-How-do-I-request-a-copy-of-my-Reddit-data-and-information) and [community CSV example](https://www.reddit.com/r/help/comments/1vmmndx/processing_the_files_from_a_reddit_data_request/) informed intake. Schema variants need validation with consenting owners.
- [Installation](https://web.dev/learn/pwa/installation) and [reduced motion](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions) informed PWA behavior.

