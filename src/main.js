import * as THREE from 'three';
import './styles.css';
import { Player } from './game/player.js';
import { AudioController } from './game/audio.js';
import { createViewmodel } from './game/viewmodel.js';
import { createMap } from './world/map.js';
import { findMap } from './world/maps/index.js';
import { WEAPONS, WEAPON_ORDER, NADES } from './game/weaponDefs.js';
import { createNet } from './game/net.js';
import { createMatch } from './game/match.js';
import { createSites, createRadar } from './game/radar.js';
import { C4_DEF } from './game/c4.js';
import { createBombAudio } from './game/c4audio.js';
import { createChat } from './game/chat.js';
import { killMessage, showScores } from './game/extras.js';
import { progress } from './game/quests.js';
import { createGrenades, blastDamage, BLAST_RADIUS, THROW_SPEED } from './game/grenade.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createTouchControls, isTouch } from './game/touch.js';
import * as shop from './game/shop.js';
import { loadAgents } from './game/agents.js';
import { loadSettings, settingsMarkup, bindSettingsForm } from './game/settings.js';
import { isLoggedIn, restoreSession, sync } from './auth.js';
import { myName, label, setPeerName } from './game/names.js';

const canvas = document.querySelector('#scene');

// Restore any existing Google session so stats/credits follow the account.
const session = restoreSession().catch(() => {});
const overlay = document.querySelector('#overlay');
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const resumeButton = document.querySelector('#resume');
const buyMenu = document.querySelector('#buy-menu');
const healthLabel = document.querySelector('#health');
const healthFill = document.querySelector('#health-fill');
const loadingStatus = document.querySelector('#loading-status');
const hud = document.querySelector('#hud');
const locationLabel = document.querySelector('#location');
const ammoMagLabel = document.querySelector('#ammo-mag');
const ammoReserveLabel = document.querySelector('#ammo-reserve');
const weaponStateLabel = document.querySelector('#weapon-state');
const weaponNameLabel = document.querySelector('#weapon-name');
const crosshair = document.querySelector('#crosshair');
const hitmarker = document.querySelector('#hitmarker');
const toast = document.querySelector('#toast');
const damageFlash = document.querySelector('#damage-flash');
const objectiveLabel = document.querySelector('.hud__objective');
const fpsLabel = document.querySelector('#fps');
const settingsPanel = document.querySelector('#settings-panel');
const settingsButton = document.querySelector('#settings-button');
const settingsForm = document.querySelector('#settings-form');
let currentSettings = loadSettings();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
const pixelRatio = () => ({ low: 0.6, normal: Math.min(window.devicePixelRatio, 1.25), high: Math.min(window.devicePixelRatio, 2) })[currentSettings.resolution];
renderer.setPixelRatio(pixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xaeb4a3);
scene.fog = new THREE.Fog(0xaeb4a3, 22, 78);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.05, 120);

const hemisphere = new THREE.HemisphereLight(0xe7eddc, 0x554d3c, 1.75);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xffefd0, 2.35);
sun.position.set(-24, 38, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -48;
sun.shadow.camera.right = 48;
sun.shadow.camera.top = 48;
sun.shadow.camera.bottom = -48;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 100;
sun.shadow.bias = -0.00035;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x9fb8d5, 0.45);
fill.position.set(25, 16, -28);
scene.add(fill);

// The map comes from the page address, else the last one picked in the menu.
let savedMap = null;
try { savedMap = localStorage.getItem('amnesis-map'); } catch { /* storage blocked */ }
const mapInfo = findMap(new URLSearchParams(location.search).get('map') ?? savedMap);
if (mapInfo.sky) {
  const { sky, fog, hemi, sun: light } = mapInfo.sky;
  scene.background.set(sky);
  scene.fog.color.set(sky);
  [scene.fog.near, scene.fog.far] = fog;
  hemisphere.color.set(hemi[0]);
  hemisphere.groundColor.set(hemi[1]);
  hemisphere.intensity = hemi[2];
  sun.color.set(light[0]);
  sun.intensity = light[1];
}

loadingStatus.textContent = `LOADING ${mapInfo.name.toUpperCase()}...`;
const map = await createMap(scene, mapInfo.id, mapInfo.sky?.sky);

const audio = new AudioController();
audio.setVolume(currentSettings.volume);
modeButtons.forEach((b) => { b.disabled = true; });

let touch;
const player = new Player({
  camera,
  map,
  canvas,
  onLockChange(locked) {
    touch?.setActive(locked);
    if (locked) {
      overlay.classList.add('is-hidden');
      hud.classList.add('is-active');
      resumeButton.hidden = false;
      loadingStatus.textContent = 'PROTOTYPE ONLINE';
    } else {
      overlay.classList.toggle('is-hidden', !buyMenu.hidden);
    }
  },
  onLocationChange(zone) { locationLabel.textContent = zone; },
});

touch = createTouchControls({ player, canvas });

function applySettings(all = currentSettings) {
  currentSettings = all;
  audio.setVolume(all.volume);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  player.sensitivity = all.sensitivity;
  player.invertY = all.invertY;
  player.viewBob = all.viewBob;
  player.baseFov = all.fov;
  if (!player.zoomFov) { camera.fov = all.fov; camera.updateProjectionMatrix(); }
  crosshair.style.setProperty('--ch-color', all.crosshairColor);
  crosshair.style.setProperty('--ch-scale', String(all.crosshairScale));
  crosshair.style.setProperty('--ch-opacity', String(all.crosshairOpacity));
  crosshair.style.setProperty('--ch-gap', `${all.crosshairGap}px`);
  crosshair.style.setProperty('--ch-length', `${all.crosshairLength}px`);
  crosshair.style.setProperty('--ch-thickness', `${all.crosshairThickness}px`);
  crosshair.style.setProperty('--ch-dot', `${all.crosshairDotSize}px`);
  crosshair.style.setProperty('--ch-circle-radius', `${all.crosshairCircleRadius}px`);
  crosshair.classList.toggle('crosshair--no-lines', !all.crosshairLines);
  crosshair.classList.toggle('crosshair--no-dot', !all.crosshairDot);
  crosshair.classList.toggle('crosshair--circle', all.crosshairCircle);
  crosshair.classList.toggle('crosshair--no-outline', !all.crosshairOutline);
  fpsLabel.hidden = !all.showFps;
  hud.classList.toggle('hud--no-hints', !all.showHints);
}
applySettings(currentSettings);

