import { GAMES } from './games-catalog.js';
import { mountGame } from './engine/game-engines.js';
import { getProgress, toggleFavorite, setProgressUser } from './appwrite/game-data-adapter.js';
import { loadXpProgress, getXpShop, buyXpReward, convertXpToGems } from './appwrite/xp-adapter.js';
import { getCurrentUser, signIn, signOut } from './appwrite/auth-adapter.js';

const CATEGORIES = ['All', 'Favorites', 'Arcade and action', 'Puzzle and logic', 'Board and strategy', 'Word and educational', 'Creative and building', 'Multiplayer party'];
let activeCat = 'All';
let searchTerm = '';
let unmountCurrent = null;
const THEME_KEY = 'bykarnav_play_theme_v1';

const catEl = document.getElementById('categories');
const gridEl = document.getElementById('gamesGrid');
const statsEl = document.getElementById('statsPill');
const modal = document.getElementById('gameModal');
const modalTitle = document.getElementById('modalTitle');
const modalBody = document.getElementById('modalBody');
const accountBtn = document.getElementById('accountBtn');
const authDialog = document.getElementById('authDialog');
const authForm = document.getElementById('authForm');
const authStatus = document.getElementById('authStatus');
let currentUser = null;

function renderAccount() {
  accountBtn.textContent = currentUser ? `👤 ${currentUser.displayName || currentUser.username} · Sign out` : 'Sign in';
  accountBtn.title = currentUser ? `Signed in as ${currentUser.email || currentUser.username}` : 'Sign in with your existing ChatByKarnav account';
}

function showAuth(message = '') {
  authStatus.textContent = message;
  authStatus.classList.remove('error');
  authDialog.hidden = false;
  document.getElementById('authIdentifier').focus();
}

accountBtn.onclick = async () => {
  if (!currentUser) { showAuth(); return; }
  if (!confirm('Sign out of PlayByKarnav? This also signs out this shared Appwrite session in this browser.')) return;
  try {
    await signOut(); currentUser = null; setProgressUser('');
    renderAccount(); renderStats(); renderGrid();
  } catch (error) { alert(error.message || 'Could not sign out.'); }
};
document.getElementById('closeAuth').onclick = () => { authDialog.hidden = true; };
authDialog.addEventListener('click', (event) => { if (event.target === authDialog) authDialog.hidden = true; });
authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = authForm.querySelector('button[type="submit"]');
  submit.disabled = true; authStatus.classList.remove('error'); authStatus.textContent = 'Signing in securely…';
  try {
    currentUser = await signIn(document.getElementById('authIdentifier').value, document.getElementById('authPassword').value);
    setProgressUser(currentUser.uid);
    await loadXpProgress();
    authDialog.hidden = true; authForm.reset(); authStatus.textContent = '';
    renderAccount(); renderStats(); renderGrid();
  } catch (error) {
    authStatus.textContent = error?.code === 401 ? 'Incorrect username/email or password.' : (error.message || 'Sign-in failed. Please try again.');
    authStatus.classList.add('error');
  } finally { submit.disabled = false; }
});

function renderStats() {
  const p = getProgress();
  statsEl.textContent = `Lvl ${p.level} • ${p.xp} XP • ${p.spendableXp} spendable • ${GAMES.length} Games`;
}

function renderCategories() {
  catEl.innerHTML = '';
  CATEGORIES.forEach((c) => {
    const b = document.createElement('button');
    b.className = 'cat-btn' + (c === activeCat ? ' active' : '');
    b.textContent = c;
    b.onclick = () => { activeCat = c; renderCategories(); renderGrid(); };
    catEl.appendChild(b);
  });
}

function renderGrid() {
  const p = getProgress();
  const q = searchTerm.toLowerCase();
  const list = GAMES.filter((g) => {
    const matchCat = activeCat === 'All' || (activeCat === 'Favorites' ? p.favorites.includes(g.id) : g.category === activeCat);
    const matchSearch = !q || g.title.toLowerCase().includes(q) || g.desc.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });
  gridEl.innerHTML = '';
  list.forEach((g) => {
    const fav = p.favorites.includes(g.id);
    const best = p.highScores[g.id] || 0;
    const card = document.createElement('div');
    card.className = 'card';
    const top = document.createElement('div');
    top.className = 'card-top';
    const icon = document.createElement('span'); icon.className = 'card-icon'; icon.textContent = g.icon;
    const category = document.createElement('span'); category.className = 'card-cat'; category.textContent = g.category;
    top.append(icon, category);
    const title = document.createElement('div'); title.className = 'card-title'; title.textContent = g.title;
    const desc = document.createElement('div'); desc.className = 'card-desc'; desc.textContent = g.desc;
    const meta = document.createElement('div'); meta.className = 'card-meta';
    const bestLabel = document.createElement('span'); bestLabel.textContent = `Best: ${best}`;
    const idLabel = document.createElement('span'); idLabel.textContent = g.id;
    meta.append(bestLabel, idLabel);
    const actions = document.createElement('div'); actions.className = 'card-actions';
    const play = document.createElement('button'); play.className = 'primary play-btn'; play.type = 'button'; play.textContent = 'Play';
    const favorite = document.createElement('button'); favorite.className = 'fav-btn'; favorite.type = 'button'; favorite.title = fav ? 'Remove from favorites' : 'Add to favorites'; favorite.setAttribute('aria-label', favorite.title); favorite.textContent = fav ? '★' : '☆';
    actions.append(play, favorite);
    card.append(top, title, desc, meta, actions);
    play.onclick = () => openGame(g);
    favorite.onclick = () => { toggleFavorite(g.id); renderGrid(); };
    gridEl.appendChild(card);
  });
}

