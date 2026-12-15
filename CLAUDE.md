@AGENTS.md

# Start here

Read `docs/PROJECT_STATUS.md` before exploring the code. It maps the screens,
the phone UI, settings, money handling and what's in progress, and links the
active plans. Update it when a feature ships or a plan changes.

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

Delegate all coding work, and any other execution work, to subagents (Agent tool) with `model: "haiku"`. Pick the effort yourself based on task size:

| Task size | Examples                                                                          | Effort                                                |
| --------- | --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Small     | Typo fix, rename, one-line change, tweak a class/style, small config edit         | `low` (use `medium` if it touches more than one file) |
| Medium    | New component, bug fix across a few files, refactor a feature, add a route/action | `medium`                                              |
| Large     | Multi-feature changes, architecture refactors, tricky bugs, wide-reaching edits   | `high`, split into smaller, precise tasks             |

- Only ever use `haiku`. Never use `sonnet`, `opus`, `fable`, or any other model.
- If unsure between two sizes, pick the larger one.

# Git commits

Never add a Co-Authored-By line or any Claude attribution to commits or PR descriptions.
