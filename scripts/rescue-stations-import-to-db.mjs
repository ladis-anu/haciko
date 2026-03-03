#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const SOURCE_FILE = process.env.RESCUE_STATIONS_SOURCE_FILE || './rescue-stations-source.json';
const REPAIR_EXISTING = process.env.REPAIR_EXISTING === '1';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY are required.');
  process.exit(1);
}

const REGION_SEED = [
  { key: 'west_bohemia', name_cs: 'Západní Čechy', name_en: 'West Bohemia', sort_order: 1 },
  { key: 'northwest_bohemia', name_cs: 'Severozápadní Čechy', name_en: 'Northwest Bohemia', sort_order: 2 },
  { key: 'central_bohemia', name_cs: 'Střední Čechy', name_en: 'Central Bohemia', sort_order: 3 },
  { key: 'south_bohemia', name_cs: 'Jižní Čechy', name_en: 'South Bohemia', sort_order: 4 },
  { key: 'northeast_bohemia', name_cs: 'Severovýchodní Čechy', name_en: 'Northeast Bohemia', sort_order: 5 },
  {
    key: 'bohemian_moravian_border',
    name_cs: 'Českomoravské pomezí',
    name_en: 'Bohemian-Moravian Border',
    sort_order: 6,
  },
  {
    key: 'north_moravia_silesia',
    name_cs: 'Severní Morava a Slezsko',
    name_en: 'North Moravia and Silesia',
    sort_order: 7,
  },
  {
    key: 'south_central_moravia',
    name_cs: 'Jižní a Střední Morava',
    name_en: 'South and Central Moravia',
    sort_order: 8,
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

async function upsertRegions() {
  const { error } = await supabase.from('rescue_station_region').upsert(REGION_SEED, { onConflict: 'key' });
  if (error) {
    throw new Error(`Failed to upsert rescue_station_region seed: ${error.message}`);
  }
}

async function main() {
  const raw = readFileSync(SOURCE_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  const stations = Array.isArray(parsed.stations) ? parsed.stations : [];

  if (stations.length === 0) {
    console.error('No stations found in source file.');
    process.exit(1);
  }

  console.log(`Loaded ${stations.length} stations from ${SOURCE_FILE}`);
  console.log(`REPAIR_EXISTING=${REPAIR_EXISTING ? '1' : '0'}`);

  await upsertRegions();

  const { data: existingRows, error: existingError } = await supabase
    .from('rescue_station')
    .select('id,slug,source_url');

  if (existingError) {
    throw new Error(`Failed to load existing rescue stations: ${existingError.message}`);
  }

  const existingBySourceUrl = new Map();
  const existingBySlug = new Map();
  for (const row of existingRows ?? []) {
    const sourceUrl = normalizeText(row.source_url);
    const slug = normalizeText(row.slug);
    if (sourceUrl) {
      existingBySourceUrl.set(sourceUrl, Number(row.id));
    }
    if (slug) {
      existingBySlug.set(slug, Number(row.id));
    }
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let photosUpserted = 0;

  for (const station of stations) {
    const slug = normalizeText(station.slug);
    const sourceUrl = normalizeText(station.source_url);
    const regionKey = normalizeText(station.region_key);
    const name = normalizeText(station.name) || slug || sourceUrl;

    if (!slug || !regionKey || !name) {
      console.warn('Skipping station with missing required fields:', { name, regionKey, slug, sourceUrl });
      skipped += 1;
      continue;
    }

    const existingId = (sourceUrl && existingBySourceUrl.get(sourceUrl)) || existingBySlug.get(slug) || null;
    if (existingId && !REPAIR_EXISTING) {
      skipped += 1;
      continue;
    }

    const stationPayload = {
      address: normalizeText(station.address),
      approved_at: new Date().toISOString(),
      approved_by_user_id: null,
      coverage_area: normalizeText(station.coverage_area),
      cover_image_url: toNullableUrl(station.cover_image_url),
      email: normalizeText(station.email),
      is_seeded: true,
      map_label: normalizeText(station.map_label),
      map_lat: Number.isFinite(Number(station.map_lat)) ? Number(station.map_lat) : null,
      map_lng: Number.isFinite(Number(station.map_lng)) ? Number(station.map_lng) : null,
      moderation_note: null,
      name,
      phone: normalizeText(station.phone),
      region_key: regionKey,
      slug,
      source_region_label: normalizeText(station.source_region_label),
      source_url: sourceUrl,
      station_type: normalizeText(station.station_type),
      status: 'approved',
      website_url: toNullableUrl(station.website_url),
    };

    let stationId = existingId;

    if (existingId) {
      const { error: updateError } = await supabase.from('rescue_station').update(stationPayload).eq('id', existingId);
      if (updateError) {
        console.warn(`Failed to update station ${slug}:`, updateError.message);
        skipped += 1;
        continue;
      }
      updated += 1;
    } else {
      const { data: insertRow, error: insertError } = await supabase
        .from('rescue_station')
        .insert([stationPayload])
        .select('id')
        .single();

      if (insertError) {
        console.warn(`Failed to insert station ${slug}:`, insertError.message);
        skipped += 1;
        continue;
      }

      stationId = Number(insertRow.id);
      inserted += 1;

      if (sourceUrl) {
        existingBySourceUrl.set(sourceUrl, stationId);
      }
      existingBySlug.set(slug, stationId);
    }

    if (!stationId) {
      skipped += 1;
      continue;
    }

    const { error: deletePhotosError } = await supabase
      .from('rescue_station_photo')
      .delete()
      .eq('rescue_station_id', stationId);
    if (deletePhotosError) {
      console.warn(`Failed to reset photos for station ${slug}:`, deletePhotosError.message);
      skipped += 1;
      continue;
    }

    const gallery = Array.isArray(station.gallery) ? station.gallery : [];
    const photoPayload = gallery
      .map((photo, index) => ({
        alt: normalizeText(photo.alt),
        image_url: toNullableUrl(photo.image_url),
        rescue_station_id: stationId,
        sort_order: Number.isFinite(Number(photo.sort_order)) ? Number(photo.sort_order) : index,
        thumb_url: toNullableUrl(photo.thumb_url),
      }))
      .filter((photo) => !!photo.image_url);

    if (photoPayload.length > 0) {
      const { error: insertPhotosError } = await supabase.from('rescue_station_photo').insert(photoPayload);
      if (insertPhotosError) {
        console.warn(`Failed to insert photos for station ${slug}:`, insertPhotosError.message);
        skipped += 1;
        continue;
      }
      photosUpserted += photoPayload.length;
    }
  }

  console.log('Import summary:');
  console.log(`  inserted: ${inserted}`);
  console.log(`  updated: ${updated}`);
  console.log(`  skipped: ${skipped}`);
  console.log(`  photos upserted: ${photosUpserted}`);
}

main().catch((error) => {
  console.error('Rescue station import failed:', error);
  process.exit(1);
});
