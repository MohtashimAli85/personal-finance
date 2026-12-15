# Mobile onboarding plan

Status: built on branch `feat/mobile-onboarding` (2026-12-14), not yet
committed or released. See "What changed from the plan" below. Project
context: [PROJECT_STATUS](PROJECT_STATUS.md).

## Why

A tester given the Android app on 2026-12-14 found it hard to use. Looking at
the phone screens (`tauri/e2e-output/mobile-*.png`), a new user:

- Opens on an empty Dashboard that says only "Add your first account". Nothing
  explains what the app is for or how envelope budgeting works.
- Meets finance words with no explanation: Net worth, On budget / Off budget,
  Verify, To budget, Ready to assign, Budgeted, Available, House spend,
  Overspent.
- Sees the same number called "To budget" on the Dashboard and "Ready to
  assign" on Budget.
- Can't find Bank transactions, Goals, AI Coach or their accounts, because on
  phones they are under the **Settings** tab.
- Doesn't know that **+** takes plain text like `3000 fast food`.
- Gets plain numbers with no currency, and the app assumes PKR without asking.

## Goals

1. A short welcome on first launch that explains the app in plain English and
   asks where the user lives: **Pakistan** or **another country**.
2. A guided tour on each screen the first time it opens, pointing at the real
   buttons and saying what each one does in one or two short sentences.
3. A **?** button on every screen to replay its tour.
4. Two small navigation fixes so the tours aren't explaining around a
   confusing layout.

Plain English everywhere: short sentences, everyday words, no finance terms
without a one-line meaning. English only for now.

## Decision: use driver.js for tours

We use a package instead of writing our own spotlight, scroll and positioning
code.

| Option | Verdict |
| --- | --- |
| **driver.js 1.14** (MIT, no dependencies, updated Nov 2026) | **Chosen.** Plain DOM, so it works in the Android WebView (Chromium), desktop and web. Supports steps with no target (centred card), progress text, keyboard, and hooks for every step. |
| Flowsterix 1.9 (shadcn registry) | Closest to shadcn, but its core is pre-1.0 (0.12), last published Mar 2026, and it declares Next, TanStack Router and react-router-dom as peers plus `motion` and dnd-kit. We use react-router 8. Too heavy and risky for what we need. |
| shadcn-tour, 21st.dev tours | Small community components: no centred steps, no mobile handling, no persistence. |
| react-joyride 3 | Works with React 19 but brings its own styling system. No gain over driver.js. |
| Our own (Popover + overlay) | Spotlight, scroll-into-view, resize and placement on small screens is real work. driver.js already does it. |

**How it fits the shadcn rule:** driver.js draws its own popover. We theme it
once in `app/globals.css` with our tokens (`bg-popover`, `text-popover-foreground`,
`border`, `rounded-xl`, button colours from `Button`), so it looks like the rest
of the app. This is the one place UI isn't built from `components/ui`, and it
is on purpose.

**Known driver.js issue:** on phones the popover can cover the highlighted
element (driver.js issue #524). Keep targets small (a card or a button, never a
whole list), set each step's `side` (`bottom` for things near the top, `top`
for the tab bar), and check every step at 360px and 390px wide.

The welcome flow is not a tour. It's a normal screen built from shadcn parts.

## Phase 1: navigation fixes (do first)

The tour text depends on these, so they ship first.

1. **Settings tab becomes More.** In `tauri/src/components/mobile-tab-bar.tsx`
   rename the label to "More" and use the `Ellipsis` icon. On phones the
   `/settings` page title says "More". The route stays `/settings`. The top of
   the page already lists Bank transactions, Goals, AI Coach and Accounts;
   under them add a "Settings" sub-heading before Profile, House spend and the
   rest.
2. **One name for unassigned money: "Left to plan".** Replace "To budget" on
   the Dashboard card and "Ready to assign" on the Budget banner (and any
   other place that number is labelled). It's plain English and matches
   "Plan your money" in the welcome.

## Phase 2: first-run welcome and region

Shown once, on every platform, before anything else. Not shown again after it
is finished or skipped.

### Screens

Full screen on phones (shadcn `Dialog` sized to the viewport, no closing by
tapping outside), a normal `Dialog` on desktop. Each screen has a big primary
button (at least 44px tall) and a "Skip" text button.

**1. Welcome**

> **Welcome**
> This app helps you see where your money goes and plan what to do with it.
> Everything stays on this phone. No sign-up, no internet needed.
>
> [Next]

