#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const SOURCE_FILE = process.env.SHELTERS_SOURCE_FILE || './shelters-source.json';
const REPAIR_EXISTING = process.env.REPAIR_EXISTING === '1';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY are required.');
  process.exit(1);
}

const REGION_SEED = [
  { key: 'prague', name_cs: 'Hlavní město Praha', name_en: 'Prague', sort_order: 1 },
  { key: 'central_bohemian', name_cs: 'Středočeský kraj', name_en: 'Central Bohemian Region', sort_order: 2 },
  { key: 'south_bohemian', name_cs: 'Jihočeský kraj', name_en: 'South Bohemian Region', sort_order: 3 },
  { key: 'plzen', name_cs: 'Plzeňský kraj', name_en: 'Plzeň Region', sort_order: 4 },
  { key: 'karlovy_vary', name_cs: 'Karlovarský kraj', name_en: 'Karlovy Vary Region', sort_order: 5 },
  { key: 'usti', name_cs: 'Ústecký kraj', name_en: 'Ústí nad Labem Region', sort_order: 6 },
  { key: 'liberec', name_cs: 'Liberecký kraj', name_en: 'Liberec Region', sort_order: 7 },
  { key: 'kralovehradecky', name_cs: 'Královéhradecký kraj', name_en: 'Hradec Králové Region', sort_order: 8 },
  { key: 'pardubice', name_cs: 'Pardubický kraj', name_en: 'Pardubice Region', sort_order: 9 },
  { key: 'vysocina', name_cs: 'Kraj Vysočina', name_en: 'Vysočina Region', sort_order: 10 },
  { key: 'south_moravian', name_cs: 'Jihomoravský kraj', name_en: 'South Moravian Region', sort_order: 11 },
  { key: 'olomouc', name_cs: 'Olomoucký kraj', name_en: 'Olomouc Region', sort_order: 12 },
  { key: 'zlin', name_cs: 'Zlínský kraj', name_en: 'Zlín Region', sort_order: 13 },
  {
    key: 'moravian_silesian',
    name_cs: 'Moravskoslezský kraj',
    name_en: 'Moravian-Silesian Region',
    sort_order: 14,
  },
];

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

function normalizeText(value) {
  if (!value || typeof value !== 'string') {
    return null;
  }
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length > 0 ? normalized : null;
}

function toNullableUrl(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return null;
  }
  return normalized;
}

function normalizeVerificationStatus(value) {
  const normalized = normalizeText(value);
  if (normalized === 'high' || normalized === 'medium' || normalized === 'needs_review') {
    return normalized;
  }
  return 'medium';
}

function normalizeStatus(value) {
  const normalized = normalizeText(value);
  if (normalized === 'approved' || normalized === 'pending' || normalized === 'rejected') {
    return normalized;
  }
  return 'approved';
}

async function upsertRegions() {
  const { error } = await supabase.from('shelter_region').upsert(REGION_SEED, { onConflict: 'key' });
  if (error) {
    throw new Error(`Failed to upsert shelter_region seed: ${error.message}`);
  }
}

async function main() {
  const raw = readFileSync(SOURCE_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  const shelters = Array.isArray(parsed.shelters) ? parsed.shelters : [];

  if (shelters.length === 0) {
    console.error('No shelters found in source file.');
    process.exit(1);
  }

  console.log(`Loaded ${shelters.length} shelters from ${SOURCE_FILE}`);
  console.log(`REPAIR_EXISTING=${REPAIR_EXISTING ? '1' : '0'}`);

  await upsertRegions();

  const { data: existingRows, error: existingError } = await supabase
    .from('animal_shelter')
    .select('id,slug,source_url');

  if (existingError) {
    throw new Error(`Failed to load existing animal shelters: ${existingError.message}`);
  }

  const existingBySourceUrl = new Map();
  const existingBySlug = new Map();
  for (const row of existingRows ?? []) {
    const sourceUrl = normalizeText(row.source_url);
    const slug = normalizeText(row.slug);
    if (sourceUrl && !existingBySourceUrl.has(sourceUrl)) {
      existingBySourceUrl.set(sourceUrl, Number(row.id));
    }
    if (slug) {
      existingBySlug.set(slug, Number(row.id));
    }
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const shelter of shelters) {
    const slug = normalizeText(shelter.slug);
    const sourceUrl = normalizeText(shelter.source_url);
    const regionKey = normalizeText(shelter.region_key);
    const name = normalizeText(shelter.name) || slug || sourceUrl;

    if (!slug || !regionKey || !name) {
      console.warn('Skipping shelter with missing required fields:', { name, regionKey, slug, sourceUrl });
      skipped += 1;
      continue;
    }

    const existingId = existingBySlug.get(slug) || (sourceUrl && existingBySourceUrl.get(sourceUrl)) || null;
    if (existingId && !REPAIR_EXISTING) {
      skipped += 1;
      continue;
    }

    const payload = {
      address: normalizeText(shelter.address),
      approved_at: new Date().toISOString(),
      approved_by_user_id: null,
      city: normalizeText(shelter.city),
      district_name: normalizeText(shelter.district_name),
      email: normalizeText(shelter.email),
      facebook_url: toNullableUrl(shelter.facebook_url),
      is_seeded: true,
      moderation_note: null,
      name,
      phone: normalizeText(shelter.phone),
      region_key: regionKey,
      slug,
      source_primary: normalizeText(shelter.source_primary),
      source_secondary: normalizeText(shelter.source_secondary),
      source_url: sourceUrl,
      status: normalizeStatus(shelter.status),
      verification_status: normalizeVerificationStatus(shelter.verification_status),
      website_url: toNullableUrl(shelter.website_url),
    };

    if (existingId) {
      const { error: updateError } = await supabase.from('animal_shelter').update(payload).eq('id', existingId);
      if (updateError) {
        console.warn(`Failed to update shelter ${slug}:`, updateError.message);
        skipped += 1;
        continue;
      }
      updated += 1;
      continue;
    }

    const { data: insertRow, error: insertError } = await supabase
      .from('animal_shelter')
      .insert([payload])
      .select('id')
      .single();

    if (insertError) {
      console.warn(`Failed to insert shelter ${slug}:`, insertError.message);
      skipped += 1;
      continue;
    }

    const insertedId = Number(insertRow.id);
    inserted += 1;

    if (sourceUrl) {
      existingBySourceUrl.set(sourceUrl, insertedId);
    }
    existingBySlug.set(slug, insertedId);
  }

  console.log('Import summary:');
  console.log(`  inserted: ${inserted}`);
  console.log(`  updated: ${updated}`);
  console.log(`  skipped: ${skipped}`);
}

main().catch((error) => {
  console.error('Animal shelter import failed:', error);
  process.exit(1);
});
