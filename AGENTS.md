# AGENTS.md

This file provides guidance for agentic coding assistants working in this repository.

## Build/Test Commands

```bash
# Development server (starts on http://localhost:3000)
npm run dev

# Production build
npm run build

# Preview production build
npm run preview

# Generate static site
npm run generate

# Run Playwright E2E tests (requires dev server running on localhost:3000)
npx playwright test

# Run single test file
npx playwright test tests/e2e/homepage.spec.ts

# Run specific test
npx playwright test --grep "homepage has expected elements"

# Run tests with UI mode
npx playwright test --ui

# Install dependencies
npm install
```

## Project Structure

```
app/                    # Frontend application code
  components/           # Vue components (including shadcn-vue UI components)
  pages/               # Application pages/routes (file-based routing)
  plugins/             # Nuxt plugins (DateUtils, AnimalUtils, FileUtils)
  composables/         # Composition API utilities
  constants/           # Constants and form options
  middleware/          # Route middleware
  lib/                 # Utility functions (cn for className merging)
server/                # Server-side API routes (Nitro)
shared/                # Shared TypeScript type definitions
tests/                 # Playwright E2E tests
```

## Code Style Guidelines

### Vue Components
Use `<script setup lang="ts">` with Composition API (`ref`, `computed`, `watch`, `onMounted`). Use `$t()` in templates, `useI18n()` in script. Use `defineProps<>` and `defineEmits<>` with generics. Prefer shadcn-vue components and Tailwind classes.

```vue
<script setup lang="ts">
import { ref, computed } from 'vue';
import { Button } from '@/components/ui/button';
import type { AnimalDetail } from '#shared/types/AnimalFormData';

const props = defineProps<{ animal: AnimalDetail }>();
const emit = defineEmits<{ (e: 'update', data: AnimalFormData): void }>();
const { t } = useI18n();
</script>
```

### TypeScript
No `any` types. Use `interface` for object shapes, `type` for unions. Import types with `import type { }`. Use `Partial<>` for optional properties, `Array<>` for arrays. Explicit `null`/`undefined` handling.

### Server API Routes
Use `defineEventHandler` with try-catch. Return errors with `createError`. Import types from `#shared/types/`. Use `serverSupabaseClient` for Supabase.

```typescript
import { serverSupabaseClient } from '#supabase/server';

export default defineEventHandler(async event => {
    try {
        const client = await serverSupabaseClient(event);
        const { data, error } = await client.from('table').select('*');
        if (error) throw error;
        return data;
    } catch (error) {
        return createError({ statusCode: 500, statusMessage: 'Error' });
    }
});
```

### Formatting (`.prettierrc`)
Semicolons: required, Single quotes: required, Trailing commas: all, Print width: 120, Tab width: 2 (spaces), Arrow parens: always

### Naming Conventions
Components: PascalCase (`AnimalCard.vue`), Pages/Files: kebab-case (`animal-form.vue`), Variables/functions: camelCase, Constants: UPPER_SNAKE_CASE, Types: PascalCase

### Imports
Use `@/` for app imports, `#shared/` for shared types, `#supabase/` for Supabase. Group: external libs, internal components, then types.

### Error Handling
Use try-catch for async ops, log with `console.error()`. Provide user-friendly messages. Handle Supabase errors properly.

### Plugins
Register in `app/plugins/` using `defineNuxtPlugin`. Access via `useNuxtApp()` with `$` prefix (e.g., `$dateUtils`).

### i18n
Default locale: Czech (`cs`), also English (`en`). Use `$t('key.path')` in templates, `useI18n()` in script.

### State Management
Use Pinia for global state, `ref`/`reactive` for local state, `useFetch` for data fetching with caching.

### Constants
Store in `app/constants/`, export with `export const` (not default).

## Testing

Use Playwright for E2E testing. Store tests in `tests/e2e/`. Use `test()` and `expect` from `@playwright/test`. Start dev server before running tests. Use descriptive test names.

```typescript
import { test, expect } from '@playwright/test';

test('homepage has expected elements', async ({ page }) => {
    await page.goto('http://localhost:3000/');
    await expect(page.getByRole('link', { name: 'Lost Animals' })).toBeVisible();
});
```

## Key Integrations

- **Supabase**: `useSupabaseClient()`, `useSupabaseUser()`, `serverSupabaseClient()`
- **i18n**: `$t()` in templates, `useI18n()` in script
- **Routing**: `useRouter()`, `navigateTo()`, file-based routes in `app/pages/`
- **UI Components**: Import from `@/components/ui/` (shadcn-vue)
- **Icons**: Use `lucide-vue-next` or SVG icons from `app/assets/svg/`

## Important Notes

- Use `#shared/types/` for types shared between client and server
- Server routes in `server/api/` are auto-registered as `/api/*`
- Use `import.meta.server` for server-only code checks
- Use `import.meta.client` for client-only code checks
- The app uses Nuxt 4 with Vue 3.5 Composition API
- Default locale is Czech, English is secondary
