const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const MAIN_URL = process.env.CBK_BASE_URL || 'http://127.0.0.1:4173/';

async function openAuthScreen(page) {
  await page.goto(MAIN_URL, { waitUntil: 'domcontentloaded' });
  const continueButton = page.locator('#welcome-continue');
  if (await continueButton.isVisible()) await continueButton.click();
  await expect(page.locator('#login')).toBeVisible();
  await expect(page.locator('.auth-toggle')).toBeVisible();
}

test.describe('ChatByKarnav website coverage', () => {
  test('public entry points load successfully', async ({ page }) => {
    const routes = [
      { path: '/', label: 'Main website' },
      { path: '/beta/', label: 'Beta website' },
      { path: '/admin/', label: 'Admin portal' },
      { path: '/avatar-studio/', label: 'Avatar Studio' },
      { path: '/play/', label: 'PlayByKarnav' },
      { path: '/pass/', label: 'PassByKarnav' }
    ];

    for (const route of routes) {
      const errors = [];
      const routePage = route.path === '/' ? page : await page.context().newPage();
      routePage.on('pageerror', error => errors.push(error.message));

      const url = new URL(route.path, MAIN_URL).toString();
      const response = await routePage.goto(url, { waitUntil: 'domcontentloaded' });

      expect(response, `${route.label} should return a response`).not.toBeNull();
      expect(response.status(), `${route.label} should not return an HTTP error`).toBeLessThan(400);
      await expect(routePage.locator('body')).toBeVisible();
      await expect(routePage.locator('body')).not.toBeEmpty();
      expect(errors, `${route.label} should not throw uncaught page errors`).toEqual([]);

      if (routePage !== page) await routePage.close();
    }
  });

  test('child account sign-up fields appear without submitting or creating an account', async ({ page }) => {
    await openAuthScreen(page);
    await expect(page.locator('#auth-form')).toBeVisible();
    await expect(page.locator('.auth-toggle [data-mode="signup"]')).toBeVisible();
    await page.locator('.auth-toggle [data-mode="signup"]').click();

    await expect(page.locator('#account-kind-field')).toBeVisible();
    await page.locator('#account-kind').selectOption('child');
    await expect(page.locator('#child-username-field')).toBeVisible();
    await expect(page.locator('#child-parent-email-field')).toBeVisible();
    await expect(page.locator('#child-username')).toBeVisible();
    await expect(page.locator('#child-parent-email')).toBeVisible();

    // Deliberately stop before submitting: this test must not create production accounts.
    await expect(page.locator('#auth-submit')).toHaveText(/create account/i);
  });


  test('child sign-up validates username, parent email and password without creating an account', async ({ page }) => {
    await openAuthScreen(page);
    await page.locator('.auth-toggle [data-mode="signup"]').click();
    await page.locator('#account-kind').selectOption('child');

    await page.locator('#child-username').fill('x');
    await page.locator('#child-parent-email').fill('parent@example.com');
    await page.locator('#password').fill('long-enough-password');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-status')).toContainText(/username must be 3–20 characters/i);

    await page.locator('#child-username').fill('playwright_child');
    await page.locator('#child-parent-email').fill('not-an-email');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-status')).toContainText(/valid parent or guardian email/i);

    await page.locator('#child-parent-email').fill('parent@example.com');
    await page.locator('#password').fill('short');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-status')).toContainText(/password must be at least 8 characters/i);

    // All invalid-input checks return before the account-creation API is called.
  });

  test('sign-in rejects a short password before attempting authentication', async ({ page }) => {
    await openAuthScreen(page);
    await page.locator('#auth-email').fill('test@example.com');
    await page.locator('#password').fill('short');
    await page.locator('#auth-submit').click();
    await expect(page.locator('#auth-status')).toContainText(/password must be at least 8 characters/i);
  });

  test('PassByKarnav passport and ecosystem dashboard are present in source', async () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'pass', 'index.html'), 'utf8');
    const app = fs.readFileSync(path.join(__dirname, '..', 'pass', 'js', 'app.js'), 'utf8');
    expect(source).toContain('id="passportPrintArea"');
    expect(source).toContain('id="printPassport"');
    expect(source).toContain('href="https://chatbykarnav.github.io/play/"');
    expect(source).toContain('href="https://chatbykarnav.github.io/pass/"');
    expect(app).toContain("window.print()");
    expect(app).toContain("formatMemberSince(user.createdAt)");
  });

  test('all four CBK logo switchers link to PassByKarnav', async ({ page }) => {
    await page.goto(MAIN_URL, { waitUntil: 'domcontentloaded' });
    const switchers = page.locator('.ecosystem-switcher');
    await expect(switchers).toHaveCount(4);
    await expect(page.locator('.ecosystem-switcher a[href="./pass/"]')).toHaveCount(4);
  });

  test('PBK ecosystem menu highlights PassByKarnav', async ({ page }) => {
    await page.goto(new URL('/play/', MAIN_URL).toString(), { waitUntil: 'domcontentloaded' });
    const link = page.locator('.ecosystem-menu a.pass-ecosystem-link');
    await expect(link).toContainText('PassByKarnav');
    await expect(link).toHaveAttribute('href', 'https://chatbykarnav.github.io/pass/');
  });

  test('PassByKarnav is highlighted as the active ecosystem destination', async ({ page }) => {
    await page.goto(new URL('/pass/', MAIN_URL).toString(), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pass-current')).toContainText('PassByKarnav');
    await expect(page.locator('.pass-discovery-strip')).toContainText('Your BKE identity starts here');
    await expect(page.locator('.current-app[aria-current="page"]')).toContainText('PassByKarnav');
  });

  test('admin ecosystem controls preserve protected owner safeguards', async () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'admin', 'index.html'), 'utf8');
    const controls = fs.readFileSync(path.join(__dirname, '..', 'admin', 'ecosystem-admin.js'), 'utf8');
    expect(source).toContain('6b1e3e93003ac252ea72');
    expect(source).toContain('ecosystem-admin.js');
    expect(controls).toContain("admin.ai.status");
    expect(controls).toContain("admin.stats");
  });

  test('admin portal persists its signed session token without storing credentials', async () => {
    // Inspect the checked-out PR source, not the currently deployed GitHub Pages site.
    const source = fs.readFileSync(path.join(__dirname, '..', 'admin', 'index.html'), 'utf8');
    expect(source).toContain("const ADMIN_SESSION_KEY='cbk_admin_session_v1'");
    expect(source).toContain('localStorage.setItem(ADMIN_SESSION_KEY,adminSession)');
    expect(source).toContain('localStorage.getItem(ADMIN_SESSION_KEY)');
    expect(source).toContain('localStorage.removeItem(ADMIN_SESSION_KEY)');
    expect(source).toContain('restoreAdminSession');
    expect(source).not.toContain("localStorage.setItem(ADMIN_SESSION_KEY,$('admin-password').value)");
  });

  test('main entry page fits a small mobile viewport without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(MAIN_URL, { waitUntil: 'domcontentloaded' });

    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth
    }));

    expect(
      dimensions.page,
      `Page width (${dimensions.page}px) should not exceed viewport (${dimensions.viewport}px)`
    ).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
});
