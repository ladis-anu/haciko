// Phase 2+3: Map psidetektiv raw values to Haciko IDs and insert into animal table
// Usage: node scripts/psidetektiv-import-to-db.mjs

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { URL, fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// Load environment variables
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const IMPORT_USER_ID = process.env.IMPORT_USER_ID; // Set this to your user ID
const REPAIR_EXISTING = process.env.REPAIR_EXISTING === "1"; // Update previously imported rows by source URL

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  process.exit(1);
}

if (!IMPORT_USER_ID) {
  console.error("Error: IMPORT_USER_ID must be set (your user UUID)");
  console.error("You can get your user ID from Supabase Auth > Users");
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

function normalizeDate(dateRaw) {
  if (!dateRaw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) return dateRaw;
  const m = dateRaw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return dateRaw;
  const day = m[1].padStart(2, "0");
  const mon = m[2].padStart(2, "0");
  return `${m[3]}-${mon}-${day}`;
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

  // Find a fallback breed (first "unknown" or "mixed" breed, or first overall)
  let fallbackBreedId = breeds[0]?.id;
  for (const breed of breeds) {
    const name = normalizeText(breed.name);
    if (name.includes("neznám") || name.includes("krizenec") || name.includes("mixed")) {
      fallbackBreedId = breed.id;
      console.error(`Using fallback breed: ${breed.name} (ID: ${fallbackBreedId})`);
      break;
    }
  }

  // Use first district as fallback
  const fallbackDistrictId = districts[0]?.id;
  console.error(`Using fallback district ID: ${fallbackDistrictId}`);

  // Use first region as fallback
  const fallbackRegionId = regions[0]?.id;
  console.error(`Using fallback region ID: ${fallbackRegionId}`);

  console.error("\nLoading extracted listings...");
  const listingsV2Path = new URL("../psidetektiv-phase1-listings-v2.json", import.meta.url);
  const listingsV1Path = new URL("../psidetektiv-phase1-listings.json", import.meta.url);
  const chosenPath = existsSync(listingsV2Path) ? listingsV2Path : listingsV1Path;
  const listings = JSON.parse(readFileSync(chosenPath, "utf8"));
  console.error(`Loaded ${listings.length} listings from ${chosenPath}`);

  console.error("\nUsing user ID:", IMPORT_USER_ID);
  console.error("\nChecking for existing imports to avoid duplicates...");
  const { data: existingAnimals, error: existingError } = await supabase
    .from("animal")
    .select("id, additional_comment")
    .not("additional_comment", "is", null);

  if (existingError) {
    console.error("Warning: Could not check existing animals:", existingError.message);
  }

  const existingUrls = new Set();
  const existingByUrl = new Map();
  if (existingAnimals) {
    for (const animal of existingAnimals) {
      // Extract URL from additional_comment if it contains psidetektiv
      if (animal.additional_comment && animal.additional_comment.includes("psidetektiv.cz")) {
        const urlMatch = animal.additional_comment.match(/https:\/\/www\.psidetektiv\.cz\/zvire\/[^\s]+/);
        if (urlMatch) {
          const url = urlMatch[0];
          existingUrls.add(url);
          if (!existingByUrl.has(url)) existingByUrl.set(url, []);
          existingByUrl.get(url).push(animal.id);
        }
      }
    }
  }
  console.error(`Found ${existingUrls.size} existing psidetektiv imports`);
  if (REPAIR_EXISTING) {
    console.error("REPAIR_EXISTING=1: will update existing rows instead of skipping duplicates");
  }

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

  const repairUpdates = [];

  for (const listing of listings) {
    const breedId = mapBreed(listing.breed_raw, breedMap);
    const regionId = mapRegion(listing.region_raw, regionMap);
    const districtId = mapDistrict(listing.district_raw, listing.city, districtMap, regionId);

    if (breedId) stats.breedMatched++;
    else if (listing.breed_raw) stats.breedUnmatched.add(listing.breed_raw);

    // Use fallback breed if not matched
    const finalBreedId = breedId || fallbackBreedId;

    if (regionId) stats.regionMatched++;
    else if (listing.region_raw) stats.regionUnmatched.add(listing.region_raw);

    // Use fallback region if not matched
    const finalRegionId = regionId || fallbackRegionId;

    if (districtId) stats.districtMatched++;
    else if (listing.district_raw || listing.city) stats.districtUnmatched.add(listing.district_raw || listing.city);

    // Use fallback district if not matched
    const finalDistrictId = districtId || fallbackDistrictId;

    const normalizedEventDate = normalizeDate(listing.event_date);
    const normalizedLastSeen = normalizeDate(listing.last_seen) || normalizedEventDate;
    const cleanedInfo = (listing.additional_info || "").trim();

    // Check if already imported
    if (existingUrls.has(listing.source_url)) {
      if (REPAIR_EXISTING) {
        const ids = existingByUrl.get(listing.source_url) || [];
        for (const id of ids) {
          repairUpdates.push({
            id,
            photo_url: listing.photo_url || null,
            additional_comment: cleanedInfo || listing.source_url,
            name: listing.name || null,
            event_date: normalizedEventDate,
            last_seen: normalizedLastSeen,
          });
        }
      } else {
        console.error(`  Skipping duplicate: ${listing.source_url}`);
      }
      continue;
    }

    mapped.push({
      // Required fields
      user_id: IMPORT_USER_ID,
      event_type: listing.event_type,
      animal_type: listing.animal_type,
      status: "active",

      // Optional fields
      breed_id: finalBreedId,
      city: listing.city,
      color: listing.color,
      district_id: finalDistrictId,
      event_date: normalizedEventDate,
      gender: listing.gender,
      last_seen: normalizedLastSeen,
      name: listing.name,
      photo_url: listing.photo_url || null,
      region_id: finalRegionId,
      size: listing.size,

      // Store scraped description in additional_comment
      additional_comment: cleanedInfo || listing.source_url,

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

  let repaired = 0;
  let repairErrors = 0;
  if (REPAIR_EXISTING && repairUpdates.length > 0) {
    console.error(`\nRepairing existing rows: ${repairUpdates.length} updates...`);
    for (const row of repairUpdates) {
      const { id, ...payload } = row;
      const { error } = await supabase.from("animal").update(payload).eq("id", id);
      if (error) {
        repairErrors += 1;
        console.error(`  Repair error for id ${id}:`, error.message);
      } else {
        repaired += 1;
      }
    }
    console.error(`  Repaired: ${repaired}, Repair errors: ${repairErrors}`);
  }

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
  console.error(`  Total (new mapped): ${mapped.length}`);
  console.error(`  Inserted: ${inserted}`);
  console.error(`  Repaired existing: ${repaired}`);
  console.error(`  Errors: ${errors + repairErrors}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