settingsForm.innerHTML = settingsMarkup();
bindSettingsForm(settingsForm, (key, value, all) => applySettings(all));
function openSettings() {
  player.releaseLock();
  settingsPanel.hidden = false;
  settingsButton.blur();
}
function closeSettings() { settingsPanel.hidden = true; }
settingsButton.addEventListener('click', openSettings);
settingsPanel.addEventListener('click', (event) => {
  if (event.target === settingsPanel || event.target.closest('[data-close-settings]')) closeSettings();
});

loadingStatus.textContent = 'LOADING VIEWMODELS...';
const viewmodel = await createViewmodel();

// Per-weapon runtime state (ammo, skin selection)
const weaponState = {};
for (const id of WEAPON_ORDER) {
  const def = WEAPONS[id];
  weaponState[id] = {
    magazine: def.magazine === Infinity ? Infinity : def.magazine,
    reserve: def.reserve === Infinity ? Infinity : def.reserve,
  };
}

for (const id of NADES) weaponState[id] = { magazine: 0, reserve: 0 };
for (const id of ['knife_ct', 'knife_t']) weaponState[id] = { magazine: Infinity, reserve: Infinity };

const nadeLoader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/libs/draco/').setDecoderConfig({ type: 'js' }));
const nadeModels = Object.fromEntries(await Promise.all(NADES.map(async (id) => [id, (await nadeLoader.loadAsync(WEAPONS[id].model)).scene])));

const soundAt = (name, pos, volume, reach) => {
  const gain = volume * Math.max(0.12, 1 - camera.position.distanceTo(pos) / reach);
  audio.play(name, { volume: gain });
};

const grenades = createGrenades({
  scene, map, models: nadeModels,
  onBounce: (pos) => soundAt('he_bounce', pos, 0.8, 30),
  onExplode(pos, remote, by) {
    soundAt(camera.position.distanceTo(pos) > 20 ? 'he_boom_far' : 'he_boom', pos, 1.4, 70);
    hurtAround(pos, remote, by, BLAST_RADIUS, blastDamage);
  },
  onBurn: (pos, remote, by) => hurtAround(pos.clone().setY(pos.y + 0.6), remote, by, 3.2, () => 14),
  onSound(name, pos) {
    if (name === 'decoy') gunSound(match.team === 't' ? 'ak47' : 'm4a4', pos.clone());
    else soundAt(name, pos, 0.8, 25);
  },
  onPop(type, pos) {
    const { snd } = WEAPONS[type] ?? {};
    soundAt(type === 'decoy' ? 'he_boom_far' : `${snd}_pop`, pos, 1.1, 50);
    if (type !== 'flashbang') return;
    const source = pos.clone().setY(pos.y + 0.2);
    const sees = (eye) => { const to = eye.clone().sub(source); const d = to.length(); return d < 30 && !map.castRay(source, to, d) && !grenades.blocked(source, eye) ? 1 - d / 40 : 0; };
    for (const bot of match.bots) {
      const amount = sees(bot.mesh.position.clone().setY(bot.mesh.position.y + 1.6));
      if (bot.hp > 0 && amount) bot.blind = 4 * amount;
    }
    let amount = sees(camera.position);
    if (!amount || spectating()) return;
    if (source.sub(camera.position).normalize().dot(camera.getWorldDirection(new THREE.Vector3())) < 0.3) amount *= 0.3;
    whiteOut.animate([{ opacity: Math.min(1, amount * 1.4) }, { opacity: amount, offset: 0.4 }, { opacity: 0 }], { duration: 500 + 3500 * amount });
  },
});

const whiteOut = document.body.appendChild(document.createElement('div'));
whiteOut.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:50';

function hurtAround(from, remote, by, radius, damageAt) {
    if (remote && !by) return; // only the host works out damage
    const reached = (target) => {
      const to = target.clone().sub(from);
      const d = to.length();
      return d < radius && !map.castRay(from, to, d) ? damageAt(d) : 0;
    };
    const chest = (bot) => bot.mesh.position.clone().add(new THREE.Vector3(0, 1, 0));
    if (by && !by.hitboxes) { // the joiner's grenade, on the host
      const thrower = match.bots.find((bot) => bot.id === by);
      if (thrower) match.blast(by, Math.round(reached(chest(thrower)) * 0.6), reached(camera.position));
      return;
    }
    if (by?.hitboxes) { // a bot's grenade
      for (const bot of match.bots) if (bot !== by && bot.hp > 0 && bot.team !== by.team) match.botBlast(by, bot, reached(chest(bot)));
      if (by.team !== match.team) match.botBlast(by, null, Math.round(reached(camera.position) * 0.6));
      return;
    }
    const joiner = net && !net.host;
    for (const bot of match.bots) {
      if (bot.hp <= 0 || bot.team === match.team) continue;
      const amount = reached(bot.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)));
      if (!amount) continue;
      showHitmarker();
      if (!joiner && match.damage(bot, amount)) { track('kills'); track('nadekills'); if (match.kind === 'dm') track('dmkills'); shop.earn(100); showToast('GRENADE KILL // +$300', 900); }
    }
    const own = reached(camera.position);
    if (own) match.hurtSelf(Math.round(own * 0.6));
}

// Grenade input: hold to pull the pin, release to throw. LMB long, RMB short, both medium.
let aim = null;
let throwTimer = null;
let lastGun = 'usps';
const held = { left: false, right: false };

