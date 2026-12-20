(() => {
  'use strict';
  const root = document.getElementById('cbk-gems-root');
  if (!root) return;
  const FEATURES = [
    ['message-edit-delete','Message editing & deletion','Try editing or deleting one of your messages.'],
    ['message-reactions','Message reactions','Try reacting to a message.'],
    ['group-polls','Group polls','Create or vote in a group poll.'],
    ['voice-messages','Voice messages','Try recording and sending a voice note.'],
    ['advanced-search','Advanced search','Try searching for messages, people or files.'],
    ['typing-indicators','Typing indicators','Try the typing indicator in a conversation.'],
    ['online-presence','Online presence','Explore member online status.'],
    ['beta-feedback','Beta feedback','Send feedback or report a bug.'],
    ['feature-voting','Feature voting','Vote for a feature you want.'],
    ['whats-new','What’s New','Explore the latest release notes.']
  ];
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  root.innerHTML = [
    '<div class="cbk-gems-head"><div><h2 style="margin:0">💎 Your gems</h2><p class="muted" style="margin:5px 0 0">Earn gems by trying new features and request more from an administrator.</p></div><div id="cbk-gems-balance" class="cbk-gems-balance" aria-live="polite">Loading…</div></div>',
    '<div id="cbk-gems-message" class="auth-status" role="status" aria-live="polite"></div>',
    '<h3>Discover features</h3><p class="muted">After you have tried a feature, claim its one-time discovery reward.</p>',
    '<div id="cbk-gems-features" class="cbk-gems-features"></div>',
    '<section class="cbk-gems-store"><hr><h3>🛍️ Gems Store — 150 rewards</h3><p class="muted">Spend gems on permanent unlocks. Purchased items stay in your account.</p><div id="cbk-gems-store-filters" class="cbk-gems-actions"></div><div id="cbk-gems-store-grid" class="cbk-gems-store-grid">Loading store…</div><p id="cbk-gems-equipped" class="muted" aria-live="polite"></p></section>',
    '<div class="cbk-gems-columns"><section><h3>Request extra gems</h3><form id="cbk-gems-request-form" class="form-grid"><label class="field">Amount<input id="cbk-gems-request-amount" type="number" min="1" max="100000" required></label><label class="field" style="grid-column:1/-1">Why do you need them?<textarea id="cbk-gems-request-reason" rows="3" minlength="5" maxlength="500" required></textarea></label><button class="btn primary" type="submit">Send request</button></form></section><section><h3>Your requests</h3><div id="cbk-gems-history" class="cbk-gems-history">Loading…</div></section></div>',
    '<section id="cbk-gems-admin" class="cbk-gems-admin" hidden><hr><h3>🛡️ Administrator gem tools</h3><p class="muted">Verify with your administrator email code to review requests and grant gems.</p><div id="cbk-gems-admin-login"><button class="btn secondary" id="cbk-gems-admin-send" type="button">Send administrator code</button><form id="cbk-gems-admin-verify" class="cbk-gems-inline" hidden><input id="cbk-gems-admin-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" aria-label="Administrator code"><button class="btn primary" type="submit">Verify</button></form></div><div id="cbk-gems-admin-panel" hidden><h4>Pending requests</h4><div id="cbk-gems-admin-requests">Loading…</div><h4>Grant gems</h4><form id="cbk-gems-grant-form" class="form-grid"><label class="field">Member account ID<input id="cbk-gems-grant-user" maxlength="36" required></label><label class="field">Amount<input id="cbk-gems-grant-amount" type="number" min="1" max="1000000" required></label><label class="field" style="grid-column:1/-1">Note<input id="cbk-gems-grant-note" maxlength="500"></label><button class="btn primary" type="submit">Grant gems</button></form></div></section>'
  ].join('');
  const style = document.createElement('style');
  style.textContent = '.cbk-gems-head{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.cbk-gems-balance{font-size:28px;font-weight:800;padding:8px 18px;border-radius:14px;background:rgba(50,110,230,.12)}.cbk-gems-features{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.cbk-gems-feature,.cbk-gems-history-item,.cbk-gems-request{border:1px solid var(--border,#dce2ee);border-radius:12px;padding:12px}.cbk-gems-feature p,.cbk-gems-history-item p{margin:5px 0 10px}.cbk-gems-columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;margin-top:18px}.cbk-gems-inline{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.cbk-gems-inline input{min-width:150px}.cbk-gems-history,.cbk-gems-admin{margin-top:14px}.cbk-gems-store{margin-top:20px}.cbk-gems-store-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:12px}.cbk-gem-store-card{border:1px solid var(--border,#dce2ee);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}.cbk-gem-store-card .muted{font-size:13px}.cbk-gem-store-card button{margin-top:auto}.cbk-gems-store .active{outline:2px solid var(--primary,#547de8)}.cbk-gems-history-item,.cbk-gems-request{margin:8px 0}.cbk-gems-actions{display:flex;gap:8px;flex-wrap:wrap}.cbk-gems-status{font-size:12px;text-transform:capitalize;opacity:.8}.cbk-gems-admin[hidden],.cbk-gems-admin-panel[hidden]{display:none!important}@media(max-width:560px){.cbk-gems-columns{grid-template-columns:1fr}}';
  document.head.appendChild(style);
  const $ = id => document.getElementById(id);
  const say = (msg, bad=false) => { $('cbk-gems-message').textContent = msg || ''; $('cbk-gems-message').style.color = bad ? '#c0392b' : ''; };
  let adminSession = sessionStorage.getItem('cbk_gems_admin_session') || '';
  let balance = null;
  function featureCards() {
    $('cbk-gems-features').innerHTML = FEATURES.map(([id,title,desc]) => '<article class="cbk-gems-feature"><strong>'+esc(title)+'</strong><p class="muted">'+esc(desc)+'</p><button class="btn secondary" type="button" data-gem-claim="'+id+'">I tried it — claim 5 gems</button></article>').join('');
  }
  async function api(action, extra={}, admin=false) {
    if (!window.CBKGemsAPI) throw new Error('Gems service is not ready. Refresh the page.');
    return window.CBKGemsAPI.request({action,...extra}, admin ? adminSession : '');
  }
  async function refreshBalance() {
    const data = await api('gems.balance');
    balance = data;
    $('cbk-gems-balance').textContent = data.unlimited ? '∞ Unlimited' : (String(data.balance) + ' gems');
  }
  async function loadHistory() {
    const data = await api('gems.requests.mine');
    const rows = data.requests || [];
    $('cbk-gems-history').innerHTML = rows.length ? rows.map(r => '<div class="cbk-gems-history-item"><strong>'+esc(r.amount)+' gems</strong><span class="cbk-gems-status"> · '+esc(r.status)+'</span><p>'+esc(r.reason)+'</p><small class="muted">'+esc(r.createdAt ? new Date(r.createdAt).toLocaleString() : '')+'</small></div>').join('') : '<p class="muted">No gem requests yet.</p>';
  }
  async function refresh() {
    if (!window.CBKGemsAPI || !window.CBKGemsAPI.getUser()) return;
    try { await refreshBalance(); await loadHistory(); await loadStore(); say(''); }
    catch (e) { say(e.message || 'Could not load gems.', true); }
  }
  $('cbk-gems-features').addEventListener('click', async e => {
    const btn = e.target.closest('[data-gem-claim]');
    if (!btn) return;
    btn.disabled = true;
    try {
      const result = await api('gems.earn', {featureId:btn.dataset.gemClaim});
      await refreshBalance();
      btn.textContent = result.alreadyClaimed ? 'Already claimed' : (result.unlimited ? 'Admin — unlimited gems' : 'Claimed ✓');
      say(result.alreadyClaimed ? 'You already claimed this feature reward.' : (result.unlimited ? 'Administrators have unlimited gems.' : '5 gems added to your wallet!'));
    } catch (e) { say(e.message || 'Could not claim reward.', true); btn.disabled = false; }
  });
  $('cbk-gems-request-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter || e.currentTarget.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      await api('gems.request', {amount:Number($('cbk-gems-request-amount').value),reason:$('cbk-gems-request-reason').value.trim()});
      $('cbk-gems-request-form').reset();
      await loadHistory();
      say('Your gem request has been sent to the administrators.');
    } catch (err) { say(err.message || 'Could not submit request.', true); }
    finally { btn.disabled = false; }
  });

  const STORE = window.CBKGemStoreCatalog || {categories:{},items:[]};
  let storeOwned = new Set();
  let storeFilter = 'all';
  let equippedTheme = '';
  const cosmeticKey = () => 'cbk_gem_cosmetics_' + String(window.CBKGemsAPI?.getUser()?.$id || 'guest');
  const readCosmetics = () => { try { return JSON.parse(localStorage.getItem(cosmeticKey()) || '{}') || {}; } catch (_) { return {}; } };
  const writeCosmetics = value => { localStorage.setItem(cosmeticKey(), JSON.stringify(value)); applyCosmeticsToPage(); };
  const ACCESSORY_GLYPHS = ['👑','✨','😇','🐱','🦊','🐻','🐰','🧙','🎉','🎧','👓','🕶️','🥸','🎀','🧣','🦸','🪽','🪽','😈','🌸','⚡','💗','🤖','🚀','🏴‍☠️','👨‍🍳','🕵️','🎩','🧢','🌿'];
  const FRAME_COLORS = ['#2563eb','#8b5cf6','#10b981','#eab308','#94a3b8','#06b6d4','#a855f7','#22c55e','#ec4899','#0ea5e9','#b08968','#f43f5e','#7c3aed','#4f46e5','#9333ea','#64748b','#d97706','#14b8a6','#475569','#0284c7','#a16207','#db2777','#312e81','#f59e0b','#15803d','#be123c','#64748b','#0d9488','#6d28d9','#a16207'];
  function cosmeticSelection() { return readCosmetics(); }
  function applyCosmeticsToPage() {
    const selected = readCosmetics();
    const frameIndex = Number(String(selected.frames || '').split('-')[1]) - 1;
    const frameColor = selected.frames ? (FRAME_COLORS[frameIndex] || '#8b5cf6') : '';
    document.querySelectorAll('#self-avatar,.msg-row.mine .msg-avatar').forEach(el => {
      if (selected.frames) {
        el.style.outline = '3px solid ' + frameColor;
        el.style.outlineOffset = '2px';
        el.style.boxShadow = '0 0 0 5px ' + frameColor + '33';
        el.dataset.cbkGemFrame = selected.frames;
      } else {
        el.style.removeProperty('outline'); el.style.removeProperty('outline-offset'); el.style.removeProperty('box-shadow'); delete el.dataset.cbkGemFrame;
      }
      let deco = el.querySelector(':scope > .cbk-gem-accessory');
      if (selected.avatar) {
        const n = Math.max(0, Math.min(29, Number(String(selected.avatar).split('-')[1]) - 1));
        if (!deco) { deco = document.createElement('span'); deco.className = 'cbk-gem-accessory'; el.appendChild(deco); }
        deco.textContent = ACCESSORY_GLYPHS[n] || '✨';
        deco.style.cssText = 'position:absolute;right:-5px;top:-8px;font-size:17px;line-height:1;filter:drop-shadow(0 1px 2px #0006);z-index:3;pointer-events:none';
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      } else if (deco) deco.remove();
    });
    const selfName = document.getElementById('self-name');
    if (selfName) {
      let badge = selfName.querySelector('.cbk-gem-profile-badge');
      if (!selected.badges) { badge?.remove(); }
      else if (!badge || badge.dataset.itemId !== selected.badges) {
        badge?.remove();
        badge = document.createElement('span'); badge.className = 'cbk-gem-profile-badge'; badge.dataset.itemId = selected.badges;
        badge.textContent = ' ✦ ' + (STORE.items.find(x => x.id === selected.badges)?.name || 'CBK Member');
        badge.title = 'Equipped Gems profile badge';
        badge.style.cssText = 'display:inline-block;margin-left:6px;padding:2px 7px;border-radius:999px;background:linear-gradient(120deg,#7c3aed,#a78bfa);color:white;font-size:10px;vertical-align:middle';
        selfName.appendChild(badge);
      }
    }
  }
  function getOwnedStickerPacks() {
    return STORE.items.filter(x => x.category === 'stickers' && storeOwned.has(x.id));
  }
  window.CBKGemCosmetics = Object.freeze({
    getSelection: cosmeticSelection,
    getOwnedStickerPacks,
    apply: applyCosmeticsToPage
  });
  const cosmeticObserver = new MutationObserver(() => applyCosmeticsToPage());
  cosmeticObserver.observe(document.documentElement, {childList:true,subtree:true});
  const THEME_CSS_VARS = ['--bg-gradient','--glass','--glass-strong','--glass-subtle','--glass-border','--bubble','--line','--blue','--blue-glass'];
  const DEFAULT_THEME_VARS = Object.fromEntries(THEME_CSS_VARS.map(key => [key, getComputedStyle(document.documentElement).getPropertyValue(key)]));
  const THEME_PALETTES = {
    'themes-01':['#eaf5ff','#cfe5ff','#d8eaff'], 'themes-02':['#f1eaff','#dfceff','#eadfff'],
    'themes-03':['#e9fff5','#c9f5df','#d8f8e8'], 'themes-04':['#fff1e8','#ffd9c2','#ffe5d2'],
    'themes-05':['#fff0f5','#ffd5e5','#ffe1ec'], 'themes-06':['#17152d','#282044','#332653'],
    'themes-07':['#f4edff','#e3d4ff','#eadfff'], 'themes-08':['#edf8eb','#d4edce','#e0f2dc'],
    'themes-09':['#fff0fb','#ffd8f4','#ffe5f8'], 'themes-10':['#eaf8ff','#cceeff','#d9f3ff'],
    'themes-11':['#f8f0e2','#ead9bd','#f1e4ce'], 'themes-12':['#fff0f4','#ffd9e2','#ffe5eb'],
    'themes-13':['#171329','#292044','#342653'], 'themes-14':['#171b3d','#282f61','#353d78'],
    'themes-15':['#251634','#3b2451','#4b2d63'], 'themes-16':['#eeeeF2','#dcdce5','#e5e5eb'],
    'themes-17':['#fff6df','#f6e2ad','#f9ebc9'], 'themes-18':['#e9fffc','#c9f3ec','#d9f8f2'],
    'themes-19':['#edf2f8','#d9e1ed','#e3eaf3'], 'themes-20':['#edf8ff','#d5efff','#e0f4ff'],
    'themes-21':['#f8f1e7','#e9dcc8','#f1e7d9'], 'themes-22':['#fff0f8','#ffd9ec','#ffe5f2'],
    'themes-23':['#171a35','#292e55','#353b69'], 'themes-24':['#fff4df','#ffe2ad','#ffedcc'],
    'themes-25':['#eaf8ed','#cdebd5','#d9f2df'], 'themes-26':['#fff0f1','#ffd5d9','#ffe2e4'],
    'themes-27':['#f0f2f7','#dce1ea','#e6e9f0'], 'themes-28':['#eafff7','#c9f3e3','#d9f8ed'],
    'themes-29':['#f3efff','#ddd3ff','#e8e0ff'], 'themes-30':['#f8efd9','#ead9ad','#f1e4c3']
  };
  function applyGemTheme(id) {
    const palette = THEME_PALETTES[id];
    if (!palette) return;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--bg-gradient', 'linear-gradient(135deg,' + palette[0] + ',' + palette[1] + ' 58%,' + palette[2] + ')');
    rootStyle.setProperty('--glass', 'rgba(255,255,255,.48)');
    rootStyle.setProperty('--glass-strong', 'rgba(255,255,255,.78)');
    rootStyle.setProperty('--glass-subtle', 'rgba(255,255,255,.28)');
    rootStyle.setProperty('--glass-border', 'rgba(124,58,237,.22)');
    rootStyle.setProperty('--bubble', 'rgba(255,255,255,.78)');
    rootStyle.setProperty('--line', 'rgba(124,58,237,.18)');
    rootStyle.setProperty('--blue', '#7c3aed');
    rootStyle.setProperty('--blue-glass', 'linear-gradient(135deg,#a78bfa,#7c3aed)');
    document.body.dataset.cbkGemTheme = id;
  }
  function restoreGemTheme() {
    if (equippedTheme && storeOwned.has(equippedTheme)) applyGemTheme(equippedTheme);
    else {
      document.body.removeAttribute('data-cbk-gem-theme');
      THEME_CSS_VARS.forEach(key => document.documentElement.style.setProperty(key, DEFAULT_THEME_VARS[key]));
    }
  }
  async function loadStore() {
    const data = await api('gems.store.list');
    storeOwned = new Set(data.owned || []);
    equippedTheme = String(data.equippedTheme || '');
    restoreGemTheme();
    $('cbk-gems-store-filters').innerHTML = '<button type="button" class="btn secondary" data-store-filter="all">All (150)</button>' + Object.entries(STORE.categories).map(([id,label]) => '<button type="button" class="btn secondary" data-store-filter="'+esc(id)+'">'+esc(label)+'</button>').join('');
    renderStore();
    applyCosmeticsToPage();
  }
  function renderStore() {
    const list = STORE.items.filter(item => storeFilter === 'all' || item.category === storeFilter);
    $('cbk-gems-store-grid').innerHTML = list.map(item => {
      const owned = storeOwned.has(item.id);
      return '<article class="cbk-gem-store-card"><strong>'+esc(item.name)+'</strong><span class="muted">'+esc(STORE.categories[item.category])+'</span><span>💎 '+item.price+' gems</span><p class="muted">'+(owned?'Permanently unlocked':'One-time purchase · permanent')+'</p>'+(owned?'<button class="btn secondary" type="button" data-store-equip="'+esc(item.id)+'">'+(item.category!=='themes' && readCosmetics()[item.category]===item.id?'Equipped ✓':'Use this item')+'</button>':'<button class="btn primary" type="button" data-store-buy="'+esc(item.id)+'">Unlock</button>')+'</article>';
    }).join('');
  }
  $('cbk-gems-store-filters').addEventListener('click', e => {
    const btn=e.target.closest('[data-store-filter]'); if(!btn)return;
    storeFilter=btn.dataset.storeFilter; renderStore();
  });
  $('cbk-gems-store-grid').addEventListener('click', async e => {
    const buy=e.target.closest('[data-store-buy]');
    const equip=e.target.closest('[data-store-equip]');
    if(equip) {
      const item=STORE.items.find(x=>x.id===equip.dataset.storeEquip);
      if(!item || !storeOwned.has(item.id)) return;
      if(item.category==='themes') {
        equip.disabled=true;
        try {
          const result=await api('gems.store.equip',{itemId:item.id});
          equippedTheme=result.equippedTheme || item.id;
          applyGemTheme(equippedTheme);
          $('cbk-gems-equipped').textContent='Active theme: '+item.name+'. It is saved to your account and will return on your next sign-in.';
          renderStore();
          say('Theme applied successfully.');
        } catch(err) { say(err.message||'Could not apply this theme.',true); equip.disabled=false; }
        return;
      }
      const selection = readCosmetics();
      selection[item.category] = item.id;
      writeCosmetics(selection);
      $('cbk-gems-equipped').textContent='Equipped: '+item.name+'. This cosmetic is saved for this account on this browser.';
      renderStore();
      say(item.category === 'stickers' ? 'Sticker pack unlocked and available in the sticker picker.' : item.category === 'badges' ? 'Profile badge equipped.' : 'Cosmetic equipped successfully.');
      return;
    }
    if(!buy)return;
    buy.disabled=true;
    try {
      const result=await api('gems.store.buy',{itemId:buy.dataset.storeBuy});
      storeOwned.add(buy.dataset.storeBuy);
      await refreshBalance();
      renderStore();
      say(result.alreadyOwned?'You already own this item.':'Unlocked permanently! Enjoy your new reward.');
    } catch(err) { say(err.message||'Could not purchase this item.',true); buy.disabled=false; }
  });

  async function adminRequests() {
    const data = await api('admin.gems.requests',{status:'pending',limit:100},true);
    const rows = data.requests || [];
    $('cbk-gems-admin-requests').innerHTML = rows.length ? rows.map(r => '<article class="cbk-gems-request"><strong>'+esc(r.amount)+' gems requested</strong><p>'+esc(r.reason)+'</p><small class="muted">Member: '+esc(r.uid)+' · '+esc(r.createdAt || '')+'</small><div class="cbk-gems-actions" style="margin-top:8px"><button class="btn primary" data-gem-review="approve" data-request-id="'+esc(r.$id)+'">Approve</button><button class="btn secondary" data-gem-review="reject" data-request-id="'+esc(r.$id)+'">Reject</button></div></article>').join('') : '<p class="muted">No pending requests.</p>';
  }
  $('cbk-gems-admin-send').addEventListener('click', async () => {
    try { await api('admin.auth.start'); $('cbk-gems-admin-verify').hidden = false; $('cbk-gems-admin-code').focus(); say('A one-time administrator code has been sent to your verified email.'); }
    catch (e) { say(e.message || 'Could not start administrator verification.', true); }
  });
  $('cbk-gems-admin-verify').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const data = await api('admin.auth.verify',{code:$('cbk-gems-admin-code').value.trim()});
      adminSession = data.adminSession;
      sessionStorage.setItem('cbk_gems_admin_session',adminSession);
      $('cbk-gems-admin-login').hidden = true;
      $('cbk-gems-admin-panel').hidden = false;
      await adminRequests();
      say('Administrator gem tools unlocked for this browser session.');
    } catch (err) { say(err.message || 'Administrator verification failed.',true); }
  });
  $('cbk-gems-admin-requests').addEventListener('click', async e => {
    const btn = e.target.closest('[data-gem-review]');
    if (!btn) return;
    btn.disabled = true;
    try {
      await api('admin.gems.review',{requestId:btn.dataset.requestId,decision:btn.dataset.gemReview},true);
      await adminRequests();
      say('Gem request '+btn.dataset.gemReview+'d.');
    } catch (err) { say(err.message || 'Could not review request.',true); btn.disabled = false; }
  });
  $('cbk-gems-grant-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter || e.currentTarget.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const result = await api('admin.gems.grant',{userId:$('cbk-gems-grant-user').value.trim(),amount:Number($('cbk-gems-grant-amount').value),note:$('cbk-gems-grant-note').value.trim()},true);
      $('cbk-gems-grant-form').reset();
      say('Granted '+result.granted+' gems. New balance: '+result.balance+'.');
    } catch (err) { say(err.message || 'Could not grant gems.',true); }
    finally { btn.disabled = false; }
  });
  function authChanged() {
    const signedIn = !!(window.CBKGemsAPI && window.CBKGemsAPI.getUser());
    root.hidden = !signedIn;
    if (!signedIn) {
      adminSession = '';
      sessionStorage.removeItem('cbk_gems_admin_session');
      $('cbk-gems-admin').hidden = true;
      return;
    }
    $('cbk-gems-admin').hidden = false;
    refresh();
    if (adminSession) {
      $('cbk-gems-admin-login').hidden = true;
      $('cbk-gems-admin-panel').hidden = false;
      adminRequests().catch(() => {
        adminSession = '';
        sessionStorage.removeItem('cbk_gems_admin_session');
        $('cbk-gems-admin-login').hidden = false;
        $('cbk-gems-admin-panel').hidden = true;
      });
    }
  }
  featureCards();
  window.addEventListener('cbk-auth-state-changed', authChanged);
  if (window.CBKGemsAPI && window.CBKGemsAPI.getUser()) authChanged(); else root.hidden = true;
})();