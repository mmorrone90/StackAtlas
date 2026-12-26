![StackAtlas connects billing inboxes, developer platforms, and local folders to your projects, accounts, services, and monthly budget](docs/stackatlas.svg)

# StackAtlas

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-095642.svg)](LICENSE)
[![Platforms: macOS · Windows · Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-2a7a5f.svg)](#build-from-source)
[![Local-first · Zero telemetry](https://img.shields.io/badge/privacy-local--first%20%C2%B7%20zero%20telemetry-dff4e8.svg)](PRIVACY.md)

**Which apps still need that subscription — and which account owns it?**  
StackAtlas is a free, open-source, local-first desktop app that maps your projects, connected services, owning accounts, and recurring bills into one calm view. No StackAtlas account, no paid plan, no telemetry, and no mandatory developer credentials.

![Project map with connected services, account labels, search bar, and monthly budget using fictional data](docs/preview.png)

## Features

- **Interactive Project Map** — See every service a project depends on, dashed green lines for shared services across multiple projects, matching local credential hints, and a **What if I close this project?** closure preview.
- **Account orchestration on the Map** — View and edit which email or `@org` account orchestrates each project and service directly on Map nodes and in **Service details**, with 1-click chips for known accounts.
- **Fast search & project icons** — Instant search bars in the sidebar and **Projects** page filter by name, email, service, or account. Icons sync automatically from GitHub repos and local project folders — or upload your own image / pick from 10 presets and 8 colors.
- **Unified Connections hub & hourly sync** — **`Sync everything`**, **`Sync all`**, per-item **`Sync now`**, **`Pause / Resume`**, **`Disconnect`**, and automatic hourly sync across:
  - **Email inboxes:** Zoho Mail Europe OAuth, free Gmail with App Password (reads `[Gmail]/All Mail`), iCloud, Yahoo, Fastmail, AOL, and `.eml` / `.mbox` exports.
  - **Developer platforms:** 1-click **GitHub** Device Flow (including private & org repos via App installations + safe `.env.example` & subdir scanning), plus **Supabase**, **Vercel**, **Netlify**, **Cloudflare**, and **OpenAI**.
  - **Local project folders:** Re-scans manifests, service links, and project icons automatically every hour while StackAtlas is open.
- **Multilingual invoice & activity review** — Separates **Signups**, **Free trials**, **Paid subscriptions**, **One-time purchases**, and **Notices** across EN/IT/FR/DE/ES/PT/NL, extracts labeled totals and HTML-only receipts, detects repeat receipts and renewal groups, and supports unreviewed-bill backfill via **`Re-scan 90d`**.
- **Built-in guide & privacy controls** — Includes a **How StackAtlas works** modal, onboarding strip, local credential fingerprint toggle, fingerprint cleanup, scan history clearing, and full workspace reset.
- **100% local & read-only** — All data stays on your device (`workspace.json`, encrypted `accounts.bin` and `services.bin` via Electron `safeStorage`). No remote images, no renderer network access (`connect-src 'none'`), and zero telemetry.

## Take a tour

1. Open StackAtlas. Explore the fictional example map, filter projects with the sidebar search bar, and click **OpenAI** to inspect shared apps and account orchestration.
2. Click **How it works** in the top bar anytime for a quick visual guide to reading the Map and reviewing bills.
3. Click **Get started** to leave the example workspace and go to **Connections**.
4. Connect **GitHub** (1-click Device Flow), scan a local project folder, or connect any of the 6 developer platforms.
5. Add your billing inboxes (**Zoho Mail Europe**, **Gmail with App Password**, IMAP, or exported `.eml`/`.mbox` files) and check **Save encrypted on this device for automatic hourly sync**.
6. Open **Bills** to confirm recurring items, link them to projects, and update your **Monthly budget**.

## Bills and activity

![Activity review with sample accounts and subscriptions](docs/activity.png)

Each imported message is a separate piece of evidence, never an unverified charge:

- **Signup** — Welcome or verification emails (no charge recorded).
- **Free trial** — Trial notifications, even when quoting a future price.
- **Paid subscription** — Recurring invoices; only approved recurring bills in your display currency count toward your budget (yearly plans divided by 12).
- **One time purchase** — Credit top-ups and non-recurring receipts.
- **Notice** — Failed payments, cancellations, reminders, and budget alerts.

Linking one recurring bill across two projects divides the displayed cost evenly per project while counting it **once** in your total monthly budget.

## Connections hub & automatic sync

![StackAtlas connections screen](docs/connections.png)

- **Top-level `Sync everything`** refreshes all active inboxes, developer platforms, and synced project folders in one click.
- **Optional encrypted persistence** saves IMAP App Passwords and cloud tokens locally in OS-backed encrypted storage (`accounts.bin` / `services.bin`) via Electron `safeStorage`. Uncheck the option for a one-time scan that discards credentials immediately in memory.
- **On Linux**, persistent sign-in and hourly sync require an unlocked Secret Service backend (disabled automatically when `basic_text` is detected).
- **Re-scan 90d** re-parses the past 90 days on connected OAuth inboxes and safely backfills missing amounts/periods onto existing unapproved bills without touching already-approved records.

## Build from source

Requires Node 22+ and npm:

```sh
npm ci
npm start
```

Run checks and package for your current OS:

```sh
npm test
npm run audit
npm run test:desktop
npm run package -- --publish never
```

For macOS packaging, build from a checkout outside iCloud Drive or other cloud-synced folders so file provider metadata does not interfere with bundle signing. GitHub Actions (`.github/workflows/desktop.yml`) runs `audit`, `npm test`, `test:desktop`, and unpacked native build smoke tests on **macOS**, **Windows**, and **Linux** (with `REQUIRE_PUBLIC_CLEAN=1` to confirm no local `clients.json` is ever bundled in public CI builds).

## Connections and limits

| Source | What is scanned |
| :--- | :--- |
| **Local folders** | Manifests (`package.json`, `pyproject.toml`, `requirements.txt`, `vercel.json`, `netlify.toml`, `firebase.json`, etc.), `.env*` keys/fingerprints (never values), and project icons (`≤ 48 KB`, no symlinks). Stops at depth 11, 6,000 dirs, 2,500 files, 512 KiB/file. |
| **Exported email** | Multiple `.eml` / `.mbox` files up to 80 MiB (4,000 messages/batch, 2 MB/message). |
| **Gmail & IMAP** | Encrypted read-only IMAP (`[Gmail]/All Mail` fallback to `INBOX` on Gmail). Checks 1,000 recent headers and up to 100 matching messages. |
| **Zoho Mail Europe** | Native OAuth (`ZohoMail.accounts.READ`, `ZohoMail.messages.READ`) on `http://127.0.0.1:43867/` with PKCE (`S256`). |
| **Google / Microsoft OAuth** | Supported for local developer builds with your own client IDs; disabled in free public builds to avoid restricted-scope CASA fees. Use **Gmail with App Password (free)** or exports instead. |
| **GitHub** | Free Device Flow (no `client_secret`) with App installation private/org repo support (up to 300 repos), safe manifest + `.env.example` variable-name scanning, up to 2 app subdirs, and repo icon syncing. Never reads real `.env*` files. |
| **Supabase, Vercel, Netlify, Cloudflare, OpenAI** | Read-only project/site/zone imports with optional encrypted hourly sync. Supports public PKCE OAuth where the provider allows secretless desktop REST access, and 1-click guided read-only tokens otherwise. |

## Maintainer configuration

Public clones and CI builds contain **no** OAuth client IDs or secrets. For local development or private builds, use environment variables or a gitignored `clients.json` in the project root:

- **GitHub (Device Flow, no secret):** Create a [GitHub App](https://github.com/settings/apps/new) with **Enable Device Flow**, webhooks off, and read-only **Contents**, **Metadata**, and **Email addresses** permissions. Set `GITHUB_CLIENT_ID` or `"github"` in `clients.json`.
- **Zoho Mail Europe:** Register a native desktop app in the EU developer console with callback `http://127.0.0.1:43867/`. Set `ZOHO_EU_CLIENT_ID` / `ZOHO_EU_CLIENT_SECRET` (or `"zohoEU"` / `"zohoDesktopSecret"`).
- **Supabase:** Management API OAuth Apps currently require a confidential `client_secret`, so StackAtlas defaults to its guided read-only token flow. Public PKCE support (`SUPABASE_CLIENT_ID` / `"supabase"`, callback `http://127.0.0.1:43868/callback`) is wired for future secretless support.
- **Vercel:** Vercel supports secretless PKCE OAuth apps (`VERCEL_CLIENT_ID` / `"vercel"`, callback `http://127.0.0.1:43869/callback`), **however** Vercel's public OAuth dashboard currently exposes only OpenID scopes (`openid`, `profile`, `email`) — REST API permissions for reading projects (`/v9/projects`) are in private beta. Until Vercel opens those scopes publicly, use the guided read-only token flow to import projects.
- **Google / Microsoft (optional developer builds):** `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and `MICROSOFT_CLIENT_ID` remain supported for local development. Do not ship confidential secrets or unverified Google testing clients as public releases.

## Privacy

StackAtlas stores workspace data in your OS app data directory (`workspace.json`, `seed`, and optionally encrypted `accounts.bin` and `services.bin`). Raw API keys from folder scans and email message bodies are never stored. See [PRIVACY.md](PRIVACY.md) and [docs/privacy.html](docs/privacy.html) for full details.

## Release signing status

- **CI builds** produce unsigned preview artifacts for macOS, Windows, and Linux and smoke-test them natively.
- **macOS notarization** requires an Apple **Developer ID Application** certificate (not included in local development builds). See [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

## Contributing

Core modules: [discovery.cjs](discovery.cjs) (folder scan, icon sync, receipt parsing), [classify.cjs](classify.cjs) (multilingual activity classification), [github.cjs](github.cjs) (Device Flow & repo scan), [services.cjs](services.cjs) (encrypted service & folder sync), [inbox.cjs](inbox.cjs) (encrypted OAuth & IMAP sync), [src/model.mjs](src/model.mjs) (data model & cost totals), [src/logos.jsx](src/logos.jsx) (local SVG brand marks), and [src/app.jsx](src/app.jsx) (UI).

Please include synthetic fixtures for new providers or receipt formats. Never attach real API keys, tokens, or personal emails to issues or pull requests.

Licensed under [Apache 2.0](LICENSE). Inter font included under its [font license](docs/Inter-LICENSE.txt).
