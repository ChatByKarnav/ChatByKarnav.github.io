import { getCurrentUser, signIn, signOut } from './appwrite/auth-adapter.js';

const $ = (id) => document.getElementById(id);
const signedOut = $('signedOut');
const dashboard = $('dashboard');
const authForm = $('authForm');
const authStatus = $('authStatus');
const accountBtn = $('accountBtn');
let currentUser = null;

function showSignedOut(message = '') {
  currentUser = null;
  dashboard.hidden = true;
  signedOut.hidden = false;
  accountBtn.textContent = 'Sign in';
  authStatus.textContent = message;
  authStatus.classList.remove('error');
}

function showDashboard(user) {
  currentUser = user;
  signedOut.hidden = true;
  dashboard.hidden = false;
  $('displayName').textContent = user.displayName || user.username || 'BKE Member';
  $('avatar').textContent = user.avatar || '✦';
  $('memberSince').textContent = 'Connected with your existing ChatByKarnav account';
  accountBtn.textContent = 'Sign out';
}

accountBtn.addEventListener('click', async () => {
  if (!currentUser) {
    signedOut.hidden = false;
    dashboard.hidden = true;
    $('identifier').focus();
    return;
  }
  if (!window.confirm('Sign out of your shared BKE account? This also signs you out of ChatByKarnav and PlayByKarnav in this browser.')) return;
  accountBtn.disabled = true;
  try {
    await signOut();
    showSignedOut('You have signed out of your shared BKE session.');
  } catch (error) {
    window.alert(error?.message || 'Could not sign out. Please try again.');
  } finally {
    accountBtn.disabled = false;
  }
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = authForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  authStatus.classList.remove('error');
  authStatus.textContent = 'Signing in securely…';
  try {
    const user = await signIn($('identifier').value, $('password').value);
    authForm.reset();
    showDashboard(user);
  } catch (error) {
    authStatus.textContent = error?.code === 401
      ? 'Incorrect email/username or password.'
      : (error?.message || 'Sign-in failed. Please try again.');
    authStatus.classList.add('error');
  } finally {
    submit.disabled = false;
  }
});

$('themeBtn').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('bykarnav_pass_theme_v1', next); } catch {}
});

try {
  const savedTheme = localStorage.getItem('bykarnav_pass_theme_v1');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
} catch {}

try {
  const user = await getCurrentUser();
  if (user) showDashboard(user);
  else showSignedOut();
} catch (error) {
  showSignedOut('Could not check your CBK session. Check your connection and try again.');
  authStatus.classList.add('error');
}
