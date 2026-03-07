# Animal Shelters Import (Czechia)

This import mirrors the rescue-stations seeding flow, but targets the `animal_shelter` directory.

## Files

- Migration: `supabase/migrations/20260307143000_animal_shelters.sql`
- Source dataset: `shelters-source.json`
- Import script: `scripts/shelters-import-to-db.mjs`

## Required env

- `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`)
- `SUPABASE_SERVICE_ROLE_KEY`

## Run

```bash
pnpm db:import:shelters
```

By default, existing rows are skipped.

### Repair/update existing rows

```bash
REPAIR_EXISTING=1 pnpm db:import:shelters
```

### Custom source file

```bash
SHELTERS_SOURCE_FILE=./my-shelters.json pnpm db:import:shelters
```

## Notes

- Import seeds `shelter_region` first.
- Import writes to `animal_shelter` with `status=approved`, `is_seeded=true`.
- Existing row matching order: `source_url` first, then `slug`.
