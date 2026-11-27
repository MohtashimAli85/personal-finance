# Moving to Tauri (desktop and Android)

## Goal

One codebase for desktop (replacing Electron) and an Android app that works fully
offline: an encrypted local database, an on-device model, and quick add as the main
input. The phone app is separate for now. Sync comes later, so the data model gets
ready for it from the start.

## What the proof of concept settled

Code and full results are in `poc/tauri` on the `tauri-poc` branch.

- SQLCipher through rusqlite builds for Android and encrypts the file on the phone.
- llama.cpp through `llama-cpp-2` on a vivo V2538 (Snapdragon, 11.5 GB RAM), with
  Qwen2.5 0.5B Q4_K_M:
  - 8/8 correct amount, type and category
  - 19 tokens/s, about 2.3 s per sentence
  - app memory 253 MB → ~840 MB with the model loaded, back to 278 MB after unload
- Downloading the model in the app works; the debug APK is 38.8 MB.
- Carry these fixes into the real app:
  - allow one download per model and check its SHA-256 before keeping it (two
    downloads at once corrupted a file)
  - safe-area padding under the status bar
  - the WebView pauses when the screen sleeps

## Decisions

1. **Frontend:** Vite + React 19 + React Router, a single-page app with route
   loaders.
   - A Tauri bundle has no Node server, so server components and server actions go
     away.
   - `components/ui`, the other components, `hooks/`, Tailwind and the theme tokens
     move over as they are.
2. **Data:** keep the drizzle schema and the `lib/*.ts` queries in TypeScript,
   running in the WebView.
   - The Rust side owns one SQLCipher connection on a dedicated worker thread.
     TypeScript talks to it through `db_begin`, `db_exec`, `db_commit`,
     `db_rollback` and `db_status`, with drizzle's `sqlite-proxy` driver.
   - `db_begin` uses `BEGIN IMMEDIATE` and returns a `tx_id`; `db_exec` carries
     that `tx_id` for statements that belong to the transaction. Statements without
     it queue on the worker until the transaction ends, so a transaction cannot be
     joined by an unrelated query and a second `begin` cannot start.
   - `withTransaction` in `tauri/src/db/client.ts` owns begin, commit and rollback.
     An idle transaction is rolled back after 30 seconds, and any transaction left
     open at startup is rolled back.
   - The key is loaded through a `KeySource` abstraction. `KeychainKeySource` keeps
     32 random bytes in the OS secure store; on non-Apple/Android targets
     `FileKeySource` stores `<app_data>/db.key` with mode 0600.
   - Migrations reuse the existing `drizzle/` journal and SQL files through
     `tauri/src/db/migrate.ts`, so a database migrated by the Electron app is
     recognised as up to date.
   - Cost: the 170 synchronous `.all()/.get()/.run()` calls become `await`, and the
     26 `db.transaction` blocks become async.
   - Tests keep `createTestDb()` through a proxy wrapped around better-sqlite3 in
     Node, so the existing suite carries over.
3. **Writes:** the server actions in `app/actions/**/mutations.ts` become plain async
   functions. Instead of `refresh()`, they revalidate the router.
4. **Secrets:** a random database key and the API keys live in the OS secure store
   (Android Keystore, macOS Keychain). They replace `APP_SECRET_KEY` and the AES layer
   in `lib/secrets.ts`. The database key uses `keyring-core` with
   `apple-native-keyring-store` on macOS and `android-native-keyring-store` on Android
   (service `com.personal-finance.app`, user `sqlcipher-db-key`; 32 random bytes); on
   other targets `FileKeySource` uses `<app_data>/db.key` mode 0600. If the secure store
   has no key and `<app_data>/db.key` exists, it is moved into the secure store, read
   back, and removed only after `finance.sqlite` opens. A leftover `db.key` next to a
   working secure-store key is removed after a successful open; removal failure is logged
   and retried next launch. No key anywhere plus an existing `finance.sqlite` is a hard
   error, never a new key over an existing database; secure-store errors are hard errors,
   never a plaintext fallback. The secret is encrypted at rest by a Keystore/Keychain
   key; hardware backing depends on the device, and no biometric prompt is required so
   startup stays silent.