// Dead in a round: you can walk and look around, nothing else.
function spectating() { return match.mode === 'rounds' && match.health === 0; }
let wasSpectating = false;
let spectatorBotIndex = 0;
let spectatorBot = null;
function aliveSpectatorBots() { return match.bots.filter((bot) => bot.hp > 0); }
function cycleSpectatorBot() {
  const alive = aliveSpectatorBots();
  if (!alive.length) { spectatorBot = null; return; }
  const current = alive.indexOf(spectatorBot);
  spectatorBotIndex = (current < 0 ? spectatorBotIndex : current) + 1;
  spectatorBotIndex %= alive.length;
  spectatorBot = alive[spectatorBotIndex];
  applySpectatorCamera();
}
function applySpectatorCamera() {
  if (!spectating()) return;
  const alive = aliveSpectatorBots();
  if (!alive.length) { spectatorBot = null; return; }
  if (!spectatorBot || !alive.includes(spectatorBot)) spectatorBot = alive[Math.min(spectatorBotIndex, alive.length - 1)];
  spectatorBotIndex = alive.indexOf(spectatorBot);
  const bot = spectatorBot;
  // Third-person chase camera: stay behind the selected bot instead of
  // placing the camera inside its body (which hides the world and clips).
  const yaw = bot.mesh.rotation.y;
  const distance = 3.2;
  const targetY = bot.mesh.position.y + (bot.crouch ? 1.05 : 1.35);
  const target = new THREE.Vector3(bot.mesh.position.x, targetY, bot.mesh.position.z);
  camera.position.set(
    target.x - Math.sin(yaw) * distance,
    target.y + 1.35,
    target.z - Math.cos(yaw) * distance
  );
  camera.lookAt(target);
}
function updateSpectator() {
  const now = spectating();
  if (now === wasSpectating) return;
  wasSpectating = now;
  hud.classList.toggle('is-spectating', now);
  if (!now) { spectatorBot = null; spectatorBotIndex = 0; return; }
  spectatorBot = null;
  spectatorBotIndex = 0;
  track('deaths');
  cancelGrenade();
  window.clearTimeout(reloadTimer);
  reloading = false;
  triggerHeld = false;
  wanted = null;
}

function holdGrenade(button) {
  if (spectating() || !player.locked || !buyMenu.hidden || match.phase === 'buy' || dead || switching || throwTimer || getState().magazine <= 0) return;
  held[button] = true;
  if (aim) return;
  const duration = viewmodel.play('pullpin', button === 'right' ? 'charge_low' : 'charge_high');
  playSound(`${getDef().snd}_pin`);
  aim = { readyAt: performance.now() + duration * 700, power: 'high' };
}

function updateGrenadeThrow() {
  if (!aim) return;
  if (held.left || held.right) {
    aim.power = held.left && held.right ? 'mid' : held.left ? 'high' : 'low';
    return;
  }
  if (performance.now() < aim.readyAt) return;
  const { power } = aim;
  const { id, snd } = getDef();
  aim = null;
  viewmodel.play(power === 'low' ? 'throw_under' : 'throw');
  playSound(snd === 'he' && power === 'low' ? 'he_under' : `${snd}_throw`);
  playSound(`${snd}_vo_${match.team === 't' ? 't' : 'ct'}`);
  throwTimer = window.setTimeout(() => {
    const direction = camera.getWorldDirection(new THREE.Vector3());
    direction.y += power === 'low' ? 0.05 : 0.12;
    const origin = camera.position.clone();
    const ahead = map.castRay(origin, direction, 0.5);
    origin.addScaledVector(direction, ahead ? ahead.distance * 0.5 : 0.4);
    const velocity = direction.normalize().multiplyScalar(THROW_SPEED[power]).addScaledVector(player.velocity, 0.8);
    grenades.throwNade(origin, velocity, false, null, id);
    net?.nade(origin, velocity, id);
    net?.act('shoot');
    getState().magazine -= 1;
    updateAmmoHud();
    throwTimer = window.setTimeout(() => {
      throwTimer = null;
      if (match.mode !== 'rounds') getState().magazine = 1;
      equipWeapon(lastGun);
    }, 350);
  }, 120);
}

function cancelGrenade() {
  aim = null;
  held.left = held.right = false;
  window.clearTimeout(throwTimer);
  throwTimer = null;
}

let currentWeaponId = 'ak47';

// Sniper scope: right click zooms in and out.
const SCOPE_FOV = 28;
const scope = document.createElement('div');
scope.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:linear-gradient(#000 0 0) center/100% 1.5px no-repeat,linear-gradient(#000 0 0) center/1.5px 100% no-repeat,radial-gradient(circle closest-side,transparent 92%,#0008 96%,#000 98%)';
scope.hidden = true;
canvas.after(scope);
function setScope(on) {
  scope.hidden = !on;
  player.zoomFov = on ? SCOPE_FOV : 0;
  crosshair.style.visibility = on ? 'hidden' : '';
}
let reloading = false;
let reloadTimer = null;
let reloadSoundTimer = null;
let nextShotAt = 0;
let triggerHeld = false;
let queuedInspect = false;
let switching = false;
let crosshairKick = 0;
// Jump spread: full in the air, gone shortly after you land. Chained bunny hops are perfectly accurate.
const AIR_SPREAD = { rifle: 0.07, pistol: 0.05, sniper: 0.14 }; // radians
const SPREAD_RECOVERY = 0.25; // seconds, long enough to cover the touch between two hops
let airSpread = 0;
let toastTimer = null;
let totalHits = 0;
let tracerCount = 0;

const raycaster = new THREE.Raycaster();
const rayCenter = new THREE.Vector2(0, 0);
const effects = [];

function getDef() { return WEAPONS[currentWeaponId]; }
function getState() { return weaponState[currentWeaponId]; }
function getSkinDef() {
  return shop.skinFor(currentWeaponId);
}

const owned = { primary: null, secondary: 'usps' };
function loadout() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('amnesis-loadout')) || {}; } catch { /* default */ }
  return { primary: WEAPONS[saved.primary]?.slot === 'primary' ? saved.primary : 'ak47', secondary: WEAPONS[saved.secondary]?.slot === 'secondary' ? saved.secondary : 'usps' };
}
// Deathmatch: you keep what you bought when you respawn, with full ammo.
function rearm() {
  WEAPON_ORDER.forEach(refill);
  equipWeapon(owned.primary || owned.secondary);
}
const BUYABLE = ['usps', 'deagle', 'ak47', 'm4a4', 'm4a1s', 'ssg08', 'awp', ...NADES];

function refill(id) {
  weaponState[id].magazine = WEAPONS[id].magazine;
  weaponState[id].reserve = WEAPONS[id].reserve;
}

