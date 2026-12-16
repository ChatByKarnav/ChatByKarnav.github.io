(() => {
  'use strict';
  const WORKER = 'https://chatbykarnav-push.karnavgandhi21.workers.dev';
  const VAPID_PUBLIC_KEY = 'BMqR2kAum8pDyB_FbBGzperuAzk6q2o2hJZRTpxdB9-DYaINUrtaJeUUKLgL967q1ziLjQzkiXfNf2pYCHQmg7c';
  const ENDPOINT = 'https://nyc.cloud.appwrite.io/v1';
  const PROJECT = '6af69d7f00178e3e64c2';
  const decodeKey = value => {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const raw = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };
  const setStatus = (node, message) => { if (node) node.textContent = message; };
  async function start() {
    const card = document.querySelector('#profile-email-updates')?.closest('.form-card');
    if (!card || document.getElementById('profile-push-toggle')) return;
    const row = document.createElement('div');
    row.style.cssText = 'margin-top:14px;padding-top:12px;border-top:1px solid var(--border,#ddd);';
    row.innerHTML = '<label class="field" style="display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.45"><input id="profile-push-toggle" type="checkbox" style="width:auto;margin-top:3px;flex:0 0 auto"><span><strong>Enable push notifications</strong><br><span class="muted">Get a generic alert when ChatByKarnav has a notification. Message contents are not shown.</span></span></label><div id="profile-push-status" class="auth-status" role="status" aria-live="polite"></div>';
    const emailStatus = card.querySelector('#profile-email-updates-status');
    (emailStatus || card.querySelector('.profile-actions') || card).insertAdjacentElement(emailStatus ? 'afterend' : 'beforeend', row);
    const toggle = row.querySelector('#profile-push-toggle');
    const status = row.querySelector('#profile-push-status');
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    if (!supported || !window.Appwrite) {
      toggle.disabled = true;
      setStatus(status, 'Push notifications are not supported in this browser.');
      return;
    }
    const client = new Appwrite.Client().setEndpoint(ENDPOINT).setProject(PROJECT);
    const account = new Appwrite.Account(client);
    const getJwt = async () => (await account.createJWT()).jwt;
    const callWorker = async (path, jwt, subscription) => {
      const response = await fetch(WORKER + path, {
        method: path === '/unsubscribe' ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Appwrite-JWT': jwt },
        body: JSON.stringify(subscription ? { subscription } : {})
      });
      if (!response.ok) throw new Error('Push service returned ' + response.status);
      return response.json().catch(() => ({}));
    };
    try {
      const current = await account.get();
      if (!current || !current.$id) throw new Error('Sign in required');
      const registration = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
      const existing = await registration.pushManager.getSubscription();
      toggle.checked = !!existing;
      toggle.addEventListener('change', async () => {
        toggle.disabled = true;
        try {
          const jwt = await getJwt();
          if (toggle.checked) {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') throw new Error('Allow notifications in your browser to enable them.');
            const subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: decodeKey(VAPID_PUBLIC_KEY)
            });
            await callWorker('/subscribe', jwt, subscription.toJSON());
            setStatus(status, 'Push notifications enabled on this device.');
          } else {
            const subscription = await registration.pushManager.getSubscription();
            if (subscription) {
              await callWorker('/unsubscribe', jwt, subscription.toJSON());
              await subscription.unsubscribe();
            }
            setStatus(status, 'Push notifications disabled on this device.');
          }
        } catch (error) {
          toggle.checked = !toggle.checked;
          setStatus(status, error.message || 'Could not update push notification settings.');
        } finally { toggle.disabled = false; }
      });
      setStatus(status, existing ? 'Push notifications are enabled on this device.' : 'Push notifications are off on this device.');
    } catch (error) {
      toggle.disabled = true;
      setStatus(status, error.message === 'Sign in required' ? 'Sign in to manage push notifications.' : 'Push setup is unavailable. Please try again later.');
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();