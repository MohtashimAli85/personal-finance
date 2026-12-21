# Contributing

Thanks for looking. This is a free, open-source app, and help with bank alerts
is especially useful.

## Quick start

You need Node.js 26, pnpm and Rust. Android builds also need the Android SDK,
NDK 27 and Java 17 (see `tauri/env.sh`).

```bash
pnpm install
pnpm tauri:dev
```

Read these before you change code:

- [tauri/README.md](tauri/README.md) for how the app is put together
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for data and code patterns
- [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) for the current state

## Easiest first contribution: add your bank's alerts

Parsers in `lib/bank-parsers/` are generic. They read amounts and labels from
any bank, so a new bank often needs only a fixture.

1. Get a real alert from your bank or wallet.
2. Anonymise it. Replace account and card numbers, names, balances and
   reference IDs. Keep the wording and format exactly.
3. Add it to `lib/bank-parsers/fixtures.ts`. Each entry is a `Fixture` with a
   `name`, an `email` (`from`, `subject`, `receivedAt`, `body`) and an `expect`.
   Copy an existing entry and change it. Use `{ transaction: false }` for
   alerts that are not transactions, or give `amount`, `date`, `type` and
   `description` for ones that are.
4. Run `pnpm tsx scripts/check-parsers.ts` and `pnpm test`.
5. If the parser misses it, fix the parser in `lib/bank-parsers/` and rerun.

## Can't code?

Open a "Bank alert not recognised" issue with an anonymised sample alert. The
form is in the issue templates.

## Project rules

These come from `CLAUDE.md` in the repo root.

- Build UI only from shadcn/ui components in `components/ui`. No native
  pickers or selects.
- Money inputs use `InputNumber`. Money is stored as integer cents.
- Business logic lives in custom hooks. Components render.
- Keep it simple. No speculative abstractions. Reuse helpers in `lib/` and
  `hooks/`.
- Comments only when something is genuinely non-obvious.
- Tests use `createTestDb()` and never touch a real database.

## Before you open a PR

```bash
pnpm typecheck
pnpm typecheck:tauri
pnpm lint
pnpm check
pnpm test
```

Use Conventional Commit subjects (`feat:`, `fix:`, `chore:`). Release notes are
generated from them, so write them as they should read in the notes.

## Privacy

Never include real financial data, real SMS, API keys or database files in
issues or PRs. Anonymise first.
