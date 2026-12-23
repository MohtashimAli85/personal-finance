# Project status

Read this first. It says where the project is, so a new session doesn't need to
explore the codebase again. Update it when a feature ships or a plan changes.

Last updated: 2026-12-23 (v0.1.0). Privacy policy: [PRIVACY](../PRIVACY.md).

## What it is

A local-first envelope-budgeting app. Data lives in an encrypted SQLite file on
the device; there is no account, sync or server. See [README](../README.md) for
features and install steps, [ARCHITECTURE](ARCHITECTURE.md) for code patterns,
and [tauri/README](../tauri/README.md) for the app shell, Rust side and e2e.

## Where it stands

- **Shipping:** Tauri app for macOS, Windows, Linux and Android (APK). The
  Tauri app replaced the old Electron desktop app (0.2.x) before 0.3.1. Releases are cut with `chore: release x.y.z`
  commits (see README, Releasing). Versions restarted at 0.1.0 on 2026-12-21;
  the old 0.2.x and 0.3.x releases and tags were deleted. v1.0 is the public launch.
- **Web version:** the Next.js app at the repo root still runs (`pnpm dev`) and
  shares all `lib/` and `components/` code with the Tauri app. Actual Budget
  import exists only here.
- **Page cache (Tauri):** dashboard, budget, transactions and goals reopen
  from an in-memory cache (`tauri/src/lib/page-cache.ts`) until any database
  write or revalidate clears it. The loading bar is grey and appears after 500 ms.
- **Fast start (Tauri):** the database opens on its own thread while the page
  loads, and every command waits for it (`Opening` in `tauri/src-tauri/src/lib.rs`).
  A normal launch writes nothing to the database. Startup code ships as one file
  (`codeSplitting` in `tauri/vite.config.ts`); keep the AI SDK, recharts and
  driver.js behind `import()`, so they load only when used.
- **Android bank messages (share):** the APK from GitHub does not ask for SMS
  access, because Google Play Protect blocks a shared APK that does. Instead the
  user presses and holds a bank SMS, taps **Share** and picks Personal Finance
  (Android `SEND` intent in `tauri/src-tauri/gen/android/app/src/main/AndroidManifest.xml`,
  handled by `tauri/src-tauri/plugins/share`). The app opens quick add in
  bank-message mode ("Check and save"), showing amount, payee, category and
  account to check; the user taps **Save**. Without a Share button, the user copies the message and
  taps **Paste a message** on the Bank transactions page. Automatic SMS import
  still exists, behind a build switch (see Build switches).
- **Recent work (0.3.4 to 0.3.7):** suggest bank sender emails from the
  connected Gmail, cache those suggestions and refresh them in the background,
  and show a skeleton while scanning. Mobile onboarding shipped in 0.3.7 on
  2026-12-15: first-run welcome, region choice and per-screen guided tours.
  Plan and what changed from it: [MOBILE_ONBOARDING_PLAN](MOBILE_ONBOARDING_PLAN.md).
- **In progress:** the AI coach on Ollama or LM Studio. Settings → AI
  has an "Ollama or LM Studio" card (address, Find models, Test connection),
  on the web and the desktop Tauri app, hidden on Android. The address and
  model are saved in `app_settings` (`local_server_url`, `local_server_model`),
  not encrypted, since no key is stored. In Auto the coach tries cloud models
  first and the local server last. Picking the local model in the composer uses
  only that model and never falls back to a cloud provider. Quick add and bank
  emails don't use it; they keep using cloud keys or the on-device model.

## Stack

Next.js 16.4, React 19.3, react-router 8.5 (Tauri side), Tailwind 4, shadcn/ui
(`radix-nova` style, `components/ui`), Drizzle 0.45 on SQLite/SQLCipher, zod 4,
Vercel AI SDK 7, vaul (drawers), Vitest 5, Biome + oxlint.

## Screens

