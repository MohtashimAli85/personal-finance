# Project status

Read this first. It says where the project is, so a new session doesn't need to
explore the codebase again. Update it when a feature ships or a plan changes.

Last updated: 2026-12-14 (v0.3.6)

## What it is

A local-first envelope-budgeting app. Data lives in an encrypted SQLite file on
the device; there is no account, sync or server. See [README](../README.md) for
features and install steps, [ARCHITECTURE](ARCHITECTURE.md) for code patterns,
and [tauri/README](../tauri/README.md) for the app shell, Rust side and e2e.

## Where it stands

- **Shipping:** Tauri app for macOS, Windows, Linux and Android (APK). The
  Tauri app replaced the old Electron desktop app (0.2.x) before 0.3.1. Releases are cut with `chore: release x.y.z`
  commits (see README, Releasing).
- **Web version:** the Next.js app at the repo root still runs (`pnpm dev`) and
  shares all `lib/` and `components/` code with the Tauri app. Actual Budget
  import exists only here.
- **Recent work (0.3.4 to 0.3.6):** suggest bank sender emails from the
  connected Gmail, cache those suggestions and refresh them in the background,
  and show a skeleton while scanning.
- **In progress:** mobile onboarding (first-run welcome, region choice,
  per-screen guided tours). Built on branch `feat/mobile-onboarding`, not yet
  committed or released. Plan and what changed from it:
  [MOBILE_ONBOARDING_PLAN](MOBILE_ONBOARDING_PLAN.md).

## Stack

Next.js 16.4, React 19.3, react-router 8.5 (Tauri side), Tailwind 4, shadcn/ui
(`radix-nova` style, `components/ui`), Drizzle 0.45 on SQLite/SQLCipher, zod 4,
Vercel AI SDK 7, vaul (drawers), Vitest 5, Biome + oxlint.

## Screens

| Screen | Web route | Tauri page (`tauri/src/pages/`) | Main component | How you reach it on a phone |
| --- | --- | --- | --- | --- |
| Dashboard | `app/page.tsx` | `dashboard-page.tsx` | `components/dashboard/dashboard-mobile-screen.tsx` | Tab bar |
| Budget | `app/budget/page.tsx` | `budget-page.tsx` | `components/budget/budget-screen.tsx` | Tab bar |
| Transactions | `app/transactions/page.tsx`, `[accountId]` | `transactions-page.tsx`, `account-transactions-page.tsx` | `components/transactions/transaction-register.tsx` | Tab bar |
| Bank transactions | `app/bank-transactions/` | `bank-transactions-page.tsx` | `app/bank-transactions/` | More tab, top list |
| Goals | `app/goals/` | `goals-page.tsx` | `components/goals/` | More tab, top list |
| AI Coach | `app/chat/` | `chat-layout-page.tsx`, `chat-page.tsx`, `new-chat-page.tsx` | `components/chat/` | More tab, top list |
| Settings ("More" on phones) | `app/settings/` | `settings-page.tsx` (`/settings/:section`: region, profile, house, ai, import, backup, erase, and tips on phones) | `components/settings/` | Tab bar |

Tauri routes are in `tauri/src/router.tsx`. Dev-only pages: `/dev/db`,
`/dev/import`, `/dev/pilot`.

## Phone UI

- Phone layout is used below 768px (`hooks/use-mobile.ts`, `useIsMobile`).
- `tauri/src/app-layout.tsx` is the root layout. On phones it wraps the page in
  a `ScrollArea` (`data-mobile-scroll`) and renders `MobileShell`.
- Bottom tab bar: `tauri/src/components/mobile-tab-bar.tsx` with Dashboard,
  Budget, a big **+** (quick add), Transactions and **More**. More is the
  `/settings` route; it also lights up for Bank transactions, Goals and AI
  Coach, and shows a red dot when bank transactions are waiting.
- On phones, the More page (titled "More") starts with `MobileSettingsGoTo`
  (`tauri/src/components/mobile-settings-go-to.tsx`): links to Bank
  transactions, Goals and AI Coach, the accounts list, Hide amounts and Theme.
  Under a "Settings" heading come the settings sections. Desktop still calls it
  Settings.
