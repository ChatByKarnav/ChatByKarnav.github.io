import { getCurrentUser, signIn, signOut } from './appwrite/auth-adapter.js';
import { getXpProgress, getGemsBalance } from './appwrite/rewards-adapter.js';
const $ = (id) => document.getElementById(id);
const signedOut = $('signedOut'), dashboard = $('dashboard'), authForm = $('authForm'), authStatus = $('authStatus'), accountBtn = $('accountBtn');
let currentUser = null;
function showSignedOut(message = '') { currentUser = null; dashboard.hidden = true; signedOut.hidden = false; accountBtn.textContent = 'Sign in'; authStatus.textContent = message; authStatus.classList.remove('error'); }
function formatMemberSince(value) { if (!value) return 'BYKarnav ecosystem member'; const date = new Date(value); if (Number.isNaN(date.getTime())) return 'BYKarnav ecosystem member'; return 'Member since ' + new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date); }
function showDashboard(user) { currentUser = user; signedOut.hidden = true; dashboard.hidden = false; $('displayName').textContent = user.displayName || user.username || 'BKE Member'; $('username').textContent = '@' + (user.username || 'member').replace(/^@/, ''); $('avatar').textContent = user.avatar || '✦'; $('memberSince').textContent = formatMemberSince(user.createdAt); accountBtn.textContent = 'Sign out'; void refreshRewards(user); }
function renderAchievements(progress) {
  const xp = Math.max(0, Number(progress.lifetimeXp) || 0);
  const milestones = [
    { title: 'First Level Up', detail: 'Earn 250 lifetime PBK XP', threshold: 250 },
    { title: 'Curious Explorer', detail: 'Earn 1,250 lifetime PBK XP', threshold: 1250 },
    { title: 'PBK Veteran', detail: 'Earn 2,500 lifetime PBK XP', threshold: 2500 }
  ];
  $('achievementList').replaceChildren();
  for (const milestone of milestones) {
    const earned = xp >= milestone.threshold;
    const item = document.createElement('div'); item.className = 'achievement-item' + (earned ? ' is-earned' : '');
    const icon = document.createElement('span'); icon.className = 'achievement-medal'; icon.textContent = earned ? '🏅' : '🔒';
    const copy = document.createElement('span'); copy.className = 'achievement-copy';
    const title = document.createElement('strong'); title.textContent = milestone.title;
    const detail = document.createElement('small'); detail.textContent = milestone.detail; copy.append(title, detail);
    const state = document.createElement('span'); state.className = 'achievement-state'; state.textContent = earned ? 'Earned' : (milestone.threshold - xp).toLocaleString() + ' XP to go';
    item.append(icon, copy, state); $('achievementList').append(item);
  }
  $('achievementsStatus').textContent = progress.unlimited ? 'ADMIN ACCOUNT' : 'LIVE PBK MILESTONES';
}
function renderXp(progress) {
  const xp = Math.max(0, Number(progress.lifetimeXp) || 0);
  const level = Math.max(1, Number(progress.level) || Math.floor(xp / 250) + 1);
  const spendable = Math.max(0, Number(progress.spendableXp) || 0);
  $('xpLevel').textContent = progress.unlimited ? '∞' : 'Level ' + level;
  $('xpLifetime').textContent = progress.unlimited ? 'Unlimited' : xp.toLocaleString() + ' XP';
  $('xpSpendable').textContent = progress.unlimited ? 'Unlimited' : spendable.toLocaleString() + ' XP';
  const withinLevel = xp % 250, percent = progress.unlimited ? 100 : Math.round(withinLevel / 250 * 100);
  $('xpProgress').style.width = percent + '%'; $('xpProgress').setAttribute('aria-valuenow', String(percent));
  $('xpProgressLabel').textContent = progress.unlimited ? 'Administrator account' : withinLevel.toLocaleString() + ' / 250 XP to next level';
  $('xpStatus').textContent = progress.unlimited ? 'ADMIN XP ACCESS' : 'LIVE PBK BALANCE';
}
async function refreshRewards(user = currentUser) {
  if (!user) return;
  $('refreshRewards').disabled = true; $('refreshRewards').textContent = 'Refreshing…';
  for (const id of ['achievementsStatus', 'xpStatus', 'gemsStatus']) $(id).textContent = 'LOADING';
  const [xpResult, gemsResult] = await Promise.allSettled([getXpProgress(), getGemsBalance()]);
  if (!currentUser || currentUser.uid !== user.uid) return;
  if (xpResult.status === 'fulfilled') { renderXp(xpResult.value); renderAchievements(xpResult.value); }
  else {
    $('xpLevel').textContent = 'Unavailable'; $('xpLifetime').textContent = '—'; $('xpSpendable').textContent = '—';
    $('xpProgress').style.width = '0%'; $('xpProgressLabel').textContent = 'Could not load PBK XP.';
    $('xpStatus').textContent = 'RETRY NEEDED'; $('achievementsStatus').textContent = 'XP DATA UNAVAILABLE';
    $('achievementList').textContent = 'Milestones will appear when verified PBK XP is available.';
  }
  if (gemsResult.status === 'fulfilled') {
    const gems = gemsResult.value;
    $('gemsBalance').textContent = gems.unlimited ? '∞ Unlimited' : Number(gems.balance || 0).toLocaleString() + ' Gems';
    $('gemsStatus').textContent = gems.unlimited ? 'ADMIN WALLET' : 'LIVE CBK WALLET';
  } else { $('gemsBalance').textContent = 'Unavailable'; $('gemsStatus').textContent = 'RETRY NEEDED'; }
  const failures = [xpResult, gemsResult].filter(result => result.status === 'rejected');
  $('rewardsMessage').textContent = failures.length ? 'Some reward data could not be loaded. Check your connection and refresh.' : 'Balances are read directly from the existing server-verified CBK rewards service.';
  $('refreshRewards').disabled = false; $('refreshRewards').textContent = 'Refresh rewards';
}
accountBtn.addEventListener('click', async () => { if (!currentUser) { signedOut.hidden = false; dashboard.hidden = true; $('identifier').focus(); return; } if (!window.confirm('Sign out of your shared BKE account? This also signs you out of ChatByKarnav and PlayByKarnav in this browser.')) return; accountBtn.disabled = true; try { await signOut(); showSignedOut('You have signed out of your shared BKE session.'); } catch (error) { window.alert(error?.message || 'Could not sign out. Please try again.'); } finally { accountBtn.disabled = false; } });
authForm.addEventListener('submit', async (event) => { event.preventDefault(); const submit = authForm.querySelector('button[type="submit"]'); submit.disabled = true; authStatus.classList.remove('error'); authStatus.textContent = 'Signing in securely…'; try { const user = await signIn($('identifier').value, $('password').value); authForm.reset(); showDashboard(user); } catch (error) { authStatus.textContent = error?.code === 401 ? 'Incorrect email/username or password.' : (error?.message || 'Sign-in failed. Please try again.'); authStatus.classList.add('error'); } finally { submit.disabled = false; } });
$('printPassport').addEventListener('click', () => window.print());
$('refreshRewards').addEventListener('click', () => refreshRewards());
$('themeBtn').addEventListener('click', () => { const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('bykarnav_pass_theme_v1', next); } catch {} });
try { const savedTheme = localStorage.getItem('bykarnav_pass_theme_v1'); if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme; } catch {}
try { const user = await getCurrentUser(); if (user) showDashboard(user); else showSignedOut(); } catch (error) { showSignedOut('Could not check your CBK session. Check your connection and try again.'); authStatus.classList.add('error'); }
