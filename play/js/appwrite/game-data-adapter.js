const STORAGE_PREFIX = 'bykarnav_play_data_v1_';
let activePlayerKey = 'guest';

export function setProgressUser(userId = '') {
  activePlayerKey = userId ? String(userId).replace(/[^a-zA-Z0-9_-]/g, '_') : 'guest';
  if (!userId) {
    const legacyKey = STORAGE_PREFIX + 'progress';
    const guestKey = STORAGE_PREFIX + 'guest_progress';
    try {
      if (!localStorage.getItem(guestKey) && localStorage.getItem(legacyKey)) {
        localStorage.setItem(guestKey, localStorage.getItem(legacyKey));
      }
    } catch {}
  }
}

export function getProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_PREFIX + activePlayerKey + '_progress'));
    if (!value || typeof value !== 'object') throw new Error('No saved progress');
    return { xp: Math.max(0, Number(value.xp) || 0), level: Math.max(1, Number(value.level) || 1), highScores: value.highScores && typeof value.highScores === 'object' ? value.highScores : {}, favorites: Array.isArray(value.favorites) ? value.favorites : [], recent: Array.isArray(value.recent) ? value.recent : [] };
  } catch {
    return { xp: 0, level: 1, highScores: {}, favorites: [], recent: [] };
  }
}

export function saveScore(gameId, score) {
  const p = getProgress();
  const s = Math.max(0, Math.floor(Number(score) || 0));
  if (!gameId || typeof gameId !== 'string') return p;
  const best = Math.max(Number(p.highScores[gameId]) || 0, s);
  p.highScores[gameId] = best;
  p.xp += Math.min(50, Math.max(5, Math.floor(s / 10)));
  p.level = Math.floor(p.xp / 250) + 1;
  p.recent = [gameId, ...p.recent.filter((id) => id !== gameId)].slice(0, 12);
  try { localStorage.setItem(STORAGE_PREFIX + activePlayerKey + '_progress', JSON.stringify(p)); } catch {}
  return p;
}

export function toggleFavorite(gameId) {
  const p = getProgress();
  if (p.favorites.includes(gameId)) p.favorites = p.favorites.filter((id) => id !== gameId);
  else p.favorites.push(gameId);
  try { localStorage.setItem(STORAGE_PREFIX + activePlayerKey + '_progress', JSON.stringify(p)); } catch {}
  return p;
}
