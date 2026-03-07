# AGENTS.md

Guidance for agentic coding assistants operating in this repository.

## Quick start for agents

- Read this file fully before making changes.
- Prefer focused diffs in existing patterns; avoid opportunistic refactors.
- Use `pnpm run check` and targeted Playwright tests for touched behavior.
- Keep user-facing strings in `messages/cs.json` and `messages/en.json` in sync.
- Use Supabase client wrappers from `lib/supabase/*` instead of ad-hoc clients.
- Prefer role/label selectors in tests and UI changes.
- Before finalizing, confirm changed files and summarize risks/next steps.

## Scope and priority

1. Follow direct user instructions first.
2. Then follow this file for repo conventions.
3. Preserve local patterns unless migration is requested.

## External rules (Cursor/Copilot)

- Checked locations:
  - `.cursor/rules/`
  - `.cursorrules`
  - `.github/copilot-instructions.md`
- Current status: no Cursor/Copilot rule files found.
- This file is the canonical guidance for this repo.

## Tech stack snapshot

- Next.js 16 App Router
- TypeScript (strict), React 19
- Tailwind + Radix/shadcn-style UI
- `next-intl` with locale routes under `app/[locale]`
- Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- Ultracite for lint/format
- Playwright E2E in `tests/e2e`
- Package manager: `pnpm`

## Build, lint, and test commands

```bash
# Install dependencies
pnpm install

# Dev / build / prod run
pnpm run dev
pnpm run build
pnpm run start

# Lint + format checks
pnpm run check
pnpm run lint

# Auto-fix formatting/lint
pnpm run fix

# Type check
pnpm exec tsc --noEmit --pretty false

# Playwright (dev server must be running)
npx playwright test

# Single file
npx playwright test tests/e2e/filters.spec.ts

# Single test by name
npx playwright test --grep "reward filter can be reset back to all"

# Single test by file + line
npx playwright test tests/e2e/filters.spec.ts:87

# Interactive / debug
npx playwright test --ui
npx playwright test --headed
```

## Project layout

```text
app/                         # App Router pages, layouts, API routes
app/[locale]/                # Localized routes (cs/en)
components/                  # Reusable UI and domain components
components/animal-filters/   # Filter state/query/persistence helpers
lib/                         # Utilities and integrations (Supabase, helpers)
lib/promotion-worker/        # Promotion job queue: claim, launch, stop, retry
messages/                    # Translation files (cs.json, en.json)
shared/                      # Shared types via #shared/* alias
supabase/migrations/         # SQL migrations
tests/e2e/                   # Playwright E2E specs
```

## Code style guidelines

### TypeScript

- Avoid `any`; use `unknown` + narrowing.
- Prefer `interface` for object contracts, `type` for unions/literals.
- Use `import type { ... }` for type-only imports.
- Model nullability explicitly (`string | null`, etc.).
- Keep function signatures explicit when readability improves.

### React and Next.js

- Prefer Server Components; add `'use client'` only when required.
- Keep hooks top-level with complete dependency arrays.
- Avoid defining components inside components unless justified.
- Follow App Router file conventions (`page.tsx`, `layout.tsx`, route handlers).
- Route handlers should return `NextResponse.json(...)` with clear status codes.

### Imports and module paths

- Use aliases:
  - `@/` for app code
  - `#shared/` for shared types
- Group imports in this order:
  1. external packages, 2) internal modules, 3) type imports.
- Prefer specific imports over namespace imports.

### Formatting and linting

- Let Ultracite enforce style (`pnpm run check` / `pnpm run fix`).
- Match existing style: semicolons, single quotes, readable line lengths.
- Avoid manual style-only refactors unrelated to the task.
- Do not commit with lint/type errors in changed files.

### Naming

- Components/types: PascalCase (`AnimalCard`, `AnimalFilters`).
- Variables/functions: camelCase.
- Constants: UPPER_SNAKE_CASE.
- Keep file naming consistent with surrounding files (kebab-case/route conventions).

### Error handling and logging

- Wrap expected-failure async boundaries in `try/catch`.
- Use `console.error(...)` for operational failures.
- Return/show user-friendly fallback states.
- Never swallow errors silently.

### i18n

- Default locale is Czech (`cs`), English (`en`) is also supported.
- Client components: `useTranslations()`.
- Server components: `getTranslations()` / `setRequestLocale(...)`.
- Do not hardcode user-facing strings when translation keys exist.

### UI and accessibility

- Prefer semantic elements and accessible labels/roles.
- Ensure controls are testable via role/label selectors.
- Keep keyboard interactions intact for select/dropdown/dialog patterns.

### Data and Supabase

- Use repo wrappers (`createSupabaseBrowserClient`, `createSupabaseServerClient`).
- For server-side admin operations use `createSupabaseAdminClient()` from `lib/supabase/admin`.
  Create the client once at the handler entry point and pass it as a parameter to sub-functions
  rather than calling `createSupabaseAdminClient()` in every function.
- Keep queries typed and defensive around nullable/missing columns.
- Add schema changes as migrations under `supabase/migrations/`.

## Testing guidance

- E2E framework: Playwright (`@playwright/test`).
- Place tests in `tests/e2e/*.spec.ts`.
- Use behavior-focused test names.
- Prefer role/label selectors over brittle CSS selectors.
- Keep assertions inside `test(...)` blocks.
- Never commit `.only` or `.skip`.
- Never loosen test assertions just to make them pass.
- Failing real tests is better than fake passing tests.

## Agent workflow expectations

- Inspect nearby code before editing; follow local conventions.
- Make focused, minimal diffs; avoid opportunistic refactors.
- When behavior changes, update/add tests in the same area.
- Run targeted checks first, then broader checks as needed.
- Do not revert unrelated user changes.
- Avoid destructive git operations unless explicitly requested.
- Never add backwards compatibility without explicit approval.

### Psí detektiv import scripts (repo convention)

- Scrape script: `scripts/psidetektiv-scraper-v2.mjs` writes `psidetektiv-phase1-listings-v2.json`.
- Import script: `scripts/psidetektiv-import-to-db.mjs` prefers v2 JSON and can repair existing rows with `REPAIR_EXISTING=1`.
- When parser/import behavior changes, update `README.md` workflow section in the same PR.

## Pre-PR / pre-commit checklist

- Changed files pass `pnpm run check` (or targeted equivalent).
- Type check passes: `pnpm exec tsc --noEmit --pretty false`.
- Relevant Playwright tests pass for modified flows.
- New i18n strings are added to both `messages/cs.json` and `messages/en.json`.
- Update docs/config when commands or behavior change.
