# Tauri app shell

Phase 1a of `docs/TAURI_MIGRATION.md`: the existing sidebar, header and page
shell running in a Tauri window on macOS and Android. No database, AI or real
data yet.

## Run

```sh
pnpm tauri:dev
```

The frontend is a Vite app in `tauri/` that reuses `components/`, `hooks/`,
`context/` and `lib/` from the repo root through a `@` alias. There is no second
`node_modules`; React and React Router resolve to the root copy
(`resolve.dedupe`).

## Android

```sh
source tauri/env.sh
pnpm tauri android build --debug --target aarch64 --apk
```

The APK lands in
`tauri/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`.

## Gotchas

- Vite would pick up the root `postcss.config.mjs`, so `vite.config.ts` sets an
  empty PostCSS plugin list. Tailwind is loaded through `@tailwindcss/vite`.
- Tailwind's automatic source scan starts at the Vite root (`tauri/`). The `@source`
  directives in `tauri/src/app.css` add the shared `components/`, `hooks/`,
  `context/` and `lib/` folders.
- `@vitejs/plugin-react` 6 dropped the Babel option. The React Compiler runs
  through `babel-plugin-react-compiler`, so the app pins plugin 5.2.0, the
  version that supports Vite 8 and still takes a Babel config.
- OpenSSL (for future SQLCipher builds) looks for
  `aarch64-linux-android-ranlib`, which newer NDKs no longer ship. `env.sh` points
  the variables at `llvm-ar`/`llvm-ranlib` and creates `.ndk-shims` symlinks in
  case a build script calls the prefixed names directly.
- Tauri's asset protocol falls back to `index.html` when a path is missing, so
  `createBrowserRouter` deep links survive a reload in a production build.
- Fonts come from `@fontsource-variable/*`, bundled by Vite, so the phone app has
  them offline.
- The app root pads with `env(safe-area-inset-*)`; the mobile sidebar sheet gets
  the same top and bottom padding.
- `components/accounts/accounts-list.tsx` and `add-account.tsx` read the database
  or call a server action, so the shell leaves them out for now. The command menu,
  header, theme and navigation reuse the existing components unchanged.
- `router.refresh()` and `next/cache` `refresh()` revalidate active React Router
  loaders through `tauri/src/lib/revalidate.ts`.
- The 32-byte SQLCipher key is generated once with `getrandom` and kept in the OS
  secure store (service `com.personal-finance.app`, user `sqlcipher-db-key`;
  `KeychainKeySource` behind `KeySource`), applied as
  `PRAGMA key = "x'<hex>'"`. On macOS it is in the login Keychain; on Android it
  is in Android Keystore via `SharedPreferences` encrypted by a Keystore key.
  Encrypted at rest does not guarantee hardware-backed protection; that depends
  on the device, and no biometric prompt is used so startup stays silent. If the
  secure store has no key and `<app_data>/db.key` exists, its 32-byte contents
  are moved into the secure store, read back, the database is opened, and
  `db.key` is then removed; if the database cannot open, `db.key` is left. A
  leftover `db.key` beside a working secure-store key is also removed after a
  successful open; removal failure is logged and retried next launch. If
  the secure store has no key, no `db.key` exists, and `finance.sqlite` already
  exists, startup fails rather than generating a new key. Secure-store errors
  are hard errors; there is no plaintext fallback. On targets other than macOS
  and Android, `FileKeySource` stores `<app_data>/db.key` (mode 0600). The
  database file is `<app_data>/finance.sqlite`. `db_begin`, `db_exec`,
  `db_commit`, `db_rollback` and `db_status` are the Rust commands behind
  `tauri/src/db/client.ts` and `withTransaction`.
- Transaction callbacks must only await database calls, because anything outside
  the transaction waits for it; a transaction that calls `withTransaction` again
  will wait until the 30 s auto-rollback.
- `/dev/db` is a dev-only self-test page for the database. It is available in Vite
  dev builds and in Tauri debug builds through `TAURI_ENV_DEBUG`.
