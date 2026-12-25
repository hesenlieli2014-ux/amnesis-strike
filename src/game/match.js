import * as THREE from 'three';
import { BOT_GUNS, buyGun } from './botBuy.js';
import { angleDiff, downhill, route, turn, yawTo } from './botAI.js';
import { checkMove, checkShot, checkThrow, newWallet, owns, resetTracking } from './anticheat.js';
import { WEAPONS } from './weaponDefs.js';

const CELL = 1.25;
const TEAM_SIZE = 5;
const BUY_TIME = 15;
const ROUND_TIME = 100;
const FUSE = 40;
const PLANT_TIME = 3;
const DEFUSE_TIME = 5;
export const SITE_RADIUS = 4;
const END_TIME = 5;
const WIN_SCORE = 7;

// Grid of standable cells reachable from the player spawn; bots path across it.
export function buildNav(map, start) {
  const { span = 68, climb = 0.5 } = map.layout ?? {};
  const key = (i, j) => `${i},${j}`;
  const make = (i, j, y) => {
    const x = i * CELL; const z = j * CELL;
    const p = new THREE.Vector3(x, y, z);
    if (map.resolvePosition(p, new THREE.Vector3(), 0.34, 1.8).distanceTo(p) > 0.1) return null;
    return { i, j, pos: p, links: [] };
  };
  const i0 = Math.round(start.x / CELL); const j0 = Math.round(start.z / CELL);
  let first = null;
  for (let r = 0; r < 8 && !first; r += 1) {
    for (let a = -r; a <= r && !first; a += 1) {
      for (let b = -r; b <= r && !first; b += 1) {
        const y = map.groundHeightAt((i0 + a) * CELL, (j0 + b) * CELL, start.y + 0.5);
        if (y > -5) first = make(i0 + a, j0 + b, y);
      }
    }
  }
  const cells = new Map();
  if (!first) return cells;
  cells.set(key(first.i, first.j), first);
  const queue = [first];
  for (let q = 0; q < queue.length; q += 1) {
    const c = queue[q];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = c.i + di; const j = c.j + dj;
      if (Math.abs(i * CELL) > span / 2 || Math.abs(j * CELL) > span / 2) continue;
      const y = map.groundHeightAt(i * CELL, j * CELL, c.pos.y + climb - 0.45);
      if (Math.abs(y - c.pos.y) > climb) continue;
      const from = c.pos.clone().setY(c.pos.y + 0.6);
      const dir = new THREE.Vector3(di, (y - c.pos.y) / CELL, dj).normalize();
      if (map.castRay(from, dir, CELL)) continue;
      let n = cells.get(key(i, j));
      if (!n) {
        n = make(i, j, y);
        if (!n) continue;
        cells.set(key(i, j), n);
        queue.push(n);
      }
      c.links.push(n);
    }
  }
  return cells;
}

