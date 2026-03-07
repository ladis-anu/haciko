import { test, expect } from '@playwright/test';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

test.beforeEach(async ({ page }) => {
  page.on('console', (msg) => {
    console.log(`Browser console: ${msg.type()} ${msg.text()}`);
  });
});

test('homepage has expected elements', async ({ page }) => {
  await page.goto(`${baseUrl}/`);

  await expect(
    page.getByRole('navigation', { name: /^(Main navigation|Hlavni navigace|Hlavni navigace)$/i }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /^(Lost Animals|Ztracena zvirata)$/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /^(Found Animals|Nalezena zvirata)$/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /^(Rescue Stations|Zachranne stanice)$/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /^(Login|Prihlasit se)$/i })).toBeVisible();

  await page.screenshot({ path: 'tests/e2e/homepage.spec.ts.png' });
});

test('mobile header uses hamburger menu', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${baseUrl}/`);

  const menuButton = page.locator('summary[aria-label="Open menu"], summary[aria-label="Otevrit menu"]');
  await expect(menuButton).toBeVisible();

  await menuButton.click();
  await expect(page.getByRole('link', { name: /^(Lost Animals|Ztracena zvirata)$/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /^(Login|Prihlasit se)$/i })).toBeVisible();
});

test('locale can be toggled repeatedly without getting stuck', async ({ page }) => {
  await page.goto(`${baseUrl}/cs`);
  await expect(page.getByRole('link', { name: 'Haciko' })).toBeVisible();

  for (let i = 0; i < 3; i += 1) {
    await page.goto(`${baseUrl}/en`);
    await expect(page.getByRole('link', { name: 'Haciko' })).toBeVisible();

    await page.goto(`${baseUrl}/cs`);
    await expect(page.getByRole('link', { name: 'Haciko' })).toBeVisible();
  }
});

test('language switcher updates UI strings while navigating', async ({ page }) => {
  await page.goto(`${baseUrl}/cs`);
  await expect(page.getByRole('link', { name: 'Haciko' })).toBeVisible();

  const switcher = page.locator('button[role="combobox"]:visible').first();
  await switcher.click();
  await page.getByRole('option', { name: 'English' }).click();

  await page.getByRole('link', { name: 'Lost Animals', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/lost$/);
  await expect(page.getByRole('heading', { name: 'Lost Animals' })).toBeVisible();

  await page.getByRole('link', { name: 'Haciko' }).click();
  const switcher2 = page.locator('button[role="combobox"]:visible').first();
  await switcher2.click();
  await page.getByRole('option', { name: 'Czech' }).click();
  await expect(page).toHaveURL(/\/cs$/);
});

test('czech legacy list routes redirect to localized canonicals', async ({ page }) => {
  await page.goto(`${baseUrl}/cs/lost`);
  await expect(page).toHaveURL(/\/cs\/ztracena-zvirata$/);

  await page.goto(`${baseUrl}/cs/found`);
  await expect(page).toHaveURL(/\/cs\/nalezena-zvirata$/);
});

test('czech legacy auth routes redirect to localized canonicals and preserve query params', async ({ page }) => {
  await page.goto(`${baseUrl}/cs/login?next=%2Fcs%2Fdashboard`);
  await expect(page).toHaveURL(/\/cs\/prihlaseni(?:\?|$)/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/cs/dashboard');

  await page.goto(`${baseUrl}/cs/register?next=%2Fcs%2Fdashboard`);
  await expect(page).toHaveURL(/\/cs\/registrace(?:\?|$)/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/cs/dashboard');

  await page.goto(`${baseUrl}/cs/confirm?code=test-code`);
  await expect(page).toHaveURL(/\/cs\/potvrzeni(?:\?|$)/);
  expect(new URL(page.url()).searchParams.get('code')).toBe('test-code');
});

test('locale switcher translates localized list paths', async ({ page }) => {
  await page.goto(`${baseUrl}/cs/ztracena-zvirata`);

  const switcher = page.locator('button[role="combobox"]:visible').first();
  await switcher.click();
  await page.getByRole('option', { name: 'English' }).click();

  await expect(page).toHaveURL(/\/en\/lost$/);
});

test('animal detail strings follow current locale and canonicalize slugged URLs', async ({ page }) => {
  await page.goto(`${baseUrl}/en`);
  await expect(page.getByRole('link', { name: 'Haciko' })).toBeVisible();

  const detailLink = page.getByRole('link', { name: 'View Details' }).first();
  if ((await detailLink.count()) === 0) return;

  await detailLink.click();
  await expect(page).toHaveURL(/\/en\/animal\/.+-\d+$/);
  await expect(page.getByText(/^(Last seen|Naposledy videno):/i).first()).toBeVisible();

  const canonicalUrl = page.url();
  const idMatch = canonicalUrl.match(/-(\d+)(?:\?.*)?$/);
  if (!idMatch) return;

  await page.goto(`${baseUrl}/en/animal/${idMatch[1]}`);
  await expect(page).toHaveURL(canonicalUrl);

  const switcher = page.locator('button[role="combobox"]:visible').first();
  await switcher.click();
  await page.getByRole('option', { name: 'Czech' }).click();
  await expect(page).toHaveURL(/\/cs\/zvire\/.+-\d+$/);

  await page.goto(`${baseUrl}/cs/animal/${idMatch[1]}`);
  await expect(page).toHaveURL(new RegExp(`/cs/zvire/.+-${idMatch[1]}$`));
});