- Unassigned money is labelled **"Left to plan"** everywhere ("Planned too
  much" when negative), including the AI coach's prompt.
- Quick add: `mobile-quick-add-dock.tsx`, where you type `3000 fast food yesterday`.
- The desktop header (`components/header/app-header.tsx`) is hidden on phones.
  Each screen shows its own title through `components/page-header.tsx`.
- Android back button: `tauri/src/lib/back-stack.ts`, plus `useBackClose` for
  sheets and dialogs (`tauri/src/hooks/use-back-close.ts`).

## Data, settings and money

- Settings: key/value table `app_settings` (`lib/db/schema.ts`), read and
  written with `getSetting` and `setSetting` (`lib/settings-store.ts`). Profile
  keys are in `lib/settings.ts`.
- UI-only preferences live in localStorage (privacy mode:
  `hooks/use-privacy-mode.ts`).
- Money is integer cents (`lib/money.ts`). Amounts show **no currency symbol**
  (decided). `formatMoney` and `formatCompactMoney` use a module-level locale
  set by `setMoneyLocale`; `formatCurrency` (`lib/helper.ts`) and `<Money>`
  (`components/money.tsx`) wrap them.
- Region and currency: `lib/region.ts` (`numberLocaleFor`, `applyMoneyLocale`,
  `REGION_EXAMPLES`, `onboardingSchema`). `app_settings` keys `region` (`pk` or
  `intl`), `currency` and `onboarding_completed_at`, read with
  `getRegionSettings` and written with `storeOnboarding` (`lib/settings.ts`)
  through the `completeOnboarding` action
  (`app/actions/settings/onboarding-mutations.ts`). Region is part of
  `StoreData`. PKR, INR, BDT and NPR use lakh grouping (`en-IN`); everything
  else, and anyone who hasn't chosen, uses `en-US`. The locale is applied in
  the Tauri layout loader, `StoreProvider` and web `instrumentation.ts`.
- The AI coach uses the saved currency, defaulting to PKR.
- Pakistan-specific bits: bank parsers recognise `PKR`, `Rs`, `₨` and Easypaisa
  (`lib/bank-parsers/helpers.ts`), Meezan in `lib/local-ai/merge.ts`, and
  `rs`/`pkr` words in quick add (`lib/quick-add/`). No Urdu or other
  translations.

## First run

- `bootstrapDatabase()` (`lib/db/bootstrap-shared.ts`) only runs data fixes. It
  creates no accounts or categories.
- **Welcome** (all platforms): `components/onboarding/` with
  `hooks/use-onboarding.ts`, mounted in `app/layout.tsx` and (as
  `TauriOnboarding`, which maps Android back to Skip) in
  `tauri/src/app-layout.tsx`. It shows until `onboarding_completed_at` is set:
  Welcome → "Where do you live?" (Pakistan / another country + currency) →
  "How it works". People who already have accounts only see the region step.
  Erasing all data shows it again.
- **Tours** (phones, Tauri only): driver.js 1.14. Steps in `lib/tours/` (one
  file per screen, registered in `lib/tours/index.ts`, targets are
  `data-tour="..."` attributes), engine in `tauri/src/hooks/use-route-tour.ts`
  and `tauri/src/lib/create-tour.ts`, theme in `tauri/src/tour.css`. A
  `TourProvider` in `tauri/src/app-layout.tsx` feeds the **?** button
  (`components/tour/tour-help-button.tsx`) that `PageHeader` and the chat
  header render. Seen state is localStorage `pf:tour:<id>:v1`; "Show tips
  again" is at More → Tips.

## Tests

- `pnpm test` runs Vitest. Tests use `createTestDb()` and import app modules
  dynamically after it.
- `pnpm tauri:e2e` runs the Tauri frontend in headless Chromium against a
  seeded database and audits the phone layout at 390x844. Screenshots go to
  `tauri/e2e-output/` (git-ignored); the phone review is
  `tauri/e2e-output/ui-review.md`.
- `pnpm typecheck`, `pnpm typecheck:tauri`, `pnpm lint`, `pnpm check`.

- e2e writes `vite-<env>.log` and `bridge-<env>.log` into `tauri/e2e-output/`.
- Tours are suppressed on both the desktop and mobile e2e contexts unless
  localStorage `pf:e2e:tours` is `on`, so they don't block other scenarios. The
  tour scenarios turn that on.
- `tauri/e2e/run.ts` looks for Playwright's `chromium-1208` only. With a newer
  Playwright browser installed, run it with `CHROME_BIN` pointing at the
  binary under `~/Library/Caches/ms-playwright/chromium-*/`.

## Known gaps

- Tours run only on phones; desktop tours are planned for later.
- Tour popover can cover part of a very tall highlighted card (driver.js
  #524), e.g. bank connect card, dashboard intro.
- More page shows a developer note "Coming in a later step — Actual Budget
  import needs Node-only code" to phone users.
- No translations (Urdu is an open question).