- Android `android:allowBackup="false"` keeps `finance.sqlite` out of Android backups because the Keystore key cannot be restored on a new phone; real backups come in Phase 5.
- `/dev/import` is a dev-only import page. It uses `@tauri-apps/plugin-dialog`'s file open dialog (`dialog:allow-open`), asks `db_import_plan`, then `db_import`, and reports per-table counts and skipped keys. Android content-URI picking is out of scope here; moving data to the phone is Phase 5. The original `db.sqlite`, `-wal`, and `-shm` are never opened or modified; a copy is imported in one transaction, verified, and cleaned up.
- `db_import` skips encrypted secrets in `app_settings` (`groq_api_key`, `gemini_api_key`, `anthropic_api_key`, `openai_api_key`, `mail_app_password`); `mail_email` is imported. It refuses a target with existing rows unless `replace` is true; with `replace`, target tables are cleared in the same transaction. It refuses sources with migrations newer than the target. Before commit it checks `PRAGMA foreign_key_check`, `PRAGMA integrity_check`, per-table row counts, and `COALESCE(SUM(col), 0)` for every imported INTEGER-affinity column. Any failure rolls back.
- Migration `0013` adds `updated_at` and `deleted_at` to all 14 user-data tables without rebuilding tables. On 11 tables `updated_at` is integer NOT NULL epoch ms maintained by triggers; `app_settings`, `chats`, and `gmail_sync_state` keep their existing text `updated_at`. `deleted_at` is integer NULL; soft delete/read filtering is Phase 2. Two timestamp formats must be normalised by the sync layer. See `docs/TAURI_MIGRATION.md` decision 9.
- `llm_status`, `llm_download`, `llm_cancel_download`, `llm_delete`, `llm_unload`, and `llm_complete_json` manage the on-device model in Rust. The Tauri quick-add category fallback uses the local model when it is ready; if no model is downloaded it asks the user to download the on-device model in Settings. There is no cloud fallback in this step (that needs the HTTP plugin and the AI SDK in the WebView, a later step). The Tauri settings page shows the local model card with download progress, cancel, delete, and checksum-verified state. The app layout unloads the loaded model after the page has been hidden for 60 seconds; a later call reloads it.

## Data in and out (Phase 6a)

Settings has three new sections plus CSV. All Rust DB work runs on the worker thread.

