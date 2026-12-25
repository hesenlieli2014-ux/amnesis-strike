export const WEAPON_ORDER = ['ak47', 'm4a4', 'm4a1s', 'awp', 'ssg08', 'deagle', 'usps', 'knife_karambit', 'knife_m9', 'knife_butterfly', 'knife_talon', 'knife_push'];

export const WEAPONS = {
  ak47: {
    id: 'ak47',
    price: 2700,
    name: 'AK-47',
    hud: 'AK-47',
    slot: 'primary',
    class: 'rifle',
    auto: true,
    magazine: 30,
    reserve: 90,
    rpm: 600,
    reload: 2.4,
    draw: 1.0,
    damage: 36,
    range: 80,
    tracerEvery: 3,
    sound: { shot: 'shot_ak47', reloadStart: 'clipout_ak47', reloadEnd: 'clipin_ak47', bolt: 'bolt_ak47', draw: 'draw_ak47' },
    model: '/assets/weapons/clutcher/ak47.glb', rig: '/assets/weapons/vm/ak47.glb',
    defaultSkin: null,
    anim: { draw: 'draw', idle: 'idle', shoot: 'shoot', reload: 'reload', inspect: 'inspect' },
  },
  m4a4: {
    id: 'm4a4',
    price: 3100,
    name: 'M4A4',
    hud: 'M4A4',
    slot: 'primary',
    class: 'rifle',
    auto: true,
    magazine: 30,
    reserve: 90,
    rpm: 667,
    reload: 3.1,
    draw: 1.0,
    damage: 33,
    range: 80,
    tracerEvery: 3,
    sound: { shot: 'shot_m4a4', reloadStart: 'clipout_m4a4', reloadEnd: 'clipin_m4a4', bolt: 'bolt_m4a4', draw: 'draw_m4a4' },
    model: '/assets/weapons/clutcher/m4a4.glb', rig: '/assets/weapons/vm/m4a4.glb',
    defaultSkin: null,
    anim: { draw: 'draw', idle: 'idle', shoot: 'shoot', reload: 'reload', inspect: 'inspect' },
  },
  awp: {
    id: 'awp',
    price: 4750,
    name: 'AWP',
    hud: 'AWP',
    slot: 'primary',
    class: 'sniper',
    auto: false,
    magazine: 5,
    reserve: 30,
    rpm: 41,
    reload: 3.6,
    draw: 1.2,
    damage: 115,
    range: 180,
    tracerEvery: 1,
    sound: { shot: 'shot_awp', reloadStart: 'clipout_awp', reloadEnd: 'clipin_awp', bolt: 'bolt_awp', draw: 'draw_awp' },
    model: '/assets/weapons/clutcher/awp.glb', rig: '/assets/weapons/vm/awp.glb',
    defaultSkin: null,
    anim: { draw: 'draw', idle: 'idle', shoot: 'shoot', reload: 'reload', inspect: 'inspect' },
  },
  deagle: {
    id: 'deagle',
    price: 700,
    name: 'Desert Eagle',
    hud: 'DEAGLE',
    slot: 'secondary',
    class: 'pistol',
    auto: false,
    magazine: 7,
    reserve: 35,
    rpm: 267,
    reload: 2.2,
    draw: 1.0,
    damage: 53,
    range: 80,
    tracerEvery: 1,
    sound: { shot: 'shot_deagle', reloadStart: 'clipout_deagle', reloadEnd: 'clipin_deagle', bolt: 'bolt_deagle', draw: 'draw_deagle' },
    model: '/assets/weapons/clutcher/deagle.glb', rig: '/assets/weapons/vm/deagle.glb',
    defaultSkin: null,
    anim: { draw: 'draw', idle: 'idle', shoot: 'shoot', reload: 'reload', inspect: 'inspect' },
  },
  usps: {
    id: 'usps',
    price: 200,
    name: 'USP-S',
    hud: 'USP-S',
    slot: 'secondary',
    class: 'pistol',
    auto: false,
    magazine: 12,
    reserve: 24,
    rpm: 353,
    reload: 2.2,
    draw: 1.0,
    damage: 35,
    range: 80,
    tracerEvery: 0,
    sound: { shot: 'shot_usps', reloadStart: 'clipout_usps', reloadEnd: 'clipin_usps', bolt: 'bolt_usps', draw: 'draw_usps' },
    model: '/assets/weapons/clutcher/usps.glb', rig: '/assets/weapons/vm/usps.glb',
    defaultSkin: null,
    anim: { draw: 'draw', idle: 'idle', shoot: 'shoot', reload: 'reload', inspect: 'inspect' },
  },
  knife_karambit: {
    id: 'knife_karambit',
    name: 'Karambit',
    hud: 'KARAMBIT',
    slot: 'knife',
    class: 'knife',
    auto: true,
    magazine: Infinity,
    reserve: Infinity,
    rpm: 120,
    reload: 0,
    draw: 1.0,
    damage: 40,
    range: 1.9,
    tracerEvery: 0,
    sound: { shot: 'knife_swing', draw: 'knife_draw' },
    model: '/assets/weapons/clutcher/knife_karambit.glb', rig: '/assets/weapons/vm/knife_karambit.glb',
    defaultSkin: null,
    anim: { draw: 'draw', idle: 'idle', shoot: 'slash', shoot2: 'slash2', reload: null, inspect: 'inspect' },
  },
};