function renderBuy() {
  const groups = { Pistols: ['usps', 'deagle'], Rifles: ['ak47', 'm4a4', 'm4a1s'], Snipers: ['ssg08', 'awp'], Grenades: NADES.filter((id) => !WEAPONS[id].team || WEAPONS[id].team === match.team) };
  buyMenu.innerHTML = `<header><b>BUY MENU</b><strong>$${match.kind === 'dm' ? '∞' : match.money}</strong><button data-close>✕</button></header><div class="buy-cols">${Object.entries(groups).map(([title, ids]) => `<section class="buy-group ${title === 'Grenades' ? 'buy-group--grenades' : ''}"><h4>${title}</h4>${ids.map((id) => {
    const w = WEAPONS[id];
    const have = w.slot === 'nade' ? weaponState[id].magazine > 0 : owned[w.slot] === id;
    const itemClass = [have ? 'is-on' : '', w.slot === 'nade' ? 'buy-item--grenade' : ''].filter(Boolean).join(' ');
    return `<button data-buy="${id}" class="${itemClass}" ${!have && match.money < w.price ? 'disabled' : ''}><kbd>${BUYABLE.indexOf(id) < 9 ? BUYABLE.indexOf(id) + 1 : '·'}</kbd> <b>${w.name}</b><span>${have ? 'OWNED' : `$${w.price}`}</span><img class="buy-icon" src="/assets/icons/${id}.svg" alt=""><small>${w.slot === 'nade' ? 'PRESS G TO EQUIP' : `DMG ${w.damage} · MAG ${w.magazine} · ${w.rpm} RPM`}</small></button>`;
  }).join('')}</section>`).join('')}</div><small>Click or press 1-9 · B / Esc to close</small>`;
}

function closeBuy() {
  buyMenu.hidden = true;
  player.requestLock();
}

function toggleBuy() {
  if (!buyMenu.hidden) { closeBuy(); return; }
  if (!match.canBuy) { showToast(match.mode === 'rounds' ? 'BUY TIME IS OVER' : 'BUYING IS FOR NORMAL ROUNDS'); return; }
  renderBuy();
  buyMenu.hidden = false;
  player.releaseLock(); // free the mouse so the menu is clickable
}

function buy(id) {
  if (!id || !match.canBuy) return;
  const slot = WEAPONS[id].slot;
  if (WEAPONS[id].team && WEAPONS[id].team !== match.team) return;
  if (slot === 'nade') {
    if (weaponState[id].magazine > 0) { showToast('ALREADY OWNED'); return; }
    if (!match.spend(WEAPONS[id].price)) { showToast('NOT ENOUGH MONEY'); return; }
    refill(id);
    net?.buy(id);
    renderBuy();
    return;
  }
  if (owned[slot] === id) { showToast('ALREADY OWNED'); return; }
  if (!match.spend(WEAPONS[id].price)) { showToast('NOT ENOUGH MONEY'); return; }
  owned[slot] = id;
  net?.buy(id);
  refill(id);
  equipWeapon(id);
  closeBuy();
}

buyMenu.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.buy) buy(button.dataset.buy);
  else if (button && 'close' in button.dataset) closeBuy();
});

function gunSound(gun, from) { soundAt(WEAPONS[gun]?.sound?.shot ?? 'far_ak47', from, 0.8, 60); }

// Lifetime stats and the daily headshot mission, shown in the menu.
function track(key) {
  if (isLoggedIn()) {
    sync('event', { key }).then((data) => data.messages.forEach((text) => showToast(text, 3000))).catch(() => {});
    return;
  }
  for (const done of progress(key)) showToast(done, 3000);
  if (!isLoggedIn()) {
    try {
      const s = JSON.parse(localStorage.getItem('amnesis-stats')) || {};
      if (key === 'heads') {
        const day = new Date().toDateString();
        if (s.day !== day) { s.day = day; s.daily = 0; }
        if ((s.daily += 1) === 25) { shop.earn(250); showToast('DAILY MISSION DONE // +250 CR', 3000); }
      }
      localStorage.setItem('amnesis-stats', JSON.stringify(s));
    } catch { /* storage blocked */ }
  }
}
const result = document.createElement('div');
result.style.cssText = 'position:fixed;inset:30% 0 auto;z-index:20;text-align:center;font:900 48px system-ui;color:#fff;text-shadow:0 3px 14px #000;pointer-events:none';
document.body.append(result);

let dead = false;
loadingStatus.textContent = 'LOADING AGENTS...';
const createAgent = await loadAgents();
if (map.layout) {
  player.position.fromArray(map.layout.t);
  camera.far = 260; camera.updateProjectionMatrix();
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 250 });
  sun.shadow.camera.updateProjectionMatrix();
}
const plantView = await createViewmodel(); // holds the bomb while planting
let plantTeam = null;
const match = createMatch({
  scene, map, player, createAgent,
  hooks: {
    smoked: (a, b) => grenades.blocked(a, b),
    onRoundStart() {
      grenades.clear();
      result.textContent = '';
      if (dead || match.round === 1) { NADES.forEach((id) => { weaponState[id].magazine = 0; }); owned.primary = null; owned.secondary = 'usps'; }
      dead = false;
      WEAPON_ORDER.forEach(refill);
      equipWeapon(owned.primary || owned.secondary);
      if (match.kind === 'dm') { showToast('DEATHMATCH — PRESS B, ALL GUNS ARE FREE', 3000); return; }
      showToast('BUY PHASE — PRESS B', 2500);
    },
    onLive() { if (!buyMenu.hidden) closeBuy(); showToast('GO GO GO!'); playSound('go_beep'); playSound('go_voice'); },
    onRoundEnd(won, over) {
      dead = match.health === 0;
      if (won) { shop.earn(300); track('rounds'); }
      if (won && over) { track('matches'); if (match.kind === 'wingman') track('wingwins'); }
      if (over) result.textContent = `${won ? 'VICTORY' : 'DEFEAT'}  ${match.score}`;
      showToast(over ? (won ? 'MATCH WON' : 'MATCH LOST') : (won ? 'ROUND WON' : 'ROUND LOST'), 3000);
    },
    onBotShot(from, to, gun) {
      net?.shot(from, to, gun);
      addTracer(from, to.clone().add(new THREE.Vector3(0, -0.25, 0)));
      gunSound(gun, from);
    },
    onHurt: () => triggerDamageFlash(),
    onKill: (...kill) => { killMessage(...kill); net?.event(`${label(kill[0])} killed ${label(kill[1])}`); },
    onRespawn: () => rearm(),
    onBotNade: (origin, velocity, bot) => { grenades.throwNade(origin, velocity, true, bot, 'hegrenade'); net?.nade(origin, velocity, 'hegrenade'); },
    onEvent: (message) => { showToast(message, 2500); net?.event(message); },
    onBeep: () => { if (match.bomb) soundAt(match.bomb.fuse < 10 ? 'c4_beep_fast' : 'c4_beep', match.bomb.pos, 1, 60); },
  },
});