5. **AI:**
   - **Local:** llama.cpp in Rust (from the proof of concept) replaces node-llama-cpp,
     with the same JSON-schema-as-grammar approach.
     - Qwen3 0.6B (today's desktop model) and Qwen2.5 0.5B both get tested on the
       phone; one model is kept for both platforms.
     - The fixed system prompt is processed once at load, which should cut the 1.2 s
       prompt step.
   - **Cloud:** the AI SDK runs in the WebView with `tauri-plugin-http`'s fetch,
     which avoids CORS.
   - **AI Coach:** streams on the client, and its tools call the local data functions
     directly.
6. **Quick add:** `lib/quick-add/parse.ts` and its tests move over unchanged.
   - Only the AI fallback (`lib/quick-add/pick-category.ts`) switches to the Rust
     model or the cloud fetch.
   - On the phone it becomes the main add button.
7. **Bank emails:** IMAP moves to Rust (`async-imap` + `mail-parser`) and returns raw
   messages. The parsers in `lib/bank-parsers` run unchanged in TypeScript.
8. **Files:**
   - Backup, restore, CSV and Actual import go through `tauri-plugin-dialog` and
     `tauri-plugin-fs`.
   - `lib/zip.ts` moves from `node:zlib` to `fflate`.
9. **Ready for sync:**
   - Every user-data table (14 total) has `updated_at` and `deleted_at`. IDs are
     already text UUIDs. No tables are rebuilt; the migration uses only `ALTER
     TABLE ADD COLUMN`, backfill, and triggers.
   - On 11 tables `updated_at` is integer NOT NULL epoch milliseconds, backfilled
     from `created_at` where present; a trigger updates it on insert when unset
     and on update unless the update sets `updated_at` itself. On `app_settings`,
     `chats`, and `gmail_sync_state` the existing `updated_at` is kept as UTC
     `YYYY-MM-DD HH:MM:SS` text; only `deleted_at` was added. A trigger updates
     `updated_at = datetime('now')` unless the update sets `updated_at`. The sync
     layer normalises these two timestamp formats when it is built. `deleted_at`
     is integer NULL. Existing text `created_at`, `received_at`, and `closed_at`
     fields are unchanged.
   - Soft delete and read filtering are not implemented here; that is Phase 2,
     per module. `deleted_at` is only a column for now.
10. **Branching:** the port happens on a long-lived `tauri` branch. `main` keeps the
    Electron app shippable with fixes only, and the branches merge at feature parity.

## Electron `db.sqlite` import

`/dev/import` and `db_import` copy a plaintext Electron `db.sqlite`, its `-wal`, and `-shm`
siblings into a temporary directory, work only on the copy, and delete it afterwards. The
original is never opened or modified. The source's `__drizzle_migrations` must be known to
the target; a newer source migration is refused, an older source is fine. Tables are taken
from the target schema, `__drizzle_migrations`, `sqlite_sequence`, and `sqlite_%` are
skipped, missing source tables are skipped, and only columns present in both schemas are
inserted. The app has already run current migrations.

If the target has any rows in user tables, import is refused unless `replace` is true; with
`replace`, all target user tables are cleared first. Everything runs in one `BEGIN
IMMEDIATE` transaction with `PRAGMA defer_foreign_keys = ON`. Encrypted secrets in
`app_settings` are not imported: `groq_api_key`, `gemini_api_key`, `anthropic_api_key`,
`openai_api_key`, and `mail_app_password` (keys from `settingKey(provider)` in
`lib/settings.ts` and `PASSWORD_KEY` in `lib/mail/credentials.ts`); `mail_email` is
imported. Skipped keys are returned so the user can re-enter them. Before commit,
`PRAGMA foreign_key_check` must return no rows, `PRAGMA integrity_check` must be `ok`,
per-table row counts must match (minus skipped rows), and for every imported
INTEGER-affinity column `COALESCE(SUM(col), 0)` must match, naming `table.column` on
mismatch. Any failure rolls back and leaves the target untouched.

Android content-URI picking is out of scope; moving data to the phone is Phase 5.
Android backup is disabled (`android:allowBackup="false"`); real backups come in Phase 5.

## Phases

| # | Phase | Main work | Estimate |
|---|---|---|---|
| 0 | Quick add on desktop | Done (`lib/quick-add`) | — |
| 1 | Foundation | Tauri + Vite + Router + Tailwind/shadcn shell; Rust SQLCipher connection, OS secure-store key, `db_query`, migrations; drizzle proxy client; sync-ready `updated_at`/`deleted_at` columns with no table rebuild; `/dev/import` copies a plaintext Electron `db.sqlite` into the encrypted database in one verified transaction | 1 week |
| 2 | Core money screens | Async `lib` conversion with the write lock; Transactions (register, mobile list, undo), Budget, Goals, Dashboard; ported tests | 2 weeks |
| 3 | AI | Rust model session with the cached prompt; safe download (one at a time + SHA-256); quick add; AI Coach over `tauri-plugin-http`; keys in the keychain | 1 week |
| 4 | Bank emails | Rust IMAP, parsers reused, review flow, sync on open | 1 week |
| 5 | Data in and out | Backup and restore, CSV import and export, Actual import, moving data over from Electron, Android content-URI import and device backup restoration | 3–4 days |
| 6 | Release | Android polish (safe areas, back button, keyboard, unload the model in the background); signing; Play internal testing; desktop updater; remove Electron and Next | 1 week |

Total: about 6–8 weeks of focused work.

## Risks

- **Async transactions over IPC:** handled by the Rust worker. A `tx_id` per
  transaction serialises the connection: statements without it queue, a transaction
  idle for more than 30 seconds auto-rolls back, and a transaction left open at
  startup rolls back. Concurrent writes are covered by the worker tests and the
  self-test page.
- **Consequence for Phase 2:** all 26 `db.transaction` calls across 15 files in
  `lib/` use the global `db` inside their callback today, so every one must take an
  explicit `tx`/`Executor` argument. This is more than adding `await`.
- **Low-RAM phones:** offer the on-device model only on devices with enough memory,
  and unload it when the app goes to the background.
- **Gmail:** IMAP with an app password works from a phone, but Google may tighten it;
  OAuth is the fallback.
- **Older WebViews:** test on an older Android device as well.

## Not in this plan

- Sync itself: rows already carry `updated_at` and `deleted_at`, and last write wins.
- iOS.

## Phase 2 pilot findings

Automated benchmark not obtained.

Two unattended attempts were made on this Mac (darwin, arm64) on 2026-11-28. Each attempt copied `~/Documents/GitHub/personal-finance/db.sqlite` (+ `-wal`, `-shm`) into a temp folder (read-only copy; original not modified), then ran `PF_BENCH_IMPORT=<copy> PF_BENCH_OUT=<temp>/out.json pnpm tauri:dev` as a background process tracked by PID, with a 5-minute timeout. In both attempts the Tauri dev app started but `/dev/pilot` did not produce `out.json`; the started process trees were stopped by their PIDs only. No real timing numbers were collected.

Reason: the in-app autorun path (main.tsx debug check of `dev_bench_config` → `history.replaceState` to `/dev/pilot?autorun=1` → pilot page imports, benchmarks, calls `dev_bench_finish`) did not complete in the unattended dev window. There was no visible frontend console to diagnose the failure. The manual benchmark button remains on `/dev/pilot` in debug builds, and the debug-only `dev_bench_config`/`dev_bench_finish` commands are compiled only with `#[cfg(debug_assertions)]`.

Verdict: no measured bridge timing data yet, so there is no evidence for or against the 100 ms "feels instant" budget. Before closing Phase 2, run the `/dev/pilot` benchmark manually against a copy of a real-sized database and record medians/min/max/row counts here.

### Pitfalls found in 2a/2b (must follow in next conversions)

- `Executor` argument last: converted `lib/*.ts` read/write helpers take `(args..., executor: Executor = db)`.
- `withTransaction` callbacks await only DB calls; no side effects that should not roll back.
- No static AI imports from `lib/` paths that pull server-only/runtime-specific code into the Tauri bundle; keep AI fallback injectable.
- Drizzle/sqlite-proxy `.get()` returns `undefined` for no row, not `null` - normalize where callers expect `null`.
- Booleans and `undefined` params: pass SQLite-safe values through the proxy; booleans as 0/1, avoid `undefined` where a bind value is required.
