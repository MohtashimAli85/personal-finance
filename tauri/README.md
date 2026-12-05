# Tauri app

The desktop and Android app. It is a Vite + React Router frontend in `tauri/src`
with a Rust backend in `tauri/src-tauri`, and it reuses the shared
`components/`, `hooks/`, `context/` and `lib/` code from the repo root.

## Run

```sh
pnpm tauri:dev
```

Android:

```sh
source tauri/env.sh
pnpm tauri android build --debug --target aarch64 --apk
```

The debug APK lands in
`tauri/src-tauri/gen/android/app/build/outputs/apk/universal/debug/`.

## How it fits together

- **Shared code through aliases.** `tauri/vite.config.ts` maps `@` to the repo
  root and swaps the Next.js-only modules for browser versions in
  `tauri/src/shims/`: `@/lib/db`, `@/lib/server-action`, `next/link`,
  `next/navigation`, `next/cache`, secrets, mail, AI fetch and others.
  `tsconfig.tauri.json` mirrors the same paths for type-checking.
- **Server actions run in the WebView.** The `serverAction` shim validates
  input, runs the domain function from `lib/`, and revalidates the active React
  Router loaders (`tauri/src/lib/revalidate.ts`).
- **Database.** Drizzle's `sqlite-proxy` driver (`tauri/src/db/client.ts`) sends
  queries to the Rust commands `db_exec`, `db_begin`, `db_commit`,
  `db_rollback` and `db_status`. A single worker thread owns the SQLCipher
  connection to `<app_data>/finance.sqlite`, and migrations run on startup.
- **Encryption key.** A random 32-byte key is generated once and kept in the OS
  secure store (service `com.personal-finance.app`, user `sqlcipher-db-key`).
  There is no plaintext fallback. If the database exists but the key is missing,
  startup fails rather than creating a new key.
- **On-device model.** The `llm_*` commands download, verify, load and run a
  small model in Rust for quick add and bank email refinement. It unloads after
  the app has been hidden for 60 seconds.
- **Data in and out.** Settings handles import from the 0.2.x desktop app
  (`db_import`), passphrase-protected backup and restore (`db_backup`,
  `db_restore`, using SQLCipher export), erase all (`db_erase_all`) and CSV.
  Secrets are never written to backups or imported; they stay in the secure
  store.

## Things to know

- Inside `withTransaction`, only await database calls on the given `tx`. Other
  database calls wait behind the open transaction, and a nested
  `withTransaction` waits until the 30-second auto-rollback.
- `/dev/db`, `/dev/import` and `/dev/pilot` are dev-only pages, available in
  Vite dev and Tauri debug builds.
- Android sets `android:allowBackup="false"`, because the Keystore key can't be
  restored on another phone. Use the in-app backup instead.
- Android file pickers return `content://` URIs. The app copies the picked
  bytes into the cache folder before handing a path to Rust
  (`tauri/src/lib/content-uri.ts`).
- Actual Budget import needs Node-only code, so it is available only in the
  Next.js web version.

## End-to-end tests

`pnpm tauri:e2e` runs the frontend in headless Chromium without a Tauri window.
It starts a Node dev bridge (`tauri/dev-bridge/`) that serves the database,
model and file commands over HTTP against a seeded temporary SQLite file, then
starts Vite with `VITE_DEV_BRIDGE_URL` set. The Tauri APIs and plugins are
aliased to HTTP shims only when that variable is set, so normal builds never
include them.

To run the bridge on its own:

```sh
pnpm exec tsx --tsconfig tauri/dev-bridge/tsconfig.json tauri/dev-bridge/server.ts --db /tmp/pf.sqlite --seed --port 8787
```

The harness does not cover real Tauri IPC, SQLCipher, the Android WebView,
native dialogs or packaging. Its backups are plain SQLite snapshots. Scenarios
marked as known gaps are reported but don't fail the run. Screenshots go to
`tauri/e2e-output/` (git-ignored).

## Phone UI review

Mechanical mobile audit (390x844, light/dark, seeded routes/sheets). Findings: `tauri/e2e-output/ui-review.md` (git-ignored), screenshots: `tauri/e2e-output/ui/` (git-ignored).

A phase is finished only when its screens are in GATED.

Gated screens: mobile-shell, transactions, transactions-account, quick-add-drawer, add-account-sheet, transaction-add-sheet, transaction-edit-sheet, transaction-category-sheet, filter-sheet, sort-sheet, account-switcher-sheet, settings-go-to, budget, budget-to-budget-drawer, budget-category-drawer, budget-group-drawer, budget-month-drawer, budget-menu-drawer, budget-add-group-drawer, budget-add-category-drawer.

### Gated

| Severity | Count |
| --- | ---: |
| Fail | 0 |
| Warn | 78 |

### Known gaps (temporary)

- none

### Pending (does not fail)

| route | fail | warn |
|---|---:|---:|
| bank-transactions | 2 | 0 |
| dashboard | 6 | 16 |
| goals | 4 | 8 |
| settings | 2 | 0 |