**2. Where do you live?**

> **Where do you live?**
> We use this to show the right currency and examples.
>
> ( ) **Pakistan**: amounts in rupees (PKR)
> ( ) **Another country**: choose your currency
>
> [Next]

Use the shadcn `RadioGroup` (add it with `pnpm dlx shadcn@latest add
radio-group`) styled as two big tappable cards. "Another country" shows a
`Combobox` of currencies: USD, EUR, GBP, CAD, AUD, AED, SAR, INR first, then
the rest of `Intl.supportedValuesOf("currency")`, searchable.

**3. How it works**

> **How it works**
> 1. **Add your accounts.** Your bank, the cash in your wallet, or
>    JazzCash/Easypaisa.
> 2. **Plan your money.** Decide how much goes to food, rent, bills and
>    savings.
> 3. **Write down what you spend.** Tap **+** and type the amount and a
>    category name, like `3000 groceries`.
> 4. **Let AI pick the category (optional).** Then `3000 fast food` goes to the
>    right place on its own. Turn it on in Settings under AI providers. An
>    online AI sees what you type.
>
> [Add my first account] [Look around first]

"Add my first account" opens the existing `AddAccount` sheet. "Look around
first" closes the welcome. Either one marks onboarding done and turns tours on.

**Existing users** (who already have an account) see only screen 2, so they can
set their region once.

### Region examples

Keep one small map in `lib/region.ts` and use it in the welcome, the tours and
the quick-add placeholder:

| | Pakistan (`pk`) | Another country (`intl`) |
| --- | --- | --- |
| Currency | PKR | chosen in screen 2 |
| Number grouping | lakh: `1,23,45,678`, charts `12.3L`, `2.3Cr` | lakh for INR, BDT, NPR; otherwise `12,345,678`, charts `1.2M` |
| Wallet example | cash, JazzCash, Easypaisa | cash, a card |
| Bank example | HBL, Meezan | your bank |
| Quick add | `3000 fast food` | `12 lunch` |
| Goal example | Eid, a new phone | a holiday, a new phone |

### What the choice changes in v1

- **Number grouping.** Lakh grouping (`en-IN` number format) for PKR, INR, BDT
  and NPR; `en-US` for everything else. Applies to every amount and to chart
  labels.
- The AI coach uses the saved currency instead of the hardcoded `PKR` in
  `lib/ai/context.ts`, `lib/ai/approval.ts` and `components/chat/tool-format.ts`.
- The examples above in the welcome, the tours and the quick-add placeholder.
- Amounts still show **no currency symbol** (decided).

### Data

- `app_settings` keys: `region` (`pk` or `intl`), `currency` (ISO code),
  `onboarding_completed_at` (ISO date-time). Kept in the database so a restored
  backup doesn't ask again.
- Read and write them in `lib/settings.ts` with `getSetting` and `setSetting`.
  Write through one server action, `completeOnboarding({ region, currency })`,
  in `app/actions/settings/mutations.ts` with a zod schema.
- Add `{ region, currency, onboardingDone }` to the data the `StoreProvider`
  gets, in the web layout loader and in `appLayoutLoader` in Tauri.
- **Number locale:** almost every amount goes through `formatMoney` (no
  options) or `formatCompactMoney` in `lib/money.ts`, including `<Money>`,
  goal cards, the three dashboard charts and `InputNumber` on blur. Add one
  module-level locale there with `setMoneyLocale(locale)`, used as the default
  by both functions. `lib/region.ts` exports `numberLocaleFor(currency)`
  (`en-IN` for PKR, INR, BDT, NPR, else `en-US`). Set it before the first
  render: in `appLayoutLoader` (Tauri), and in the web root layout on the
  server plus in `StoreProvider` on the client. Set it again when the region
  changes, then refresh. Don't pass a locale through every call site.
- Logic goes in `hooks/use-onboarding.ts` (step, choice, submit). The UI goes
  in `components/onboarding/` (one component per screen plus the flow). Mount
  it in `app/layout.tsx` and `tauri/src/app-layout.tsx`.

## Phase 3: per-screen tours (phones)

### How it works

- `pnpm add driver.js`. Import its CSS once, then add our theme under a
  `.pf-tour` popover class in `app/globals.css`: 16px body text, 18px
  semibold title, 44px buttons, primary colour on Next and Done.
- **Steps:** one file per screen in `lib/tours/` (`dashboard.ts`, `budget.ts`,
  ...), each exporting a function `(examples) => DriveStep[]`. Targets are
  `[data-tour="..."]` attributes added to existing elements. Don't target by
  class or text.
