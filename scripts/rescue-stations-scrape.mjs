#!/usr/bin/env node

import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const LIST_URL = 'https://www.zvirevnouzi.cz/zachranne-stanice/';
const OUTPUT_FILE = './rescue-stations-source.json';

const REGION_LABEL_TO_KEY = {
  'Západní Čechy': 'west_bohemia',
  'Severozápadní Čechy': 'northwest_bohemia',
  'Střední Čechy': 'central_bohemia',
  'Jižní Čechy': 'south_bohemia',
  'Severovýchodní Čechy': 'northeast_bohemia',
  'Českomoravské pomezí': 'bohemian_moravian_border',
  'Severní Morava a Slezsko': 'north_moravia_silesia',
  'Jižní a Střední Morava': 'south_central_moravia',
};

function extractSlugFromUrl(url) {
  const segments = new URL(url).pathname.split('/');
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    if (segment) {
      return segment;
    }
  }
  return null;
}

async function extractStationLinks(page) {
  return page.evaluate(() => {
    const result = [];
    const seen = new Set();

    const columns = Array.from(document.querySelectorAll('.elementor-inner-column'));
    for (const column of columns) {
      const heading = column.querySelector('h3')?.textContent?.trim();
      if (!heading) {
        continue;
      }

      const links = Array.from(column.querySelectorAll('a[href*="/zachranne-stanice/"]'));
      for (const link of links) {
        const rawHref = link.getAttribute('href') || '';
        const href = new URL(rawHref, location.origin).toString();
        if (!/\/zachranne-stanice\/[a-z0-9-]+\/?$/i.test(href)) {
          continue;
        }

        const normalizedHref = href.endsWith('/') ? href : `${href}/`;
        if (seen.has(normalizedHref)) {
          continue;
        }

        seen.add(normalizedHref);
        result.push({
          source_region_label: heading,
          source_station_label: (link.textContent || '').trim() || null,
          source_url: normalizedHref,
        });
      }
    }

    return result;
  });
}

async function extractStationDetail(page, station) {
  await page.goto(station.source_url, { waitUntil: 'domcontentloaded', timeout: 60_000 });

  const detail = await page.evaluate(() => {
    const normalize = (value) => {
      if (!value || typeof value !== 'string') {
        return null;
      }
      const normalized = value.replace(/\s+/g, ' ').trim();
      return normalized.length > 0 ? normalized : null;
    };

    const root = document.querySelector('.zachranna-stanice');
    const left = root?.querySelector('.zachranna-stanice-vlevo') ?? null;
    const right = root?.querySelector('.zachranna-stanice-vpravo') ?? null;

    const stationName = normalize(document.querySelector('h1.nadpis')?.textContent ?? null);

    const firstParagraph = left?.querySelector('p') ?? null;
    const stationType = normalize(firstParagraph?.querySelector('strong')?.textContent ?? null);

    let address = null;
    if (firstParagraph) {
      const paragraphLines = firstParagraph.innerText
        .split('\n')
        .map((line) => normalize(line))
        .filter((line) => !!line);
      if (paragraphLines.length > 0) {
        if (stationType && paragraphLines[0] === stationType) {
          address = normalize(paragraphLines.slice(1).join(', '));
        } else {
          address = normalize(paragraphLines.join(', '));
        }
      }
    }

    const phoneHref = left?.querySelector('a[href^="tel:"]')?.getAttribute('href') ?? null;
    const phone = normalize(phoneHref ? phoneHref.replace(/^tel:/, '') : null);

    const emailHref = left?.querySelector('a[href^="mailto:"]')?.getAttribute('href') ?? null;
    const email = normalize(emailHref ? emailHref.replace(/^mailto:/, '') : null);

    const websiteUrl = normalize(left?.querySelector('a.www')?.getAttribute('href') ?? null);

    const leftText = left?.innerText ?? '';
    const coverageMatch = leftText.match(/Působnost záchranné stanice\s*([\s\S]*?)(?:\+−\s*Leaflet|$)/i);
    const coverageArea = normalize(coverageMatch?.[1] ?? null);

    const mapElement = left?.querySelector('.leaflet-map') ?? null;
    const mapLatRaw = mapElement?.getAttribute('data-map-lat') ?? null;
    const mapLngRaw = mapElement?.getAttribute('data-map-lng') ?? null;
    const mapLat = mapLatRaw ? Number(mapLatRaw) : null;
    const mapLng = mapLngRaw ? Number(mapLngRaw) : null;

    let mapLabel = null;
    const mapMarkersRaw = mapElement?.getAttribute('data-map-markers');
    if (mapMarkersRaw) {
      try {
        const markers = JSON.parse(mapMarkersRaw);
        mapLabel = normalize(markers?.[0]?.label ?? null);
      } catch {
        mapLabel = null;
      }
    }

    const coverImageUrl = normalize(right?.querySelector('.attachment-post-thumbnail')?.getAttribute('src') ?? null);

    const gallery = Array.from(right?.querySelectorAll('a[data-lbwps-width]') ?? []).map((anchor, index) => {
      const imageUrl = normalize(anchor.getAttribute('href') ?? null);
      const image = anchor.querySelector('img');
      const thumbUrl = normalize(image?.getAttribute('src') ?? null);
      const alt = normalize(image?.getAttribute('alt') ?? null);
      return {
        alt,
        image_url: imageUrl,
        sort_order: index,
        thumb_url: thumbUrl,
      };
    });

    return {
      address,
      coverage_area: coverageArea,
      cover_image_url: coverImageUrl,
      email,
      gallery: gallery.filter((photo) => !!photo.image_url),
      map_label: mapLabel,
      map_lat: Number.isFinite(mapLat) ? mapLat : null,
      map_lng: Number.isFinite(mapLng) ? mapLng : null,
      name: stationName,
      phone,
      station_type: stationType,
      website_url: websiteUrl,
    };
  });

  const slug = extractSlugFromUrl(station.source_url);
  return {
    ...detail,
    region_key: REGION_LABEL_TO_KEY[station.source_region_label] ?? null,
    slug,
    source_region_label: station.source_region_label,
    source_station_label: station.source_station_label,
    source_url: station.source_url,
  };
}

async function main() {
  console.log('Scraping rescue stations from zvirevnouzi.cz...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  });
  const listPage = await context.newPage();

  await listPage.goto(LIST_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const stationLinks = await extractStationLinks(listPage);
  console.log(`Found ${stationLinks.length} stations on listing page.`);

  const detailPage = await context.newPage();
  const stations = [];

  for (let index = 0; index < stationLinks.length; index += 1) {
    const station = stationLinks[index];
    console.log(`[${index + 1}/${stationLinks.length}] ${station.source_url}`);
    try {
      const detail = await extractStationDetail(detailPage, station);
      stations.push(detail);
    } catch (error) {
      console.error(`Failed to scrape ${station.source_url}:`, error);
      stations.push({
        region_key: REGION_LABEL_TO_KEY[station.source_region_label] ?? null,
        slug: extractSlugFromUrl(station.source_url),
        source_region_label: station.source_region_label,
        source_station_label: station.source_station_label,
        source_url: station.source_url,
      });
    }
  }

  await browser.close();

  const output = {
    generated_at: new Date().toISOString(),
    source_list_url: LIST_URL,
    stations,
    total: stations.length,
  };

  writeFileSync(OUTPUT_FILE, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(`Saved ${stations.length} stations to ${OUTPUT_FILE}`);
}

main().catch((error) => {
  console.error('Rescue station scraping failed:', error);
  process.exit(1);
});