const sites = createSites(scene, match, map.layout, map);
const radar = createRadar(hud, map, match, player, camera);
const bombAudio = createBombAudio({ match, player, soundAt });

let ready = false;
const room = new URLSearchParams(location.search).get('room')?.toUpperCase();
let net = null;
if (room) {
  const status = document.createElement('div');
  status.style.cssText = 'position:fixed;z-index:99;top:8px;left:50%;translate:-50%;font:bold 14px sans-serif;color:#d6ff43;pointer-events:none';
  status.textContent = `CONNECTING TO ROOM ${room}...`;
  document.body.append(status);
  const chat = createChat({ send: (text) => net.chat(text), player });
  net = createNet(room, { match, player, camera, THREE, mapId: mapInfo.id, hooks: {
    // The host's map wins: a joiner on another one reloads onto it.
    map: (id) => {
      const url = new URL(location.href);
      url.searchParams.set('map', findMap(id).id);
      location.replace(url);
    },
    weapon: () => `${currentWeaponId}:${getSkinDef()?.id ?? ''}`,
    status: (text) => { status.textContent = text; },
    event: (text) => showToast(text, 2500),
    lobby: () => renderTeams(),
    chat: (text) => chat.add(label('Opponent'), text),
    myName,
    name: (name) => { setPeerName(name); renderTeams(); },
    kill: (head) => countKill(head),
    shot: (a, b, gun) => { const from = new THREE.Vector3().fromArray(a); addTracer(from, new THREE.Vector3().fromArray(b)); gunSound(gun, from); },
    nade: (p, v, by, type) => grenades.throwNade(new THREE.Vector3().fromArray(p), new THREE.Vector3().fromArray(v), true, by, type),
    denied: (id) => {
      const slot = WEAPONS[id]?.slot;
      if (slot === 'nade') weaponState[id].magazine = 0;
      else if (slot) owned[slot] = slot === 'secondary' ? 'usps' : null;
      if (currentWeaponId === id) equipWeapon(owned.primary || owned.secondary);
      showToast('PURCHASE REFUSED BY HOST');
    },
  } });
  match.net = net;
  for (const b of modeButtons) if (b.dataset.mode !== 'rounds') b.hidden = true;
  document.querySelector('[data-mode="rounds"] small').textContent = '1 V 1, FIRST TO 7';
  session.then(() => { if (net.ready) net.sendName(); });
}

function showToast(message, duration = 1250) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), duration);
}

function updateAmmoHud() {
  const def = getDef();
  const st = getState();
  ammoMagLabel.textContent = st.magazine === Infinity ? '∞' : String(st.magazine);
  ammoReserveLabel.textContent = st.reserve === Infinity ? '∞' : String(st.reserve);
  weaponNameLabel.textContent = def.hud || def.name;
  weaponStateLabel.textContent = reloading
    ? 'RELOADING'
    : (st.magazine === 0 ? 'EMPTY' : (switching ? 'DRAWING' : 'READY'));
}

function showHitmarker() {
  hitmarker.classList.remove('is-visible');
  void hitmarker.offsetWidth;
  hitmarker.classList.add('is-visible');
}

function addTracer(start, end) {
  const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
  const material = new THREE.LineBasicMaterial({ color: 0xf2ffb0, transparent: true, opacity: 0.72 });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  scene.add(line);
  effects.push({ object: line, life: 0.055, maxLife: 0.055, type: 'tracer' });
}

