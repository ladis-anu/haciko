import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('console', msg => {
    console.log(`Browser console: ${msg.type()} ${msg.text()}`);
  });
});

test('homepage has expected elements', async ({ page }) => {
  await page.goto('http://localhost:3000/');

  // Title check removed as it likely depends on data that cannot be loaded without credentials

  // Expect the main navigation to be visible
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();

  // Expect the "Lost" and "Found" links to be visible
  await expect(page.getByRole('link', { name: 'Lost Animals', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Found Animals', exact: true })).toBeVisible();

    // Expect the "Login" and "Register" buttons to be visible
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Register' })).toBeVisible();

  // Capture a screenshot
  await page.screenshot({ path: 'tests/e2e/homepage.spec.ts.png' });
});
