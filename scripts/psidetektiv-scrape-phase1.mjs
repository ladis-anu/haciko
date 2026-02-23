// Phase 1 scrape: https://www.psidetektiv.cz/ztracena-zvirata/ (first page only)
// Uses agent-browser to snapshot DOM and extract listings to JSON.

import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { URL } from "node:url";

const TARGET_URL = "https://www.psidetektiv.cz/ztracena-zvirata/";

function runAgentBrowser(args) {
  const cmd = `agent-browser ${args}`;
  const out = execSync(cmd, { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
  return out;
}

function extractListingsFromAccessibilityTree(tree) {
  const lines = tree.split("\n");
  const listings = [];
  const seenUrls = new Set();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if this line has an animal URL
    const urlMatch = line.match(/\/url:\s*(https:\/\/www\.psidetektiv\.cz\/zvire\/[^\s]+)/);
    if (!urlMatch) continue;

    const url = urlMatch[1];

    // Skip if already seen
    if (seenUrls.has(url)) continue;

    // Look at next few lines for text and image containing listing data
    let textAccum = "";
    let imageUrl = null;

    for (let j = i + 1; j < Math.min(i + 15, lines.length); j++) {
      const nextLine = lines[j];

      // Stop if we hit another URL
      if (nextLine.includes("/url:") && nextLine.includes("psidetektiv.cz/zvire")) break;

      // Check for text lines (may have leading whitespace)
      if (nextLine.includes("- text:")) {
        // Extract text after "- text:"
        const textMatch = nextLine.match(/- text:\s*"?(.+?)"?\s*$/);
        if (textMatch) {
          textAccum += textMatch[1] + " ";
        }
      }

      // Check for image URLs
      if (nextLine.includes("/url:") && nextLine.includes("psidetektiv.cz/data/catalog")) {
        const imgMatch = nextLine.match(/\/url:\s*(https:\/\/www\.psidetektiv\.cz\/data\/catalog\/[^\s]+)/);
        if (imgMatch) {
          imageUrl = imgMatch[1];
        }
      }

      // If we found the pattern, we can stop
      if (textAccum.includes("Jméno:") && textAccum.includes("Plemeno:")) {
        break;
      }
    }

    // If we found listing text, add it
    if (textAccum.includes("Jméno:") && textAccum.includes("Plemeno:")) {
      listings.push({ url, text: textAccum.trim(), imageUrl });
      seenUrls.add(url);
    }
  }

  return listings;
}

function parsePsidetektivText(text) {
  const out = {};

  const nameM = /Jméno:\s*([^P]+?)(?:\s*Plemeno:|$)/i.exec(text);
  if (nameM) out.name = nameM[1].trim();

  const breedM = /Plemeno:\s*([^M]+?)(?:\s*Místo ztráty:|$)/i.exec(text);
  if (breedM) out.breedRaw = breedM[1].trim();

  const placeM = /Místo ztráty:\s*([^K]+?)(?:\s*Kraj:|$)/i.exec(text);
  if (placeM) {
    const place = placeM[1].trim();
    const parts = place.split(",").map((s) => s.trim());
    out.cityRaw = parts[0] || "";
    if (parts.length > 1) {
      out.districtRaw = parts[parts.length - 1];
    }
  }

  const regionM = /Kraj:\s*([^P]+?)(?:\s*Pohlaví:|$)/i.exec(text);
  if (regionM) out.regionRaw = regionM[1].trim();

  const genderM = /Pohlaví:\s*(Sam(?:ec|ice))/i.exec(text);
  if (genderM) {
    out.genderRaw = genderM[1].toLowerCase() === "samec" ? "male" : "female";
  }

  const colorM = /Barva:\s*([^V]+?)(?:\s*Velikost:|$)/i.exec(text);
  if (colorM) out.colorRaw = colorM[1].trim();

  const sizeM = /Velikost:\s*([^O]+?)(?:\s*Odměna:|$)/i.exec(text);
  if (sizeM) {
    const s = sizeM[1].toLowerCase();
    if (s.includes("malá")) out.size = "small";
    else if (s.includes("střední")) out.size = "medium";
    else if (s.includes("velká")) out.size = "large";
    else if (s.includes("drobná")) out.size = "tiny";
    else out.size = "medium";
  }

  const rewardM = /Odměna:\s*([^,.\n]+)/i.exec(text);
  if (rewardM) {
    out.rewardRaw = rewardM[1].trim();
    out.reward = /ANO|Kč|\d/i.test(out.rewardRaw);
    if (!out.reward) out.reward = false;
  }

  return out;
}

function extractDateFromUrl(url) {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(url);
  return m ? m[1] : null;
}

function normalizeCzechRegion(name) {
  if (!name) return "";
  let s = name.trim().toLowerCase();
  s = s.replace(/ský$/, "ský");
  s = s.replace(/ kraj$/, "");
  const map = {
    "hlavní město praha": "praha",
    praha: "praha",
    "středočeský": "středočeský",
    "jihočeský": "jihočeský",
    "plzeňský": "plzeňský",
    "karlovarský": "karlovarský",
    "ústecký": "ústecký",
    "liberecký": "liberecký",
    "královehradecký": "královehradecký",
    "pardubický": "pardubický",
    "vysočina": "vysočina",
    "jihomoravský": "jihomoravský",
    "olomoucký": "olomoucký",
    "moravskoslezský": "moravskoslezský",
    "zlínský": "zlínský",
  };
  return map[s] || s;
}

function normalizeCzechDistrict(name) {
  if (!name) return "";
  return name.trim().toLowerCase();
}

function inferAnimalType(breedRaw) {
  const b = (breedRaw || "").toLowerCase();
  if (/kočka|cat|maine|britská|bengálsk|sibiřsk|persk|kočka domácí|evropská kočka/i.test(b)) return "cat";
  if (/pták|andulka|papoušek|kanár/i.test(b)) return "bird";
  if (/pes|dog|retriever|ovčák|teriér|kolie|šeltie|jezevčík|kříženec/i.test(b)) return "dog";
  return "other";
}

async function scrapeDetailPageDescription(url) {
  try {
    runAgentBrowser(`open "${url}"`);
    await new Promise((r) => setTimeout(r, 1500)); // Wait for page load

    const snapJsonOut = runAgentBrowser("snapshot -d 3 --json");
    const snapshotJson = JSON.parse(snapJsonOut);
    const tree = snapshotJson?.data?.snapshot || "";

    // Find "Okolnosti ztráty:" and capture the text after it
    const lines = tree.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Look for the strong element with "Okolnosti ztráty:"
      if (line.includes('strong:') && line.includes('Okolnosti ztráty')) {
        // The description is usually on the next line as "- text: ..."
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1];
          if (nextLine.includes("- text:")) {
            const textMatch = nextLine.match(/- text:\s*"?(.+?)"?\s*$/);
            if (textMatch) {
              return textMatch[1].trim();
            }
          }
        }
      }

      // Also look for text that directly starts with "Okolnosti"
      if (line.includes("- text:") && line.includes("Okolnosti ztráty:")) {
        const textMatch = line.match(/- text:\s*"?(.+?)"?\s*$/);
        if (textMatch) {
          // Remove the "Okolnosti ztráty:" prefix
          let desc = textMatch[1].replace(/^Okolnosti ztráty:\s*/i, "");
          return desc.trim();
        }
      }
    }

    return null;
  } catch (err) {
    console.error(`  Error scraping detail: ${err.message}`);
    return null;
  }
}

