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
   - drizzle's `sqlite-proxy` driver sends each query to a single Rust command,
     `db_query(sql, params, method)`, which runs it on the SQLCipher connection.
   - This reuses ~26k lines instead of rewriting them in Rust.
   - Cost: the 170 synchronous `.all()/.get()/.run()` calls become `await`, and the
     26 `db.transaction` blocks become async.
   - A JS write lock runs writes one at a time, so two transactions never interleave
     on the one connection.
   - Tests keep `createTestDb()` through a proxy wrapped around better-sqlite3 in
     Node, so the existing suite carries over.
3. **Writes:** the server actions in `app/actions/**/mutations.ts` become plain async
   functions. Instead of `refresh()`, they revalidate the router.
4. **Secrets:** a random database key and the API keys live in the OS keychain
   (Android Keystore, macOS Keychain). They replace `APP_SECRET_KEY` and the AES layer
   in `lib/secrets.ts`.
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
   - Every table gets `updated_at` and `deleted_at`, and deletes become soft.
   - IDs are already text UUIDs.
10. **Branching:** the port happens on a long-lived `tauri` branch. `main` keeps the
    Electron app shippable with fixes only, and the branches merge at feature parity.

## Phases

| # | Phase | Main work | Estimate |
|---|---|---|---|
| 0 | Quick add on desktop | Done (`lib/quick-add`) | — |
| 1 | Foundation | Tauri + Vite + Router + Tailwind/shadcn shell; Rust SQLCipher connection, keychain key, `db_query`, migrations; drizzle proxy client; sync-ready columns; import of an existing `db.sqlite` with `sqlcipher_export` | 1 week |
| 2 | Core money screens | Async `lib` conversion with the write lock; Transactions (register, mobile list, undo), Budget, Goals, Dashboard; ported tests | 2 weeks |
| 3 | AI | Rust model session with the cached prompt; safe download (one at a time + SHA-256); quick add; AI Coach over `tauri-plugin-http`; keys in the keychain | 1 week |
| 4 | Bank emails | Rust IMAP, parsers reused, review flow, sync on open | 1 week |
| 5 | Data in and out | Backup and restore, CSV import and export, Actual import, moving data over from Electron | 3–4 days |
| 6 | Release | Android polish (safe areas, back button, keyboard, unload the model in the background); signing; Play internal testing; desktop updater; remove Electron and Next | 1 week |

Total: about 6–8 weeks of focused work.

## Risks

- **Async transactions over IPC:** the write lock is required, and needs a test of
  concurrent writes.
- **Low-RAM phones:** offer the on-device model only on devices with enough memory,
  and unload it when the app goes to the background.
- **Gmail:** IMAP with an app password works from a phone, but Google may tighten it;
  OAuth is the fallback.
- **Older WebViews:** test on an older Android device as well.

## Not in this plan

- Sync itself: rows already carry `updated_at` and `deleted_at`, and last write wins.
- iOS.