| Screen | Web route | Tauri page (`tauri/src/pages/`) | Main component | How you reach it on a phone |
| --- | --- | --- | --- | --- |
| Dashboard | `app/page.tsx` | `dashboard-page.tsx` | `components/dashboard/dashboard-mobile-screen.tsx` | Tab bar |
| Budget | `app/budget/page.tsx` | `budget-page.tsx` | `components/budget/budget-screen.tsx` | Tab bar |
| Transactions | `app/transactions/page.tsx`, `[accountId]` | `transactions-page.tsx`, `account-transactions-page.tsx` | `components/transactions/transaction-register.tsx` | Tab bar. On phones, "All" / "From bank" segment (`components/transactions/transaction-source-switch.tsx`) |
| Bank transactions | `app/bank-transactions/` | `bank-transactions-page.tsx` | `app/bank-transactions/` | Transactions tab, "From bank" segment |
| Goals | `app/goals/` | `goals-page.tsx` | `components/goals/` | More tab, top list |
| AI Coach | `app/chat/` | `chat-layout-page.tsx`, `chat-page.tsx`, `new-chat-page.tsx` | `components/chat/` | More tab, top list |
| Settings ("More" on phones) | `app/settings/` | `settings-page.tsx` (`/settings/:section`; on phones only profile, ai, import and backup are pages, the rest are rows on More) | `components/settings/` | Tab bar |

Tauri routes are in `tauri/src/router.tsx`. Dev-only pages: `/dev/db`,
`/dev/import`, `/dev/pilot`.

## Phone UI

- Phone layout is used below 768px (`hooks/use-mobile.ts`, `useIsMobile`).
- `tauri/src/app-layout.tsx` is the root layout. On phones it wraps the page in
  a `ScrollArea` (`data-mobile-scroll`) and renders `MobileShell`.
- Bottom tab bar: `tauri/src/components/mobile-tab-bar.tsx` with Dashboard,
  Budget, a big **+** (quick add), Transactions and **More**, built from
  `mobile-tab-link.tsx`. Transactions also lights up for `/bank-transactions`.
  Its badge is the number of bank imports waiting for review (capped "9+"),
  read in the root loader (`tauri/src/app-layout.tsx`), so it refreshes after
  every action. More is the `/settings` route; it also lights up for Goals and
  AI Coach.
- Transactions and bank transactions on phones share one segment, "All" and
  "From bank" (`transaction-source-switch.tsx`, shadcn Tabs of replace-history
  links, 44px tall). It shows only with accounts. The "From bank" count comes
  from `countPendingBankTransactions` (`lib/bank-transaction.ts`).
- Dashboard shows "N bank transactions to review" under the net worth card when
  imports are waiting (count in `lib/views/dashboard.ts`).
- Background SMS sync (Android builds with `VITE_SMS_IMPORT=1` only): on app launch and when the app returns to the
  foreground, `tauri/src/hooks/use-background-bank-sync.ts` runs the bank SMS
  sync quietly if SMS permission is already granted, a sender is enabled and the
  last sync is over 5 minutes old. It never asks for permission. It toasts only
  when something new imported ("3 new bank transactions" with Review). All SMS
  syncs go through `queueSmsSync` (`app/bank-transactions/sms-sync-queue.ts`),
  which runs them one at a time; the background run skips if one is already
  running, and the bank page's auto sync skips too.
- On phones, the More page (titled "More") starts with `MobileSettingsGoTo`
  (`tauri/src/components/mobile-settings-go-to.tsx`): links to Goals and AI
  Coach, the accounts list, Hide amounts and Theme.
  Under a "Settings" heading: Currency (opens a sheet with the currency
  picker), Profile, House spend (category dialog), AI and Backup and restore
  (pages), and Show tips again (runs at once). Then Send feedback (a new GitHub
  issue, `FEEDBACK_URL`) and Privacy policy (`PRIVACY_POLICY_URL`, both in
  `lib/privacy-policy.ts`), then Erase all data, which opens its confirmation
  dialog directly and lands on the dashboard. Old `/settings/region`, `house`,
  `tips` and `erase` links show More. Desktop still calls it Settings.
