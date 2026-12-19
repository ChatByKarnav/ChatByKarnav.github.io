(() => {
  'use strict';
  const WORKER = 'https://chatbykarnav-push.karnavgandhi21.workers.dev';
  const VAPID_PUBLIC_KEY = 'BMqR2kAum8pDyB_BfBGzperuAzk6q2o2hJZRTpxdB9-DYaINUrtaJeUUKLgL967q1ziLjQzkiXfNf2pYCHQmg7c';
  const ENDPOINT = 'https://nyc.cloud.appwrite.io/v1';
  const PROJECT = '6af69d7f00178e3e64c2';
  const decodeKey = value => {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const raw = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };
  const setStatus = (node, message) => { if (node) node.textContent = message; };
  let registration = null;
  let busy = false;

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

    // Use the app's authenticated Account instance; never create a second session client.
    const auth = window.CBKPushAuth;
    if (!auth) {
      toggle.disabled = true;
      setStatus(status, 'Sign-in services are still loading. Refresh the page to try again.');
      return;
    }
    const pushAllowed = () => typeof auth.canUsePush === 'function' && auth.canUsePush() === true;

    const callWorker = async (path, jwt, subscription) => {
      const response = await fetch(WORKER + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Appwrite-JWT': jwt },
        body: JSON.stringify(subscription ? { subscription } : {})
      });
      if (!response.ok) {
        let detail = '';
        try { detail = (await response.json()).error || ''; } catch (_) {}
        throw new Error(detail || 'Push service returned ' + response.status);
      }
      return response.json().catch(() => ({}));
    };

    async function refreshForSession() {
      if (busy) return;
      const current = auth.getUser();
      if (!current || !current.$id) {
        toggle.checked = false;
        toggle.disabled = true;
        setStatus(status, 'Sign in to manage push notifications.');
        return;
      }
      if (!pushAllowed()) {
        // Child accounts (or accounts whose type could not be verified) never get push.
        toggle.checked = false;
        toggle.disabled = true;
        setStatus(status, 'Push notifications are not available for this account.');
        return;
      }
      toggle.disabled = true;
      setStatus(status, 'Checking push notification settings…');
      try {
        registration = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
        const existing = await registration.pushManager.getSubscription();
        if (existing) {
          // Re-associate an already-consented browser subscription with the signed-in account.
          const jwt = (await auth.createJWT()).jwt;
          await callWorker('/subscribe', jwt, existing.toJSON());
        }
        toggle.checked = !!existing;
        setStatus(status, existing ? 'Push notifications are enabled on this device.' : 'Push notifications are off on this device.');
        toggle.disabled = false;
      } catch (error) {
        toggle.checked = false;
        toggle.disabled = false;
        setStatus(status, error.message || 'Could not check push notification settings.');
      }
    }

    toggle.addEventListener('change', async () => {
      if (busy) return;
      busy = true;
      toggle.disabled = true;
      const enable = toggle.checked;
      // Safari/iOS only shows the permission prompt if it is requested straight from the tap,
      // before any await, so start the request here and wait for the answer further down.
      const permissionRequest = enable && pushAllowed() ? Notification.requestPermission() : null;
      try {
        const current = auth.getUser();
        if (!current || !current.$id) throw new Error('Sign in to manage push notifications.');
        if (enable && !pushAllowed()) throw new Error('Push notifications are not available for this account.');
        if (enable) {
          const permission = await permissionRequest;
          if (permission !== 'granted') throw new Error('Allow notifications in your browser to enable them.');
        }
        const jwt = (await auth.createJWT()).jwt;
        registration ||= await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
        if (enable) {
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
        toggle.checked = !enable;
        setStatus(status, error.message || 'Could not update push notification settings.');
      } finally {
        busy = false;
        toggle.disabled = false;
      }
    });

    window.addEventListener('cbk-auth-state-changed', refreshForSession);
    await refreshForSession();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();