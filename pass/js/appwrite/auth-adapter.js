import { getAppwriteClient } from './appwrite-client.js';
async function resolveLoginEmail(identifier) {
  const value = String(identifier || '').trim();
  if (!value) throw new Error('Enter your CBK email or child username.');
  if (value.includes('@')) return value.toLowerCase();
  const normalized = value.toLowerCase();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 40);
  return `child-${hex}@child.chatbykarnav.invalid`;
}
function toPassportUser(user) {
  const prefs = user.prefs && typeof user.prefs === 'object' ? user.prefs : {};
  const username = String(prefs.username || user.name || user.email?.split('@')[0] || 'member').trim();
  return { uid: user.$id, username, displayName: String(prefs.displayName || user.name || 'BKE Member').trim(), avatar: typeof prefs.avatar === 'string' ? prefs.avatar : '✦', createdAt: user.$createdAt || null };
}
export async function getCurrentUser() { try { const { account } = getAppwriteClient(); return toPassportUser(await account.get()); } catch (error) { if (error?.code === 401 || error?.code === 403) return null; throw error; } }
export async function signIn(identifier, password) { if (!password) throw new Error('Enter your password.'); const { account } = getAppwriteClient(); const email = await resolveLoginEmail(identifier); await account.createEmailPasswordSession({ email, password }); return toPassportUser(await account.get()); }
export async function signOut() { const { account } = getAppwriteClient(); await account.deleteSession({ sessionId: 'current' }); }