WEAPONS.m4a1s = {
  ...WEAPONS.m4a4, id: 'm4a1s', name: 'M4A1-S', hud: 'M4A1-S', price: 2900,
  magazine: 20, reserve: 80, rpm: 600, damage: 38, tracerEvery: 0,
  sound: { ...WEAPONS.m4a4.sound, shot: 'shot_usps' }, shotRate: 0.9,
  model: '/assets/weapons/clutcher/m4a1s.glb', rig: '/assets/weapons/vm/m4a1s.glb',
};
WEAPONS.ssg08 = {
  ...WEAPONS.awp, id: 'ssg08', name: 'SSG 08', hud: 'SCOUT', price: 1700,
  magazine: 10, reserve: 90, rpm: 48, damage: 88, reload: 3.7, shotRate: 1.3,
  model: '/assets/weapons/clutcher/ssg08.glb', rig: '/assets/weapons/vm/ssg08.glb',
};

for (const [id, name, hud] of [['knife_m9', 'M9 Bayonet', 'M9 BAYONET'], ['knife_butterfly', 'Butterfly Knife', 'BUTTERFLY'], ['knife_talon', 'Talon Knife', 'TALON'], ['knife_push', 'Shadow Daggers', 'DAGGERS']]) {
  WEAPONS[id] = { ...WEAPONS.knife_karambit, id, name, hud, model: `/assets/weapons/clutcher/${id}.glb`, rig: `/assets/weapons/vm/${id}.glb` };
}
export const KNIVES = ['knife_karambit', 'knife_m9', 'knife_butterfly', 'knife_talon', 'knife_push']; // only from cases

// Dual daggers: every bone of the model follows the rig's bone of the same name, one blade per hand.
WEAPONS.knife_push.bindAll = true;

// The free knife every player starts with, one per team. Not in WEAPON_ORDER, so never in the store.
for (const id of ['knife_ct', 'knife_t']) {
  WEAPONS[id] = { ...WEAPONS.knife_karambit, id, name: 'Knife', hud: 'KNIFE', model: `/assets/weapons/clutcher/${id}.glb`, rig: `/assets/weapons/vm/${id}.glb` };
}

