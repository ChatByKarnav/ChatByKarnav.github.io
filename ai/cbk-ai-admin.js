(() => {
'use strict';
if (window.__CBKAIAAdminLoaded) return;
window.__CBKAIAAdminLoaded = true;

const addPanel = async () => {
  const dashboard = document.getElementById('dashboard');
  if (!dashboard) return;
  let panel = document.getElementById('cbk-ai-admin');
  if (panel && panel.dataset.initialized === 'true') return;

  if (!panel) {
  panel = document.createElement('section');
  panel.id = 'cbk-ai-admin';
  panel.className = 'panel';
  panel.style.margin = '18px 0';
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap">
      <div>
        <div style="font-size:11px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:#9dbaff">Your admin copilot</div>
        <h2 style="margin:5px 0 6px;font-size:22px">✦ CBK Buddy</h2>
        <p class="muted" style="margin:0;max-width:680px">Ask questions about operating ChatByKarnav, understanding errors, planning safe fixes or interpreting system status. Buddy does not perform admin actions.</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span id="cbk-ai-admin-status" class="pill pending">Checking AI…</span>
        <button id="cbk-ai-admin-refresh" type="button" class="btn">Refresh status</button>
        <button id="cbk-ai-admin-clear" type="button" class="btn">New chat</button>
      </div>
    </div>
    <div class="cbk-admin-chat">
      <div class="cbk-admin-prompts" aria-label="Suggested prompts">
        <button type="button" class="btn" data-prompt="Give me a safe admin portal health-check checklist.">Admin health check</button>
        <button type="button" class="btn" data-prompt="Help me understand common Appwrite beta-api errors without exposing secrets.">Explain Appwrite errors</button>
        <button type="button" class="btn" data-prompt="Suggest safe improvements for child account safety and moderation in CBK.">Child safety ideas</button>
      </div>
      <div id="cbk-ai-admin-messages" class="cbk-admin-messages" role="log" aria-live="polite" aria-label="CBK Buddy conversation">
        <div class="cbk-admin-bubble assistant">Hi! I’m CBK Buddy. I can help you plan, troubleshoot and understand CBK operations. I won’t change accounts, reports, permissions or database records.</div>
      </div>
      <form id="cbk-ai-admin-form" class="cbk-admin-form">
        <textarea id="cbk-ai-admin-input" maxlength="3000" rows="2" placeholder="Ask CBK Buddy about the admin portal…" aria-label="Message CBK Buddy"></textarea>
        <button id="cbk-ai-admin-send" type="submit" class="btn primary">Send</button>
      </form>
      <small id="cbk-ai-admin-note" class="muted">Your chat stays in this page session and is not attached to members’ private conversations. Don’t paste passwords, OTPs, API keys or private member data. AI can make mistakes.</small>
    </div>
  `;
  const sectionNav = dashboard.querySelector('.section-nav');
  const stats = dashboard.querySelector('.stats');
  dashboard.insertBefore(panel, sectionNav?.nextSibling || stats || null);
  }
  panel.dataset.initialized = 'true';

  const $ = id => document.getElementById(id);
  const history = [];
  let busy = false;
  const setStatus = (message, state = 'pending') => {
    const node = $('cbk-ai-admin-status');
    node.textContent = message;
    node.className = 'pill ' + state;
  };
  const addMessage = (role, content) => {
    const node = document.createElement('div');
    node.className = 'cbk-admin-bubble ' + role;
    node.textContent = content;
    $('cbk-ai-admin-messages').appendChild(node);
    $('cbk-ai-admin-messages').scrollTop = $('cbk-ai-admin-messages').scrollHeight;
  };
  const resetChat = () => {
    history.length = 0;
    $('cbk-ai-admin-messages').replaceChildren();
    addMessage('assistant', 'New chat started. What would you like to work on?');
    $('cbk-ai-admin-note').textContent = 'Session-only chat. Do not paste passwords, OTPs, API keys or private member data.';
  };
  const refresh = async () => {
    setStatus('Checking AI…');
    try {
      const result = await window.CBKAdminGemsAPI.request('admin.ai.status');
      if (result.configured) setStatus('AI configured · ' + result.provider, 'approved');
      else setStatus('AI not configured', 'pending');
      $('cbk-ai-admin-note').textContent = result.configured
        ? 'Provider: ' + result.provider + ' · Model: ' + result.model + ' · Function: ' + result.functionId + '. Chat is session-only; do not paste secrets or private member data.'
        : 'The existing beta-api function does not report an AI_API_KEY. Add it only in Appwrite Function variables; never put it in browser code.';
    } catch (error) {
      setStatus('Status unavailable', 'rejected');
      $('cbk-ai-admin-note').textContent = error.message || 'Could not check AI status. Sign in again if your administrator session expired.';
    }
  };

  $('cbk-ai-admin-refresh').addEventListener('click', refresh);
  $('cbk-ai-admin-clear').addEventListener('click', resetChat);
  $('cbk-ai-admin-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const input = $('cbk-ai-admin-input');
    const message = input.value.trim();
    if (!message) return;
    busy = true;
    $('cbk-ai-admin-send').disabled = true;
    input.value = '';
    history.push({ role: 'user', content: message });
    addMessage('user', message);
    setStatus('Buddy is thinking…');
    try {
      const result = await window.CBKAdminGemsAPI.request('ai.chat', { messages: history.slice(-8) });
      const answer = String(result.answer || 'I could not generate a response.');
      history.push({ role: 'assistant', content: answer });
      addMessage('assistant', answer);
      setStatus('Ready', 'approved');
    } catch (error) {
      history.pop();
      setStatus('Request failed', 'rejected');
      addMessage('assistant', error.message || 'CBK Buddy could not complete that request.');
    } finally {
      busy = false;
      $('cbk-ai-admin-send').disabled = false;
      input.focus();
    }
  });
  panel.querySelectorAll('[data-prompt]').forEach(button => {
    button.addEventListener('click', () => {
      $('cbk-ai-admin-input').value = button.dataset.prompt;
      $('cbk-ai-admin-input').focus();
    });
  });
  await refresh();
};

window.addEventListener('cbk-admin-dashboard-ready', addPanel);

// Also detect the dashboard becoming visible. This covers cached/deferred script
// timing and ensures Buddy appears immediately after the OTP unlock.
const watchDashboard = () => {
  const dashboard = document.getElementById('dashboard');
  if (!dashboard || dashboard.dataset.cbkBuddyWatcher === 'true') return;
  dashboard.dataset.cbkBuddyWatcher = 'true';
  const observer = new MutationObserver(() => {
    if (!dashboard.classList.contains('hide')) addPanel();
  });
  observer.observe(dashboard, { attributes: true, attributeFilter: ['class'] });
  if (!dashboard.classList.contains('hide')) addPanel();
};
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', watchDashboard, { once: true });
} else {
  watchDashboard();
}
})();
