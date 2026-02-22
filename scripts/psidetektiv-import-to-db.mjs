// Phase 2+3: Map psidetektiv raw values to Haciko IDs and insert into animal table
// Usage: node scripts/psidetektiv-import-to-db.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { URL, fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// Load environment variables
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Normalization helpers
function normalizeText(text) {
  if (!text) return "";
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove diacritics
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildBreedMap(breeds) {
  const map = new Map();
  for (const breed of breeds) {
    const normalized = normalizeText(breed.name);
    map.set(normalized, breed.id);

    // Add some common aliases
    if (normalized.includes("krizenec") || normalized.includes("kříženec")) {
      map.set("krizenec", breed.id);
      map.set("kříženec", breed.id);
    }
  }

  // Add common aliases that might not match exactly
  // These will be added after we see what breeds exist in DB
  return map;
}

function buildRegionMap(regions) {
  const map = new Map();
  for (const region of regions) {
    const normalized = normalizeText(region.name);
    map.set(normalized, region.id);

    // Add common aliases
    if (normalized.includes("praha")) {
      map.set("hlavni mesto praha", region.id);
      map.set("praha", region.id);
    }
  }
  return map;
}

function buildDistrictMap(districts) {
  const map = new Map();
  for (const district of districts) {
    const normalized = normalizeText(district.name);
    map.set(normalized, district.id);
  }
  return map;
}

async function loadReferenceData() {
  const [breedsRes, regionsRes, districtsRes] = await Promise.all([
    supabase.from("breed").select("id, name, animal_type"),
    supabase.from("region").select("id, name"),
    supabase.from("district").select("id, name, region_id"),
  ]);

  if (breedsRes.error) throw new Error(`Failed to load breeds: ${breedsRes.error.message}`);
  if (regionsRes.error) throw new Error(`Failed to load regions: ${regionsRes.error.message}`);
  if (districtsRes.error) throw new Error(`Failed to load districts: ${districtsRes.error.message}`);

  return {
    breeds: breedsRes.data,
    districts: districtsRes.data,
    regions: regionsRes.data,
  };
}

function mapBreed(breedRaw, breedMap) {
  if (!breedRaw) return null;

  const normalized = normalizeText(breedRaw);

  // Direct match
  if (breedMap.has(normalized)) {
    return breedMap.get(normalized);
  }

  // Try partial matches
  for (const [key, id] of breedMap.entries()) {
    if (key.includes(normalized) || normalized.includes(key)) {
      return id;
    }
  }

  // Common breed name mappings
  const aliases = {
    "border terier": "border terier",
    "border teriér": "border terier",
    "labradorsky retriever": "labradorsky retriever",
    "labrador": "labradorsky retriever",
    "nemecky ovac": "nemecky ovac",
    "nemecky ovčák": "nemecky ovac",
    "bostonsky terier": "bostonsky terier",
    "bostonský teriér": "bostonsky terier",
    "jack russell": "jack russell terier",
    "beagle": "beagle",
    "briard": "briard",
    "jezevcik": "jezevcik",
    "jezevčík": "jezevcik",
    "doberman": "doberman",
    "dobrman": "doberman",
  };

  for (const [alias, target] of Object.entries(aliases)) {
    if (normalized.includes(alias)) {
      const targetNorm = normalizeText(target);
      if (breedMap.has(targetNorm)) {
        return breedMap.get(targetNorm);
      }
    }
  }

  return null;
}

function mapRegion(regionRaw, regionMap) {
  if (!regionRaw) return null;

  const normalized = normalizeText(regionRaw);

  // Direct match
  if (regionMap.has(normalized)) {
    return regionMap.get(normalized);
  }

  // Try partial matches
  for (const [key, id] of regionMap.entries()) {
    if (key.includes(normalized) || normalized.includes(key)) {
      return id;
    }
  }

  return null;
}

function mapDistrict(districtRaw, cityRaw, districtMap, regionId) {
  if (!districtRaw && !cityRaw) return null;

  // Try district first
  if (districtRaw) {
    const normalized = normalizeText(districtRaw);
    if (districtMap.has(normalized)) {
      return districtMap.get(normalized);
    }

    // Try partial matches
    for (const [key, id] of districtMap.entries()) {
      if (key.includes(normalized) || normalized.includes(key)) {
        return id;
      }
    }
  }

  // Try city as fallback (might match district name)
  if (cityRaw) {
    const normalized = normalizeText(cityRaw);
    if (districtMap.has(normalized)) {
      return districtMap.get(normalized);
    }
  }

  return null;
}

async function main() {
  console.error("Loading reference data from Supabase...");
  const { breeds, regions, districts } = await loadReferenceData();
  console.error(`Loaded ${breeds.length} breeds, ${regions.length} regions, ${districts.length} districts`);

  const breedMap = buildBreedMap(breeds);
  const regionMap = buildRegionMap(regions);
  const districtMap = buildDistrictMap(districts);

  console.error("\nLoading extracted listings...");
  const listingsPath = new URL("../psidetektiv-phase1-listings.json", import.meta.url);
  const listings = JSON.parse(readFileSync(listingsPath, "utf8"));
  console.error(`Loaded ${listings.length} listings`);

  console.error("\nMapping listings to Haciko IDs...");
  const mapped = [];
  const stats = {
    breedMatched: 0,
    breedUnmatched: new Set(),
    districtMatched: 0,
    districtUnmatched: new Set(),
    regionMatched: 0,
    regionUnmatched: new Set(),
  };

  for (const listing of listings) {
    const breedId = mapBreed(listing.breed_raw, breedMap);
    const regionId = mapRegion(listing.region_raw, regionMap);
    const districtId = mapDistrict(listing.district_raw, listing.city, districtMap, regionId);

    if (breedId) stats.breedMatched++;
    else if (listing.breed_raw) stats.breedUnmatched.add(listing.breed_raw);

    if (regionId) stats.regionMatched++;
    else if (listing.region_raw) stats.regionUnmatched.add(listing.region_raw);

    if (districtId) stats.districtMatched++;
    else if (listing.district_raw || listing.city) stats.districtUnmatched.add(listing.district_raw || listing.city);

    mapped.push({
      // Required fields
      event_type: listing.event_type,
      animal_type: listing.animal_type,
      status: "active",

      // Optional fields
      breed_id: breedId,
      city: listing.city,
      color: listing.color,
      district_id: districtId,
      event_date: listing.event_date,
      gender: listing.gender,
      last_seen: listing.last_seen,
      name: listing.name,
      region_id: regionId,
      size: listing.size,

      // Source tracking
      source_url: listing.source_url,
      source: "psidetektiv_import",
    });
  }

  console.error("\nMapping statistics:");
  console.error(`  Breeds: ${stats.breedMatched}/${listings.length} matched`);
  console.error(`  Regions: ${stats.regionMatched}/${listings.length} matched`);
  console.error(`  Districts: ${stats.districtMatched}/${listings.length} matched`);

  if (stats.breedUnmatched.size > 0) {
    console.error(`\n  Unmatched breeds (${stats.breedUnmatched.size}):`);
    console.error("    ", Array.from(stats.breedUnmatched).slice(0, 10).join(", "));
  }

  if (stats.regionUnmatched.size > 0) {
    console.error(`\n  Unmatched regions (${stats.regionUnmatched.size}):`);
    console.error("    ", Array.from(stats.regionUnmatched).join(", "));
  }

  // Save mapped data
  const mappedPath = new URL("../psidetektiv-phase2-mapped.json", import.meta.url);
  writeFileSync(mappedPath, JSON.stringify(mapped, null, 2));
  console.error(`\nSaved mapped data to ${mappedPath}`);

  console.error("\nInserting into Supabase animal table...");
  const BATCH_SIZE = 20;
  let inserted = 0;
  let errors = 0;

  for (let i = 0; i < mapped.length; i += BATCH_SIZE) {
    const batch = mapped.slice(i, i + BATCH_SIZE);
    const { data, error } = await supabase.from("animal").insert(batch).select("id");

    if (error) {
      console.error(`  Error inserting batch ${i}-${i + batch.length}:`, error.message);
      errors += batch.length;
    } else {
      inserted += data.length;
      console.error(`  Inserted ${data.length} records (${inserted}/${mapped.length})`);
    }
  }

  console.error(`\n✅ Import complete:`);
  console.error(`  Total: ${mapped.length}`);
  console.error(`  Inserted: ${inserted}`);
  console.error(`  Errors: ${errors}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