- Bank transactions on Android read bank SMS instead of Gmail only in builds with `VITE_SMS_IMPORT=1`. Other Android builds show the share screen (`tauri/src/components/bank-share-client.tsx`, chosen in `bank-transactions-page.tsx` by `bankSource()`): three steps, a **Paste a message** button, then the pending review list and history. Senders are
  SMS senders (`app/bank-transactions/source-copy.ts`), suggestions come from
  the last 90 days of SMS, and an AI setup prompt shows until a key or the
  on-device model is set up. Sync imports with the regex parsers at once; the
  AI pass runs in the background (`use-ai-refine.ts`). On open or return to the
  app, `use-background-bank-sync.ts` syncs without a prompt when access is
  allowed, a sender is on and the last sync was over 5 minutes ago
  (`sms-background-sync.ts`). Verification codes (OTP, passcode, "use code")
  are notices in `lib/bank-parsers/helpers.ts`. Imports skip messages
  dated before the linked account's start (its starting-balance date, else
  creation date), because the starting balance already covers them
  (`lib/bank-import.ts`). Bank charges import as "Bank fee" and preselect the
  starter "Bank charges" category. Before the Android prompt, `SmsAccessCard`
  (`app/bank-transactions/sms-access-card.tsx`) explains what is read, the
  sender rule and the cloud AI case. With a cloud AI key, bank messages from
  the chosen senders go to that provider; `extractWithAi`
  (`lib/bank-parsers/ai.ts`) skips messages the parser calls non-transactions
  (OTPs, login alerts, promos) before the call.
