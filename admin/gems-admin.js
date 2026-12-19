(() => {
  'use strict';
  const api = () => window.CBKAdminGemsAPI;
  const dashboard = document.getElementById('dashboard');
  if (!dashboard) return;
  const root = document.createElement('section');
  root.id = 'gems-panel';
  root.className = 'panel';
  root.style.marginTop = '18px';
  root.innerHTML = '<h2 style="margin-top:0">💎 Gem management</h2><p class="muted">Review member requests and grant gems. Administrator balances are unlimited automatically.</p><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="btn secondary" id="cbk-admin-gems-refresh">Refresh requests</button><span id="cbk-admin-gems-status" role="status" aria-live="polite"></span></div><div id="cbk-admin-gems-requests" style="margin-top:12px">Sign in to load requests.</div><h3>Grant gems</h3><form id="cbk-admin-gems-grant" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px"><label>Member account ID<input id="cbk-admin-gems-uid" maxlength="36" required style="display:block;width:100%"></label><label>Amount<input id="cbk-admin-gems-amount" type="number" min="1" max="1000000" required style="display:block;width:100%"></label><label>Note<input id="cbk-admin-gems-note" maxlength="500" style="display:block;width:100%"></label><button class="btn primary" type="submit">Grant gems</button></form>';
  const dashboardFooter = dashboard.querySelector('.foot');
  dashboard.insertBefore(root, dashboardFooter || null);
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const say = msg => $('cbk-admin-gems-status').textContent = msg || '';
  async function load() {
    if (!api()) return;
    try {
      const data = await api().request('admin.gems.requests',{status:'pending',limit:100});
      const rows = data.requests || [];
      $('cbk-admin-gems-requests').innerHTML = rows.length ? rows.map(r=>'<article style="border:1px solid var(--border,#dce2ee);border-radius:10px;padding:12px;margin:8px 0"><strong>'+esc(r.amount)+' gems requested</strong><p>'+esc(r.reason)+'</p><small>Member: '+esc(r.uid)+' · '+esc(r.createdAt || '')+'</small><div style="display:flex;gap:8px;margin-top:8px"><button class="btn primary" data-action="approve" data-id="'+esc(r.$id)+'">Approve</button><button class="btn secondary" data-action="reject" data-id="'+esc(r.$id)+'">Reject</button></div></article>').join('') : '<p class="muted">No pending requests.</p>';
      say(rows.length+' pending request(s).');
    } catch (e) { say(e.message || 'Could not load requests.'); }
  }
  $('cbk-admin-gems-refresh').addEventListener('click',load);
  $('cbk-admin-gems-requests').addEventListener('click',async e=>{
    const btn=e.target.closest('[data-action]');
    if(!btn)return;
    btn.disabled=true;
    try{await api().request('admin.gems.review',{requestId:btn.dataset.id,decision:btn.dataset.action});await load();say('Request '+btn.dataset.action+'d.');}
    catch(err){say(err.message||'Could not review request.');btn.disabled=false;}
  });
  $('cbk-admin-gems-grant').addEventListener('submit',async e=>{
    e.preventDefault();
    const btn=e.submitter||e.currentTarget.querySelector('button[type=submit]');
    btn.disabled=true;
    try{
      const result=await api().request('admin.gems.grant',{userId:$('cbk-admin-gems-uid').value.trim(),amount:Number($('cbk-admin-gems-amount').value),note:$('cbk-admin-gems-note').value.trim()});
      e.currentTarget.reset();say('Granted '+result.granted+' gems. New balance: '+result.balance+'.');
    }catch(err){say(err.message||'Could not grant gems.');}
    finally{btn.disabled=false;}
  });
  window.addEventListener('cbk-admin-dashboard-ready',load);
})();