export const SKINS = {
  ak47: [
    { id: 'default', name: 'Default', color: null },
    { id: 'ak47_aurora_sky', name: 'Aurora Sky', color: '/assets/skins/ak47_aurora_sky/ak47_color.webp', price: 500 },
    { id: 'ak47_dark_ice', name: 'Dark Ice', color: '/assets/skins/ak47_dark_ice/pattern.webp', price: 500 },
  ],
  m4a4: [
    { id: 'default', name: 'Default', color: null },
    { id: 'm4a4_power_on', name: 'Power On', color: '/assets/skins/m4a4_power_on/m4a4_color.webp', price: 500 },
  ],
  ssg08: [
    { id: 'default', name: 'Default', color: null },
    { id: 'ssg08_blocky_turf', name: 'Blocky Turf', color: '/assets/skins/ssg08_blocky_turf/ssg08_color.webp', price: 500 },
  ],
  awp: [
    { id: 'default', name: 'Default', color: null },
    { id: 'awp_crimson_ripple', name: 'Crimson Ripple', color: '/assets/skins/awp_crimson_ripple/awp_color.webp', price: 500 },
    { id: 'awp_sahara', name: 'Sahara', color: '/assets/skins/awp_sahara/awp_color.webp', price: 500 },
    { id: 'awp_serpentine', name: 'Serpentine', color: '/assets/skins/awp_serpentine/awp_color.webp', price: 500 },
    { id: 'awp_soak_shot', name: 'Soak Splasher', color: '/assets/skins/awp_soak_shot/awp_color.webp', price: 500 },
  ],
  deagle: [
    { id: 'default', name: 'Default', color: null },
  ],
  usps: [
    { id: 'default', name: 'Default', color: null },
    { id: 'usps_emerald_shard', name: 'Emerald Shard', color: '/assets/skins/usps_emerald_shard/usps_color.webp', price: 500 },
    { id: 'usps_hydro_blast', name: 'Hydro Blast', color: '/assets/skins/usps_hydro_blast/usps_color.webp', price: 500 },
  ],
  knife_karambit: [
    { id: 'default', name: 'Default', color: null },
    { id: 'knife_karambit_prism', name: 'Prism', color: '/assets/skins/knife_karambit_prism/pattern.webp', price: 500 },
    { id: 'community_karambit_crimson', name: 'Crimson', color: null, preview: '/assets/skins/community_knife_renders/karambit_crimson.png', previewModel: '/assets/skins/community_knife_models/karambit_crimson.glb', price: 500 },
    { id: 'community_karambit_violet', name: 'Violet Pattern', color: null, preview: '/assets/skins/community_knife_renders/karambit_violet_pattern.png', previewModel: '/assets/skins/community_knife_models/karambit_violet_pattern.glb', price: 500 },
    { id: 'community_karambit_gold', name: 'Golden Pattern', color: null, preview: '/assets/skins/community_knife_renders/karambit_gold_pattern.png', previewModel: '/assets/skins/community_knife_models/karambit_gold_pattern.glb', price: 500 },
  ],
  knife_m9: [
    { id: 'default', name: 'Default', color: null },
    { id: 'knife_m9_dark_ice', name: 'Dark Ice', color: '/assets/skins/knife_m9_dark_ice/color.webp', price: 500 },
  ],
  knife_talon: [
    { id: 'default', name: 'Default', color: null },
  ],
  knife_push: [
    { id: 'default', name: 'Default', color: null },
    { id: 'knife_push_emerald', name: 'Emerald', color: '/assets/skins/knife_push_emerald/color.webp', price: 500 },
  ],
  knife_butterfly: [
    { id: 'default', name: 'Default', color: null },
    { id: 'knife_butterfly_amethyst', name: 'Amethyst', color: '/assets/skins/knife_butterfly_amethyst/color.webp', price: 500 },
    { id: 'knife_butterfly_gradient', name: 'Gradient', color: '/assets/skins/knife_butterfly_gradient/color.webp', price: 500 },
    { id: 'community_butterfly_emerald', name: 'Emerald', color: null, preview: '/assets/skins/community_knife_renders/butterfly_emerald.png', previewModel: '/assets/skins/community_knife_models/butterfly_emerald.glb', price: 500 },
    { id: 'community_butterfly_violet', name: 'Violet Pattern', color: null, preview: '/assets/skins/community_knife_renders/butterfly_violet_pattern.png', previewModel: '/assets/skins/community_knife_models/butterfly_violet_pattern.glb', price: 500 },
  ],
};

// Not in WEAPON_ORDER: grenades have their own key (G) and count.
WEAPONS.hegrenade = {
  id: 'hegrenade', name: 'HE Grenade', hud: 'HE GRENADE', price: 300, slot: 'nade', class: 'grenade',
  auto: false, magazine: 1, reserve: 0, rpm: 60, reload: 0, draw: 1.0, damage: 98, range: 0, tracerEvery: 0,
  sound: { draw: 'he_draw' },
  model: '/assets/weapons/nades/he.glb', rig: '/assets/weapons/vm/he.glb',
  anim: { draw: 'draw', idle: 'idle', inspect: 'inspect' },
};
WEAPONS.hegrenade.snd = 'he';
for (const [id, snd, name, hud, price, extra] of [
  ['flashbang', 'flash', 'Flashbang', 'FLASH', 200, {}],
  ['smokegrenade', 'smoke', 'Smoke Grenade', 'SMOKE', 300, {}],
  ['molotov', 'molotov', 'Molotov', 'MOLOTOV', 400, { team: 't',}],
  ['incgrenade', 'incend', 'Incendiary', 'INCENDIARY', 600, { team: 'ct',}],
  ['decoy', 'decoy', 'Decoy', 'DECOY', 50, {}],
]) {
  WEAPONS[id] = { ...WEAPONS.hegrenade, id, snd, name, hud, price, damage: 0, ...extra, model: `/assets/weapons/nades/${snd}.glb`, rig: `/assets/weapons/vm/${snd}.glb` };
}
export const NADES = ['hegrenade', 'flashbang', 'smokegrenade', 'molotov', 'incgrenade', 'decoy'];
