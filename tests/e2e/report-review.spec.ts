import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

async function mockLookups(page: Page, opts?: { breeds?: Array<{ id: number; name: string; animal_type: string }> }) {
  const regions = [{ id: 1, name: 'Prague' }];
  const districts = [{ id: 10, name: 'Prague 1', region_id: 1 }];
  const breeds = opts?.breeds ?? [{ id: 100, name: 'Labrador Retriever', animal_type: 'dog' }];

  await Promise.all([
    page.route('**/api/region', async (route) => route.fulfill({ json: regions })),
    page.route('**/api/district', async (route) => route.fulfill({ json: districts })),
    page.route('**/api/breed', async (route) => route.fulfill({ json: breeds })),
  ]);
}

async function uploadPhoto(page: Page) {
  await page.setInputFiles('#photo', {
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGZ0AAAAASUVORK5CYII=',
      'base64',
    ),
    mimeType: 'image/png',
    name: 'pet.png',
  });
}

test('report create flow shows a review step before submission', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/report?type=lost`);

  await page.locator('#breed').click();
  await page.getByRole('option', { name: 'Labrador Retriever' }).click();
  await uploadPhoto(page);

  await page.locator('#eventDate').fill('2026-02-01');
  await page.locator('#name').fill('Rex');
  await page.locator('#color').fill('Black');
  await page.locator('#age').fill('4');
  await page.selectOption('#gender', 'male');

  await page.selectOption('#region', '1');
  await page.selectOption('#district', '10');

  await page.locator('#city').fill('Prague');
  await page.locator('#street').fill('Main St 1');
  await page.locator('#zip').fill('11000');

  await page.locator('#fullName').fill('John Doe');
  await page.locator('#email').fill('sender@example.com');
  await page.locator('#phone').fill('777777777');

  await page.getByRole('button', { name: 'Review' }).click();

  await expect(page.getByRole('heading', { name: 'Review Your Report' })).toBeVisible();
  const confirm = page.getByRole('button', { name: 'Submit free listing' });
  await expect(confirm).toBeVisible();
  await expect(confirm).toBeEnabled();
  await expect(page.getByText('Prague 1')).toBeVisible();
  await expect(page.getByText('sender@example.com')).toBeVisible();
});

test('czech report route redirects to localized canonical and locale switcher preserves query', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/cs/report?type=found`);

  await expect(page).toHaveURL(/\/cs\/nahlasit\?type=found$/);

  const switcher = page.locator('button[role="combobox"]:visible').first();
  await switcher.click();
  await page.getByRole('option', { name: 'English' }).click();

  await expect(page).toHaveURL(/\/en\/report\?type=found$/);
});

test('report create flow shows validation feedback in the CTA area', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/report?type=lost`);

  await page.locator('#breed').click();
  await page.getByRole('option', { name: 'Labrador Retriever' }).click();
  await uploadPhoto(page);

  await page.locator('#eventDate').fill('2026-02-01');
  await page.locator('#name').fill('Rex');
  await page.locator('#age').fill('4');
  await page.selectOption('#gender', 'male');

  // Keep the input non-empty for native required validation, but fail our trim-based validation.
  await page.locator('#color').fill(' ');

  await page.selectOption('#region', '1');
  await page.selectOption('#district', '10');

  await page.locator('#city').fill('Prague');
  await page.locator('#street').fill('Main St 1');
  await page.locator('#zip').fill('11000');

  await page.locator('#fullName').fill('John Doe');
  await page.locator('#email').fill('sender@example.com');
  await page.locator('#phone').fill('777777777');

  await page.getByRole('button', { name: 'Review' }).click();

  await expect(page.getByTestId('cta-area').getByTestId('form-status')).toBeVisible();
});

test('report breed autocomplete can search and persists to review', async ({ page }) => {
  await mockLookups(page, {
    breeds: [
      { id: 100, name: 'Labrador Retriever', animal_type: 'dog' },
      { id: 101, name: 'German Shepherd', animal_type: 'dog' },
      { id: 200, name: 'Persian', animal_type: 'cat' },
    ],
  });
  await page.goto(`${baseUrl}/en/report?type=lost`);

  // Open breed autocomplete and search.
  await page.locator('#breed').click();
  await page.getByPlaceholder('Search...').fill('germ');
  await page.getByRole('option', { name: 'German Shepherd' }).click();
  await uploadPhoto(page);

  await page.locator('#eventDate').fill('2026-02-01');
  await page.locator('#name').fill('Rex');
  await page.locator('#color').fill('Black');
  await page.locator('#age').fill('4');
  await page.selectOption('#gender', 'male');

  await page.selectOption('#region', '1');
  await page.selectOption('#district', '10');

  await page.locator('#city').fill('Prague');
  await page.locator('#street').fill('Main St 1');
  await page.locator('#zip').fill('11000');

  await page.locator('#fullName').fill('John Doe');
  await page.locator('#email').fill('sender@example.com');
  await page.locator('#phone').fill('777777777');

  await page.getByRole('button', { name: 'Review' }).click();

  await expect(page.getByText('German Shepherd')).toBeVisible();
  const previewCard = page.getByTestId('report-preview-card');
  await expect(previewCard.getByText('Dog · German Shepherd')).toBeVisible();
  await expect(previewCard.getByText('Prague')).toBeVisible();
  await expect(previewCard.getByText('Male')).toBeVisible();
  await expect(previewCard.getByText('Medium')).toBeVisible();
  await expect(previewCard.getByText('Black')).toBeVisible();
});

test('found report hides reward fields and allows empty optional found fields', async ({ page }) => {
  await mockLookups(page);
  await page.goto(`${baseUrl}/en/report?type=found`);

  await expect(page.locator('#rewardOffered')).toHaveCount(0);
  await expect(page.locator('#rewardAmount')).toHaveCount(0);

  await page.locator('#breed').click();
  await page.getByRole('option', { name: 'Labrador Retriever' }).click();
  await uploadPhoto(page);

  await page.locator('#eventDate').fill('2026-02-01');
  await page.locator('#color').fill('Black');
  await page.selectOption('#region', '1');
  await page.selectOption('#district', '10');
  await page.locator('#city').fill('Prague');
  await page.locator('#zip').fill('11000');
  await page.locator('#fullName').fill('John Finder');
  await page.locator('#email').fill('finder@example.com');
  await page.locator('#phone').fill('777777777');

  // Optional for found:
  // - gender
  // - name
  // - age
  // - street
  await page.getByRole('button', { name: 'Review' }).click();

  await expect(page.getByRole('heading', { name: 'Review Your Report' })).toBeVisible();
  const previewCard = page.getByTestId('report-preview-card');
  await expect(previewCard.getByText('Dog · Labrador Retriever')).toBeVisible();
  await expect(previewCard.getByText('Prague')).toBeVisible();
  await expect(previewCard.getByText('Unknown')).toHaveCount(0);
});
