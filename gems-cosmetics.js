/* ChatByKarnav Gems cosmetics: profile frames, avatar accessories, badges and sticker packs.
 * Items are bought and equipped through the beta-api function (gems.store.*). Which items other
 * people have equipped comes from the server (gems.cosmetics), so every device sees the same thing.
 * Pages mark an avatar with data-cbk-uid="<uid>" and a name with data-cbk-name-uid="<uid>"; this
 * module watches the page and decorates those elements. */
(() => {
  'use strict';
  if (window.CBKCosmetics) return;

  // ---- Effect definitions -------------------------------------------------------------------
  // frames: [colour 1, colour 2, style]
  const FRAMES = {
    '01': ['#2563eb', '#93c5fd', 'ring'], '02': ['#8b5cf6', '#c4b5fd', 'glow'], '03': ['#10b981', '#6ee7b7', 'ring'],
    '04': ['#f59e0b', '#fde68a', 'double'], '05': ['#94a3b8', '#e2e8f0', 'dashed'], '06': ['#f43f5e', '#fde047', 'dashed'],
    '07': ['#22d3ee', '#a3e635', 'glow'], '08': ['#7dd3fc', '#ffffff', 'ring'], '09': ['#fb7185', '#fdba74', 'double'],
    '10': ['#0ea5e9', '#2dd4bf', 'ring'], '11': ['#a5f3fc', '#e0f2fe', 'glow'], '12': ['#34d399', '#a78bfa', 'glow'],
    '13': ['#6366f1', '#f0abfc', 'dashed'], '14': ['#e8a598', '#fbcfe8', 'double'], '15': ['#1e293b', '#6366f1', 'ring'],
    '16': ['#bfdbfe', '#e0f2fe', 'double'], '17': ['#facc15', '#84cc16', 'glow'], '18': ['#ec4899', '#3b82f6', 'double'],
    '19': ['#f97316', '#fde68a', 'glow'], '20': ['#67e8f9', '#c7d2fe', 'double'], '21': ['#ef4444', '#8b5cf6', 'rainbow'],
    '22': ['#4c1d95', '#db2777', 'glow'], '23': ['#f43f5e', '#22d3ee', 'dashed'], '24': ['#14b8a6', '#0f172a', 'dashed'],
    '25': ['#f9a8d4', '#86efac', 'double'], '26': ['#cbd5e1', '#64748b', 'ring'], '27': ['#f97316', '#ef4444', 'glow'],
    '28': ['#d1d5db', '#6b7280', 'double'], '29': ['#1d4ed8', '#60a5fa', 'glow'], '30': ['#7c3aed', '#fbbf24', 'double']
  };
  // accessories: kind 'emoji' (e, p = position, mirror) or a drawn shape
  const ACC = {
    '01': { k: 'emoji', e: '👑', p: 'top' }, '02': { k: 'emoji', e: '🌟', p: 'top' }, '03': { k: 'halo' },
    '04': { k: 'ears', c: '#9ca3af', i: '#fbcfe8', s: 'point' }, '05': { k: 'ears', c: '#f97316', i: '#fff7ed', s: 'point' },
    '06': { k: 'ears', c: '#92400e', i: '#d6a77a', s: 'round' }, '07': { k: 'ears', c: '#f8fafc', i: '#f9a8d4', s: 'long' },
    '08': { k: 'cone', a: '#7c3aed', b: '#4c1d95', t: '✨' }, '09': { k: 'cone', a: '#ec4899', b: '#f59e0b', t: '🎉' },
    '10': { k: 'emoji', e: '🎧', p: 'top' }, '11': { k: 'emoji', e: '👓', p: 'eyes' }, '12': { k: 'emoji', e: '🕶️', p: 'eyes' },
    '13': { k: 'emoji', e: '🧐', p: 'br' }, '14': { k: 'emoji', e: '🎀', p: 'bottom' }, '15': { k: 'emoji', e: '🧣', p: 'bottom' },
    '16': { k: 'cape' }, '17': { k: 'emoji', e: '🦋', p: 'sides' }, '18': { k: 'emoji', e: '🪽', p: 'sides' },
    '19': { k: 'ears', c: '#dc2626', i: '#fecaca', s: 'horn' }, '20': { k: 'emoji', e: '🌸', p: 'tr' },
    '21': { k: 'emoji', e: '⚡', p: 'tr' }, '22': { k: 'emoji', e: '❤️', p: 'tr' }, '23': { k: 'emoji', e: '🤖', p: 'br' },
    '24': { k: 'dome' }, '25': { k: 'emoji', e: '🏴‍☠️', p: 'top' }, '26': { k: 'chef' }, '27': { k: 'emoji', e: '🔍', p: 'br' },
    '28': { k: 'emoji', e: '🎩', p: 'top' }, '29': { k: 'emoji', e: '🧢', p: 'top' }, '30': { k: 'emoji', e: '🌿', p: 'sides' }
  };
  const BADGES = {
    '01': '🧭', '02': '💛', '03': '🦸', '04': '🎨', '05': '🤝', '06': '🐛', '07': '💡', '08': '👂', '09': '🧩', '10': '🖼️',
    '11': '📚', '12': '🎵', '13': '🎮', '14': '🌟', '15': '⚡', '16': '☮️', '17': '🎓', '18': '🌈', '19': '🙌', '20': '🗺️',
    '21': '😎', '22': '💖', '23': '🔎', '24': '🛠️', '25': '⭐', '26': '💬', '27': '👾', '28': '📖', '29': '🔧', '30': '🏆'
  };
  // sticker packs: six emoji stickers each, drawn as small vector cards (no third-party artwork)
  const PACKS = {
    '01': ['😀', '😁', '😂', '🥰', '😎', '🤩'], '02': ['🐶', '🐱', '🐰', '🐼', '🦊', '🐨'], '03': ['🚀', '👽', '🪐', '🌟', '🛸', '🌙'],
    '04': ['🍕', '🍔', '🍟', '🍩', '🍦', '🍓'], '05': ['👾', '👻', '🐲', '🦑', '🤖', '🧌'], '06': ['📚', '✏️', '🧮', '🔬', '🎓', '🧠'],
    '07': ['⚽', '🏀', '🏈', '⚾', '🎾', '🏐'], '08': ['🎉', '🎂', '🎈', '🎁', '🥳', '🎊'], '09': ['☀️', '☕', '🌅', '🐓', '🥞', '🌻'],
    '10': ['🌙', '😴', '🛌', '⭐', '🧸', '💤'], '11': ['🙏', '💐', '💝', '🤗', '😊', '🌸'], '12': ['🤘', '🎸', '🏆', '💪', '🔥', '👏'],
    '13': ['😂', '🤣', '😜', '🙃', '🤪', '😅'], '14': ['👑', '🏰', '🤴', '👸', '🦄', '💎'], '15': ['🐾', '🐕', '🐈', '🐹', '🐤', '🐢'],
    '16': ['☀️', '🌧️', '⛈️', '❄️', '🌈', '🌪️'], '17': ['🎒', '🏫', '📏', '🖍️', '📝', '🔔'], '18': ['🎵', '🎧', '🎹', '🥁', '🎺', '🎤'],
    '19': ['🎮', '🕹️', '👾', '🏆', '🧩', '🎲'], '20': ['🧭', '🗺️', '⛺', '🏔️', '🚣', '🧗'], '21': ['🪄', '🔮', '✨', '🧙', '🦄', '🌟'],
    '22': ['🦖', '🦕', '🥚', '🌋', '🌴', '🦴'], '23': ['🐠', '🐙', '🐬', '🐳', '🦀', '🐚'], '24': ['🌱', '🌻', '🌵', '🍀', '🌷', '🪴'],
    '25': ['🎄', '🎁', '⛄', '🎆', '🎃', '🪔'], '26': ['🤝', '💛', '🫶', '👯', '🌈', '🥹'], '27': ['🤯', '🥹', '😵‍💫', '🫠', '🤠', '🥸'],
    '28': ['🗿', '😏', '🤷', '🙈', '🍿', '🧠'], '29': ['🦸', '💥', '⚡', '🛡️', '🌟', '🦅'], '30': ['😌', '🧘', '🛋️', '🍵', '🎧', '🌴']
  };
  const PACK_TINTS = ['#ffe3e8', '#e3f0ff', '#e8ffe9', '#fff3d6', '#efe5ff', '#dffaf6'];

  const num = (id) => String(id || '').split('-')[1] || '';
  const catalog = () => window.CBKGemStoreCatalog || { items: [], categories: {} };
  const itemName = (id) => (catalog().items.find((x) => x.id === id) || {}).name || '';

  // ---- Styles -------------------------------------------------------------------------------
  const style = document.createElement('style');
  style.textContent = [
    '.cbk-deco{position:relative}',
    '.cbk-deco[data-cbk-fk="ring"]{box-shadow:0 0 0 3px var(--cf1)}',
    '.cbk-deco[data-cbk-fk="double"]{box-shadow:0 0 0 2px var(--cf2),0 0 0 4px var(--cf1)}',
    '.cbk-deco[data-cbk-fk="glow"]{box-shadow:0 0 0 2px var(--cf1),0 0 10px 3px var(--cf2)}',
    '.cbk-deco[data-cbk-fk="dashed"]{outline:3px dashed var(--cf1);outline-offset:2px}',
    '.cbk-deco[data-cbk-fk="rainbow"]{box-shadow:0 0 0 2px #ef4444,0 0 0 4px #f59e0b,0 0 0 6px #22c55e}',
    '.cbk-acc-layer{position:absolute;inset:0;pointer-events:none;font-size:.62em;line-height:1;color:initial}',
    '.cbk-acc-layer>*{position:absolute}',
    '.cbk-a-top{left:50%;top:-.85em;transform:translateX(-50%)}',
    '.cbk-a-eyes{left:50%;top:50%;transform:translate(-50%,-62%);font-size:1.15em}',
    '.cbk-a-bottom{left:50%;bottom:-.7em;transform:translateX(-50%)}',
    '.cbk-a-tr{right:-.55em;top:-.5em}',
    '.cbk-a-br{right:-.6em;bottom:-.55em}',
    '.cbk-a-left{left:-.95em;top:30%}',
    '.cbk-a-right{right:-.95em;top:30%;transform:scaleX(-1)}',
    '.cbk-halo{left:50%;top:-.6em;width:1.5em;height:.55em;margin-left:-.75em;border:.17em solid #fbbf24;border-radius:50%;box-shadow:0 0 .5em #fde68a}',
    '.cbk-ear{top:-.5em;width:.95em;height:1.05em;background:var(--ec);box-shadow:inset 0 -.25em 0 var(--ei)}',
    '.cbk-ear.l{left:.1em;transform:rotate(-14deg)}.cbk-ear.r{right:.1em;transform:rotate(14deg)}',
    '.cbk-ear[data-s="point"]{clip-path:polygon(50% 0,0 100%,100% 100%)}',
    '.cbk-ear[data-s="horn"]{clip-path:polygon(50% 0,0 100%,100% 100%);height:1.2em;width:.7em}',
    '.cbk-ear[data-s="round"]{border-radius:50%;width:.85em;height:.85em;top:-.35em}',
    '.cbk-ear[data-s="long"]{border-radius:50% 50% 30% 30%;width:.6em;height:1.7em;top:-1.2em}',
    '.cbk-cone{left:50%;top:-1.5em;width:1.1em;height:1.5em;margin-left:-.55em;clip-path:polygon(50% 0,0 100%,100% 100%);background:linear-gradient(160deg,var(--ca),var(--cb));text-align:center;font-size:.9em}',
    '.cbk-cone span{position:absolute;left:0;right:0;bottom:.15em;font-size:.45em}',
    '.cbk-chef{left:50%;top:-.9em;width:1.5em;height:1em;margin-left:-.75em;background:#fff;border:.08em solid #e2e8f0;border-radius:50% 50% 25% 25%}',
    '.cbk-cape{left:6%;right:6%;bottom:-.45em;height:.8em;background:linear-gradient(#dc2626,#991b1b);border-radius:0 0 60% 60%}',
    '.cbk-dome{inset:-.1em;border-radius:50%;border:.14em solid rgba(186,230,253,.95);background:radial-gradient(circle at 30% 25%,rgba(255,255,255,.55),rgba(255,255,255,0) 55%)}',
    '.cbk-badge{display:inline-block;margin:0 .25em;font-size:.95em;line-height:1;vertical-align:baseline;cursor:default}',
    '.cbk-prev{display:flex;align-items:center;justify-content:center;gap:6px;height:64px;margin:4px 0 2px;font-size:24px}',
    '.cbk-prev .avatar-demo{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:24px;background:linear-gradient(145deg,rgba(187,199,255,.8),rgba(223,232,255,.9));border:1px solid rgba(255,255,255,.6)}',
    '.cbk-prev .pack-demo{font-size:22px;letter-spacing:2px}'
  ].join('');
  document.head.appendChild(style);

  // ---- Drawing helpers ----------------------------------------------------------------------
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  function buildAccessory(id) {
    const def = ACC[num(id)];
    if (!def) return null;
    const layer = el('span', 'cbk-acc-layer');
    layer.dataset.id = id;
    layer.setAttribute('aria-hidden', 'true');
    if (def.k === 'emoji') {
      if (def.p === 'sides') {
        layer.append(el('span', 'cbk-a-left', def.e), el('span', 'cbk-a-right', def.e));
      } else layer.append(el('span', 'cbk-a-' + def.p, def.e));
    } else if (def.k === 'halo') layer.append(el('span', 'cbk-halo'));
    else if (def.k === 'ears') {
      ['l', 'r'].forEach((side) => {
        const ear = el('span', 'cbk-ear ' + side); ear.dataset.s = def.s;
        ear.style.setProperty('--ec', def.c); ear.style.setProperty('--ei', def.s === 'horn' ? def.c : def.i);
        layer.append(ear);
      });
    } else if (def.k === 'cone') {
      const cone = el('span', 'cbk-cone'); cone.style.setProperty('--ca', def.a); cone.style.setProperty('--cb', def.b);
      cone.append(el('span', '', def.t)); layer.append(cone);
    } else if (def.k === 'chef') layer.append(el('span', 'cbk-chef'));
    else if (def.k === 'cape') layer.append(el('span', 'cbk-cape'));
    else if (def.k === 'dome') layer.append(el('span', 'cbk-dome'));
    return layer;
  }

  function applyFrame(node, id) {
    const def = FRAMES[num(id)];
    if (!def) {
      node.removeAttribute('data-cbk-fk'); node.removeAttribute('data-cbk-frame');
      node.style.removeProperty('--cf1'); node.style.removeProperty('--cf2');
      return;
    }
    node.classList.add('cbk-deco');
    node.dataset.cbkFk = def[2]; node.dataset.cbkFrame = id;
    node.style.setProperty('--cf1', def[0]); node.style.setProperty('--cf2', def[1]);
  }

  function applyAccessory(node, id) {
    const layer = node.querySelector(':scope > .cbk-acc-layer');
    if (!id || !ACC[num(id)]) { if (layer) layer.remove(); return; }
    if (layer && layer.dataset.id === id) return;
    if (layer) layer.remove();
    node.classList.add('cbk-deco');
    const next = buildAccessory(id);
    if (next) node.appendChild(next);
  }

  function applyBadge(node, id) {
    const pos = node.dataset.cbkBadgePos === 'before' ? 'before' : 'after';
    const existing = node.querySelector(':scope > .cbk-badge');
    const want = id && BADGES[num(id)];
    if (!want) { if (existing) existing.remove(); return; }
    const placed = existing && (pos === 'before' ? node.firstChild === existing : node.lastChild === existing);
    if (existing && existing.dataset.id === id && placed) return;
    if (existing) existing.remove();
    const badge = el('span', 'cbk-badge', want);
    badge.dataset.id = id; badge.title = itemName(id) || 'Badge'; badge.setAttribute('role', 'img'); badge.setAttribute('aria-label', badge.title);
    if (pos === 'before') node.prepend(badge); else node.append(badge);
  }

  // ---- Data: my items and other people's items ----------------------------------------------
  const TTL = 5 * 60 * 1000;
  const cache = new Map(); // uid -> { at, data }
  let mine = { owned: [], equipped: { frames: '', avatar: '', badges: '' } };
  let inflight = null;
  const api = () => window.CBKGemsAPI;
  const me = () => { try { return (api() && api().getUser && api().getUser()) || null; } catch (_) { return null; } };
  const dataFor = (uid) => {
    const user = me();
    if (user && uid === user.$id) return mine.equipped;
    const hit = cache.get(uid);
    return hit ? hit.data : null;
  };

  async function fetchCosmetics(uids) {
    const list = [...new Set(uids)].slice(0, 60);
    if (!list.length || !api()) return;
    const result = await api().request({ action: 'gems.cosmetics', uids: list });
    const stamp = Date.now();
    const found = (result && result.cosmetics) || {};
    list.forEach((uid) => cache.set(uid, { at: stamp, data: found[uid] || {} }));
  }

  // ---- Page scanning ------------------------------------------------------------------------
  const avatarNodes = () => document.querySelectorAll('[data-cbk-uid]');
  const nameNodes = () => document.querySelectorAll('[data-cbk-name-uid]');

  function render() {
    avatarNodes().forEach((node) => {
      const uid = node.dataset.cbkUid; const data = uid ? dataFor(uid) : null;
      applyFrame(node, data && data.frames); applyAccessory(node, data && data.avatar);
      // position:relative is needed whenever a frame or an accessory layer is present
      node.classList.toggle('cbk-deco', !!(node.dataset.cbkFk || node.querySelector(':scope > .cbk-acc-layer')));
    });
    nameNodes().forEach((node) => {
      const uid = node.dataset.cbkNameUid; const data = uid ? dataFor(uid) : null;
      applyBadge(node, data && data.badges);
    });
  }

  async function scan() {
    if (!me()) return;
    const stale = [];
    const now = Date.now();
    document.querySelectorAll('[data-cbk-uid],[data-cbk-name-uid]').forEach((node) => {
      const uid = node.dataset.cbkUid || node.dataset.cbkNameUid;
      const user = me();
      if (!uid || (user && uid === user.$id)) return;
      const hit = cache.get(uid);
      if (!hit || now - hit.at > TTL) stale.push(uid);
    });
    render();
    if (stale.length && !inflight) {
      inflight = fetchCosmetics(stale).catch(() => { stale.forEach((uid) => cache.set(uid, { at: Date.now() - TTL + 30000, data: {} })); })
        .finally(() => { inflight = null; render(); });
    }
  }

  let timer = 0;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(scan, 120); };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cbk-uid', 'data-cbk-name-uid'] });

  // The signed-in person's own avatar and name are fixed elements.
  function markSelf() {
    const user = me();
    const uid = user ? user.$id : '';
    [['self-avatar', 'cbkUid'], ['self-name', 'cbkNameUid']].forEach(([id, key]) => {
      const node = document.getElementById(id); if (!node) return;
      if (uid) node.dataset[key] = uid; else delete node.dataset[key];
    });
    const name = document.getElementById('self-name'); if (name && uid) name.dataset.cbkBadgePos = 'after';
  }
  window.addEventListener('cbk-auth-state-changed', () => { if (!me()) { cache.clear(); mine = { owned: [], equipped: { frames: '', avatar: '', badges: '' } }; } markSelf(); schedule(); });

  // ---- Sticker packs ------------------------------------------------------------------------
  function stickerSrc(emoji, tint) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><rect x="14" y="14" width="292" height="292" rx="64" fill="' + tint + '" stroke="#ffffff" stroke-width="12"/>' +
      '<text x="160" y="222" font-size="170" text-anchor="middle" font-family="Apple Color Emoji,Segoe UI Emoji,Noto Color Emoji,sans-serif">' + emoji.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  function ownedPackStickers() {
    const out = [];
    (mine.owned || []).filter((id) => /^stickers-/.test(id)).sort().forEach((id) => {
      const emojis = PACKS[num(id)]; if (!emojis) return;
      const pack = itemName(id) || 'Sticker pack';
      emojis.forEach((emoji, i) => out.push({ name: pack + ' ' + emoji, category: 'My packs', src: stickerSrc(emoji, PACK_TINTS[i % PACK_TINTS.length]) }));
    });
    return out;
  }

  // ---- Store previews -----------------------------------------------------------------------
  function mountPreviews(root) {
    (root || document).querySelectorAll('[data-cbk-preview]').forEach((box) => {
      if (box.dataset.done) return; box.dataset.done = '1';
      const id = box.dataset.cbkPreview; const cat = id.split('-')[0];
      box.className = 'cbk-prev';
      if (cat === 'frames') { const a = el('span', 'avatar-demo', '🙂'); applyFrame(a, id); box.append(a); }
      else if (cat === 'avatar') { const a = el('span', 'avatar-demo', '🙂'); a.style.position = 'relative'; a.style.marginTop = '8px'; a.classList.add('cbk-deco'); const layer = buildAccessory(id); if (layer) a.append(layer); box.append(a); }
      else if (cat === 'badges') box.append(el('span', '', BADGES[num(id)] || '🏅'));
      else if (cat === 'stickers') box.append(el('span', 'pack-demo', (PACKS[num(id)] || []).slice(0, 4).join(' ')));
    });
  }

  // ---- Public API ---------------------------------------------------------------------------
  window.CBKCosmetics = Object.freeze({
    // Called by gems-ui.js after the store loads or the person equips something.
    setSelf(state) {
      mine = {
        owned: Array.isArray(state && state.owned) ? state.owned.slice() : [],
        equipped: Object.assign({ frames: '', avatar: '', badges: '' }, (state && state.equipped) || {})
      };
      markSelf(); render(); schedule();
    },
    ownedPackStickers,
    mountPreviews,
    refresh: schedule
  });
  markSelf();
})();
