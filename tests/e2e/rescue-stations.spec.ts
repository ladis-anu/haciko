import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

const regions = [
  { key: 'central_bohemia', name_cs: 'Střední Čechy', name_en: 'Central Bohemia', sort_order: 3 },
  { key: 'south_bohemia', name_cs: 'Jižní Čechy', name_en: 'South Bohemia', sort_order: 4 },
];

const stations = [
  {
    id: 1,
    slug: 'huslik',
    name: 'Huslík',
    region_key: 'central_bohemia',
    address: 'Na Zálesí 1473, Poděbrady',
    phone: '603864822',
    email: 'stanice.huslik@seznam.cz',
    map_lat: 50.1417059,
    map_lng: 15.1446533,
    cover_image_url: 'https://example.com/huslik.jpg',
  },
  {
    id: 2,
    slug: 'trebon',
    name: 'Třeboň',
    region_key: 'south_bohemia',
    address: 'Jateční 311, Třeboň',
    phone: '384721341',
    email: 'rescue@example.com',
    map_lat: 49.003748,
    map_lng: 14.770266,
    cover_image_url: 'https://example.com/trebon.jpg',
  },
];

async function mockListApi(
  page: Page,
  options: {
    ip_location?: { lat: number; lng: number } | null;
  } = {},
) {
  await page.route('**/api/rescue-stations*', async (route) => {
    const url = new URL(route.request().url());
    const region = url.searchParams.get('region');

    const filtered = region ? stations.filter((station) => station.region_key === region) : stations;

    await route.fulfill({
      contentType: 'application/json',
      status: 200,
      body: JSON.stringify({ ip_location: options.ip_location ?? null, regions, stations: filtered }),
    });
  });
}

async function mockBrowserGeolocationSuccess(page: Page, coords: { lat: number; lng: number }) {
  await page.addInitScript(
    ({ lat, lng }) => {
      const geolocation = {
        clearWatch() {
          return undefined;
        },
        getCurrentPosition(success: (position: GeolocationPosition) => void) {
          success({
            coords: {
              accuracy: 20,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              latitude: lat,
              longitude: lng,
              speed: null,
            },
            timestamp: Date.now(),
          } as GeolocationPosition);
        },
        watchPosition() {
          return 0;
        },
      };

      Object.defineProperty(window.navigator, 'geolocation', {
        configurable: true,
        value: geolocation,
      });
    },
    { lat: coords.lat, lng: coords.lng },
  );
}