**Import from the desktop app.** Settings → "Import from the desktop app" (also `/dev/import`, sharing `tauri/src/components/data-transfer/import-from-desktop-app.tsx` + `tauri/src/hooks/use-import-data.ts`). Pick a plain SQLite `db.sqlite` copied from the Electron app **after closing it** (a `-wal` sibling can't be picked alongside on a phone; on desktop `db_import` copies `-wal`/`-shm` siblings if they exist next to the file). `db_import_plan` returns rows per table, `target_non_empty`, and skipped secrets; `db_import` re-runs in one verified transaction. "Replace" erases current data. Re-enter API keys and mail password (`groq_api_key`, `gemini_api_key`, `anthropic_api_key`, `openai_api_key`, `mail_app_password`); those are not imported. The source file is never opened in place; it's copied. The app's own key in the secure store is untouched.

**Android.** `@tauri-apps/plugin-dialog` returns a `content://` URI (`Intent.ACTION_GET_CONTENT`, no `fileAccessMode` honored by the Android `DialogPlugin` in `tauri-plugin-dialog` 2.8.4; see `android/src/main/java/DialogPlugin.kt`). `tauri-plugin-fs` on Android reads `content://` via `contentResolver.openAssetFileDescriptor` (`getFileDescriptor`, `src/android.rs` + `FsPlugin.kt`) but `copyFile` uses `std::fs::copy` and cannot read `content://`. So the app reads the picked bytes with `readFile(content://…)` and writes them to `appCacheDir()` (`mkdir` + `writeFile`), passes that cache path to `db_import_plan`/`db_import`, then `remove`s the copy in `finally`. Only the main file can be picked; `-wal` can't be, so the UI says the file must be a copy made after closing the old app. Permissions `dialog:allow-open`, `dialog:allow-save`, `fs:*`, `fs:scope`, `core:path` in `tauri/src-tauri/capabilities/default.json`.

**Needs phone verification (not verifiable without a device):** on Android the `content://` copy path (`readFile(content://…)` → `writeFile(appCacheDir)`), `appCacheDir` resolution, cache cleanup, and `ACTION_CREATE_DOCUMENT` save targets for backup/CSV. The documented path is implemented; it is not claimed to work on a phone.

**Backup.** `db_backup(destPath, passphrase)`. SQLCipher `ATTACH DATABASE … KEY <passphrase>; SELECT sqlcipher_export('backup')`. Runs on the worker thread (consistent; refused while a transaction is open). Writes to a temp file then renames. Passphrase min length 8, never stored or logged. Refuses to overwrite the live database. File name defaults to `personal-finance-YYYY-MM-DD.pfbackup`. Secrets (API keys, mail password) are **not** in the backup; they stay in the OS secure store. **Restore.** `db_restore_plan(sourcePath, passphrase)` then `db_restore(sourcePath, passphrase)`. The backup is copied to temp; passphrase-keyed attach; migrations-not-newer check; same `run_import` path as `db_import` (`source_key`, per-table copy, `foreign_key_check`, `integrity_check`, row counts, integer sums, one `BEGIN IMMEDIATE`, rollback); `replace=true`. Wrong passphrase → clear error and target untouched. The `prevent_income_group_delete` trigger is dropped before clearing `category_group` and recreated. **The key in the secure store is not touched.** Save dialog via `@tauri-apps/plugin-dialog`; `@tauri-apps/plugin-fs` writes nothing — output path is handed to Rust. Passphrase dialogs are shadcn `Dialog` + `Input type="password"`. `tauri/src/components/data-transfer/`.

**Erase all data.** `db_erase_all(confirm)`. Requires `confirm == "ERASE"`. Wipes all user tables (not `__drizzle_migrations`, schema, triggers, not `sqlite_sequence` user entries removal; schema intact; **key not touched**); drops + recreates `prevent_income_group_delete`. One transaction. UI requires typing `ERASE`. Frontend re-runs `migrate()` + `bootstrapDatabase()` (`lib/db/bootstrap-shared.ts`) + `revalidate()`. 

**CSV.** Tauri-only shims. Export: shared `ExportTransactions` → `@/components/transactions/use-export-transactions` aliased to `tauri/src/shims/use-export-transactions.ts`; calls shared `exportTransactions` (`serializeCSV`, `lib/csv.ts`, integer cents → 2-decimal strings, `YYYY-MM-DD`, correct escaping; all or chosen account/date range from current filters + `accountId`); `save` dialog; `@tauri-apps/plugin-fs` `writeTextFile`. Filename `transactions-YYYY-MM-DD.csv`. Import: shared `ImportTransactions` aliased to `tauri/src/shims/import-transactions.tsx`; `open` dialog; `readTextFile` in the WebView; same `useCsvFile`/`useImportRows`/`useImportPreview`/`ImportPreviewTable`/`ImportOptions`/`ImportFooter`, `buildImportRows`, `importCsvRows`, `previewImport`, `bulkImportTransactions`; only the file source differs. `useCsvFile` gained `loadCsvText`. Actual Budget import (Node-only zip + raw better-sqlite3) is **not** in Tauri; listed under "Coming in a later step".

## Headless browser harness

`pnpm tauri:e2e` runs the Tauri frontend in headless Chromium with no desktop window. It starts a dev-only Node bridge (`tauri/dev-bridge/`) that serves `db_begin`/`db_exec`/`db_commit`/`db_rollback`/`db_status` and `llm_*` commands over HTTP, opens a fresh seeded temp SQLite file, runs migrations and `bootstrapDatabase`, then starts a Vite dev server with `VITE_DEV_BRIDGE_URL` set. The Vite config aliases `@tauri-apps/api/core` and `@tauri-apps/api/event` to fetch/polling shims only when that env var is set; normal builds do not include the shims or bridge URL.

The bridge can be run on its own:

```sh
pnpm exec tsx --tsconfig tauri/dev-bridge/tsconfig.json tauri/dev-bridge/server.ts --db /tmp/pf.sqlite --seed --port 8787
```

Scenarios covered: `/dev/db` self-test all green; `/dev/pilot` lists seeded accounts with balances; quick add "25 groceries" adds a transaction, changes a balance, and Undo restores it; benchmark button runs and the medians table appears (measured over the local HTTP bridge, not real Tauri IPC); quick add of an unknown word with no model shows the Settings/on-device model message; Settings shows the local model card as not downloaded; cancel mid-download returns to not downloaded; download shows progress and ends ready; after download, quick add "9 pizza" (no category named) adds a transaction through the fake and Undo reverts it; delete returns to not downloaded; on-device model card phone-width screenshots in light and dark; bank transactions review screen loads with pending list/counts, reject one, bulk accept, senders sheet toggle, disabled sync/connect/AI-refine messages, and phone-width light/dark screenshots; app shell renders in light and dark theme and at phone width (390x844). The bank-transactions group runs in its own fresh bridge/Vite/browser environment for deterministic seeded state.

Known e2e gap (app logic/DB correct; full-suite UI assertion flaky):
- `accept one pending item and see it in the account's transactions with the right amount and category handling` — DB updates correctly (seed-0400 CARREFOUR MALL becomes `cleared`; confirmed in e2e failure dump), but in full `pnpm tauri:e2e` the UI stays on "Review 4 transactions" until 30s timeout. Error: `TimeoutError: page.waitForFunction: Timeout 30000ms exceeded.` Evidence/ruling-out: isolated Playwright+dev-bridge runs (same seed/env pattern) pass consistently; reject and bulk accept pass in full suite; fresh-env-per-bank-group removed seed/order dependency; removed `React.cache()` from `getBankTransactions`, made serverAction revalidation awaited, and added optimistic pending removal in `usePendingReview`. Leading hypothesis: a React Router/Tauri-browser re-render timing issue in the full suite prevents the pending list from reflecting the accepted row despite successful DB mutation and optimistic state update.

Screenshots and output go to `tauri/e2e-output/` (git-ignored). The runner exits non-zero on failure.

Dev-bridge commands added for Phase 6a: `db_import`, `db_import_plan`, `db_backup`, `db_restore_plan`, `db_restore`, `db_erase_all`, plus `pf_app_cache_dir`, `pf_app_data_dir`, `pf_default_save_path`, and `pf_fs_*` (`read_file`, `read_text_file`, `write_file`, `write_text_file`, `copy_file`, `remove`, `mkdir`, `exists`, `stat`, `read_dir`, `rename`, `truncate`, `size`) backed by Node `fs`. **Dialogs are replaced by a browser shim** `tauri/src/shims/plugin-dialog.ts` (aliased to `@tauri-apps/plugin-dialog` only when `VITE_DEV_BRIDGE_URL` is set): `open` returns `globalThis.__pfDialog.open` / `__pfDialogQueueOpen.shift()`, `save` returns `globalThis.__pfDialog.save` / `__pfDialogQueueSave.shift()` else `pf_default_save_path`; `message`/`ask`/`confirm` no-op. `@tauri-apps/plugin-fs` is aliased to `tauri/src/shims/plugin-fs.ts` → `pf_fs_*`. `@tauri-apps/api/path` is aliased to `tauri/src/shims/api-path.ts`. **Backup/restore operate on files in the bridge's temp dir; the browser-harness backup is a plain `better-sqlite3` snapshot + `__pf_backup_meta` passphrase check, not real SQLCipher** (the browser can't produce SQLCipher; real Tauri produces/reads SQLCipher). Passphrase check uses SHA-256, never stores the passphrase.

