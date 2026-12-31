const { test, expect } = require('@playwright/test');

const MAIN_URL = process.env.CBK_BASE_URL || 'https://chatbykarnav.github.io/';
const CHILD_USERNAME = process.env.CBK_TEST_CHILD_USERNAME;
const CHILD_PASSWORD = process.env.CBK_TEST_CHILD_PASSWORD;

async function revealSignIn(page) {
  // CBK intentionally shows its welcome/terms screen before the login screen.
  const continueButton = page.locator('#welcome-continue');
  if (await continueButton.isVisible()) {
    await continueButton.click();
    await expect(continueButton).toBeHidden();
  }

  await expect(page.locator('#login')).toBeVisible({ timeout: 10_000 });
  // Assert the controls users interact with; this also waits for the form to finish
  // becoming available instead of relying only on its wrapper's visibility.
  await expect(page.locator('#auth-email')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#password')).toBeVisible({ timeout: 10_000 });
}

async function openSignIn(page) {
  await page.goto(MAIN_URL, { waitUntil: 'domcontentloaded' });
  await revealSignIn(page);
}

test.describe('ChatByKarnav public smoke tests', () => {
  test('main website loads and welcome screen can open sign-in', async ({ page }) => {
    const response = await page.goto(MAIN_URL, { waitUntil: 'domcontentloaded' });
    expect(response, 'Expected a navigation response').not.toBeNull();
    expect(response.status()).toBeLessThan(400);

    await revealSignIn(page);
    await expect(page.getByText('ChatByKarnav', { exact: true }).first()).toBeVisible();
  });

  test('sign-in form exposes username/password entry', async ({ page }) => {
    await openSignIn(page);
    await expect(page.locator('#auth-email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.locator('#auth-submit')).toHaveText(/sign in/i);
  });
});

test.describe('Child username sign-in (requires a dedicated test account)', () => {
  test.skip(!CHILD_USERNAME || !CHILD_PASSWORD,
    'Set CBK_TEST_CHILD_USERNAME and CBK_TEST_CHILD_PASSWORD to run the authenticated test.');

  test('child can sign in with username and password without typing an .invalid email', async ({ page }) => {
    await openSignIn(page);
    await page.locator('#auth-email').fill(CHILD_USERNAME);
    await page.locator('#password').fill(CHILD_PASSWORD);
    await page.locator('#auth-submit').click();

    // A child whose parent has not verified yet is intentionally stopped at this screen.
    const app = page.locator('#app');
    const parentVerification = page.locator('#child-parent-verification-form');
    await expect(app.or(parentVerification)).toBeVisible({ timeout: 30_000 });

    // The generated synthetic address must remain an internal implementation detail.
    await expect(page.locator('body')).not.toContainText(/@child\\.chatbykarnav\\.invalid/i);
  });
});
