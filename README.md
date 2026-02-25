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

1. Copy `.env.example` to `.env.local` and configure required credentials:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

   # AI-assisted report photo analysis (Gemini)
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_IMAGE_MODEL=gemini-3-flash-preview
   # Stable fallback: GEMINI_IMAGE_MODEL=gemini-2.5-flash

   # AI matching v2 (hybrid inference + fingerprinting)
   AI_MATCHING_V2_ENABLED=true
   HF_API_KEY=your_huggingface_api_key
   HF_BREED_CLASSIFIER_MODEL=your-org/dogs-cats-breed-classifier-v1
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
- 🤖 AI-assisted report prefill + photo-first match suggestions
- 🌐 Multi-language support (Czech/English)

## AI matching operations

### Backfill deterministic embeddings (recommended after deploy)

This precomputes embeddings into `animal_image_feature` so ANN prefiltering can run with warm data.

```bash
curl -X POST "$APP_URL/api/report/embeddings/backfill" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"afterId":0,"limit":200}'
```

Repeat with returned `nextAfterId` until `processed` returns `0`.

### Backfill photo fingerprints (recommended after deploy)

This computes perceptual photo hashes for listing images used by AI Matching V2.

```bash
curl -X POST "$APP_URL/api/report/photo-fingerprints/backfill" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"afterId":0,"limit":100}'
```

Repeat with returned `nextAfterId` until `processed` returns `0`.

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
