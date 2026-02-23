# Pet Finder 🐾

A lost & found pet platform built with Next.js, allowing users to report and search for lost or found animals in their area.

## Tech Stack

- **[Next.js](https://nextjs.org/)** - React meta-framework (App Router)
- **[React](https://react.dev/)** - UI library
- **[TypeScript](https://www.typescriptlang.org/)** - Type-safe JavaScript
- **[Tailwind CSS v4](https://tailwindcss.com/)** - Utility-first CSS framework
- **[shadcn/ui](https://ui.shadcn.com/)** - Component library (Radix UI + Tailwind)
- **[Supabase](https://supabase.com/)** - Backend-as-a-Service (Auth & Database)
- **[next-intl](https://next-intl.dev/)** - Internationalization

## Project Structure

```
├── app/                    # Next App Router (routes + layouts)
├── components/             # React components (incl. shadcn/ui)
├── lib/                    # Utilities (cn, Supabase wrappers, etc.)
├── messages/               # i18n messages (cs/en)
├── public/                # Static public files
└── shared/                # Shared TypeScript types
```

## Setup

1. Copy `.env.example` to `.env.local` and configure your Supabase credentials:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

2. Install dependencies:
   ```bash
   pnpm install
   ```

## Development

Start the development server on `http://localhost:3000`:

```bash
npm run dev
```

## Production

Build for production:

```bash
npm run build
```

Start production server:

```bash
npm run start
```

## Features

- 🔐 User authentication (Supabase Auth)
- 📝 Report lost or found pets
- 🔍 Browse lost & found animals
- 📍 Location-based filtering
- 🖼️ Photo uploads
- 🌐 Multi-language support (Czech/English)

## Psí detektiv listings workflow

This project includes scripts to pull lost-animal listings from psidetektiv.cz and push them into Haciko (`animal` table).

### 1) Pull (scrape) listings to JSON

```bash
node scripts/psidetektiv-scraper-v2.mjs
```

Output file:

- `psidetektiv-phase1-listings-v2.json`

If you want a fresh full scrape, remove the output file first:

```bash
rm psidetektiv-phase1-listings-v2.json
node scripts/psidetektiv-scraper-v2.mjs
```

### 2) Push (import) listings to Supabase

Required environment variables:

- `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `IMPORT_USER_ID`

Run import:

```bash
node scripts/psidetektiv-import-to-db.mjs
```

### 3) Repair already-imported rows (recommended when parser changes)

If rows were already imported with missing photos/description, run repair mode:

```bash
REPAIR_EXISTING=1 node scripts/psidetektiv-import-to-db.mjs
```

This updates existing rows by source URL (e.g., `photo_url`, `additional_comment`, key fields) instead of skipping duplicates.

### Notes

- Import script prefers `psidetektiv-phase1-listings-v2.json`; if missing, it falls back to `psidetektiv-phase1-listings.json`.
- Dates are normalized to `YYYY-MM-DD` for DB fields.
