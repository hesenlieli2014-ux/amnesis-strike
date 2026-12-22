import { WEAPONS, WEAPON_ORDER, SKINS } from './game/weaponDefs.js';
import { playerId } from './game/shop.js';
import { thumb } from './game/thumbs.js';

const $ = (id) => document.getElementById(id);
for (const w of WEAPON_ORDER) {
  for (const s of SKINS[w] || []) {
    if (s.id !== 'default') $('skin').add(new Option(`${WEAPONS[w].name} | ${s.name}`, `${w}:${s.id}`));
  }
}
$('player').value = playerId();
const show = async () => {
  const chosen = $('skin').value;
  const picture = await thumb(chosen);
  if (chosen === $('skin').value) $('preview').src = picture;
};
$('skin').onchange = show;
show();
$('f').onsubmit = async (e) => {
  e.preventDefault();
  const player = $('player').value.trim().toUpperCase();
  try {
    const res = await fetch('/api/gifts', { method: 'POST', headers: { 'x-admin-key': $('key').value.trim() }, body: JSON.stringify({ player, skin: $('skin').value }) });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    $('msg').textContent = `Given to ${player}. They get it when they open the Store.`;
  } catch (err) { $('msg').textContent = err.message; }
};