async function mockBrowserGeolocationDenied(page: Page) {
  await page.addInitScript(() => {
    const geolocation = {
      clearWatch() {
        return undefined;
      },
      getCurrentPosition(
        _success: (position: GeolocationPosition) => void,
        error?: (error: GeolocationPositionError) => void,
      ) {
        error?.({ code: 1, message: 'Permission denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
      },
      watchPosition() {
        return 0;
      },
    };

    Object.defineProperty(window.navigator, 'geolocation', {
      configurable: true,
      value: geolocation,
    });
  });
}

async function mockBrowserGeolocationDeniedThenSuccess(page: Page, coords: { lat: number; lng: number }) {
  await page.addInitScript(
    ({ lat, lng }) => {
      let callCount = 0;

      const geolocation = {
        clearWatch() {
          return undefined;
        },
        getCurrentPosition(
          success: (position: GeolocationPosition) => void,
          error?: (error: GeolocationPositionError) => void,
        ) {
          callCount += 1;
          if (callCount === 1) {
            error?.({
              code: 1,
              message: 'Permission denied',
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            });
            return;
          }

          success({
            coords: {
              accuracy: 20,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              latitude: lat,
              longitude: lng,
              speed: null,
            },
            timestamp: Date.now(),
          } as GeolocationPosition);
        },
        watchPosition() {
          return 0;
        },
      };

      Object.defineProperty(window.navigator, 'geolocation', {
        configurable: true,
        value: geolocation,
      });
    },
    { lat: coords.lat, lng: coords.lng },
  );
}

test('rescue stations listing obfuscates email, highlights nearest, and region filter narrows results', async ({
  page,
}) => {
  await mockBrowserGeolocationSuccess(page, { lat: 50.14, lng: 15.14 });
  await mockListApi(page);

  await page.goto(`${baseUrl}/en/rescue-stations`);

  await expect(page.getByRole('heading', { name: 'Rescue Stations' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Huslík' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Třeboň' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use my location' })).toBeVisible();
  await expect(page.getByText('Nearest station is highlighted based on your browser location.')).toBeVisible();
  await expect(page.getByText('Nearest to you')).toBeVisible();
  await expect(page.locator('[data-closest="true"]')).toHaveCount(1);
  await expect(page.locator('[data-closest="true"]').first()).toContainText('Huslík');
  await expect(page.locator('[data-closest="true"]').first()).toHaveClass(/border-primary/);
  await expect(page.getByText('stanice.huslik@seznam.cz')).toHaveCount(0);

  await page.getByRole('button', { name: 'Reveal email' }).first().click();
  await expect(page.getByText('stanice.huslik@seznam.cz')).toBeVisible();

  await page.locator('[aria-label="Region"]').click();
  await page.getByRole('option', { name: 'South Bohemia' }).click();

  await expect(page).toHaveURL(/region=south_bohemia/);
  await expect(page.getByRole('link', { name: 'Huslík' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Třeboň' }).first()).toBeVisible();
  await expect(page.getByText('Nearest to you')).toBeVisible();
});

test('rescue stations listing allows manual location request after initial auto geolocation denial', async ({
  page,
}) => {
  await mockBrowserGeolocationDeniedThenSuccess(page, { lat: 50.14, lng: 15.14 });
  await mockListApi(page);

  await page.goto(`${baseUrl}/en/rescue-stations`);

  await expect(page.getByText('Allow location access to highlight your nearest station.')).toBeVisible();
  await expect(page.getByText('Nearest to you')).toHaveCount(0);

  await page.getByRole('button', { name: 'Use my location' }).click();

  await expect(page.getByText('Nearest station is highlighted based on your browser location.')).toBeVisible();
  await expect(page.getByText('Nearest to you')).toBeVisible();
  await expect(page.locator('[data-closest="true"]')).toHaveCount(1);
});

test('czech rescue station routes redirect to localized canonicals and keep filters across locale switch', async ({
  page,
}) => {
  await mockBrowserGeolocationDenied(page);
  await mockListApi(page);

  await page.goto(`${baseUrl}/cs/rescue-stations?region=south_bohemia`);

  await expect(page).toHaveURL(/\/cs\/zachranne-stanice\?region=south_bohemia$/);

  const switcher = page.locator('button[role="combobox"]:visible').first();
  await switcher.click();
  await page.getByRole('option', { name: 'English' }).click();

  await expect(page).toHaveURL(/\/en\/rescue-stations\?region=south_bohemia$/);
});

test('rescue stations listing falls back to IP location when browser geolocation is denied', async ({ page }) => {
  await mockBrowserGeolocationDenied(page);
  await mockListApi(page, { ip_location: { lat: 49.004, lng: 14.77 } });

  await page.goto(`${baseUrl}/en/rescue-stations`);

  await expect(page.getByRole('button', { name: 'Use my location' })).toBeVisible();
  await expect(page.getByText('Nearest station is highlighted based on estimated IP location.')).toBeVisible();
  await expect(page.getByText('Nearest to you')).toBeVisible();
});

test('rescue station detail renders station info and gallery', async ({ page }) => {
  await page.route('**/api/rescue-stations/huslik', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      status: 200,
      body: JSON.stringify({
        region: regions[0],
        station: {
          id: 1,
          slug: 'huslik',
          name: 'Huslík',
          status: 'approved',
          region_key: 'central_bohemia',
          station_type: 'Stanice pro handicapované živočichy',
          address: 'Na Zálesí 1473, Poděbrady',
          coverage_area: 'Kolín, Poděbrady',
          phone: '603864822',
          email: 'stanice.huslik@seznam.cz',
          website_url: 'https://www.stanicehuslik.cz',
          source_url: 'https://www.zvirevnouzi.cz/zachranne-stanice/huslik/',
          source_region_label: 'Střední Čechy',
          map_lat: 50.1417059,
          map_lng: 15.1446533,
          map_label: 'Na Zálesí, Poděbrady',
          cover_image_url: 'https://example.com/huslik.jpg',
          submitted_by_user_id: null,
          submitted_by_name: null,
          submitted_by_email: null,
          submitted_by_phone: null,
          moderation_note: null,
          approved_by_user_id: null,
          approved_at: null,
          is_seeded: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          photos: [
            {
              id: 10,
              rescue_station_id: 1,
              image_url: 'https://example.com/photo-1.jpg',
              thumb_url: 'https://example.com/photo-1-thumb.jpg',
              alt: 'Photo 1',
              sort_order: 0,
              created_at: new Date().toISOString(),
            },
          ],
        },
      }),
    });
  });

  await page.goto(`${baseUrl}/en/rescue-stations/huslik`);

  await expect(page.getByRole('heading', { name: 'Huslík' })).toBeVisible();
  await expect(page.getByText('Station Information')).toBeVisible();
  await expect(page.getByText('Photo Gallery')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call station' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call station' })).toHaveClass(/bg-primary/);
  await expect(page.getByRole('link', { name: 'Call station' }).locator('svg')).toBeVisible();
  await expect(page.getByText('stanice.huslik@seznam.cz')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Station website' }).locator('svg')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Navigate' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Navigate' }).locator('svg')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Navigate' })).toHaveAttribute(
    'href',
    /google\.com\/maps\/dir\/\?api=1&destination=/,
  );

  await page.getByRole('button', { name: 'Reveal email' }).click();
  await expect(page.getByRole('link', { name: 'Send email' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Send email' }).locator('svg')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy email' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy email' }).locator('svg')).toBeVisible();
});

test('rescue station registration can be submitted', async ({ page }) => {
  await page.route('**/api/rescue-stations', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      status: 200,
      body: JSON.stringify({ ip_location: null, regions, stations: [] }),
    });
  });

  await page.route('**/api/rescue-stations/register', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      status: 201,
      body: JSON.stringify({ station: { id: 1, name: 'My Station', slug: 'my-station', status: 'pending' } }),
    });
  });

  await page.goto(`${baseUrl}/en/rescue-stations/register`);

  await page.locator('[aria-label="Region"]').click();
  await page.getByRole('option', { name: 'Central Bohemia' }).click();
  await page.locator('#name').fill('My Station');
  await page.locator('#address').fill('Main street 1');
  await page.locator('#phone').fill('123456789');
  await page.locator('#email').fill('station@example.com');

  await page.getByRole('button', { name: 'Submit registration' }).click();

  await expect(page.getByText('Registration has been submitted and is awaiting admin approval.')).toBeVisible();
});

test('czech rescue station register route redirects to localized canonical', async ({ page }) => {
  await page.goto(`${baseUrl}/cs/rescue-stations/register`);
  await expect(page).toHaveURL(/\/cs\/zachranne-stanice\/registrace$/);
});
