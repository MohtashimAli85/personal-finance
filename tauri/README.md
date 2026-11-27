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
- `router.refresh()` is intentionally not shimmed; Phase 2 adds real route
  revalidation.
- The database key is generated once into `<app_data>/db.key` by `FileKeySource`
  (mode 0600) and applied as `PRAGMA key = "x'<hex>'"`. This is interim: Phase 1c
  replaces it with macOS Keychain / Android Keystore. The database file is
  `<app_data>/finance.sqlite`. `db_begin`, `db_exec`, `db_commit`, `db_rollback`
  and `db_status` are the Rust commands behind `tauri/src/db/client.ts` and
  `withTransaction`.
- Transaction callbacks must only await database calls, because anything outside
  the transaction waits for it; a transaction that calls `withTransaction` again
  will wait until the 30 s auto-rollback.
- `/dev/db` is a dev-only self-test page for the database. It is available in Vite
  dev builds and in Tauri debug builds through `TAURI_ENV_DEBUG`.