- **Hook:** `tauri/src/hooks/use-route-tour.ts` picks the tour for the current
  route and:
  - starts it automatically the first time the screen opens, only on phones,
    only after onboarding is done, and only when the first step's target is on
    screen;
  - drops steps whose target isn't on screen (for example an empty budget);
  - remembers it was seen in localStorage under `pf:tour:<screen>:v1` (bump `v`
    to show a changed tour again);
  - closes the tour when the route changes, and on the Android back button via
    `useBackClose`;
  - turns off animation when the user prefers reduced motion.
- **? button:** `components/tour/tour-context.tsx` holds `{ start }`.
  `tauri/src/components/tour-provider.tsx` provides it from the hook in
  `app-layout.tsx`. `components/tour/tour-help-button.tsx` is a shadcn ghost
  icon `Button` (`CircleHelp`, label "Show me around this screen"). Render it
  in `components/page-header.tsx` next to the title. With no provider (web,
  desktop) it renders nothing.
- **Settings:** a "Show tips again" button under More → Settings clears every
  `pf:tour:*` key.
- Popover buttons: **Back**, **Next**, and **Got it** on the last step, plus a
  close (×). Progress reads "2 of 5".

### Tour text

The final text lives in `lib/tours/<screen>.ts`; edit it there. Each step is a
short title plus one or two sentences, and `{wallet}`, `{bank}`, `{quickAdd}`,
`{quickAddByName}` and `{goal}` come from `REGION_EXAMPLES`.

| Screen | Tour file | What it points at |
| --- | --- | --- |
| Dashboard `/` | `dashboard.ts` | welcome card, Net worth, Left to plan, Spent, the **+** button, the More tab |
| Budget `/budget` | `budget.ts` | Left to plan banner, a group, a category, the month button, the budget menu |
| Transactions `/transactions` | `transactions.ts` | a transaction, All accounts, Filter, New |
| Bank transactions `/bank-transactions` | `bank-transactions.ts` | intro card, Connect Gmail (before connecting), bank senders, Sync, the review list |
| Goals `/goals` | `goals.ts` | intro card, New goal, a goal card |
| AI Coach `/chat` | `chat.ts` | the message box, "you stay in charge" card, History |
| More `/settings` | `more.ts` | Bank/Goals/AI Coach links, Accounts, Hide amounts, Region and currency, AI providers, Back up |

Steps whose target isn't on screen (no goals yet, Gmail already connected) are
skipped by driver.js (`skipMissingElement`).

## Accessibility checklist

- Text at least 16px; buttons and tap areas at least 44px.
- Every step can be closed; Android back closes the tour or welcome instead of
  leaving the screen.
- Reduced motion turns off tour animation.
- Popovers stay inside the screen at 360px wide, in light and dark.
- The welcome flow works with TalkBack: headings, labelled radio cards, focus
  starts on the title.

## Tests

- Vitest (`test/settings.test.ts`): saving and reading region, currency and
  onboarding done; the AI context uses the saved currency. A money test:
  `formatMoney` and `formatCompactMoney` give `1,23,45,678` and `2.3Cr` with
  PKR, and `12,345,678` and `23.5M` with USD.
- e2e (`tauri/e2e/`): an empty database shows the welcome; choosing Pakistan
  and finishing reaches the Dashboard; the Budget tour starts on its first
  visit and not on the second; **?** replays it; "Show tips again" resets it.
  Screenshot every tour step at 360x740 and 390x844 in light and dark, and add
  the welcome screens to the phone audit.
- **Result (2026-12-14):** all tours step through to the end on phone (Dashboard
  6, Budget 5, Transactions 4, Bank 2 when Gmail isn't connected, Goals 3, Chat
  3, More 6). A tour doesn't repeat once seen; **?** replays it; Android and
  browser back close it; "Show tips again" resets it. Checked at 360x740 and in
  dark theme. Region: lakh grouping (`1,01,043.75`) for PKR, en-US grouping
  restored otherwise. The welcome flow finishes and stays closed.

## Tasks

