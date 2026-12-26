import './extras.css';
import { label } from './names.js';
// Kill feed and hold-Tab scoreboard.
const el = (cls) => document.body.appendChild(Object.assign(document.createElement('div'), { className: cls }));
const feed = el('killfeed');
const board = el('scoreboard');
board.hidden = true;

export function killMessage(killer, victim, gun, head) {
  const row = feed.appendChild(document.createElement('p'));
  row.textContent = `${label(killer)}  [${gun}${head ? ' ★HS' : ''}]  ${label(victim)}`;
  if (killer === 'You' || victim === 'You') row.className = 'mine';
  while (feed.children.length > 5) feed.firstChild.remove();
  setTimeout(() => row.remove(), 5000);
}

export function showScores(match) {
  board.hidden = !match;
  if (!match) return;
  const rows = match.scores().sort((a, b) => b.k - a.k || a.d - b.d);
  board.innerHTML = `<h3>${match.label()}</h3><table><tr><th>PLAYER</th><th>TEAM</th><th>K</th><th>D</th></tr>${rows.map((r) => `<tr class="${r.name === 'You' ? 'mine' : ''}"><td>${label(r.name)}</td><td>${r.team.toUpperCase()}</td><td>${r.k}</td><td>${r.d}</td></tr>`).join('')}</table>`;
}
