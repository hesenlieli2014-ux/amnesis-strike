// Host-authoritative multiplayer: the host runs the match, joiners mirror its snapshots.
export function createNet(room, { match, player, camera, THREE, mapId, hooks }) {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/mp?room=${encodeURIComponent(room)}${new URLSearchParams(location.search).get('host') ? '&host=1' : ''}&map=${encodeURIComponent(mapId)}`);
  const send = (msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
  const forward = new THREE.Vector3();
  const facing = () => { camera.getWorldDirection(forward); return Math.atan2(forward.x, forward.z); };
  let id = null; let host = false; let joined = null; let last = 0;
  // Which side each of the two players holds. The host keeps the real copy.
  const lobby = { host: null, guest: null };
  const other = (side) => (side === 'ct' ? 't' : 'ct');
  const sendName = () => send({ k: 'name', name: hooks.myName() });
  const share = () => { sendName(); send({ k: 'lobby', ...lobby, map: mapId }); hooks.lobby(); };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.k === 'welcome') {
      ({ id, host } = m);
      if (!host) { match.puppet = id; send({ k: 'hello' }); sendName(); }
      hooks.lobby();
      hooks.status(host ? `ROOM ${room} // YOU HOST` : m.waiting ? `ROOM ${room} // WAITING FOR HOST. CHECK THE CODE` : `ROOM ${room} // JOINED`);
    } else if (m.k === 'name') { hooks.name(m.name);
    } else if (m.k === 'chat') { hooks.chat(m.text);
    } else if (m.k === 'shot') {
      hooks.shot(m.a, m.b, m.gun);
    } else if (m.k === 'nade') { if (!host) hooks.nade(m.p, m.v, undefined, m.t); else if (match.nade(m.from, m.p, m.v, m.t)) hooks.nade(m.p, m.v, m.from, m.t);
    } else if (m.k === 'correct') { match.correct(m.p);
    } else if (m.k === 'deny') { hooks.denied(m.item);
    } else if (m.k === 'hosthere') { send({ k: 'hello' }); sendName(); hooks.status(`ROOM ${room} // JOINED`);
    } else if (m.k === 'reward') { match.reward();
    } else if (m.k === 'kill') { match.reward(); hooks.kill(m.head);
    } else if (m.k === 'act') {
      if (['shoot', 'reload', 'inspect'].includes(m.kind)) match.act(host ? m.from : 'h', m.kind);
    } else if (host) {
      if (m.k === 'hello') share();
      else if (m.k === 'pick') { lobby.guest = m.team === lobby.host ? other(m.team) : m.team; share(); }
      else if (m.k === 'join') match.join(m.from, other(lobby.host)); // never the host's side
      else if (m.k === 'left') { lobby.guest = null; hooks.lobby(); match.leave(m.from); }
      else if (m.k === 'state') match.remote(m.from, m);
      else if (m.k === 'hit') match.hit(m.from, m.target, m.gun, m.head);
      else if (m.k === 'buy') match.buy(m.from, m.item);
    } else if (m.k === 'lobby') {
      if (m.map && m.map !== mapId) { ws.onclose = null; ws.close(); hooks.map(m.map); return; }
      Object.assign(lobby, { host: m.host, guest: m.guest }); hooks.lobby();
    } else if (m.k === 'snap') { if (joined) match.apply(m); }
    else if (m.k === 'event') hooks.event(m.text);
  };
  ws.onclose = (e) => {
    player.releaseLock(); // otherwise the leave-page prompt blocks the redirect
    hooks.status(e.code === 4000 ? 'ROOM IS FULL' : e.code === 4001 ? 'HOST LEFT. BACK TO MENU...' : 'DISCONNECTED. BACK TO MENU...');
    setTimeout(() => { location.href = 'index.html'; }, 3500);
  };
  return {
    get host() { return host; },
    get ready() { return Boolean(id) && ws.readyState === 1; },
    lobby,
    sendName,
    // False if that side belongs to the other player.
    pick(side) {
      if (host) {
        if (side === lobby.guest) return false;
        lobby.host = side; share();
      } else {
        if (!lobby.host || side === lobby.host) return false;
        lobby.guest = side; send({ k: 'pick', team: side }); hooks.lobby();
      }
      return true;
    },
    join(team) { joined = team; if (!host) send({ k: 'join', team }); },
    hit(target, gun, head) { send({ k: 'hit', target, gun, head }); },
    chat(text) { send({ k: 'chat', text }); },
    buy(item) { if (!host) send({ k: 'buy', item }); },
    correct(p) { send({ k: 'correct', p }); },
    deny(item) { send({ k: 'deny', item }); },
    kill(head) { send({ k: 'kill', head }); },
    act(kind) { send({ k: 'act', kind }); },
    event(text) { if (host) send({ k: 'event', text }); },
    shot(a, b, gun) { send({ k: 'shot', a: a.toArray(), b: b.toArray(), gun }); },
    nade(p, v, t) { send({ k: 'nade', t, p: p.toArray(), v: v.toArray() }); },
    reward() { send({ k: 'reward' }); },
    update() {
      const now = performance.now();
      if (now - last < 50 || !id) return;
      last = now;
      if (host) { if (match.mode === 'rounds') send({ k: 'snap', ...match.snapshot(facing(), hooks.weapon()) }); }
      else if (joined) send({ k: 'state', serial: match.serial, w: hooks.weapon(), p: player.position.toArray(), yaw: facing(), crouch: player.crouching, using: player.locked && player.keys.has('KeyE') && Math.hypot(player.velocity.x, player.velocity.z) < 0.5 });
    },
  };
}
