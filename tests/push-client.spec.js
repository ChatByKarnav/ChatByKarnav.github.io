const { test, expect } = require('@playwright/test');
const path = require('node:path');

test('a failed push registration removes the browser subscription', async ({ page }) => {
  await page.setContent(`
    <div class="form-card">
      <div id="profile-email-updates"></div>
      <div id="profile-email-updates-status"></div>
    </div>
  `);
  await page.evaluate(() => {
    window.Appwrite = {};
    window.CBKPushAuth = {
      getUser: () => ({ $id: 'test-user' }),
      createJWT: async () => ({ jwt: 'test-jwt' }),
      canUsePush: () => true
    };
    window.PushManager = function PushManager() {};
    window.Notification = { requestPermission: async () => 'granted' };

    const subscription = {
      toJSON: () => ({ endpoint: 'https://push.example/subscription', keys: { p256dh: 'key', auth: 'auth' } }),
      unsubscribe: async () => { window.__unsubscribeCount += 1; }
    };
    window.__unsubscribeCount = 0;
    const registration = {
      pushManager: {
        getSubscription: async () => null,
        subscribe: async () => subscription
      }
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: async () => registration }
    });
    window.fetch = async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: 'Push service returned 500' })
    });
  });

  await page.addScriptTag({ path: path.join(__dirname, '..', 'push-client.js') });
  const toggle = page.locator('#profile-push-toggle');
  await expect(toggle).toBeVisible();
  await expect(toggle).toBeEnabled();
  await toggle.click();
  await expect(page.locator('#profile-push-status')).toContainText('Push service returned 500');
  await expect(toggle).not.toBeChecked();
  await expect.poll(() => page.evaluate(() => window.__unsubscribeCount)).toBe(1);
});

test('child accounts cannot retain a push subscription', async ({ page }) => {
  await page.setContent(`
    <div class="form-card">
      <div id="profile-email-updates"></div>
      <div id="profile-email-updates-status"></div>
    </div>
  `);
  await page.evaluate(() => {
    window.Appwrite = {};
    window.CBKPushAuth = {
      getUser: () => ({ $id: 'child-user' }),
      createJWT: async () => ({ jwt: 'child-jwt' }),
      canUsePush: () => false
    };
    window.Notification = { requestPermission: async () => 'granted' };
    const subscription = {
      toJSON: () => ({ endpoint: 'https://push.example/child', keys: { p256dh: 'key', auth: 'auth' } }),
      unsubscribe: async () => { window.__unsubscribeCount += 1; }
    };
    window.__unsubscribeCount = 0;
    const registration = {
      pushManager: {
        getSubscription: async () => subscription
      }
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: async () => registration,
        getRegistration: async () => registration
      }
    });
    window.fetch = async (url, options) => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true })
    });
  });
  await page.addScriptTag({ path: path.join(__dirname, '..', 'push-client.js') });
  await expect(page.locator('#profile-push-status')).toContainText('not available');
  await expect(page.locator('#profile-push-toggle')).not.toBeChecked();
  await expect.poll(() => page.evaluate(() => window.__unsubscribeCount)).toBe(1);
});

test('push and PWA use one root service worker', async ({ page }) => {
  await page.setContent('<div class="form-card"><div id="profile-email-updates"></div></div>');
  await page.evaluate(() => {
    window.Appwrite = {};
    window.CBKPushAuth = {
      getUser: () => ({ $id: 'test-user' }),
      createJWT: async () => ({ jwt: 'test-jwt' }),
      canUsePush: () => true
    };
    window.Notification = { requestPermission: async () => 'granted' };
    const registration = {
      pushManager: { getSubscription: async () => null, subscribe: async () => null }
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: async (worker, options) => {
          window.__registration = { worker, scope: options.scope };
          return registration;
        }
      }
    });
  });
  await page.addScriptTag({ path: path.join(__dirname, '..', 'push-client.js') });
  await expect.poll(() => page.evaluate(() => window.__registration?.worker)).toBe('/push-sw.js');
  await expect.poll(() => page.evaluate(() => window.__registration?.scope)).toBe('/');
});