function addImpact(point, color = 0xd6ff43) {
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), material);
  spark.position.copy(point);
  scene.add(spark);
  effects.push({ object: spark, life: 0.22, maxLife: 0.22, type: 'impact' });
  const dust = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 8, 5),
    new THREE.MeshBasicMaterial({ color: 0xb6a889, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  dust.position.copy(point);
  scene.add(dust);
  effects.push({ object: dust, life: 0.32, maxLife: 0.32, type: 'dust' });
}

function updateEffects(dt) {
  for (let index = effects.length - 1; index >= 0; index -= 1) {
    const effect = effects[index];
    effect.life -= dt;
    if (effect.life <= 0) {
      scene.remove(effect.object);
      effect.object.geometry?.dispose();
      effect.object.material?.dispose();
      effects.splice(index, 1);
      continue;
    }
    const ratio = effect.life / effect.maxLife;
    if (effect.type === 'tracer') effect.object.material.opacity = ratio * 0.72;
    else if (effect.type === 'impact') { effect.object.scale.setScalar(0.4 + (1 - ratio) * 2.4); effect.object.material.opacity = ratio; }
    else { effect.object.scale.setScalar(0.5 + (1 - ratio) * 2.1); effect.object.material.opacity = ratio * 0.32; }
  }
}

function playSound(name, fallback, rate = 1) {
  if (!name) { fallback?.(); return; }
  audio.play(name, { volume: 0.75, rate }).then((ok) => { if (!ok && fallback) fallback(); });
}

let team = 'ct';
try { team = localStorage.getItem('amnesis-team') === 't' ? 't' : 'ct'; } catch { /* default */ }
const teamScreen = document.querySelector('#team-screen');
const teamCards = [...teamScreen.querySelectorAll('[data-team]')];

function renderTeams() {
  const lobby = net?.lobby;
  const me = net && (net.host ? 'host' : 'guest');
  const other = net && (net.host ? 'guest' : 'host');
  for (const card of teamCards) {
    const side = card.dataset.team;
    const taken = Boolean(net) && lobby[other] === side;
    // A joiner waits for the host, who picks first.
    const waiting = Boolean(net) && !net.host && !lobby.host;
    card.disabled = !ready || taken || waiting || Boolean(net && !net.ready);
    card.classList.toggle('is-taken', taken);
    const names = [];
    if (net) {
      if (lobby[me] === side) names.push('You');
      if (taken) names.push(label('Opponent'));
    } else if (team === side) names.push('You');
    card.querySelector('ul').replaceChildren(...names.map((name) => {
      const li = document.createElement('li');
      li.textContent = name;
      return li;
    }));
    card.querySelector('small').textContent = taken ? 'TAKEN' : waiting ? 'WAIT FOR THE HOST' : 'CLICK TO PLAY';
  }
  teamScreen.querySelector('p').textContent = !net ? '5 v 5 with bots, first to 7'
    : !net.ready ? 'Connecting to the room'
      : !net.host && !net.lobby.host ? 'Online 1 v 1. The host picks first' : 'Online 1 v 1, first to 7';
}

function chooseTeam(next) {
  team = next;
  try { localStorage.setItem('amnesis-team', next); } catch { /* storage blocked */ }
}

teamCards.forEach((card) => card.addEventListener('click', () => {
  if (net && !net.pick(card.dataset.team)) return;
  chooseTeam(card.dataset.team);
  teamScreen.hidden = true;
  deploy('rounds');
}));
teamScreen.querySelector('.team-back').addEventListener('click', () => { teamScreen.hidden = true; });
document.addEventListener('keydown', (event) => { if (event.code === 'Escape') teamScreen.hidden = true; });

let wanted = null;

async function equipWeapon(id, { silent = false } = {}) {
  if (!WEAPONS[id]) return;
  if (switching) { wanted = id; return; }
  setScope(false);
  switching = true;
  reloading = false;
  cancelGrenade();
  if (WEAPONS[currentWeaponId].class !== 'grenade') lastGun = currentWeaponId;
  window.clearTimeout(reloadTimer);
  window.clearTimeout(reloadSoundTimer);
  reloadTimer = null;
  currentWeaponId = id;
  updateAmmoHud();

  const def = getDef();
  const skin = getSkinDef();
  loadingStatus.textContent = `EQUIPPING ${def.name.toUpperCase()}...`;
  try {
    await viewmodel.equip(def, skin, team);
    if (!silent) playSound(def.sound?.draw, () => audio.click(0.9));
    nextShotAt = performance.now() + (def.draw || 1) * 600; // no firing mid-draw
  } catch (e) {
    console.error('equip failed', e);
    showToast('FAILED TO LOAD WEAPON');
  } finally {
    switching = false;
    updateAmmoHud();
    loadingStatus.textContent = 'PROTOTYPE READY';
    const next = wanted;
    wanted = null;
    if (next) equipWeapon(next);
  }
}

function finishReload() {
  if (!reloading) return;
  window.clearTimeout(reloadTimer);
  reloadTimer = null;
  const def = getDef();
  const st = getState();
  const requested = def.magazine - st.magazine;
  const loaded = Math.min(requested, st.reserve);
  st.magazine += loaded;
  st.reserve -= loaded;
  reloading = false;
  playSound(def.sound?.bolt || def.sound?.reloadEnd, () => audio.click(1.2));
  updateAmmoHud();
}

function reloadWeapon() {
  const def = getDef();
  const st = getState();
  if (switching || reloading || st.magazine === def.magazine || st.reserve <= 0 || def.class === 'knife' || def.class === 'grenade') return;
  reloading = true;
  updateAmmoHud();
  playSound(def.sound?.reloadStart, () => audio.click(0.85));
  showToast('RELOADING', 900);
  net?.act('reload');
  const animDur = viewmodel.reload();
  const duration = (animDur && animDur > 0.2 ? animDur : def.reload) + 0.05;
  // also play reload end / bolt around end
  const endMs = Math.max(200, (duration - 0.35) * 1000);
  window.clearTimeout(reloadSoundTimer);
  reloadSoundTimer = window.setTimeout(() => { if (reloading) playSound(def.sound?.reloadEnd || def.sound?.bolt, null); }, endMs);
  reloadTimer = window.setTimeout(finishReload, duration * 1000);
}

function countKill(head) {
  track('kills');
  if (head) track('heads');
  if (match.kind === 'dm') track('dmkills');
  shop.earn(100);
  showToast(head ? 'HEADSHOT // +$300' : 'KILL // +$300', 900);
}

function shoot() {
  const now = performance.now();
  const def = getDef();
  const st = getState();
  if (def.class === 'grenade') return;
  if (!player.locked || !buyMenu.hidden || match.phase === 'buy' || match.planting > 0 || dead || (match.mode === 'rounds' && match.health === 0) || switching || reloading || now < nextShotAt) return;

  if (def.class !== 'knife' && st.magazine <= 0) {
    showToast('MAGAZINE EMPTY — PRESS R', 1000);
    nextShotAt = now + 220;
    playSound(null, () => audio.click(0.55));
    audio.click(0.55);
    return;
  }

  if (st.magazine !== Infinity) st.magazine -= 1;
  nextShotAt = now + (60000 / def.rpm);
  updateAmmoHud();

  viewmodel.shoot();
  net?.act('shoot');
  playSound(def.sound?.shot, () => audio.shot(), def.shotRate);
  player.addRecoil(def.class === 'sniper' ? 0.012 : def.class === 'pistol' ? 0.006 : 0.0055);
  crosshairKick = Math.min(1, crosshairKick + (def.class === 'sniper' ? 1 : 0.72));

  // knife: short-range ray only
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  const rayOrigin = camera.position.clone();
  raycaster.setFromCamera(rayCenter, camera);
  raycaster.far = def.range || 80;
  const spread = player.bhopping ? 0 : player.onGround ? airSpread : 1;
  if (def.class !== 'knife' && spread > 0) {
    // A random point inside a cone around the crosshair.
    const radius = Math.tan((AIR_SPREAD[def.class] ?? AIR_SPREAD.rifle) * spread) * Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    raycaster.ray.direction.addScaledVector(side, Math.cos(angle) * radius).addScaledVector(up, Math.sin(angle) * radius).normalize();
    direction.copy(raycaster.ray.direction);
  }
  const range = def.range || 80;
  const wall = map.castRay(rayOrigin, raycaster.ray.direction, range);
  raycaster.far = wall ? wall.distance : range;
  const hit = raycaster.intersectObjects(match.bots.filter((bot) => bot.hp > 0 && (match.mode !== 'rounds' || bot.team !== match.team)).flatMap((bot) => bot.hitboxes), false)[0];
  const end = hit?.point ?? wall?.point ?? rayOrigin.clone().addScaledVector(direction, range);

  // tracer for guns
  if (def.class !== 'knife') {
    tracerCount += 1;
    const shouldTrace = def.tracerEvery <= 0 ? false : (def.tracerEvery === 1 ? true : (tracerCount % def.tracerEvery === 0));
    if (shouldTrace) {
      const right = new THREE.Vector3().crossVectors(direction, camera.up).normalize();
      const start = rayOrigin.clone().addScaledVector(direction, 0.45).addScaledVector(right, 0.18).addScaledVector(camera.up, -0.13);
      addTracer(start, end);
    }
  }

  if (def.class !== 'knife') match.noise();
  if (def.class !== 'knife') net?.shot(rayOrigin.clone().setY(rayOrigin.y - 0.15), end, currentWeaponId);

  if (hit) {
    const { bot, head } = hit.object.userData;
    showHitmarker();
    addImpact(hit.point, 0xff5e4d);
    if (match.damage(bot, def.damage * (head ? 4 : 1), Boolean(head), currentWeaponId)) countKill(head);
    audio.impact();
  } else if (wall) {
    addImpact(wall.point, 0xd6ff43);
    audio.impact();
  }
}

function triggerDamageFlash() {
  if (!currentSettings.damageFlash) return;
  damageFlash.classList.remove('is-active');
  void damageFlash.offsetWidth;
  damageFlash.classList.add('is-active');
}

let kind = 'normal';
async function deploy(mode) {
  settingsPanel.hidden = true;
  audio.ensureContext();
  player.requestLock();
  if (mode) {
    owned.primary = null;
    owned.secondary = 'usps';
    dead = false;
    buyMenu.hidden = true;
    grenades.clear();
    NADES.forEach((id) => { weaponState[id].magazine = mode === 'freeroam' ? 1 : 0; });
    match.start(mode, team, kind);
    net?.join(team);
    if (mode === 'freeroam') WEAPON_ORDER.forEach(refill);
    equipWeapon(mode === 'freeroam' ? loadout().primary : owned.primary || owned.secondary, { silent: true });
  }
  await audio.loadManifest();
  const def = getDef();
  audio.prime([def.sound?.shot, def.sound?.reloadStart, def.sound?.reloadEnd, def.sound?.draw, 'hit_body'].filter(Boolean));
}
modeButtons.forEach((b) => b.addEventListener('click', () => {
  kind = b.dataset.kind || 'normal';
  if (b.dataset.mode !== 'rounds') { deploy(b.dataset.mode); return; }
  if (net && match.mode === 'rounds') { deploy(); return; }
  renderTeams();
  teamScreen.hidden = false;
}));
resumeButton.addEventListener('click', () => deploy());
document.querySelector('#quit').addEventListener('click', () => { location.href = 'index.html'; });
const levels = [...document.querySelectorAll('[data-level]')];
function setLevel(level) {
  try { localStorage.setItem('amnesis-difficulty', level); } catch { /* storage blocked */ }
  levels.forEach((b) => b.classList.toggle('is-on', b.dataset.level === level));
}
levels.forEach((b) => b.addEventListener('click', () => setLevel(b.dataset.level)));
let savedLevel = 'easy';
try { savedLevel = localStorage.getItem('amnesis-difficulty') || 'easy'; } catch { /* default */ }
setLevel(savedLevel);
document.addEventListener('keydown', (e) => { if (e.code === 'Tab' && match.mode === 'rounds') { e.preventDefault(); showScores(match); } });
document.addEventListener('keyup', (e) => { if (e.code === 'Tab') showScores(null); });

canvas.addEventListener('mousedown', (event) => {
  if (spectating() && event.button === 2 && player.locked) {
    cycleSpectatorBot();
    return;
  }
  if (getDef().class === 'grenade') {
    if (event.button === 0) holdGrenade('left');
    if (event.button === 2) holdGrenade('right');
    return;
  }
  if (event.button === 0 && player.locked) { triggerHeld = true; shoot(); }
  if (event.button === 2 && player.locked && getDef().class === 'sniper' && !switching && !reloading && !spectating() && buyMenu.hidden) setScope(scope.hidden);
});
window.addEventListener('mouseup', (event) => {
  if (event.button === 0) triggerHeld = held.left = false;
  if (event.button === 2) held.right = false;
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (!settingsPanel.hidden) {
    if (event.code === 'Escape' || event.key === 'Escape') closeSettings();
    return;
  }
  if (!buyMenu.hidden) {
    const n = event.code.startsWith('Digit') ? Number(event.code.slice(5)) : 0;
    if (n) buy(BUYABLE[n - 1]);
    if (event.code === 'KeyB' || event.code === 'Escape') closeBuy();
    return;
  }
  if (!player.locked) return;
  if (event.code === 'KeyB') toggleBuy();
  if (spectating()) return;
  if (event.code === 'KeyR') reloadWeapon();
  if (event.code === 'KeyF') inspectWeapon();
  if (event.code === 'KeyH') triggerDamageFlash();
  const digit = event.code.startsWith('Digit') ? Number(event.code.slice(5)) : 0;
  if (digit >= 1 && digit <= 4) selectSlot(digit);
  if (event.code === 'KeyG') selectSlot(4);
  if (event.code === 'KeyV' && currentWeaponId !== shop.knifeFor(team)) equipWeapon(shop.knifeFor(team));
  if (event.code === 'KeyQ') {
    const list = [1, 2, 3].flatMap(slotWeapons);
    equipWeapon(list[(list.indexOf(currentWeaponId) + 1) % list.length]);
  }
});

// 1 rifles/snipers, 2 pistols, 3 knife, 4 grenades. Pressing again cycles within the slot.
function slotWeapons(slot) {
  if (slot === 4) return NADES.filter((id) => weaponState[id].magazine > 0);
  if (slot === 3) return [shop.knifeFor(team)];
  const kind = slot === 1 ? 'primary' : 'secondary';
  if (match.mode === 'rounds') return owned[kind] ? [owned[kind]] : [];
  return WEAPON_ORDER.filter((id) => WEAPONS[id].slot === kind);
}

function selectSlot(slot) {
  const list = slotWeapons(slot);
  if (!list.length) { showToast(slot === 4 ? 'NO GRENADE — BUY FIRST' : 'NO WEAPON IN THAT SLOT'); return; }
  const next = list[(list.indexOf(currentWeaponId) + 1) % list.length];
  if (next !== currentWeaponId) equipWeapon(next);
}

function inspectWeapon() {
  if (switching || reloading || aim || throwTimer) return;
  net?.act('inspect');
  if (viewmodel.inspect()) showToast('INSPECT', 700);
}

window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(width, height, false);
  viewmodel.resize(width, height);
});