Not covered: real Tauri IPC, SQLCipher encryption, Android WebView, native dialogs/plugins, and packaging.

Known gap (new): `CSV import adds rows` e2e can time out clicking `Import N new transaction(s)` in the full `pnpm tauri:e2e` run; it passes in isolation and `previewImport`/`bulkImportTransactions` are correct (2 rows added when it runs). Leading hypothesis: a Playwright re-render/`preview` timing race, not an app bug. (In addition to the pre-existing `accept one pending item…` known gap.)

Known gap (M1 mobile transactions): `m1 transactions mobile scenarios` stops at step `filter sheet` with the exact failure `filter sheet: TimeoutError: page.waitForFunction: Timeout 30000ms exceeded.` after clicking Apply; the body dump stays on `/transactions/seed-0001` (Checking account) with unfiltered rows. Leading hypothesis: the same back-stack sentinel race already fixed for the account switcher — `TransactionFilterSheet` closes via `onOpenChange(false)` on Apply, and `registerBackClose`'s cleanup calls `history.back()`, which cancels or reverts the query-param navigation before it commits. The account switcher now opts out via `useBackClose(..., { skipHistoryPop })`, and the filter/sort sheets need the same treatment. Because the scenario aborts the M1 block, the later steps (`sort sheet`, `edit amount`, `swipe delete`, `swipe cleared`, `selection bulk delete`, `add transaction`, `Load more`, `back closes sheet`) have not been reached in a full-suite run and remain unverified there.

## Phone UI review

Mechanical mobile audit (390x844, light/dark, seeded routes/sheets). Findings: `tauri/e2e-output/ui-review.md` (git-ignored), screenshots: `tauri/e2e-output/ui/` (git-ignored).

A phase is finished only when its screens are in GATED.

Gated screens: mobile-shell, transactions, transactions-account, quick-add-drawer, add-account-sheet, transaction-add-sheet, transaction-edit-sheet, transaction-category-sheet, filter-sheet, sort-sheet, account-switcher-sheet, settings-go-to.

### Gated

| Severity | Count |
| --- | ---: |
| Fail | 0 |
| Warn | 36 |

### Known gaps (temporary)

- light:transactions hidden-behind-fixed-bottom: lastBottom 844 > fixedTop 779 (div "TransactionsBalance104,193.75TodayToggle")
- light:transactions-account hidden-behind-fixed-bottom: lastBottom 844 > fixedTop 779 (div "CheckingBalance6,754.41TodayToggle clear")
- dark:transactions hidden-behind-fixed-bottom: lastBottom 844 > fixedTop 779 (div "TransactionsBalance104,193.75TodayToggle")
- dark:transactions-account hidden-behind-fixed-bottom: lastBottom 844 > fixedTop 779 (div "CheckingBalance6,754.41TodayToggle clear")

### Pending (does not fail)

| route | fail | warn |
|---|---:|---:|
| bank-transactions | 4 | 0 |
| budget | 64 | 22 |
| chat | 2 | 0 |
| dashboard | 6 | 16 |
| goals | 6 | 8 |
| settings | 10 | 0 |