- Budget on phones (`components/budget/budget-mobile-*`): each group shows one Available number. Tapping a category opens one sheet with Name, Budget this month and Group, and rollover, recurring, move money, hide and delete under **More**. **+ Add category** at the bottom asks for a name and an optional monthly amount, and the group defaults to Everyday. Group rename, hide and delete live under the group **…** menu.
- Unassigned money is labelled **"Left to plan"** everywhere ("Planned too
  much" when negative), including the AI coach's prompt. Its sheet rows are
  "Money you have", overspent, "Budgeted" and "For next month", with "Save
  for next month" to hold money. The phone banner adds
  a hint line ("Tap a category below to plan it" / "Lower a category to fix it").
  With no accounts the banner is replaced by `NoAccountEmpty`
  (`components/accounts/no-account-empty.tsx`, also used by Transactions and
  quick add). If nothing is planned for the month (`totals.budgeted` is 0),
  phone rows and group totals show spending as neutral "3,000 spent" with a
  muted bar instead of red; carried-over negatives with no spending stay red.
- Track-only accounts: the "Track only, don't budget" switch shows only from
  the second account on. Account menus offer "Use in budget" / "Track only"
  (`components/accounts/use-budget-switch.ts`), which changes only
  `accounts.account_type`; with transactions in earlier months it asks first.
  When every account is track only, Budget shows "No money to plan yet"
  (`no-budget-account-empty.tsx`) instead of the banner.
- Transfers between a budget and a track-only account change Left to plan
  (`computeBudgetView`, `trackOnlyTransfers`; breakdown row "Moved to / Moved
  back from track-only accounts"). Such a transfer can instead take a category
  ("From category" / "To category", "Left to plan" by default), stored on the
  budget leg only; it counts in the budget's Spent but not in dashboard
  spending or House spend. Money in budget accounts always equals Left to plan
  + held + category balances + uncategorised activity
  (`test/track-only-transfers.test.ts`).
- This month's recurring amounts are filled in before the Dashboard, Budget,
  Goals and AI coach read the budget (`getBudgetViewWithRecurring` in
  `lib/budget-mutations.ts`), so the figures match on a month nobody has opened.
- Dashboard charts (phones and desktop) share one period picker, Recent, each year or All time: `getMonthlyHistory` (`lib/dashboard.ts`) feeds the period maths in `lib/chart-period.ts`, rendered by `components/dashboard/dashboard-charts.tsx`.
- Dashboard (phones and desktop) figures: starting balances (the "Starting
  Balances" category) are neither income nor spending, so `getSummary` leaves
  them out of Income, Spent, cash flow and Spent today; account balances and
  net worth still include them. Uncategorised rows count. The Net worth card
  shows "To spend · Track only" only when there are off-budget accounts.
  Overspent shows "No plan yet · tap to make one" with no amount until a
  category is budgeted or carries overspending (`getOverspent().planned`).
  Income shows "Add your salary with + when it arrives" until income arrives.
  House spend says "Skips N categories" (the excluded list is editable).
- Quick add: `mobile-quick-add-dock.tsx` (the desktop popover shares the input).
  Write one entry per line, like a WhatsApp note (`3000 groceries`, `Rs 1.5k
  petrol kal`, `groceries 3000`, bullets and blank lines are fine). Nothing is
  saved until **Save**, which writes the rows that are ready (**Save all N** when
  every row is ready, **Save X of N** when some are). The button says what the
  first row is missing when nothing is ready (**Enter an amount**, **Pick a
  category**, **Choose an account**); unsaved rows stay, with the result above
  them. A removed typed line leaves the text box too. On phones quick add and
  bank messages are one sheet (`components/budget/entry-*.tsx`, words in
  `entry-words.ts`) with three steps: write and **Next** (fixed, above the
  keyboard); **Check and save**; then **Saved** (flat rows with Undo, **Done**,
  **Add another**). The sheet is flat: one surface, no cards or panels. One
  entry is edited in place (`entry-edit.tsx`: name, date, a big borderless
  amount, category chips, an **Account** row only with 2+ accounts, under the
  quoted text with **Edit**). Several show as a list (`entry-row.tsx`: name,
  category, date and the amount); tapping a row opens the same edit view with
  **Done** and **Remove**, and picking a missing category returns to the list.
  Android Back and Escape there go back to the list. A typed line is money in
  when its words say so or its category is an income one, in the preview as in the save. The desktop popover
  (`quick-add-input.tsx`, `quick-add-review.tsx`) keeps its one-step layout:
  **Send**, then rows with combobox pickers. Categories match by
  name, then word aliases: built-in Pakistani words in
  `lib/quick-add/built-in-aliases.ts`, then words the user taught, stored in
  `app_settings.quick_add_aliases` (`lib/quick-add/aliases.ts`). AI, if set up,
  runs last. Picking a category teaches the word, so it matches without AI next
  time. Phone keyboard: the drawer sits above it, and centred dialogs
  shrink to the visible area (`hooks/use-keyboard-dialog.ts`, both use `useVisibleViewport`).
  Income: the starter budget (and quick add, for installs that predate it) adds
  **Salary** and **Other income** to the income group when it holds only
  Starting Balances (`lib/income-categories.ts`). Quick add never picks
  Starting Balances (`lib/starting-balance.ts`); words like "salary", "bonus",
  "refund" map to income, and a user with one income category gets them there.
  "pay" is not an alias (it would claim expense lines). New-entry pickers
  (chips, sheet, combobox) hide Starting Balances unless it is the row's current
  category. "Received" shows income chips; switching direction clears a category
  that does not fit it.
  With no accounts the drawer shows "Add an account first" instead of the
  input. Its Add account button closes the drawer, then opens the account sheet
  (mounted outside the drawer, `use-dock-add-account.ts`), so the two never nest.
- Shared or pasted bank messages open in quick add's bank-message mode
  (`tauri/src/hooks/use-open-shared-message.ts`, `use-bank-message-read.ts`,
  `lib/quick-add/add.ts` with `bankMessage`). The phone parser (`lib/quick-add/bank-message.ts`,
  `lib/bank-parsers/`) reads amount, payee and date. One paste or share can hold
  several messages, up to 5000 characters: `lib/quick-add/split-bank-messages.ts`
  splits by line, keeping a multi-line message together, and the check screen
  says how many lines with a payment it could not read. It is the quick add sheet with
  bank words: paste and **Read message**; **Check and save** (**Already added**
  when the same date, amount, direction and payee is saved; a bank fee is its
  own row after its payment and leaves with it); then the result with Undo, **Done** and **Add another**. With
  2+ payments it shows **N payments** as a list, and **Save all**.
  Bank messages save only when every row shown is ready. Only the amount and
  payee can reach cloud AI, never the full text, and only when no category
  matches (`categoryFromAi` in `lib/quick-add/add.ts`).
- The desktop header (`components/header/app-header.tsx`) is hidden on phones.
  Each screen shows its own title through `components/page-header.tsx`.
- Android back button: `tauri/src/lib/back-stack.ts`, plus `useBackClose` for
  sheets and dialogs (`tauri/src/hooks/use-back-close.ts`).
- Toasts sit at the top centre on phones, below the status bar (`tauri/src/app-layout.tsx`).
- Dashboard "Recent transactions" uses the same row as the Transactions tab on
  phones (`components/dashboard/recent-transactions-mobile.tsx`).
- Transactions filter sheet (phones): Category is a 44px combobox with the
  arrow. Date range is **This month**, **Last month** or **Pick dates** (a
  range calendar in a popover, `components/transactions/use-filter-date-range.ts`);
  the URL `to` is exclusive, so the sheet stores the day after the last pick.
- The AI page on phones says "AI keys" and "AI on this phone", hides the model
  names and the secure storage line (the warning still shows when keys can't
  be stored), and the key field and Save are 44px.
- Add and edit transaction sheets (`components/transactions/transaction-sheet-fields.tsx`): one big amount with Spent/Received (maps to payment/deposit) and Transfer (from 2+ accounts; saves a transfer pair with From/To pickers), six most-used category chips (`getFrequentCategoryIds`, in the store) plus More…, Today/Yesterday/Pick date, account only with 2+ accounts, and "More options" for Account, Confirmed by bank and Delete. Transfer legs open read-only, except the category of a transfer that crosses the budget (`transfer-category-field.tsx`).

## Colour and icons

- Colour comes from Pakistani banknotes: `note-blue` (1000), `note-purple`
  (50), `note-green` (500, olive), `note-orange` (20), `note-mustard` (5000) and
  `note-teal`, defined in `app/globals.css` for both themes (OKLCH, tile text at
  least 4.5:1 on its 15% tile). Status colours (`positive`, `warning`,
  `destructive`) keep their meaning, so note colours never mean "act now".
- Each budget group has one colour (`groupTone` in `lib/category-visual.ts`):
  Everyday orange, Bills blue, Family purple, Savings mustard, income teal, and
  other groups a stable hash of their id. Starting balances are always neutral
  grey, even though they sit in the income group.
- Each category gets a lucide icon from its name (`categoryMark`, whole words,
  English and Roman Urdu), or its first letter. `IconTile`
  (`components/icon-tile.tsx`) draws the tile; `CategoryIcon` wraps it for
  categories. `TONE_CLASS` (`components/note-tone-classes.ts`) holds the static
  tile, text, dot and progress classes.
- Phone rows (budget, transactions, category sheet, pending review, goals) show
  the tile at the left. Transfers use ArrowLeftRight and uncategorised rows a
  neutral "?". Budget progress uses the group colour, red when overspent and
  muted when nothing is planned.
- The balance card (`components/dashboard/balance-card.tsx`) is the one bold
  element: a wine panel (light: soft rose) with a banknote guilloche
  (`lib/guilloche.ts`, `banknote-pattern.tsx`). Page titles and its number use
  Bricolage Grotesque (`font-display`); everything else stays in the body font.

## Data, settings and money

- Settings: key/value table `app_settings` (`lib/db/schema.ts`), read and
  written with `getSetting` and `setSetting` (`lib/settings-store.ts`). Profile
  keys are in `lib/settings.ts`.
- "Erase all data" on Tauri (`tauri/src/hooks/use-erase-all-data.ts`, dialog in
  `tauri/src/components/data-transfer/erase-all-dialog.tsx`; the desktop card is
  `erase-all-data.tsx`, the phone row `erase-all-row.tsx`) also removes the AI
  keys and the Gmail app password from the secure store, since those are not in
  the database.
- UI-only preferences live in localStorage (privacy mode:
  `hooks/use-privacy-mode.ts`).
- Money is integer cents (`lib/money.ts`). Amounts show **no currency symbol**
  (decided). `formatMoney` and `formatCompactMoney` use a module-level locale
  set by `setMoneyLocale`; `formatCurrency` (`lib/helper.ts`) and `<Money>`
  (`components/money.tsx`) wrap them.
- Currency (settings and onboarding): `lib/region.ts` (`numberLocaleFor`,
  `applyMoneyLocale`, `REGION_EXAMPLES`, `onboardingSchema`). `app_settings` keys `region` (`pk` or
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
  Welcome → "Which currency do you use?" (PKR by default; the currency combobox
  opens with an empty search, and Android back closes it first) → "Let AI sort
  your spending" (optional: "On this phone" model, recommended and preselected
  on Tauri, or a key form reused from Settings; with the on-device option the
  primary button starts the download and moves on; "Not now" moves on, a
  full-width outline button under the primary one, with Back below it; the
  intl copy says "coffee" where pk says "chai") → "How it works".
  Skip saves the currently selected currency. Region is derived from the
  currency (PKR → `pk`, else `intl`). People who already have accounts only see
  the currency step.
  Erasing all data shows it again.
  Completing or skipping it also seeds a starter budget (`lib/starter-budget.ts`,
  PK or international names by region) when there are no categories yet. The
  Budget empty state offers the same thing as "Use suggested categories".
  Groups are listed Everyday first, then Bills, Family and Savings; new
  categories default to Everyday.
- **Tours** (phones, Tauri only): driver.js 1.14. Steps in `lib/tours/` (one
  file per screen, registered in `lib/tours/index.ts`, targets are
  `data-tour="..."` attributes), engine in `tauri/src/hooks/use-route-tour.ts`
  and `tauri/src/lib/create-tour.ts`, theme in `tauri/src/tour.css`. A
  `TourProvider` in `tauri/src/app-layout.tsx` feeds the **?** button
  (`components/tour/tour-help-button.tsx`) that `PageHeader` and the chat
  header render. Seen state is localStorage `pf:tour:<id>:v1`; "Show tips
  again" is a row on More. Each screen has at most two steps. The dashboard
  tour waits until there is an account (`requiresAccount` in `lib/tours/types.ts`).
  The budget tour does too.
  The bank tour's copy follows the source (`bankSource()` in
  `tauri/src/lib/platform.ts`: SMS on Android, Gmail elsewhere).

## Dev builds

`pnpm tauri:dev` uses its own data: `com.personal-finance.dev` beside the
installed app's folder, Keychain service `com.personal-finance.dev`, and the
window title "Personal Finance (Dev)". On first launch with no accounts it
writes PKR sample data once (`tauri/src/dev/seed-sample-data.ts`). Deleting the
`com.personal-finance.dev` folder resets dev. Details are in `tauri/README.md`.

## Build switches

Two environment variables, read at build time, change the Android build:

- `VITE_SMS_IMPORT=1` turns on automatic bank SMS import. The web side reads it in
  `tauri/src/lib/platform.ts` (`bankSource()` returns `sms`, else `share` on
  Android; desktop uses `gmail`). The Gradle script
  (`tauri/src-tauri/gen/android/app/build.gradle.kts`) keeps `READ_SMS` only with
  it; otherwise `src/no-sms/AndroidManifest.xml` removes it. The release workflow
  fails if the APK's `READ_SMS` does not match the setting.
- `TEST_APP=1` builds "Finance Test" (label set in the Gradle script, application
  id suffix `.test`, so `com.personal_finance.app.test`), which installs beside
  the real app for testing.

Why: Google Play Protect blocks a shared APK that asks for `READ_SMS`, so the
GitHub APK uses share and paste. The owner's phone is built with
`VITE_SMS_IMPORT=1`. The git tag `sms-import-full` marks the last version where
SMS import was always on.

The manual **Release** workflow has `sms` and `test_app` inputs that set the same
two variables. The desktop job is skipped when either is ticked.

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
- The local server (Ollama or LM Studio) is tested against a fake server, not a
  live install.
- Tour popover can cover part of a very tall highlighted card (driver.js
  #524), e.g. bank connect card, dashboard intro.
- No translations (Urdu is an open question).