| # | Task | Main files | Status |
| --- | --- | --- | --- |
| 1 | Settings tab → More, "Settings" sub-heading, "Left to plan" label | `mobile-tab-bar.tsx`, `settings-page.tsx`, dashboard and budget cards, AI prompt | done |
| 2 | Region and currency settings, server action, store data, lakh grouping via `setMoneyLocale`, AI uses saved currency, tests | `lib/region.ts`, `lib/settings.ts`, `lib/money.ts`, `app/actions/settings/onboarding-mutations.ts`, layout loaders, `lib/ai/`, `components/chat/tool-format.ts` | done |
| 3 | Welcome flow UI and hooks, mounted on web and Tauri, Region setting, quick-add placeholder | `components/onboarding/`, `hooks/use-onboarding.ts`, `hooks/use-region-choice.ts`, `components/settings/region-setting.tsx` | done |
| 4 | driver.js engine, theme, ? button, Android back, Show tips again, Dashboard tour | `tauri/src/hooks/use-route-tour.ts`, `tauri/src/lib/create-tour.ts`, `tauri/src/tour.css`, `components/tour/`, `lib/tours/` | done |
| 5 | Tours for the other six screens and `data-tour` attributes | `lib/tours/*.ts`, screen components | done |
| 6 | e2e: welcome flow, every tour at 390 and 360 wide, replay, reset, back button, lakh grouping | `tauri/e2e/run.ts` | done. Run 2026-12-14: 220/223 passed, exit 0. Known gaps: "CSV import adds rows", "accept one pending item…" (strict-mode Accept button), "mobile quick-add: per-entry Undo…" |

## What changed from the plan

- **Tour theme** is in `tauri/src/tour.css` (imported by `tauri/src/main.tsx`),
  not `app/globals.css`, because tours only run in the Tauri app.
- **driver.js 1.14 options:** `skipMissingElement` drops steps whose target
  isn't on screen, so no step filtering of our own. driver.css doesn't stop its
  fade animations under reduced motion, so `animate` is turned off in code.
  Tapping the dark overlay goes to the next step.
- **Auto-start** waits ~600ms and skips if a dialog or drawer is open (for
  example the Add account sheet right after the welcome). The **?** button
  still works, and the tour tries again the next time the screen opens.
- **A tour is marked seen** however it ends, including navigating away.
- **Welcome:** Skip is hidden on "How it works", so a chosen region is never
  thrown away; Back and Skip share a row. Android back = Skip. Escape on
  desktop = Skip. The intl wallet example is "PayPal or Revolut".
- **Region in Settings:** "Region and currency" is the first settings section
  on Tauri and a section on the web settings page. Saving it re-stamps
  `onboarding_completed_at`, which is harmless.
- **Defaults:** until someone picks a region, numbers stay `en-US` and the AI
  says PKR, so nothing changed for existing users who skip.
- **AI Coach** has no page title, so its **?** button sits in the chat header
  next to History.
- **Tips:** "Show tips again" is a phone-only section, More → Tips.
- **Welcome "How it works" (task 6):** item 3 now says to type the amount and a
  category name (`3000 groceries`, `40 groceries`). New item 4 says AI is
  optional and needed for entries without a category name (`3000 fast food`),
  set up in Settings → AI providers (on-device model or online key; an online
  AI sees what you type). `REGION_EXAMPLES` gained `quickAddByName`.
- **Tours (task 6):** the Dashboard "Add spending" step and a new More step,
  "AI helper (optional)", say the same. Steps whose target isn't on screen are
  dropped before the tour starts (`presentSteps` in
  `tauri/src/lib/tour-ready.ts`), so the count is right and the last step says
  "Got it". The disabled Back button on step 1 is hidden (`tauri/src/tour.css`).
- **Dev bridge (task 6):** `lib/db/proxy-core.ts` rolls back a transaction after
  30s without activity, like the Rust backend (`tauri/src-tauri/src/db.rs`).
  Before, a page reload in the middle of a transaction blocked every query
  forever (blank pages in e2e). The warning names the first and last SQL of the
  abandoned transaction. Test: `test/proxy-core.test.ts`.

## Later: desktop tours

Tours should run on desktop too, after the phone version ships. The desktop
layout has different targets (sidebar instead of tab bar, header instead of
page titles), so it needs its own steps in `lib/tours/` and a desktop branch
in the route tour hook. The welcome flow already runs on desktop in Phase 2.

## Decisions (2026-12-14)

1. Unassigned money is called **"Left to plan"** everywhere.
2. **No currency symbol** on amounts.
3. **Lakh grouping** for South Asian currencies (PKR, INR, BDT, NPR), western
   grouping for the rest.
4. **Phones first**, desktop tours later.

## Open questions

1. Urdu later? If so, move the tour and welcome text into one strings file
   from the start.
