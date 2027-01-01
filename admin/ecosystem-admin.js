(() => {
'use strict';
const dashboard=document.getElementById('dashboard');
if(!dashboard)return;
const root=document.createElement('section');
root.id='ecosystem-panel';root.className='panel';root.style.marginTop='18px';
root.innerHTML='<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap"><div><p class="muted" style="margin:0;font-size:11px;font-weight:800;letter-spacing:.13em;text-transform:uppercase">BYKarnav ecosystem</p><h2 style="margin:5px 0">✦ Ecosystem controls</h2><p class="muted" style="margin:0">Quick access and live checks for the connected experiences. These checks do not change production data.</p></div><button type="button" class="btn" id="ecosystem-refresh">↻ Check services</button></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:16px"><article style="padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--panel2)"><strong>✦ PassByKarnav</strong><p class="muted" style="font-size:12px">Shared CBK identity and ecosystem passport.</p><a class="btn primary" style="display:inline-block;text-decoration:none" href="/pass/" target="_blank" rel="noopener">Open Pass</a></article><article style="padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--panel2)"><strong>💬 ChatByKarnav</strong><p class="muted" style="font-size:12px">Messaging and member accounts.</p><a class="btn" style="display:inline-block;text-decoration:none" href="/" target="_blank" rel="noopener">Open CBK</a></article><article style="padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--panel2)"><strong>🎮 PlayByKarnav</strong><p class="muted" style="font-size:12px">Games, PBK XP and rewards.</p><a class="btn" style="display:inline-block;text-decoration:none" href="/play/" target="_blank" rel="noopener">Open PBK</a></article></div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><button class="btn" type="button" id="ecosystem-accounts">Manage accounts</button><button class="btn" type="button" id="ecosystem-xp">PBK XP controls</button><button class="btn" type="button" id="ecosystem-gems">Gems controls</button><button class="btn" type="button" id="ecosystem-support">Support inbox</button></div><div id="ecosystem-health" class="msg" role="status" aria-live="polite">Sign in to run service checks.</div>';
const footer=dashboard.querySelector('.foot');dashboard.insertBefore(root,footer||null);
const $=id=>document.getElementById(id);
const go=id=>$(id)?.scrollIntoView({behavior:'smooth',block:'start'});
$('ecosystem-accounts').onclick=()=>go('accounts-panel');
$('ecosystem-xp').onclick=()=>go('xp-panel');
$('ecosystem-gems').onclick=()=>go('gems-panel');
$('ecosystem-support').onclick=()=>go('support-panel');
async function check(){
 const button=$('ecosystem-refresh'),status=$('ecosystem-health'),api=window.CBKAdminGemsAPI;
 if(!api){status.textContent='Admin API is not ready yet. Try again after the dashboard finishes loading.';return;}
 button.disabled=true;status.textContent='Checking authorised admin endpoints…';
 try{
  const [stats,ai]=await Promise.all([api.request('admin.stats'),api.request('admin.ai.status')]);
  status.textContent='Checks completed · '+(stats.total??0)+' beta applications · AI '+(ai.configured?'configured ('+(ai.provider||'provider')+')':'not configured')+'. Pass and PBK links are available above.';
 }catch(error){status.textContent='Service check incomplete: '+(error?.message||'request failed')+'. Existing admin access is unchanged.';}
 finally{button.disabled=false;}
}
$('ecosystem-refresh').addEventListener('click',check);
window.addEventListener('cbk-admin-dashboard-ready',()=>{$('ecosystem-health').textContent='Ready · use Check services to refresh the authorised status checks.';});
})();