async function main() {
  console.error("Opening target page with agent-browser...");
  const snapshotOut = runAgentBrowser(`open "${TARGET_URL}"`);
  console.error(snapshotOut.split("\n")[0]);

  console.error("Taking DOM snapshot...");
  const snapJsonOut = runAgentBrowser("snapshot -d 4 --json");
  const snapshotJson = JSON.parse(snapJsonOut);
  const tree = snapshotJson?.data?.snapshot || "";
  if (!tree) {
    console.error("No snapshot tree found.");
    process.exit(1);
  }

  console.error("Extracting listings from accessibility tree...");
  const rawListings = extractListingsFromAccessibilityTree(tree);
  console.error(`Found ${rawListings.length} raw listings.`);

  const mapped = [];
  for (let i = 0; i < rawListings.length; i++) {
    const l = rawListings[i];
    console.error(`\nProcessing listing ${i + 1}/${rawListings.length}: ${l.url.split("/").pop()}`);

    const parsed = parsePsidetektivText(l.text);
    const eventDate = extractDateFromUrl(l.url);
    const regionNorm = normalizeCzechRegion(parsed.regionRaw);
    const districtNorm = normalizeCzechDistrict(parsed.districtRaw);
    const breedNorm = (parsed.breedRaw || "").toLowerCase();
    const animalType = inferAnimalType(parsed.breedRaw);

    // Scrape detail page for description
    console.error("  Scraping detail page for description...");
    const additionalInfo = await scrapeDetailPageDescription(l.url);
    if (additionalInfo) {
      console.error(`  ✓ Found description (${additionalInfo.length} chars)`);
    } else {
      console.error("  ✗ No description found");
    }

    const row = {
      event_type: "lost",
      animal_type: animalType,
      breed_raw: breedNorm,
      name: parsed.name || null,
      gender: parsed.genderRaw || "unknown",
      size: parsed.size || "medium",
      color: parsed.colorRaw || null,
      city: parsed.cityRaw || null,
      district_raw: districtNorm,
      region_raw: regionNorm,
      event_date: eventDate,
      last_seen: eventDate,
      photo_url: l.imageUrl || null,
      source_url: l.url,
      additional_info: additionalInfo,
      raw_text: l.text.trim(),
    };
    mapped.push(row);

    // Small delay between requests
    if (i < rawListings.length - 1) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  const outPath = new URL("../psidetektiv-phase1-listings.json", import.meta.url);
  writeFileSync(outPath, JSON.stringify(mapped, null, 2));
  console.error(`Wrote ${mapped.length} mapped listings to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
