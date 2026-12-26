// Quests pay credits only. Progress is counted in the saved lifetime stats.
// When a user is signed in with Google, stats live on the server (tied to the
// Google account). Otherwise they stay in this browser's localStorage.
import { earn } from './shop.js';
import { isLoggedIn, getUser, saveUserStats } from '../auth.js';
export const QUESTS = [
  ['First Blood', 'kills', 1, 50], ['Hunter', 'kills', 50, 400], ['Sharpshooter', 'heads', 15, 300],
  ['Boom', 'nadekills', 5, 300], ['Round Winner', 'rounds', 10, 350], ['Champion', 'matches', 3, 600],
  ['Deathmatch Regular', 'dmkills', 40, 400], ['Dynamic Duo', 'wingwins', 2, 400],
];
export const stats = () => {
  if (isLoggedIn()) return { ...getUser().stats };
  try { return JSON.parse(localStorage.getItem('amnesis-stats')) || {}; } catch { return {}; }
};
// Adds one to a counter and returns the names of the quests it just finished.
export function progress(key) {
  const s = stats();
  s[key] = (s[key] || 0) + 1;
  if (isLoggedIn()) {
    saveUserStats(s).catch(() => {});
  } else {
    try { localStorage.setItem('amnesis-stats', JSON.stringify(s)); } catch { return []; }
  }
  return QUESTS.filter((q) => q[1] === key && q[2] === s[key]).map(([name, , , pay]) => { earn(pay); return `QUEST DONE: ${name} +${pay} CR`; });
}
