#!/usr/bin/env node
/**
 * psidetektiv.cz scraper v2 - Extracts images and descriptions properly
 * Usage: node scripts/psidetektiv-scraper-v2.mjs
 *
 * Requires: npx playwright install chromium (if not already installed)
 */

import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUTPUT_FILE = './psidetektiv-phase1-listings-v2.json';
const BASE_URL = 'https://www.psidetektiv.cz';
const LIST_URL = 'https://www.psidetektiv.cz/ztracena-zvirata/';

async function main() {
  console.log('=== psidetektiv.cz scraper v2 ===\n');

  // Load existing data
  let existingListings = [];
  if (existsSync(OUTPUT_FILE)) {
    existingListings = JSON.parse(readFileSync(OUTPUT_FILE, 'utf-8'));
    console.log(`Found ${existingListings.length} existing listings`);
  }
  const existingUrls = new Set(existingListings.map((l) => l.source_url));

  console.log('\nLaunching browser...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  });
  const page = await context.newPage();

  // Go to listings page
  console.log('Opening listings page...');
  await page.goto(LIST_URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);

  // Extract all listing URLs
  console.log('Extracting listing URLs...');

  // Cookie consent (best effort)
  for (const txt of ['Přijmout', 'Přijmout vše', 'Souhlasím', 'Accept']) {
    const btn = page.getByRole('button', { name: txt });
    if (await btn.count()) {
      try {
        await btn.first().click({ timeout: 1500 });
      } catch {}
    }
  }

  // Wait + lazy-load help
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(1500);

  const listingData = await page.evaluate(() => {
    const urlSet = new Set();
    const listPhotos = {};

    // Primary: catalog cards with inline background image
    for (const card of document.querySelectorAll('.catalog-item, a[href*="/zvire/"]')) {
      const linkEl = card.matches('a[href*="/zvire/"]') ? card : card.querySelector('a[href*="/zvire/"]');
      if (!linkEl) continue;

      const url = new URL(linkEl.getAttribute('href') || '', location.origin).toString();
      if (!url.includes('/zvire/')) continue;
      urlSet.add(url);

      const bgEl =
        card.querySelector?.('span.bg-image') ||
        linkEl.querySelector?.('span.bg-image') ||
        card.querySelector?.('[style*="background-image"]');
      const styleStr =
        (bgEl?.getAttribute('style') || '') + ';' + (bgEl ? window.getComputedStyle(bgEl).backgroundImage : '');
      const m = styleStr.match(/url\((['"]?)(.*?)\1\)/i);
      if (m && m[2] && !listPhotos[url]) {
        listPhotos[url] = new URL(m[2], location.origin).toString();
      }
    }

    // Fallback: any links
    for (const a of document.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (href.includes('/zvire/')) {
        urlSet.add(new URL(href, location.origin).toString());
      }
    }

    return {
      urls: [...urlSet],
      photos: listPhotos,
    };
  });

  const listingUrls = listingData.urls;
  const listPhotoMap = new Map(Object.entries(listingData.photos || {}));

  console.log(`Found ${listingUrls.length} listing URLs\n`);

  if (listingUrls.length === 0) {
    await page.screenshot({ path: 'psidetektiv-debug.png', fullPage: true });
    console.log('DEBUG: saved screenshot psidetektiv-debug.png');
  }
  const allListings = [...existingListings];
  let processed = 0;

  // Process each listing detail page
  for (const url of listingUrls) {
    if (existingUrls.has(url)) {
      console.log(`Skipping existing: ${url}`);
      continue;
    }

    processed++;
    console.log(`[${processed}/${listingUrls.length}] Processing: ${url}`);

    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(1000);

      // Extract data from detail page
      const listing = await page.evaluate((sourceUrl) => {
        // Helper to get text content safely
        const getText = (selector) => {
          const el = document.querySelector(selector);
          return el ? el.textContent.trim() : null;
        };

        // Helper to get attribute safely
        const getAttr = (selector, attr) => {
          const el = document.querySelector(selector);
          return el ? el.getAttribute(attr) : null;
        };

        // Extract photo URL - try multiple selectors
        let photoUrl = null;
        const imgSelectors = [
          '.catalog-item img',
          '.animal-photo img',
          '.detail-photo img',
          '.foto img',
          'img.animal-img',
          '.image img',
          "img[src*='upload']",
          "img[src*='foto']",
          '.content img',
        ];
        for (const sel of imgSelectors) {
          const img = document.querySelector(sel);
          if (img && img.src && !img.src.includes('placeholder') && !img.src.includes('no-image')) {
            photoUrl = img.src;
            break;
          }
        }

        // Extract text from main detail container first (fallback: full body)
        const detailRoot =
          document.querySelector('main') ||
          document.querySelector('article') ||
          document.querySelector('.content') ||
          document.querySelector('.container') ||
          document.body;

        const fullText = (detailRoot?.innerText || document.body.innerText || '')
          .replace(/\r/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        // Better photo extraction (meta + detail image + inline background-image)
        const ogImage =
          document.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
          document.querySelector('meta[name="twitter:image"]')?.getAttribute('content') ||
          null;
        if (!photoUrl && ogImage && /psidetektiv|upload|media|zvire|pet/i.test(ogImage)) {
          photoUrl = ogImage;
        }

        // Many psidetektiv pages render photo as inline CSS background-image
        if (!photoUrl) {
          const bgCandidates = [
            ...document.querySelectorAll('[style*="background-image"]'),
            ...document.querySelectorAll('.catalog-item, .animal-photo, .detail-photo, .foto, .image'),
          ];

          for (const el of bgCandidates) {
            const inlineStyle = el.getAttribute('style') || '';
            const computedBg = window.getComputedStyle(el).backgroundImage || '';
            const bg = `${inlineStyle};${computedBg}`;
            const m = bg.match(/url\((['"]?)(.*?)\1\)/i);
            if (m && m[2] && !m[2].includes('placeholder') && !m[2].includes('no-image')) {
              photoUrl = new URL(m[2], location.origin).toString();
              break;
            }
          }
        }

        const extractField = (label) => {
          const re = new RegExp(`${label}\\s*:?[\\t ]*\\n?([^\\n]+)`, 'i');
          const m = fullText.match(re);
          return m ? m[1].trim() : null;
        };

        // Parse core fields (works for both "Label: value" and "Label\nvalue")
        const name = extractField('Jméno');
        const breed = extractField('Plemeno') || '';
        const genderRaw = extractField('Pohlaví');
        const region = extractField('Kraj') || '';
        const city = extractField('MÍSTO ZTRÁTY') || extractField('Místo ztráty') || null;
        const color = extractField('Barva');
        const sizeRaw = extractField('Velikost');
        const eventDateRaw = extractField('DATUM ZTRÁTY') || extractField('Datum ztráty') || null;
        const normalizeDate = (d) => {
          if (!d) return null;
          const m = d.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
          if (!m) return d;
          const day = m[1].padStart(2, '0');
          const mon = m[2].padStart(2, '0');
          return `${m[3]}-${mon}-${day}`;
        };
        const eventDate = normalizeDate(eventDateRaw);

        let gender = null;
        if (genderRaw) {
          const g = genderRaw.toLowerCase();
          if (g.includes('samec')) gender = 'male';
          if (g.includes('samice')) gender = 'female';
        }

        let size = null;
        if (sizeRaw) {
          const s = sizeRaw.toLowerCase();
          if (s.includes('malá') || s.includes('male')) size = 'small';
          else if (s.includes('velká') || s.includes('velke')) size = 'large';
          else size = 'medium';
        }

        // Extract circumstances from the proper section in page text
        let additionalInfo = '';
        const okolnostiMatch = fullText.match(
          /Okolnosti ztráty:\s*([\s\S]*?)(?:\n(?:PODÍVEJTE SE NA VŠECHNA|Kontaktujte majitele|Vložte prosím|HOTLINKA|PODPOŘTE|Přihlásit se|Registrace)|$)/i,
        );
        if (okolnostiMatch) {
          additionalInfo = okolnostiMatch[1].trim();
        }
        if (!additionalInfo || additionalInfo.startsWith('Vložte prosím')) {
          additionalInfo = '';
        }

        // Hard-trim CTA/contact tail if it leaks into description
        additionalInfo = (additionalInfo || '')
          .replace(
            /(?:\n|\r|^)\s*(?:PODÍVEJTE SE NA VŠECHNA|Kontaktujte majitele|Jméno \*|Příjmení \*|Telefon \*|Potvrdit telefon \*|Vzkaz majiteli:)[\s\S]*$/i,
            '',
          )
          .trim();

        // Determine animal type from breed/text
        let animalType = 'other';
        const breedLower = breed.toLowerCase();
        const textLower = fullText.toLowerCase();
        if (
          breedLower.includes('kočka') ||
          breedLower.includes('kocour') ||
          textLower.includes('kočka') ||
          textLower.includes('kocour')
        ) {
          animalType = 'cat';
        } else if (
          breedLower.includes('pes') ||
          breedLower.includes('ovčák') ||
          breedLower.includes('teriér') ||
          breedLower.includes('retriever') ||
          textLower.includes('pes') ||
          textLower.includes('fenka')
        ) {
          animalType = 'dog';
        } else if (breedLower.includes('pták') || breedLower.includes('papoušek')) {
          animalType = 'bird';
        }

        const cleanedRawText = fullText
          .replace(/HOTLINKA[^\n]*\n?/gi, '')
          .replace(/PODPOŘTE PSÍHO DETEKTIVA\n?/gi, '')
          .replace(/Přihlásit se\n?/gi, '')
          .replace(/Registrace zvířete\n?/gi, '')
          .replace(/Ztracená zvířata\n?/gi, '')
          .replace(/Nalezená zvířata\n?/gi, '')
          .replace(/Jak to funguje\n?/gi, '')
          .replace(/Vaše příběhy\n?/gi, '')
          .replace(/Ceník\n?/gi, '')
          .replace(/O psech a kočkách\n?/gi, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        // Keep only animal-detail section in raw_text (remove forms/footer noise)
        const startCandidates = ['DATUM ZTRÁTY', 'MÍSTO ZTRÁTY', 'Jméno', 'Pohlaví', 'Plemeno'];
        let startIdx = -1;
        for (const marker of startCandidates) {
          const idx = cleanedRawText.indexOf(marker);
          if (idx >= 0 && (startIdx === -1 || idx < startIdx)) startIdx = idx;
        }

        const endMatch = cleanedRawText.match(
          /\n(?:PODÍVEJTE SE NA VŠECHNA|Kontaktujte majitele|Jméno \*|Příjmení \*|Telefon \*|Vložte prosím|Tuto službu nabízíme|Sdílet|Nahlásit|Copyright)/i,
        );
        const endIdx = endMatch ? endMatch.index : cleanedRawText.length;

        const animalOnlyRawText = (startIdx >= 0 ? cleanedRawText.slice(startIdx, endIdx) : cleanedRawText)
          .replace(
            /(?:\n|\r|^)\s*(?:PODÍVEJTE SE NA VŠECHNA|Kontaktujte majitele|Jméno \*|Příjmení \*|Telefon \*|Potvrdit telefon \*|Vzkaz majiteli:)[\s\S]*$/i,
            '',
          )
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        return {
          event_type: 'lost',
          animal_type: animalType,
          breed_raw: breed,
          name,
          gender,
          size,
          color,
          city,
          district_raw: '',
          region_raw: region,
          event_date: eventDate,
          last_seen: eventDate,
          photo_url: photoUrl,
          source_url: sourceUrl,
          additional_info: (additionalInfo || '').substring(0, 1000),
          raw_text: animalOnlyRawText.substring(0, 2000),
        };
      }, url);

      // Fallback: use card photo from listing page (.catalog-item span.bg-image)
      if (!listing.photo_url && listPhotoMap.has(url)) {
        listing.photo_url = listPhotoMap.get(url);
      }

      allListings.push(listing);
      console.log(
        `  ✓ ${listing.name || 'Unknown'} | Photo: ${listing.photo_url ? 'Yes' : 'No'} | Desc: ${listing.additional_info ? listing.additional_info.length + ' chars' : 'No'}`,
      );

      // Save progress every 10 listings
      if (processed % 10 === 0) {
        writeFileSync(OUTPUT_FILE, JSON.stringify(allListings, null, 2));
        console.log(`  Saved progress: ${allListings.length} listings`);
      }

      // Be nice to the server
      await page.waitForTimeout(500);
    } catch (err) {
      console.error(`  ✗ Error: ${err.message}`);
    }
  }

  // Final save
  writeFileSync(OUTPUT_FILE, JSON.stringify(allListings, null, 2));

  // Summary
  const withPhotos = allListings.filter((l) => l.photo_url).length;
  const withDesc = allListings.filter((l) => l.additional_info && l.additional_info.length > 20).length;

  console.log(`\n✅ Scraping complete!`);
  console.log(`   Total listings: ${allListings.length}`);
  console.log(`   With photos: ${withPhotos}`);
  console.log(`   With descriptions: ${withDesc}`);
  console.log(`   Saved to: ${OUTPUT_FILE}`);

  await browser.close();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
