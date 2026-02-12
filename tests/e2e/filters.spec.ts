import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

function mockLookups(page: Page) {
  const regions = [
    { id: 1, name: 'Prague' },
    { id: 2, name: 'South Moravia' },
  ];
  const districts = [
    { id: 10, name: 'Prague 1', region_id: 1 },
    { id: 11, name: 'Prague 2', region_id: 1 },
    { id: 20, name: 'Brno-mesto', region_id: 2 },
  ];
  const breeds = [
    { id: 100, name: 'Labrador Retriever', animal_type: 'dog' },
    { id: 101, name: 'German Shepherd', animal_type: 'dog' },
    { id: 200, name: 'British Shorthair', animal_type: 'cat' },
  ];

  return Promise.all([
    page.route('**/api/region', async (route) => route.fulfill({ json: regions })),
    page.route('**/api/district', async (route) => route.fulfill({ json: districts })),
    page.route('**/api/breed', async (route) => route.fulfill({ json: breeds })),
  ]);
}

test('lost page filter bar supports search dropdowns and sorting', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/lost`);

  await expect(page.locator('[aria-label="Sort"]')).toBeVisible();
  await expect(page.locator('[aria-label="Animal Type"]')).toBeVisible();
  await expect(page.locator('[aria-label="All filters"]')).toBeVisible();

  // Animal type -> Dog
  await page.locator('[aria-label="Animal Type"]').click();
  await page.getByRole('option', { name: 'Dog' }).click();
  await expect(page).toHaveURL(/type=dog/);

  // Breed search + select
  await page.locator('[aria-label="Breed"]').click();
  await page.getByPlaceholder('Search...').fill('labr');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/breed=100/);

  // Region -> Prague
  await page.locator('[aria-label="Region"]').click();
  await page.getByRole('option', { name: 'Prague' }).click();
  await expect(page).toHaveURL(/region=1/);

  // District search + select
  await page.locator('[aria-label="District"]').click();
  await page.getByPlaceholder('Search...').fill('Prague 2');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/district=11/);

  // Reward -> With reward
  await page.locator('[aria-label="Reward offered"]').click();
  await page.getByRole('option', { name: 'With reward' }).click();
  await expect(page).toHaveURL(/reward=with/);

  const badge = page.locator('button[aria-label="All filters"] span').filter({ hasText: /^[0-9]+$/ });
  await expect(badge).toHaveText('5');

  // Sorting should update URL but not affect active filter count
  await page.locator('[aria-label="Sort"]').click();
  await page.getByRole('option', { name: 'Oldest' }).click();
  await expect(page).toHaveURL(/sort=created_asc/);
  await expect(badge).toHaveText('5');
});

test('sorting only does not increment active filter badge', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/lost`);

  await page.locator('[aria-label="Sort"]').click();
  await page.getByRole('option', { name: 'Oldest' }).click();
  await expect(page).toHaveURL(/sort=created_asc/);

  // Badge should still show "All" (no numeric count).
  const badge = page.locator('button[aria-label="All filters"] span').filter({ hasText: /^[0-9]+$/ });
  await expect(badge).toHaveCount(0);
});

test('reward filter can be reset back to all', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/lost`);

  await page.locator('[aria-label="Reward offered"]').click();
  await page.getByRole('option', { name: 'With reward' }).click();
  await expect(page).toHaveURL(/reward=with/);

  const badge = page.locator('button[aria-label="All filters"] span').filter({ hasText: /^[0-9]+$/ });
  await expect(badge).toHaveText('1');

  await page.locator('[aria-label="Reward offered"]').click();
  await page.getByRole('option', { name: 'All' }).click();
  await expect(page).not.toHaveURL(/reward=/);
  await expect(badge).toHaveCount(0);
});

test('lost filters persist across site navigation in the same tab session', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/lost`);

  await page.locator('[aria-label="Animal Type"]').click();
  await page.getByRole('option', { name: 'Dog' }).click();
  await expect(page).toHaveURL(/\/en\/lost\?type=dog/);

  await page.goto(`${baseUrl}/en/found`);
  await page.goto(`${baseUrl}/en/lost`);

  await expect(page).toHaveURL(/\/en\/lost\?type=dog/);
  const badge = page.locator('button[aria-label="All filters"] span').filter({ hasText: /^[0-9]+$/ });
  await expect(badge).toHaveText('1');
});

test('found filters persist across site navigation in the same tab session', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/found`);

  await page.locator('[aria-label="Animal Type"]').click();
  await page.getByRole('option', { name: 'Cat' }).click();
  await expect(page).toHaveURL(/\/en\/found\?type=cat/);

  await page.goto(`${baseUrl}/en/lost`);
  await page.goto(`${baseUrl}/en/found`);

  await expect(page).toHaveURL(/\/en\/found\?type=cat/);
  const badge = page.locator('button[aria-label="All filters"] span').filter({ hasText: /^[0-9]+$/ });
  await expect(badge).toHaveText('1');
});
