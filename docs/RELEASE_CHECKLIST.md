# StackAtlas Public Release Checklist

Use this checklist before publishing any public GitHub release, installer, or production OAuth verification request. **Do not publish private preview builds.**

## 1. Owner Approval Gate
- [ ] Confirm Vega Labs Ltd owner explicitly approves public GitHub repository publishing.
- [ ] Confirm Vega Labs Ltd owner explicitly approves production OAuth verification submissions (Google, Zoho EU, Microsoft).
- [ ] Confirm no private preview `clients.json` or confidential secrets are bundled in public source archives.

## 2. Privacy & Provider Policies
- [ ] Host `docs/privacy.html` at a public HTTPS URL (e.g. `https://vegalabs.co.uk/stackatlas/privacy`).
- [ ] Confirm Google Cloud OAuth consent screen links to the public privacy URL and homepage, and complete [Gmail restricted scope verification](https://developers.google.com/workspace/gmail/api/auth/scopes) + [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) review (note: testing refresh grants expire after 7 days until verified).
- [ ] Confirm Zoho EU native client (`http://127.0.0.1:43867/`) has only `ZohoMail.accounts.READ` and `ZohoMail.messages.READ` scopes and EU data center endpoints.
- [ ] Keep Microsoft sign-in disabled until a dedicated Vega Labs tenant registration exists (do not register in unrelated tenants).

## 3. Code & Packaged Config Audit
- [ ] Run `npm test` — all unit tests pass.
- [ ] Run `npm run audit` — verifies `.gitignore`, tracked files, CSP, sandbox settings, read-only OAuth scopes, docs, and no leaked operator emails/secrets.
- [ ] Run `npm run test:desktop` and `CHECK_PROVIDER=1 npm run test:desktop`.
- [ ] Run `REQUIRE_PUBLIC_CLEAN=1 APP_BUNDLE="<path>" node test/audit.cjs` on public release artifacts to confirm no local `clients.json` leaked into public CI builds.
- [ ] Confirm `workspace.json`, `accounts.bin`, `seed`, and `.env` are absent from repo and packages.

## 4. Release Signing & Notarization
### macOS (arm64 / x64)
- **Current local status:** Only `Apple Development` and `Apple Distribution` certificates are installed on this Mac. A **Developer ID Application** certificate is required for distribution outside the Mac App Store.
- [ ] Obtain and install a **Developer ID Application** certificate from Apple Developer Portal.
- [ ] Build from a clean checkout **outside iCloud Drive** (file provider metadata breaks bundle signing).
- [ ] Sign with `--options runtime` (hardened runtime enabled in `electron-builder` config) and verify: `codesign --verify --strict --deep StackAtlas.app`.
- [ ] Notarize via `xcrun notarytool submit StackAtlas-macOS-arm64.zip --keychain-profile "<profile>" --wait`.
- [ ] Staple ticket (`xcrun stapler staple StackAtlas.app`) and verify (`spctl -a -vv StackAtlas.app`).

### Windows (x64)
- [ ] Configure an Authenticode code-signing certificate (EV or OV/Azure Trusted Signing) in CI secrets.
- [ ] Sign the NSIS installer and `StackAtlas.exe`.
- [ ] Run native Windows smoke test: verify launch, DPAPI `safeStorage`, folder scan, EML/MBOX import, and `test/desktop.cjs`.

### Linux (x64)
- [ ] Build AppImage in clean CI environment.
- [ ] Run native Linux smoke test with Secret Service unlocked (and verify fallback warning when `basic_text` is active).

## 5. Pre-Launch Functional Verification
- [ ] Live Zoho Europe OAuth flow verified end-to-end (consent, first sync timestamp, inbox ownership, no auto-approved charges, second-pass dedup, token refresh, restart persistence, hourly scheduler).
- [ ] Public screenshots reviewed to ensure **fictional data only**.
- [ ] Verify Apache 2.0 `LICENSE` and `docs/Inter-LICENSE.txt` are included in every package.
