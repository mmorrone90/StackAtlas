# StackAtlas Privacy Policy

**Effective date:** December 26, 2026  
**Publisher:** Vega Labs Ltd  
**Product:** StackAtlas Desktop (`org.stackatlas.desktop`)

StackAtlas is a local-first, open-source desktop application. There is no StackAtlas account, hosted database, advertising, analytics, or telemetry. Your workspace and connected inbox tokens stay on your device.

## 1. Data Stored on Your Device

StackAtlas stores data inside your operating system's application data directory (for example, `~/Library/Application Support/StackAtlas` on macOS):

- **`workspace.json`** — Plain local JSON containing project names, optional project emails, service links, optional keyed credential fingerprints (HMAC-SHA256 digests), billing metadata (service name, billing email, date, activity type, amount, currency, frequency, linked projects, review status), ignored message ID hashes, monthly budget settings, and scan history.
- **`seed`** — A random 32-byte installation seed used to compute local keyed fingerprints so StackAtlas can spot shared credentials across folders without storing raw secret values.
- **`accounts.bin`** — Connected OAuth inbox and optional persistent IMAP app-password metadata, credentials, and sync checkpoints encrypted with Electron `safeStorage` (macOS Keychain, Windows DPAPI, or supported Linux Secret Service). On Linux systems without a supported secret store, persistent sign-in and hourly sync are disabled.
- **`services.bin`** — Connected developer service metadata (`GitHub`, `Supabase`, `Vercel`, `Netlify`, `Cloudflare`, `OpenAI`), optional refresh/access tokens, and sync checkpoints encrypted with Electron `safeStorage` for manual and automatic hourly sync.

Raw project API keys from local folder scans and full email bodies are **never** written to `workspace.json` or logs. One-time scans and imports (when hourly sync is unchecked) discard credentials immediately in memory.

## 2. Permissions and Network Requests

The desktop renderer runs with `connect-src 'none'`. All optional network activity occurs in the main process and only when you ask for it:

- **Provider detection (`Find provider`)** — For custom email domains, only the domain after `@` is sent to your operating system DNS resolver to look up MX records. The local part of the email address is not sent.
- **Google (Gmail) OAuth** — Read-only scope `https://www.googleapis.com/auth/gmail.readonly` using PKCE (`S256`) and a `state` check on a loopback redirect. StackAtlas cannot send, edit, delete, or mark messages as read.
  - StackAtlas's use and transfer of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the **Limited Use** requirements.
  - Data obtained from Gmail is used solely inside the app on your device to identify account activity and billing receipts for your review. It is never transmitted to StackAtlas servers, shared with third parties, sold, or used for advertising or model training.
- **Zoho Mail Europe OAuth** — Read-only scopes `ZohoMail.accounts.READ` and `ZohoMail.messages.READ` using PKCE (`S256`) and `state` verification on `http://127.0.0.1:43867/`. StackAtlas reads recent message summaries and fetches original message content only for matching account or billing subjects.
- **Microsoft OAuth (when enabled)** — Delegated scopes `offline_access`, `User.Read`, and `Mail.Read` using PKCE (`S256`) and `state` verification.
- **IMAP & cloud service sync** — When **Save encrypted on this device for automatic hourly sync** is checked, user-supplied app passwords or read-only tokens are encrypted locally in `accounts.bin` or `services.bin` via `safeStorage` and can be paused or disconnected anytime. When unchecked, credentials are used for a single request and immediately discarded in memory.
- **Local folder & mail file scans** — Performed entirely offline on files and folders you explicitly choose.

## 3. Data Retention, Controls, and Deletion

- You can disable saving credential fingerprints during folder scans, strip existing fingerprints, or clear scan history inside **Your workspace** in the app.
- **Disconnect** removes an inbox's or service's saved connection and credentials from `accounts.bin` or `services.bin` while keeping already-imported activity records and projects.
- **Clear local records** disconnects all inboxes and services and erases projects, bills, ignored IDs, and scan history from your device.
- To revoke OAuth access directly at your email provider, remove **StackAtlas** from your Google, Zoho, or Microsoft account permissions page.

## 4. Contact

For privacy questions about StackAtlas, contact Vega Labs Ltd at [https://vegalabs.co.uk](https://vegalabs.co.uk).
