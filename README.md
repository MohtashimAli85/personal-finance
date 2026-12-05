# Personal Finance

[![Release](https://img.shields.io/github/v/release/MohtashimAli85/personal-finance)](https://github.com/MohtashimAli85/personal-finance/releases/latest)
[![CI](https://github.com/MohtashimAli85/personal-finance/actions/workflows/ci.yml/badge.svg)](https://github.com/MohtashimAli85/personal-finance/actions/workflows/ci.yml)
[![Release build](https://github.com/MohtashimAli85/personal-finance/actions/workflows/release.yml/badge.svg)](https://github.com/MohtashimAli85/personal-finance/actions/workflows/release.yml)

A local-first envelope-budgeting app for macOS, Windows, Linux and Android.
Your data lives in an encrypted SQLite database on your own device. There is no
account, no cloud sync and no server to trust.

## Features

- **Envelope budgeting** in the style of Actual Budget: give every dollar a job,
  roll leftovers forward, and carry overspending into next month.
- **Dashboard** with net worth, cash flow, spending by group, today's spending,
  overspent categories and a configurable "house spend" total.
- **Accounts and transactions**, on-budget and off-budget, with CSV import and
  export.
- **Bank transactions from Gmail.** Alert emails from any bank or wallet are
  parsed into a review queue, and nothing reaches your budget until you accept
  it.
- **Savings goals** backed by budget categories, showing the monthly amount
  needed to reach each target date.
- **AI coach** that answers questions about your own budget and can propose goal
  and budget changes, applied only after you confirm them.
- **Quick add.** Type `3000 fast food` and it becomes a transaction, with an
  on-device model or your own AI key choosing the category.
- **Backup and restore** to a passphrase-protected file, and import from the old
  desktop app.
- **Privacy mode** to blur amounts on screen.

## Download

Get the latest version from the
[Releases page](https://github.com/MohtashimAli85/personal-finance/releases/latest).

| Platform | File |
| --- | --- |
| macOS (Apple Silicon) | `Personal-Finance-<version>-mac-arm64.dmg` |
| macOS (Intel) | `Personal-Finance-<version>-mac-x64.dmg` |
| Windows | `Personal-Finance-<version>-windows-x64-setup.exe` |
| Linux | `Personal-Finance-<version>-linux-x64.AppImage` or `Personal-Finance-<version>-linux-amd64.deb` |
| Android | `Personal-Finance-<version>-android-arm64.apk` |

### Installing

The app is not notarized or signed by a trusted authority, so your OS will warn
you the first time you open it.

**macOS**

1. Open the `.dmg` and drag **Personal Finance** into **Applications**.
2. Run this once in Terminal before opening it:

   ```bash
   xattr -cr "/Applications/Personal Finance.app"
   ```

If macOS says it *could not verify* the app, open **System Settings → Privacy &
Security** and click **Open Anyway**.

**Windows.** Run the installer. If SmartScreen says *Windows protected your PC*,
click **More info → Run anyway**.

**Linux.** Make the AppImage executable (`chmod +x Personal-Finance-*.AppImage`)
and run it, or install the package with
`sudo apt install ./Personal-Finance-*-linux-amd64.deb`.

**Android.** Open the `.apk` on your phone and allow installs from your browser
or file manager when asked.

### Updating

Install the new version over the old one. On macOS, replace the app in
Applications and run the `xattr` command again. Your data is stored outside the
app and is never touched by an update:

| OS | Data folder |
| --- | --- |
| macOS | `~/Library/Application Support/com.personal-finance.app` |
| Windows | `%APPDATA%\com.personal-finance.app` |
| Linux | `~/.local/share/com.personal-finance.app` |

The database is encrypted with SQLCipher. Its key and your API keys are kept in
the OS keychain (macOS Keychain, Windows Credential Manager, Linux Secret
Service, Android Keystore). Database migrations run automatically on first
launch of a new version.

### Upgrading from 0.2.x

Versions up to 0.2.9 were an Electron app with a plain `db.sqlite` in
`~/Library/Application Support/personal-finance` (macOS),
`%APPDATA%\personal-finance` (Windows) or `~/.config/personal-finance` (Linux).
Close the old app, then open **Settings → Import from the desktop app** and
choose that file. API keys and the Gmail app password are not carried over, so
add them again in Settings.

## AI features

The AI coach and quick add work with your own API keys, added in **Settings**.
Models are tried in order, moving to the next when a provider is rate-limited,
unavailable or rejects the key: Groq GPT-OSS 120B and 20B, Gemini 3.5 Flash and
Flash Lite, Claude Haiku, then GPT nano (`lib/ai/models.ts`). Quick add can also
use a small model downloaded to and run on your device.

Each coach message sends a snapshot of your accounts, budget and goals, your
profile from Settings, and any data the coach looks up, to the AI provider.
Chats are stored only on your device.

## Development

Requires Node.js 26, pnpm and Rust. Android builds also need the Android SDK,
NDK 27 and Java 17 (see `tauri/env.sh`).

```bash
pnpm install
pnpm tauri:dev
```

The app is a Vite + React frontend in `tauri/` that shares `components/`,
`hooks/` and `lib/` with a Next.js web version at the repo root (`pnpm dev`,
using `db.sqlite` in the project root). See [tauri/README.md](tauri/README.md)
for how the app is put together, and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data and code patterns.

| Command | What it does |
| --- | --- |
| `pnpm tauri:dev` | Run the app with hot reload |
| `pnpm tauri build` | Build desktop packages into `tauri/src-tauri/target/release/bundle` |
| `pnpm tauri android build --apk --target aarch64` | Build the Android APK |
| `pnpm dev` | Run the Next.js web version at http://localhost:3000 |
| `pnpm test` | Unit and integration tests (Vitest) |
| `pnpm tauri:e2e` | End-to-end tests of the app in headless Chromium |
| `pnpm typecheck` / `pnpm typecheck:tauri` | Type-check the web version / the app |
| `pnpm lint` / `pnpm check` / `pnpm format` | Lint (oxlint), check and fix formatting (Biome) |
| `pnpm db:generate` | Generate a Drizzle migration after a schema change |

Tests run against throwaway SQLite databases (`test/db-test-utils.ts`) and never
touch your real data.

### Bank parser fixtures

Email parsing lives in `lib/bank-parsers/`. Anonymised real-world alerts in
`lib/bank-parsers/fixtures.ts` run in the test suite; use
`pnpm tsx scripts/check-parsers.ts` to iterate on them quickly.

## Releasing

Pushing a `v*` tag builds and publishes a release through
[`release.yml`](.github/workflows/release.yml).

1. Bump the version in `package.json`, `tauri/src-tauri/Cargo.toml` and the
   `personal-finance` entry in `tauri/src-tauri/Cargo.lock`, then commit it as
   `chore(release): x.y.z`.
2. Push `main`, then tag and push the tag:

   ```bash
   git tag vx.y.z && git push origin vx.y.z
   ```

The tag must match the `package.json` version. The workflow builds the macOS
`.dmg` files, Windows installer, Linux packages and signed Android APK, checks
them, and publishes a GitHub Release. Release notes are generated from the
[Conventional Commit](https://www.conventionalcommits.org/) subjects since the
previous tag, so write subjects as they should read in the notes.
`chore(release)` commits are left out.

The Android APK is signed with the key in the `ANDROID_KEYSTORE`,
`ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` secrets. Use the same key
for every release, or phones can't update in place. To build packages without
publishing, run the **Release** workflow manually from the Actions tab.

## License

[MIT](LICENSE)
