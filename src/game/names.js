// What players are called on screen.
import { getUser } from '../auth.js';
import { cleanNick } from './nickname.js';

let guest = null;
function guestName() {
  if (guest) return guest;
  try { guest = localStorage.getItem('amnesis-guest'); } catch { /* storage blocked */ }
  if (!/^Guest\d+$/.test(guest)) {
    guest = `Guest${1 + Math.floor(Math.random() * 999)}`;
    try { localStorage.setItem('amnesis-guest', guest); } catch { /* storage blocked */ }
  }
  return guest;
}

export function myName() {
  const user = getUser();
  if (!user) return guestName();
  return cleanNick(user.nick) ?? `Player ${user.shortId}`;
}

let peer = 'Opponent';
export function setPeerName(name) {
  peer = /^Guest\d+$/.test(name) || /^Player [A-Z0-9]{6}$/.test(name) ? name : cleanNick(name) ?? 'Opponent';
}
// The match keeps 'You' and 'Opponent' internally; this turns them into names.
export const label = (name) => (name === 'You' ? myName() : name === 'Opponent' ? peer : name);
