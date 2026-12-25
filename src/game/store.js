import { SKINS, WEAPONS, WEAPON_ORDER, KNIVES } from './weaponDefs.js';
import { load, save, playerId, claimGifts, equipItem } from './shop.js';
import { fillThumbs } from './thumbs.js';
import { openReel } from './caseReel.js';
import { openKnifeViewer } from './knifeViewer.js';

const RARITY = { common: ['#4b69ff', 70], rare: ['#d32ce6', 24], legendary: ['#eb4b4b', 6] };
const TIER = { awp_serpentine: 'legendary', ak47_aurora_sky: 'legendary', knife_karambit_prism: 'legendary', knife_m9_dark_ice: 'legendary', knife_butterfly_amethyst: 'legendary', knife_butterfly_gradient: 'legendary', awp_crimson_ripple: 'rare', m4a4_power_on: 'rare', ak47_dark_ice: 'rare', usps_emerald_shard: 'rare', knife_push_emerald: 'legendary' };
const ALL = WEAPON_ORDER.flatMap((w) => (SKINS[w] || []).filter((s) => s.id !== 'default' || KNIVES.includes(w)).map((s) => ({ ...s, name: s.id === 'default' ? 'Vanilla' : s.name, w, tier: s.tier || TIER[s.id] || 'common' })));
const CASES = [
  { id: 'rifle', name: 'Rifle Case', price: 300, weapons: ['ak47', 'm4a4', 'm4a1s'] },
  { id: 'sniper', name: 'Sniper Case', price: 250, weapons: ['awp', 'ssg08'] },
  { id: 'elite', name: 'Elite Case', price: 450, weapons: ['usps', 'knife_karambit', 'knife_m9', 'knife_butterfly', 'knife_printstream_butterfly', 'knife_talon', 'knife_push', 'awp', 'ak47'] },
];
const label = (s) => `${WEAPONS[s.w].hud} | ${s.name}`;
const card = (s, extra = '') => `<div class="st-item" style="border-color:${RARITY[s.tier][0]}"><img data-thumb="${s.w}:${s.id}" alt=""><b>${label(s)}</b>${extra}</div>`;

const KNIFE_CHANCE = 0.01; // 1 in 100 openings of a case that holds knives
function roll(all) {
  const knives = all.filter((s) => KNIVES.includes(s.w));
  const guns = all.filter((s) => !KNIVES.includes(s.w));
  const pool = knives.length && (!guns.length || Math.random() < KNIFE_CHANCE) ? knives : guns;
  const tiers = Object.keys(RARITY).filter((t) => pool.some((s) => s.tier === t));
  let n = Math.random() * tiers.reduce((a, t) => a + RARITY[t][1], 0);
  const tier = tiers.find((t) => (n -= RARITY[t][1]) < 0) || tiers[0];
  const list = pool.filter((s) => s.tier === tier);
  return list[Math.floor(Math.random() * list.length)];
}

export function renderStore(el) {
  let tab = 'cases';
  const draw = () => {
    const d = load();
    const has = (s) => d.owned.includes(`${s.w}:${s.id}`);
    const body = tab === 'cases'
      ? `<div class="st-grid">${CASES.map((c) => {
        const pool = ALL.filter((s) => c.weapons.includes(s.w));
        return `<div class="st-item"><h3>${c.name}</h3>${pool.some((s) => KNIVES.includes(s.w)) ? `<p>Knife chance: ${KNIFE_CHANCE * 100}%</p>` : ''}<small>${pool.map((s) => `<i style="color:${RARITY[s.tier][0]}">${label(s)}</i>`).join('<br>')}</small><button data-case="${c.id}" ${d.credits < c.price ? 'disabled' : ''}>OPEN ${c.price} CR</button></div>`;
      }).join('')}</div>`
      : `<div class="st-grid">${ALL.filter((s) => !KNIVES.includes(s.w) || has(s)).map((s) => {
        const on = d.equipped[s.w] === s.id && (!KNIVES.includes(s.w) || d.equipped.knife === s.w);
        const price = { common: 500, rare: 900, legendary: 1800 }[s.tier];
        return card(s, `<button data-skin="${s.w}:${s.id}" data-price="${price}" ${!has(s) && d.credits < price ? 'disabled' : ''}>${on ? 'UNEQUIP' : has(s) ? 'EQUIP' : `BUY ${price} CR`}</button>${KNIVES.includes(s.w) ? `<button data-view="${s.w}:${s.id}">VIEW IN 3D</button>` : ''}`);
      }).join('')}</div>`;
    el.innerHTML = `<h2>Store <span>${d.credits} CR</span></h2><div class="opts"><button data-tab="cases" aria-selected="${tab === 'cases'}">Cases</button><button data-tab="skins" aria-selected="${tab === 'skins'}">Skins</button><button data-view="">View knives in 3D</button></div>${body}<p><small>Credits are earned in game: 100 per kill, 300 per round won.<br>Your player ID: <b>${playerId()}</b></small></p>`;
    fillThumbs(el);
  };
  el.onclick = (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    const d = load();
    if (b.dataset.tab) { tab = b.dataset.tab; draw(); return; }
    if (b.dataset.view !== undefined) { openKnifeViewer(b.dataset.view); return; }
    if (b.dataset.skin) {
      const id = b.dataset.skin;
      const [w, s] = id.split(':');
      if (!d.owned.includes(id)) {
        if (d.credits < +b.dataset.price) return;
        d.credits -= +b.dataset.price;
        d.owned.push(id);
        equipItem(d, w, s);
      } else if (KNIVES.includes(w)) {
        if (d.equipped.knife === w && d.equipped[w] === s) delete d.equipped.knife; // back to the normal knife
        else equipItem(d, w, s);
      } else d.equipped[w] = d.equipped[w] === s ? 'default' : s;
      save(d); draw(); return;
    }
    const box = CASES.find((c) => c.id === b.dataset.case);
    if (box) open(box);
  };
  function open(box) {
    const d = load();
    if (d.credits < box.price) return;
    const pool = ALL.filter((s) => box.weapons.includes(s.w));
    const win = roll(pool);
    const id = `${win.w}:${win.id}`;
    const dupe = d.owned.includes(id);
    const back = dupe ? Math.round(box.price * 0.5) : 0;
    d.credits += back - box.price;
    if (!dupe) d.owned.push(id);
    save(d); // saved before the animation, so leaving early loses nothing
    draw();
    openReel({
      title: box.name,
      items: Array.from({ length: 55 }, (_, i) => (i === 48 ? win : roll(pool))),
      winIndex: 48,
      card: (s) => card(s).replace('class="st-item"', `class="st-item" data-tier="${s.tier}"`),
      color: RARITY[win.tier][0],
      note: dupe ? `Duplicate: ${back} CR back` : 'New skin',
      price: box.price,
      canAgain: () => load().credits >= box.price,
      again: () => open(box),
      equip: () => { const now = load(); equipItem(now, win.w, win.id); save(now); draw(); },
    });
  }
  draw();
  claimGifts().then(() => { if (el.querySelector('[data-tab]')) draw(); });
}