viewmodel.resize(window.innerWidth, window.innerHeight);
await equipWeapon(currentWeaponId, { silent: true });
updateAmmoHud();
loadingStatus.textContent = 'PROTOTYPE READY — PICK A MODE';
modeButtons.forEach((b) => { b.disabled = false; });
ready = true;
renderTeams();

const clock = new THREE.Clock();
let fpsFrames = 0;
let fpsSince = performance.now();

function zone({ x, z }) {
  if (map.layout) {
    const near = ([px, , pz]) => Math.hypot(x - px, z - pz) < 14;
    return near(map.layout.t) ? 'T SPAWN' : near(map.layout.ct) ? 'CT SPAWN' : x > 12 ? 'A SIDE' : x < -20 ? 'B SIDE' : 'MID';
  }
  if (Math.abs(z) > 18) return z > 0 ? 'T SPAWN' : 'CT SPAWN';
  return x > 8 ? 'A SIDE' : x < -8 ? 'B SIDE' : 'MID';
}
// Ask before the tab closes mid-game (Ctrl+W while crouch-walking).
window.addEventListener('beforeunload', (event) => { if (player.locked && match.mode) { event.preventDefault(); event.returnValue = ''; } });

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  player.planting = match.planting > 0;
  player.update(dt);
  fpsFrames += 1;
  const nowMs = performance.now();
  if (nowMs - fpsSince >= 500) {
    if (!fpsLabel.hidden) fpsLabel.textContent = `${Math.round(fpsFrames * 1000 / (nowMs - fpsSince))} FPS`;
    fpsFrames = 0;
    fpsSince = nowMs;
  }
  // Living bots and opponents are solid.
  for (const b of match.bots) {
    const dx = player.position.x - b.mesh.position.x; const dz = player.position.z - b.mesh.position.z;
    const d = Math.hypot(dx, dz);
    if (b.hp <= 0 || match.health === 0 || d >= 0.65 || d < 0.001 || Math.abs(player.position.y - b.mesh.position.y) > 1.5) continue;
    const push = new THREE.Vector3(dx, 0, dz).multiplyScalar((0.65 - d) / d);
    const free = map.resolvePosition(player.position, push, player.radius, player.height);
    player.position.x = free.x; player.position.z = free.z;
  }

  // auto-fire hold
  const def = getDef();
  if (triggerHeld && def.auto && !reloading && !switching && player.locked) {
    shoot();
  }

  viewmodel.update(dt, {
    lookDelta: player.consumeLookDelta(),
    bobPhase: player.bobPhase,
    bobAmount: player.bobAmount,
    sprint: player.sprinting && player.onGround && !triggerHeld && !reloading && !switching,
    strafe: player.strafe,
  });
  updateEffects(dt);
  if (player.locked || !buyMenu.hidden) updateGrenadeThrow();
  if (net || player.locked || !buyMenu.hidden) grenades.update(dt);

  crosshairKick = Math.max(0, crosshairKick - dt * 5.8);
  airSpread = player.bhopping ? 0 : player.onGround ? Math.max(0, airSpread - dt / SPREAD_RECOVERY) : 1;
  const hopGap = getDef().class === 'knife' || getDef().class === 'grenade' ? 0 : airSpread * 22;
  const kickGap = currentSettings.crosshairDynamic ? crosshairKick * 7 + hopGap : 0;
  crosshair.style.setProperty('--ch-gap', `${currentSettings.crosshairGap + kickGap}px`);

  // Pausing the menu pauses the match; the buy menu does not.
  if (net || player.locked || !buyMenu.hidden) match.update(dt, player.locked && player.keys.has('KeyE'));
  sites.update();
  bombAudio();
  if (plantTeam !== match.team) {
    plantTeam = match.team;
    plantView.equip(C4_DEF, null, plantTeam).catch((e) => console.error('could not load the plant view', e));
  }
  radar.update(dt);
  net?.update();
  updateSpectator();
  if (spectating()) applySpectatorCamera();
  const here = match.siteAt(player.position);
  locationLabel.textContent = here ? `BOMBSITE ${here.name}` : zone(player.position);
  healthLabel.textContent = match.health;
  healthFill.style.width = `${match.health}%`;
  objectiveLabel.textContent = `${match.label()} // ${getDef().name.toUpperCase()}`;

  if (!scope.hidden && (reloading || switching || spectating() || !player.locked || !buyMenu.hidden)) setScope(false);
  renderer.render(scene, camera);
  if (!spectating() && scope.hidden) { // no gun in view while scoped
    renderer.autoClear = false;
    renderer.clearDepth();
    if (match.planting > 0) { // bomb in hands instead of the gun
      plantView.resize(window.innerWidth, window.innerHeight);
      plantView.seek('plant', match.planting);
      renderer.render(plantView.scene, plantView.camera);
    } else renderer.render(viewmodel.scene, viewmodel.camera);
    renderer.autoClear = true;
  }
}

animate();

// Hidden tabs get no animation frames. A worker timer keeps an online match running.
if (net) {
  const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 60)'])));
  ticker.onmessage = () => {
    if (!document.hidden) return;
    for (let left = Math.min(clock.getDelta(), 1); left > 0; left -= 0.05) {
      const dt = Math.min(left, 0.05);
      player.update(dt);
      grenades.update(dt);
      updateEffects(dt);
      match.update(dt, false);
    }
    updateSpectator();
    net.update();
  };
}

window.__amnesis = {
  renderer,
  scene,
  camera,
  map,
  player,
  viewmodel,
  getWeapon: () => ({ def: getDef(), state: getState() }),
  shoot,
  reload: reloadWeapon,
  equip: equipWeapon,
  match,
  grenades,
};
