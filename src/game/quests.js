// Quests pay credits only. Progress is counted in the saved lifetime stats.
// When a user is signed in with Google, stats live on the server (tied to the
// Google account). Otherwise they stay in this browser's localStorage.
import { earn } from './shop.js';
import { isLoggedIn, getUser } from '../auth.js';
import { QUESTS } from './questList.js';
export { QUESTS };
export const stats = () => {
  if (isLoggedIn()) return { ...getUser().stats };
  try { return JSON.parse(localStorage.getItem('amnesis-stats')) || {}; } catch { return {}; }
};
// Adds one to a counter and returns the names of the quests it just finished.
export function progress(key) {
  const s = stats();
  s[key] = (s[key] || 0) + 1;
  try { localStorage.setItem('amnesis-stats', JSON.stringify(s)); } catch { return []; }
  return QUESTS.filter((q) => q[1] === key && q[2] === s[key]).map(([name, , , pay]) => { earn(pay); return `QUEST DONE: ${name} +${pay} CR`; });
}