export function createMatch({ scene, map, player, hooks, createAgent }) {
  const nav = buildNav(map, player.position);
  const cells = [...nav.values()];
  const home = cells[0]?.pos.clone() ?? player.position.clone();
  const bots = [];
  const body = new THREE.CapsuleGeometry(0.3, 0.94, 4, 8);
  const head = new THREE.SphereGeometry(0.16, 8, 6);
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  let team = 'ct';
  let mode = null; let phase = 'idle'; let timer = 0; let round = 0;
  let wins = 0; let losses = 0; let money = 800; let health = 100;
  let bomb = null; let work = 0; let action = ''; let beep = 0;
  let kind = 'normal'; let downFor = 0; // normal | wingman | dm
  let skill = null; const board = new Map();
  const SKILL = { easy: { see: 0.8, turn: 3.6, acc: 0.6, dmg: 0.6, nade: 0.12 }, hard: { see: 0.3, turn: 6, acc: 1.15, dmg: 1, nade: 0.4 } };
  const readSkill = () => { try { return SKILL[localStorage.getItem('amnesis-difficulty')] ?? SKILL.easy; } catch { return SKILL.easy; } };
  const NAMES = ['Viper', 'Ghost', 'Mako', 'Rook', 'Jinx', 'Falcon', 'Dozer', 'Nyx', 'Pike', 'Sable'];
  const nameOf = (b) => (b ? b.name : 'You');
  const row = (name, side) => board.get(name) ?? board.set(name, { name, team: side, k: 0, d: 0 }).get(name);
  // null stands for the local player.
  function frag(killer, victim, gun, head) {
    const v = row(nameOf(victim), victim?.team ?? team); v.d += 1;
    if (killer !== victim) row(nameOf(killer), killer?.team ?? team).k += 1;
    hooks.onKill?.(nameOf(killer), nameOf(victim), WEAPONS[gun]?.name ?? 'Grenade', head);
  }
  const anyCell = () => cells[Math.random() * cells.length | 0] ?? { pos: home };
  // Deathmatch respawns happen around your own team's spawn.
  const teamCell = (side) => { const near = cells.filter((c) => c.pos.distanceTo(spawns[side]) < 10); return near[Math.random() * near.length | 0] ?? anyCell(); };
  const teamKills = (side) => [...board.values()].reduce((sum, r) => sum + (r.team === side ? r.k : 0), 0);
  let serial = 0; let seen = -1; // every round the host starts gets a new number

  const humans = new Map();
  const wallets = new Map(); // money and gun each bot carries between rounds
  let net = null; let puppet = null; let duel = false;
  let trail = []; let trailIn = 0; let correctedAt = 0; // anti-cheat history
  const pay = (wallet, amount) => { wallet.money = Math.min(16000, wallet.money + amount); };
  // Walk or run clip for a player or mirrored actor, from how far it just moved.
  function animate(bot, dx, dz, dt, dy = 0) {
    if (bot.hp <= 0) return;
    bot.air = Math.abs(dy) / Math.max(dt, 0.001) > 1.6 ? 0.15 : (bot.air || 0) - dt;
    if (bot.air > 0) { bot.agent.play('inair_stand'); return; }
    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    if (speed < 0.3) { bot.agent.play(bot.crouch ? 'idle_crouch' : 'idle'); return; }
    const angle = bot.mesh.rotation.y - Math.atan2(dx, dz);
    const way = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][(Math.round(angle / (Math.PI / 4)) % 8 + 8) % 8];
    bot.agent.play(`${bot.crouch ? 'crouch' : speed < 2.6 ? 'walk' : 'run'}_${way}`);
  }
  // w is "weapon:skin", as the other player is holding it.
  function arm(bot, w) { if (w) bot.agent.hold?.(...w.split(':')); }
  function pose(bot) {
    bot.hitboxes[0].position.y = bot.crouch ? 0.5 : 0.79;
    bot.hitboxes[1].position.y = bot.crouch ? 1.22 : 1.72;
  }
  function nearest(pos) {
    let best = null; let bd = Infinity;
    for (const c of cells) { const d = c.pos.distanceToSquared(pos); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function flow(...from) {
    const out = new Map(from.map((c) => [c, 0]));
    const queue = [...out.keys()];
    for (let q = 0; q < queue.length; q += 1) {
      for (const n of queue[q].links) if (!out.has(n)) { out.set(n, out.get(queue[q]) + 1); queue.push(n); }
    }
    return out;
  }
  const spawns = { t: home, ct: nearest(new THREE.Vector3(...(map.layout?.ct ?? [0, 0, -29])))?.pos.clone() ?? home };
  const sites = (map.layout?.sites ?? [['A', 19, 0, -21], ['B', -19, 0, -21]]).map(([name, x, y, z]) => ({ name, pos: nearest(new THREE.Vector3(x, y, z))?.pos.clone() ?? home }));
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const siteAt = (p) => sites.find((s) => flat(p, s.pos) < SITE_RADIUS && Math.abs(p.y - s.pos.y) < 1.5);
  // Cells that teammates are already going to walk through.
  function crowdFor(bot) {
    const crowd = new Map();
    for (const mate of bots) {
      if (mate === bot || mate.team !== bot.team || mate.hp <= 0 || !mate.field) continue;
      let cell = mate.next ?? nearest(mate.mesh.position);
      for (let n = 0; n < 60 && cell; n += 1) {
        for (const c of [cell, ...cell.links]) crowd.set(c, Math.min(3, (crowd.get(c) ?? 0) + 0.45));
        const down = downhill(cell, mate.field);
        cell = down === cell ? null : down;
      }
    }
    return crowd;
  }
  // Each bot heads for its own cell near the goal, by its own route.
  // A detour (checking a noise) keeps the old goal to go back to.
  function send(bot, point, spread, detour = false) {
    const near = cells.filter((c) => flat(c.pos, point) <= spread && Math.abs(c.pos.y - point.y) < 1);
    bot.field = route(near[Math.random() * near.length | 0] ?? nearest(point), crowdFor(bot));
    bot.next = null;
    bot.hunt = detour ? 6 : 0;
    if (!detour) bot.goalAt = point.clone();
    bot.holdFor = 4 + Math.random() * 7;
  }
  // Gunfire makes idle enemies of the shooter look that way.
  function noise(at, side) {
    for (const b of bots) {
      if (b.remote || b.hp <= 0 || b.team === side || b.see || b.mesh.position.distanceTo(at) > 22) continue;
      b.lookAt = at.clone(); b.lookFor = 1.5 + Math.random() * 1.5;
    }
  }
  // yaw is the way the planter faces: the bomb is left on the ground in front of them.
  function plant(from, yaw) {
    const site = siteAt(from)?.name ?? '';
    const ahead = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const pos = from.clone();
    if (!map.castRay(from.clone().setY(from.y + 0.4), ahead, 0.6)) pos.addScaledVector(ahead, 0.42);
    const floor = map.groundHeightAt(pos.x, pos.z, from.y);
    if (Math.abs(floor - from.y) < 0.6) pos.y = floor;
    bomb = { pos, yaw, site, fuse: FUSE };
    work = 0; action = '';
    for (const b of bots) if (b.hp > 0) { b.work = 0; send(b, bomb.pos, b.team === 'ct' ? 8 : 6); }
    hooks.onEvent(`BOMB PLANTED AT ${site}`);
  }
  function clearBots() {
    for (const b of bots) { scene.remove(b.mesh); b.agent.dispose?.(); }
    bots.length = 0;
  }
  function addBot(side, cell) {
    const mesh = new THREE.Group();
    const agent = createAgent(side);
    const torso = new THREE.Mesh(body, hidden);
    torso.position.y = 0.79;
    const skull = new THREE.Mesh(head, hidden);
    skull.position.y = 1.72;
    skull.userData.head = true;
    mesh.add(agent.model, torso, skull);
    mesh.position.copy(cell.pos);
    scene.add(mesh);
    const bot = { team: side, mesh, agent, crouch: false, hitboxes: [torso, skull], hp: 100, next: null, see: 0, cool: 0 };
    torso.userData.bot = skull.userData.bot = bot;
    bots.push(bot);
  }
  function spawnBots() {
    clearBots();
    const target = sites[kind === 'wingman' ? 0 : Math.random() * 2 | 0];
    const size = kind === 'wingman' ? 2 : TEAM_SIZE;
    skill = readSkill();
    for (const side of ['t', 'ct']) {
      const near = [...flow(nearest(spawns[side]))].sort((a, b) => a[1] - b[1]).slice(2, 40).map(([c]) => c);
      const people = [...humans].filter(([, s]) => (duel ? side !== team : s === side)).map(([id]) => id);
      for (let n = side === team ? 1 : 0; (duel ? people.length || (n === 0 && side === team) : n < size || people.length) && near.length; n += 1) {
        if (duel && !people.length) continue;
        const spot = near.splice(Math.random() * near.length | 0, 1)[0];
        addBot(side, spot);
        bots.at(-1).id = `${side}${n}`;
        const person = people.pop();
        const bot = bots.at(-1);
        if (person) {
          Object.assign(bot, { id: person, remote: true, w: 'usps:' });
          arm(bot, bot.w);
          if (!wallets.has(person)) wallets.set(person, newWallet());
          const wallet = wallets.get(person);
          if (round === 1 || wallet.dead) Object.assign(wallet, { primary: null, secondary: 'usps', nades: {}, dead: false });
          resetTracking(bot, performance.now());
        }
        else {
          if (!wallets.has(bot.id)) wallets.set(bot.id, { money: 800, gun: null });
          bot.gun = buyGun(wallets.get(bot.id), side, round);
          bot.w = `${bot.gun}:`;
          arm(bot, bot.w);
          const purse = wallets.get(bot.id);
          if (kind === 'dm') bot.nades = 1;
          else if (round > 1 && purse.money >= WEAPONS.hegrenade.price) { purse.money -= WEAPONS.hegrenade.price; bot.nades = 1; }
        }
        bot.name = person ? 'Opponent' : `Bot ${NAMES[(side === 't' ? 0 : 5) + n]}`;
        row(bot.name, side).team = side;
        // One attacker splits off to come from the other site.
        const goal = side === 't' && kind === 'normal' && n === size - 1 ? sites.find((s) => s !== target) ?? target : side === 't' || kind === 'wingman' ? target : sites[n % 2];
        send(bot, kind === 'dm' ? anyCell().pos : goal.pos, 3);
        if (!person) {
          bot.mesh.rotation.y = yawTo(bot.mesh.position, spawns[side === 't' ? 'ct' : 't']);
          bot.wait = Math.random() * 2.5; // they do not all leave spawn at once
          bot.nerve = 0.75 + Math.random() * 0.6; // some react quicker than others
        }
      }
    }
  }
  const alive = (side) => bots.filter((b) => b.team === side && b.hp > 0);
  const enemySide = () => (team === 'ct' ? 't' : 'ct');
  const count = (side) => alive(side).length + (side === team && health > 0 ? 1 : 0);
  const win = (side) => { if (phase === 'live') endRound(side === team); };
  function checkRound() {
    if (kind === 'dm') return;
    if (!count('ct')) win('t');
    else if (!count('t') && !bomb) win('ct');
  }
  function damage(bot, amount, from) {
    if (phase !== 'live' || bot.hp <= 0) return false;
    bot.hp = Math.max(0, bot.hp - amount);
    if (from) { bot.lookAt = from.clone(); bot.lookFor = 2.5; } // turn towards whoever hit it
    if (bot.hp > 0) { bot.agent.act?.('flinch'); return false; }
    bot.agent.play(['death_chest_a', 'death_chest_b', 'death_gut_a'][Math.random() * 3 | 0]);
    checkRound();
    return true;
  }
  function startRound() {
    round += 1; serial += 1; phase = 'buy'; timer = BUY_TIME; health = 100;
    player.reset(spawns[team]);
    if (team === 'ct') player.yaw = Math.PI;
    row('You', team).team = team;
    bomb = null; work = 0; action = '';
    player.frozen = true;
    spawnBots();
    if (kind === 'dm') { phase = 'live'; timer = 300; downFor = 0; player.frozen = false; }
    hooks.onRoundStart();
  }
  function endRound(won) {
    if (phase !== 'live') return;
    phase = 'end'; timer = END_TIME;
    if (won) wins += 1; else losses += 1;
    money = Math.min(16000, money + (won ? 3250 : 1900));
    for (const b of bots) {
      const wallet = wallets.get(b.id);
      if (!wallet) continue;
      if (b.remote) { pay(wallet, (b.team === team) === won ? 3250 : 1900); wallet.dead = b.hp <= 0; continue; }
      wallet.money = Math.min(16000, wallet.money + ((b.team === team) === won ? 3250 : 1900));
      wallet.gun = b.hp > 0 ? b.gun : null; // a dead bot loses its gun
    }
    const done = over();
    if (done) timer = 10; // time to read the result
    hooks.onRoundEnd(won, done);
  }

  const over = () => kind === 'dm' || Math.max(wins, losses) >= (kind === 'wingman' ? 9 : WIN_SCORE);
  function deathmatch(dt) {
    money = 16000;
    for (const old of bots.filter((b) => b.hp <= 0)) {
      if ((old.back = (old.back ?? 3) - dt) > 0) continue;
      scene.remove(old.mesh); old.agent.dispose?.(); bots.splice(bots.indexOf(old), 1);
      addBot(old.team, teamCell(old.team));
      const bot = Object.assign(bots.at(-1), { id: old.id, name: old.name, gun: old.gun, w: old.w, nades: 1 });
      arm(bot, bot.w);
      send(bot, anyCell().pos, 3);
    }
    if (health === 0 && (downFor += dt) > 3) { downFor = 0; health = 100; player.reset(teamCell(team).pos); hooks.onRespawn?.(); }
    const own = teamKills(team); const foe = teamKills(enemySide());
    if (timer <= 0 || Math.max(own, foe) >= 50) {
      if (own >= foe) wins += 1; else losses += 1;
      phase = 'end'; timer = 10;
      hooks.onEvent(own === foe ? 'DRAW' : `${(own > foe ? team : enemySide()).toUpperCase()} WINS DEATHMATCH`);
      hooks.onRoundEnd(own > foe, true);
    }
  }

  // Sidestep left and right during a close fight, turning back at walls and ledges.
  function strafe(bot, dt) {
    const pos = bot.mesh.position;
    bot.strafeFor = (bot.strafeFor || 0) - dt;
    if (bot.strafeFor <= 0) { bot.side = Math.random() < 0.5 ? -1 : 1; bot.strafeFor = 0.4 + Math.random() * 0.8; }
    const yaw = bot.mesh.rotation.y; // side 1 is the bot's right
    const delta = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(bot.side * 2.4 * dt);
    const to = map.resolvePosition(pos, delta, 0.34, 1.8);
    const floor = map.groundHeightAt(to.x, to.z, pos.y);
    if (to.distanceTo(pos) < delta.length() * 0.5 || Math.abs(floor - pos.y) > 0.35) {
      bot.side *= -1; bot.agent.play('idle'); return;
    }
    pos.set(to.x, floor, to.z);
    bot.next = null; // find the path again from the new spot
    bot.agent.play(bot.side > 0 ? 'walk_e' : 'walk_w');
  }

  // Keeps bots from walking inside each other.
  function separate(bot, dt) {
    const pos = bot.mesh.position;
    for (const mate of bots) {
      if (mate === bot || mate.hp <= 0 || mate.team !== bot.team) continue;
      const gap = flat(pos, mate.mesh.position);
      if (gap > 1.1 || Math.abs(pos.y - mate.mesh.position.y) > 1) continue;
      const away = gap > 0.01 ? pos.clone().sub(mate.mesh.position).setY(0).normalize() : new THREE.Vector3(1, 0, 0);
      const to = map.resolvePosition(pos, away.multiplyScalar((1.1 - gap) * 2 * dt), 0.34, 1.8);
      const floor = map.groundHeightAt(to.x, to.z, pos.y);
      if (Math.abs(floor - pos.y) <= 0.35) pos.set(to.x, floor, to.z);
    }
  }

  function updateBot(bot, dt) {
    const pos = bot.mesh.position;
    const eye = pos.clone().setY(pos.y + (bot.crouch ? 1.15 : 1.6));
    const foes = bots.filter((b) => b !== bot && b.team !== bot.team && b.hp > 0)
      .map((b) => ({ bot: b, at: b.mesh.position.clone().setY(b.mesh.position.y + 1.4) }));
    if (bot.team !== team && health > 0) foes.push({ bot: null, at: player.camera.position });
    // Stick with the current target instead of flicking between enemies.
    const rank = (f) => f.at.distanceTo(eye) - (f.bot === bot.target ? 5 : 0);
    foes.sort((a, b) => rank(a) - rank(b));
    // Field of view is about 140 degrees, plus anything very close.
    const inView = (at) => at.distanceTo(eye) < 3 || Math.abs(angleDiff(bot.mesh.rotation.y, yawTo(eye, at))) < 1.22 || (bot.see > 0 && at.distanceTo(eye) < 45 && Math.abs(angleDiff(bot.mesh.rotation.y, yawTo(eye, at))) < 1.8);
    bot.blind = Math.max(0, (bot.blind || 0) - dt);
    // Only three in view are ray-tested, to keep nine bots cheap.
    const foe = bot.blind ? undefined : foes.filter((f) => inView(f.at)).slice(0, 3).find((f) => f.at.distanceTo(eye) < 45 && !hooks.smoked?.(eye, f.at) && !map.castRay(eye, f.at.clone().sub(eye), f.at.distanceTo(eye)));
    // On first contact, sometimes drop into a crouch.
    if (foe && !bot.see) bot.crouch = Math.random() < 0.3;
    if (!foe) bot.crouch = false;
    pose(bot);
    if (foe && bot.see && foe.bot !== bot.target) bot.see = 0.001; // new target, react again
    bot.see = foe ? bot.see + dt : 0;
    bot.cool -= dt;
    if (bot.reloadIn > 0 && (bot.reloadIn -= dt) <= 0) bot.agent.act?.('reload');
    if (foe) {
      bot.target = foe.bot;
      bot.wait = 0;
      bot.lookAt = foe.at.clone().setY(foe.at.y - 1.4); bot.lookFor = 2; bot.lost = true;
      const range = foe.at.distanceTo(eye);
      const react = skill.see * (bot.nerve ?? 1);
      // Noticing takes a moment before the aim starts to move.
      const off = bot.see > react * 0.4 ? turn(bot, yawTo(eye, foe.at), dt, skill.turn) : Math.PI;
      const aimed = off < 0.12;
      const gun = BOT_GUNS[bot.gun];
      if (aimed && bot.nades > 0 && bot.see > react && range > 8 && range < 28 && Math.random() < dt * skill.nade) {
        bot.nades = 0;
        const t = range / 14;
        const v = foe.at.clone().setY(foe.at.y - 1.2).sub(eye).divideScalar(t);
        v.y += 7.5 * t; // cancels gravity over the flight
        hooks.onBotNade?.(eye.clone().addScaledVector(v.clone().normalize(), 0.5), v, bot);
      }
      if (aimed && bot.see > react && bot.cool <= 0) {
        bot.cool = gun.wait * (0.75 + Math.random() * 0.8);
        bot.agent.act?.('shoot');
        bot.shots = (bot.shots || 0) + 1;
        if (bot.shots >= gun.burst) { bot.shots = 0; bot.cool = 2.6; bot.reloadIn = 0.3; }
        hooks.onBotShot(eye, foe.at, bot.gun);
        noise(pos, bot.team);
        // The first shots are less accurate while the aim settles.
        const settle = Math.min(1, 0.6 + (bot.see - react) * 0.5);
        if (Math.random() < Math.max(0.15, 0.7 - range / 60) * skill.acc * settle) {
          const hurt = (gun.hurt[0] + Math.random() * (gun.hurt[1] - gun.hurt[0])) * skill.dmg | 0;
          if (foe.bot) {
            const wallet = wallets.get(bot.id);
            if (damage(foe.bot, hurt * 1.5, pos)) { frag(bot, foe.bot, bot.gun); if (wallet) pay(wallet, 300); }
          }
          else { health = Math.max(0, health - hurt); hooks.onHurt(); if (health === 0) { frag(bot, null, bot.gun); checkRound(); } }
        }
      }
      if (bot.crouch) { bot.agent.play('idle_crouch'); return; }
      if (range < 14) { strafe(bot, dt); return; }
      // At range, stand still to shoot unless there is a bomb to get to.
      if (!bomb) { bot.agent.play('idle'); return; }
    }
    if (bot.work > 0 && !foe) return; // planting or defusing: hold the pose
    const looking = !foe && bot.lookFor > 0;
    if (looking) { bot.lookFor -= dt; turn(bot, yawTo(pos, bot.lookAt), dt, skill.turn * 0.8); }
    // Lost sight of an enemy: sometimes go and check where they were.
    if (!foe && bot.lost) {
      bot.lost = false; bot.target = undefined;
      if (!bomb && Math.random() < 0.5) send(bot, bot.lookAt, 2, true);
    }
    if (!foe && bot.hunt > 0 && (bot.hunt -= dt) <= 0) send(bot, bot.goalAt, 3);
    if (bot.wait > 0) { bot.wait -= dt; bot.agent.play('idle'); return; }
    separate(bot, dt);
    if (!bot.next || flat(pos, bot.next.pos) < 0.2) bot.next = downhill(bot.next ?? nearest(pos), bot.field);
    const left = bot.field.get(bot.next) ?? 0;
    if (kind === 'dm' && !foe && !left) { send(bot, anyCell().pos, 3); return; }
    // Sprint while there is still a long way to go, slow to a run near the goal.
    const sprinting = !foe && !bot.hunt && left > 10;
    const step = bot.next.pos.clone().sub(pos);
    const len = step.length();
    if (len <= 0.2 && !left) {
      // Holding a position: glance around, and now and then shift to a new spot.
      bot.agent.play('idle');
      if (looking || foe) return;
      if ((bot.glanceIn = (bot.glanceIn || 0) - dt) <= 0) {
        const enemy = spawns[bot.team === 't' ? 'ct' : 't'];
        bot.glance = yawTo(pos, enemy) + (Math.random() - 0.5) * 2.4;
        bot.glanceIn = 1.2 + Math.random() * 2.5;
      }
      turn(bot, bot.glance, dt, 2.2);
      if (!bomb && (bot.holdFor -= dt) <= 0) send(bot, bot.goalAt, 5);
      return;
    }
    // A teammate right in front: ease off so the pair does not walk nose to tail.
    const queued = bots.some((m) => m !== bot && m.team === bot.team && m.hp > 0 && flat(pos, m.mesh.position) < 2.2
      && Math.abs(angleDiff(yawTo(pos, bot.next.pos), yawTo(pos, m.mesh.position))) < 0.7);
    if (len > 0.01) {
      const speed = (foe ? 2.2 : sprinting ? 5 : 3.6) * (queued && !bomb ? 0.55 : 1);
      pos.addScaledVector(step, Math.min(1, (speed * dt) / len));
      if (!foe && !looking) {
        // Look a few cells ahead, not at each grid step, so the view stays steady.
        let ahead = bot.next;
        for (let n = 0; n < 4; n += 1) ahead = downhill(ahead, bot.field);
        if (flat(pos, ahead.pos) > 0.2) turn(bot, yawTo(pos, ahead.pos), dt, 3.5);
      }
    }
    // Pick the clip for the travel direction relative to where the bot faces (e = its right).
    const angle = bot.mesh.rotation.y - Math.atan2(step.x, step.z);
    const way = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][(Math.round(angle / (Math.PI / 4)) % 8 + 8) % 8];
    bot.agent.play(`${bot.crouch ? 'crouch' : foe || queued ? 'walk' : 'run'}_${way}`);
  }

  function objective(dt, using) {
    const still = Math.hypot(player.velocity.x, player.velocity.z) < 0.5;
    action = '';
    if (health > 0 && using && still) {
      if (team === 't' && !bomb && siteAt(player.position)) action = 'PLANTING';
      else if (team === 'ct' && bomb && flat(player.position, bomb.pos) < 1.8) action = 'DEFUSING';
    }
    work = action ? work + dt : 0;
    if (action === 'PLANTING' && work >= PLANT_TIME) { plant(player.position, player.yaw + Math.PI); money = Math.min(16000, money + 300); }
    if (action === 'DEFUSING' && work >= DEFUSE_TIME) { money = Math.min(16000, money + 300); hooks.onEvent('BOMB DEFUSED'); win('ct'); return; }
    if (bomb) { // one CT bot defuses, the others cover
      const human = action === 'DEFUSING' || bots.some((b) => b.remote && b.team === 'ct' && b.hp > 0 && b.using && flat(b.mesh.position, bomb.pos) < 1.8);
      const cts = bots.filter((b) => b.team === 'ct' && !b.remote && b.hp > 0);
      const pick = human ? null : cts.includes(bomb.defuser) ? bomb.defuser
        : [...cts].sort((a, b) => flat(a.mesh.position, bomb.pos) - flat(b.mesh.position, bomb.pos))[0] ?? null;
      if (pick !== bomb.defuser) { bomb.defuser = pick; for (const b of cts) { b.work = 0; send(b, bomb.pos, b === pick ? 1.3 : 8); } }
    }
    for (const b of bots) {
      if (b.hp <= 0) continue;
      const p = b.mesh.position;
      const busy = (b.remote ? b.using : !b.see) && (b.team === 't' ? !bomb && siteAt(p) : bomb && flat(p, bomb.pos) < 1.8 && (b.remote || b === bomb.defuser));
      b.work = busy ? (b.work || 0) + dt : 0;
      if (!busy) continue;
      if (!b.remote) b.agent.play('idle_crouch');
      if (b.remote && b.work >= (b.team === 't' ? PLANT_TIME : DEFUSE_TIME)) { net?.reward(); pay(wallets.get(b.id), 300); }
      if (b.team === 't' && b.work >= PLANT_TIME) { plant(p, b.mesh.rotation.y); return; }
      if (b.team === 'ct' && b.work >= DEFUSE_TIME) { hooks.onEvent('BOMB DEFUSED'); win('ct'); return; }
    }
  }

  return {
    bots,
    sites,
    cells,
    siteAt,
    get bomb() { return bomb; },
    get planting() { return action === 'PLANTING' && health > 0 && phase === 'live' ? Math.min(1, work / PLANT_TIME) : 0; },
    get action() { return action && `${action} ${Math.round((work / (action === 'PLANTING' ? PLANT_TIME : DEFUSE_TIME)) * 100)}%`; },
    get mode() { return mode; },
    get phase() { return phase; },
    get money() { return money; },
    get health() { return health; },
    get canBuy() { return mode === 'rounds' && (kind === 'dm' ? health > 0 : phase === 'buy'); },
    get kind() { return kind; },
    scores: () => [...board.values()],
    spend(cost) { if (kind === 'dm') return true; if (money < cost) return false; money -= cost; return true; },
    get team() { return team; },
    get score() { return `${wins} - ${losses}`; },
    reward() { money = Math.min(16000, money + 300); },
    start(next, side = team, type = kind) {
      team = side; kind = duel || next !== 'rounds' ? 'normal' : type; board.clear();
      mode = next; round = wins = losses = 0; money = 800; health = 100;
      if (puppet) { mode = null; return; }
      clearBots();
      wallets.clear();
      trail = [];
      bomb = null; action = '';
      player.reset(home);
      player.frozen = false;
      if (mode === 'rounds') startRound(); else phase = 'free';
    },
    get round() { return round; },
    get serial() { return puppet ? seen : serial; },
    set net(value) { net = value; duel = true; },
    set puppet(id) { puppet = id; },
    join(id, side) {
      const fresh = !humans.has(id);
      humans.set(id, side === 't' ? 't' : 'ct');
      if (fresh && mode === 'rounds') { if (wins || losses) startRound(); else this.start('rounds'); }
    },
    act(id, kind) { const b = bots.find((o) => o.id === id); if (b && b.hp > 0) b.agent.act?.(kind); },
    leave(id) {
      humans.delete(id);
      const i = bots.findIndex((o) => o.id === id);
      if (i >= 0) { scene.remove(bots[i].mesh); bots[i].agent.dispose?.(); bots.splice(i, 1); } // score is kept
      if (duel && !humans.size) { bomb = null; work = 0; action = ''; health = 100; }
    },
    remote(id, m) {
      const b = bots.find((o) => o.id === id);
      if (!b || b.hp <= 0 || m.serial !== serial || phase === 'buy') return;
      const now = performance.now();
      const before = b.mesh.position.clone();
      const moved = checkMove(map, b, m.p, now);
      if (moved) b.mesh.position.fromArray(m.p);
      else if (now - correctedAt > 250) { correctedAt = now; net?.correct(b.mesh.position.toArray()); }
      if (Number.isFinite(m.yaw)) b.mesh.rotation.y = m.yaw;
      b.crouch = m.crouch === true;
      b.using = m.using === true && moved && before.distanceTo(b.mesh.position) < 0.1;
      if (typeof m.w === 'string' && owns(wallets.get(id), m.w.split(':')[0])) { b.w = m.w; arm(b, m.w); }
      pose(b);
    },
    hit(from, target, gun, headshot) {
      const shooter = bots.find((o) => o.id === from);
      if (!shooter?.remote || target !== 'h' || shooter.hp <= 0 || health <= 0 || phase !== 'live') return;
      const amount = checkShot(map, shooter, wallets.get(from), gun, headshot === true, [player.position, ...trail], player.crouching, performance.now());
      if (!amount) { console.warn('anti-cheat: rejected shot from', from, gun); return; }
      this.hurtSelf(amount);
      if (health === 0) { frag(shooter, null, gun, headshot); pay(wallets.get(from), 300); net?.kill(headshot === true); }
    },
    buy(from, item) {
      const wallet = wallets.get(from);
      if (!wallet || !Object.hasOwn(WEAPONS, item)) return;
      const { price, slot } = WEAPONS[item];
      const open = phase === 'buy' || (phase === 'live' && timer > ROUND_TIME - 2); // allows for lag
      const have = slot === 'nade' ? !!wallet.nades[item] : wallet[slot] === item;
      if (!open || have || !['primary', 'secondary', 'nade'].includes(slot) || wallet.money < price) { net?.deny(item); return; }
      wallet.money -= price;
      if (slot === 'nade') wallet.nades[item] = true;
      else wallet[slot] = item;
    },
    nade(from, p, v, type) {
      const b = bots.find((o) => o.id === from);
      const wallet = wallets.get(from);
      if (!b?.remote || b.hp <= 0 || phase !== 'live' || !(wallet && Object.hasOwn(wallet.nades, type)) || !checkThrow(b, p, v)) return false;
      delete wallet.nades[type];
      return true;
    },
    // Damage from the joiner's grenade, worked out on the host.
    blast(from, self, foe) {
      const b = bots.find((o) => o.id === from);
      if (!b || phase !== 'live') return;
      if (foe && health > 0) {
        this.hurtSelf(foe);
        if (health === 0) { pay(wallets.get(from), 300); net?.kill(false); }
      }
      if (self && b.hp > 0) damage(b, self);
    },
    correct(p) { player.position.fromArray(p); player.velocity.set(0, 0, 0); },
    snapshot(yaw, w) {
      const score = team === 'ct' ? { ct: wins, t: losses } : { t: wins, ct: losses };
      const mine = { id: 'h', w, team, p: player.position.toArray(), yaw, hp: health, crouch: player.crouching, work: action ? work : 0 };
      return { serial, round, phase, timer, score, bomb: bomb && { p: bomb.pos.toArray(), yaw: bomb.yaw, site: bomb.site, fuse: bomb.fuse },
        actors: [mine, ...bots.map((b) => ({ money: b.remote ? wallets.get(b.id)?.money : undefined, w: b.w, id: b.id, team: b.team, p: b.mesh.position.toArray(), yaw: b.mesh.rotation.y, hp: b.hp, crouch: b.crouch, work: b.work || 0 }))] };
    },
    apply(s) {
      const me = s.actors.find((a) => a.id === puppet);
      if (!me) return; // the host has not added us yet
      team = me.team;
      const fresh = s.serial !== seen || mode !== 'rounds';
      seen = s.serial;
      const was = phase;
      mode = 'rounds'; round = s.round; phase = s.phase; timer = s.timer;
      wins = s.score[team]; losses = s.score[enemySide()];
      bomb = s.bomb && { pos: new THREE.Vector3().fromArray(s.bomb.p), yaw: s.bomb.yaw, site: s.bomb.site, fuse: s.bomb.fuse };
      if (fresh) {
        if (s.round === 1) money = 800; // new match
        clearBots();
        player.reset(me ? new THREE.Vector3().fromArray(me.p) : spawns[team]);
        if (team === 'ct') player.yaw = Math.PI;
        health = me ? me.hp : 0;
        hooks.onRoundStart();
      }
      for (const a of s.actors) {
        if (a.id === puppet) continue;
        let b = bots.find((o) => o.id === a.id);
        if (!b) {
          addBot(a.team, { pos: new THREE.Vector3().fromArray(a.p) });
          b = Object.assign(bots.at(-1), { id: a.id, goal: new THREE.Vector3().fromArray(a.p) });
        }
        if (b.hp > 0 && a.hp <= 0) b.agent.play('death_chest_a');
        b.hp = a.hp; b.crouch = a.crouch; 
        // A body stays where it fell while its owner spectates.
        if (a.hp > 0) { b.mesh.rotation.y = a.yaw; b.goal.fromArray(a.p); }
        pose(b);
        arm(b, a.w);
        if (a.hp > 0 && a.hp < (b.seen ?? 100)) b.agent.act?.('flinch');
        b.seen = a.hp; b.work = a.work;
      }
      const hp = me ? me.hp : 0;
      if (hp < health) hooks.onHurt();
      health = hp;
      work = me?.work || 0;
      action = work ? (team === 't' ? 'PLANTING' : 'DEFUSING') : '';
      player.frozen = phase === 'buy' && health > 0;
      if (was !== phase && phase === 'live') hooks.onLive();
      if (was === 'live' && phase === 'end') {
        const won = wins > (this.lastWins ?? 0);
        money = Math.min(16000, money + (won ? 3250 : 1900));
        hooks.onRoundEnd(won, wins >= WIN_SCORE || losses >= WIN_SCORE);
      }
      if (phase !== 'end') this.lastWins = wins;
      if (Number.isFinite(me.money)) money = me.money; // the host keeps the wallet
    },
    damage(bot, amount, headshot = false, gun = '') {
      if (puppet) {
        // The host answers with a "kill" message if this shot was lethal.
        if (phase === 'live' && bot.hp > 0) net.hit(bot.id, gun, headshot);
        return false;
      }
      const killed = damage(bot, amount, player.position);
      if (killed) frag(null, bot, gun, headshot);
      if (killed) money = Math.min(16000, money + 300);
      return killed;
    },
    noise() { if (!puppet && phase === 'live') noise(player.position, team); },
    // A bot's grenade. victim null is the local player; self damage is not counted.
    botBlast(by, victim, amount) {
      if (phase !== 'live' || !amount) return;
      if (victim) { if (damage(victim, amount, by.mesh.position)) frag(by, victim, 'hegrenade'); }
      else if (health > 0) { this.hurtSelf(amount); if (health === 0) frag(by, null, 'hegrenade'); }
    },
    hurtSelf(amount) {
      if (puppet) return; // the host decides all damage
      if (mode !== 'rounds' || phase !== 'live' || health === 0) return;
      health = Math.max(0, health - amount);
      hooks.onHurt();
      if (health === 0) checkRound();
    },
    update(dt, using = false) {
      if (mode !== 'rounds') return;
      if (puppet) {
        for (const b of bots) {
          const p = b.mesh.position; const x = p.x; const z = p.z;
          p.lerp(b.goal, Math.min(1, dt * 15));
          animate(b, p.x - x, p.z - z, dt, b.goal.y - p.y > 0.05 ? (b.goal.y - p.y) * 4 * dt : 0);
          b.agent.work?.(b.hp > 0 && b.work > 0 && phase === 'live' ? (b.team === 't' ? 'plant' : 'defuse') : null);
          b.agent.update(dt);
        }
        beep -= dt;
        if (bomb && phase === 'live' && beep <= 0) { beep = Math.max(0.15, bomb.fuse / 30); hooks.onBeep(); }
        return;
      }
      if (duel && (trailIn -= dt) <= 0) { trailIn = 0.1; trail = [player.position.clone(), ...trail].slice(0, 6); }
      for (const b of bots) {
        if (b.remote) animate(b, b.mesh.position.x - (b.px ?? b.mesh.position.x), b.mesh.position.z - (b.pz ?? b.mesh.position.z), dt, b.mesh.position.y - (b.py ?? b.mesh.position.y));
        else if (phase !== 'live' && b.hp > 0) b.agent.play('idle');
        // Bots fiddle with their guns while waiting for the round to start.
        if (!b.remote && phase === 'buy' && b.hp > 0 && Math.random() < dt * 0.15) b.agent.act?.('inspect');
        b.agent.work?.(b.hp > 0 && b.work > 0 && phase === 'live' ? (b.team === 't' ? 'plant' : 'defuse') : null);
        b.px = b.mesh.position.x; b.py = b.mesh.position.y; b.pz = b.mesh.position.z;
        b.agent.update(dt);
      }
      // A duel waits for the second player; you can walk around meanwhile.
      if (duel && !humans.size) { player.frozen = false; return; }
      timer -= dt;
      if (phase === 'buy' && timer <= 0) { phase = 'live'; timer = ROUND_TIME; player.frozen = false; for (const b of bots) if (b.remote) resetTracking(b, performance.now()); hooks.onLive(); }
      else if (phase === 'live') {
        for (const bot of bots) if (!bot.remote && bot.hp > 0 && phase === 'live') updateBot(bot, dt);
        if (kind === 'dm') { deathmatch(dt); return; }
        if (phase === 'live') objective(dt, using);
        if (phase !== 'live') return;
        if (!bomb) { if (timer <= 0) win('ct'); return; }
        bomb.fuse -= dt; beep -= dt;
        if (beep <= 0) { beep = Math.max(0.15, bomb.fuse / 30); hooks.onBeep(); }
        if (bomb.fuse <= 0) {
          if (health > 0 && player.position.distanceTo(bomb.pos) < 12) { health = 0; hooks.onHurt(); }
          for (const b of bots) if (b.hp > 0 && b.mesh.position.distanceTo(bomb.pos) < 12) { b.hp = 0; b.agent.play('death_chest_a'); }
          hooks.onEvent('BOMB EXPLODED'); win('t');
        }
      } else if (phase === 'end' && timer <= 0) {
        if (over()) this.start('rounds'); else startRound();
      }
    },
    label() {
      if (mode !== 'rounds') return 'FREEROAM';
      if (kind === 'dm') { const s = Math.max(0, Math.ceil(timer)); return `DEATHMATCH // ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} // FIRST TO 50 // CT ${teamKills('ct')} - ${teamKills('t')} T // YOU: ${team.toUpperCase()}`; }
      if (duel && !puppet && !humans.size) return 'WAITING FOR OPPONENT';
      const t = Math.max(0, Math.ceil(bomb && phase === 'live' ? bomb.fuse : timer));
      return `ROUND ${round} // ${bomb && phase === 'live' ? `BOMB ${bomb.site}` : phase.toUpperCase()} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} // ${wins}-${losses} // ${team.toUpperCase()} ${alive(team).length + (health > 0 ? 1 : 0)} vs ${alive(enemySide()).length} // $${money}`;
    },
  };
}
