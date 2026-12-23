@AGENTS.md

# Start here

Read `docs/PROJECT_STATUS.md` before exploring the code. It maps the screens,
the phone UI, settings, money handling and what's in progress, and links the
active plans. Update it when a feature ships or a plan changes.

# Goal

Launch on Google Play as v1.0: free, no subscription, no ads, aimed first at
people in Pakistan. Phone comes first. Judge every change as someone who just
installed the app and has never budgeted:

- They can log spending without setting up a budget, AI or bank import first.
- Plain words, no jargon ("Left to plan", not "To budget"). No provider or
  technical terms unless the user is choosing one.
- Empty screens say what to do next and have the button for it.
- Red means the user should act, never "you haven't set this up yet".
- What the app says about privacy must be true in the code.

# Google Play rules that affect code

- `READ_SMS` is only allowed as "SMS-based money management". Show the in-app
  disclosure with a way to decline right before asking for permission.
- Never send personal or non-bank SMS off the phone.
- Update `PRIVACY.md` whenever the data that leaves the phone changes.
- The package ID `com.personal_finance.app` can't change after the first upload.

# Project rules

## UI: only shadcn/ui

- Build UI only from shadcn/ui components in `components/ui`. Don't hand-roll a
  button, dialog, popover, tabs, badge, progress bar, etc.
- Never use native browser pickers or widgets (`<input type="date|month|time|
number|color">`, `<select>`, `<dialog>`). Dates and months use `Calendar`
  inside a `Popover`; options use `Select`/`Combobox`.
- Money inputs use `InputNumber` (`components/ui/input-number.tsx`), which
  formats on blur and evaluates math like `1+3`; never a plain `Input`.
- If a component is missing, add it with the shadcn CLI
  (`pnpm dlx shadcn@latest add <component>`) instead of writing a custom one.
  Config is in `components.json` (style `radix-nova`, aliases `@/components/ui`).
- Style with Tailwind utility classes and the existing theme tokens.

## Code style: DRY and KISS

- Keep it simple. Choose the plainest solution that works; no speculative
  abstractions or options nobody asked for.
- Don't repeat yourself. Before writing a helper, look for an existing one in
  `lib/` or `hooks/` and reuse it; extract shared logic instead of copying it.
- No comments unless something is genuinely non-obvious.

## Business logic lives in custom hooks

- Components render. State, derived values, effects, event handlers and calls
  to server actions belong in custom hooks (`hooks/` for shared ones, or a
  `use-*.ts` file next to the feature for feature-specific ones).
- Keep hooks short and focused on one job. When a hook grows, split it into
  smaller hooks in separate files and compose them.
- One component or hook per file; split large files into smaller ones.

## Data and money

- Reads: async functions in `lib/*.ts`, called from server components (web)
  or React Router loaders (Tauri). Writes: domain functions in `lib/` using
  `withTransaction`, exposed via `serverAction` in
  `app/actions/**/mutations.ts`. See `docs/ARCHITECTURE.md`.
- Money is integer cents (`lib/money.ts`); dates are `YYYY-MM-DD` strings.
- Tests use `createTestDb()` and must import app modules dynamically after it,
  never touching the real `db.sqlite`.

# Model selection

Delegate all coding work, and any other execution work, to subagents (Agent tool). Use `model: "haiku"` by default and pick its effort yourself based on task size:

| Task size | Examples                                                                          | Effort                                                |
| --------- | --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Small     | Typo fix, rename, one-line change, tweak a class/style, small config edit         | `low` (use `medium` if it touches more than one file) |
| Medium    | New component, bug fix across a few files, refactor a feature, add a route/action | `medium`                                              |
| Large     | Multi-feature changes, architecture refactors, tricky bugs, wide-reaching edits   | `high`, split into smaller, precise tasks             |

- When a task needs something special that Haiku is likely to get wrong (tricky
  bugs, native Android code, risky money or data changes), use
  `model: "sonnet"` (Sonnet 5.6), always with `effort: "medium"`.
- Never use `opus`, `fable`, or any other model.
- If unsure between two sizes, pick the larger one.

# Git commits

Never add a Co-Authored-By line or any Claude attribution to commits or PR descriptions.