async function openGame(g) {
  // Re-check the shared CBK session at the moment a game starts. A stale
  // in-memory user must never allow play after the Appwrite session expires.
  const playButtons = gridEl.querySelectorAll('.play-btn');
  playButtons.forEach((button) => { button.disabled = true; });
  try {
    const verifiedUser = await getCurrentUser();
    if (!verifiedUser) {
      currentUser = null;
      setProgressUser('');
      renderAccount(); renderStats(); renderGrid();
      showAuth('Sign in with your ChatByKarnav account before starting a game.');
      return;
    }
    currentUser = verifiedUser;
    setProgressUser(currentUser.uid);
    if (unmountCurrent) unmountCurrent();
    modalTitle.textContent = `${g.icon} ${g.title}`;
    modal.classList.add('open');
    unmountCurrent = mountGame(modalBody, g, () => { renderStats(); renderGrid(); });
  } catch (error) {
    showAuth('Could not verify your CBK session. Please sign in again.');
    authStatus.classList.add('error');
  } finally {
    gridEl.querySelectorAll('.play-btn').forEach((button) => { button.disabled = false; });
  }
}


async function openXpShop(){
 if(!currentUser){showAuth('Sign in to view your XP wallet and rewards.');return;}
 const dialog=document.getElementById('xpShopDialog'),status=document.getElementById('xpShopStatus'),itemsEl=document.getElementById('xpShopItems'),balance=document.getElementById('xpShopBalance');
 dialog.hidden=false;status.textContent='Loading rewards…';
 try{const data=await getXpShop();balance.textContent=data.unlimited?'Administrator: unlimited XP shop access':`Lifetime XP: ${data.lifetimeXp} · Spendable XP: ${data.spendableXp} · 100 XP = 1 Gem`;itemsEl.innerHTML='';
 data.items.forEach(item=>{const owned=data.owned.includes(item.id),card=document.createElement('article');card.className='xp-reward-card';const title=document.createElement('strong');title.textContent=item.title;const meta=document.createElement('small');meta.textContent=item.category+' · '+item.cost+' XP';const desc=document.createElement('p');desc.textContent=item.description;const btn=document.createElement('button');btn.type='button';btn.textContent=owned?'Owned':(data.unlimited?'Unlock free':'Unlock · '+item.cost+' XP');btn.disabled=owned||(!data.unlimited&&data.spendableXp<item.cost);btn.onclick=async()=>{btn.disabled=true;try{await buyXpReward(item.id);await loadXpProgress();await openXpShop();renderStats();}catch(e){status.textContent=e.message||'Purchase failed.';btn.disabled=false;}};card.append(title,meta,desc,btn);itemsEl.appendChild(card);});status.textContent='';
 }catch(e){status.textContent=e.message||'Could not load XP rewards.';}
}
document.getElementById('xpShopBtn').onclick=openXpShop;
document.getElementById('closeXpShop').onclick=()=>{document.getElementById('xpShopDialog').hidden=true;};
document.getElementById('xpConvertBtn').onclick=async()=>{const amount=Number(document.getElementById('xpConvertAmount').value),status=document.getElementById('xpShopStatus');try{const r=await convertXpToGems(amount);status.textContent=`Converted ${r.convertedXp} XP into ${r.gemsEarned} Gems.`;await loadXpProgress();renderStats();await openXpShop();}catch(e){status.textContent=e.message||'Conversion failed.';}};

function closeGame() {
  if (unmountCurrent) { unmountCurrent(); unmountCurrent = null; }
  modal.classList.remove('open');
}

document.getElementById('closeModal').onclick = closeGame;
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && modal.classList.contains('open')) closeGame(); });
modal.addEventListener('click', (event) => { if (event.target === modal) closeGame(); });

document.getElementById('searchInput').oninput = (e) => {
  searchTerm = e.target.value;
  renderGrid();
};

const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } })();
document.documentElement.setAttribute('data-theme', savedTheme === 'light' ? 'light' : 'dark');
document.getElementById('themeBtn').onclick = () => {
  const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem(THEME_KEY, next); } catch {}
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

try {
  currentUser = await getCurrentUser();
  setProgressUser(currentUser?.uid || '');
  if (currentUser) await loadXpProgress();
} catch (error) {
  currentUser = null;
  setProgressUser('');
  console.warn('Appwrite session could not be checked:', error);
  authStatus.textContent = 'Could not connect to Appwrite. Sign-in is required before games can start.';
}
renderAccount();
renderStats();
renderCategories();
renderGrid();
