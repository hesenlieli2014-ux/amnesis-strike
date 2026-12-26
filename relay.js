import { WebSocketServer } from 'ws';

// What each side may send. Anything else is dropped, so a joiner cannot pose as the host.
const FROM_HOST = new Set(['lobby', 'snap', 'event', 'shot', 'nade', 'act', 'reward', 'kill', 'correct', 'deny', 'chat', 'name']);
const FROM_GUEST = new Set(['hello', 'pick', 'join', 'state', 'hit', 'buy', 'act', 'shot', 'nade', 'chat', 'name']);

// Room relay on /mp. The first player in a room hosts; everyone else talks to the host.
export function attachRelay(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 });
  const rooms = new Map();
  let next = 1;
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/mp') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => {}); // oversized or broken frames close this socket only
      const clean = (key) => (url.searchParams.get(key) || '').replace(/[^\w-]/g, '').slice(0, 24);
      if (url.searchParams.has('list')) {
        ws.send(JSON.stringify([...rooms].filter(([, r]) => r.host).map(([c, r]) => ({ code: c, map: r.map, players: r.all.size }))));
        return ws.close();
      }
      const code = clean('room').slice(0, 8);
      if (!rooms.has(code)) rooms.set(code, { host: null, all: new Map() });
      const room = rooms.get(code);
      if (room.all.size >= 2) return ws.close(4000, 'full');
      const id = `p${next++}`;
      const host = () => room.all.get(room.host);
      const isHost = url.searchParams.get('host') === '1' && !room.host;
      if (!isHost && !room.host && room.all.size) return ws.close(4000, 'full');
      room.all.set(id, ws);
      if (isHost) { room.host = id; room.map = clean('map'); }
      const send = (to, msg) => to?.readyState === 1 && to.send(JSON.stringify(msg));
      send(ws, { k: 'welcome', id, host: isHost, waiting: !room.host });
      if (isHost) for (const other of room.all.values()) if (other !== ws) send(other, { k: 'hosthere' });
      let tokens = 300; let filled = Date.now(); // flood limit: 100 messages a second
      ws.on('message', (data) => {
        const now = Date.now();
        tokens = Math.min(300, tokens + (now - filled) / 10);
        filled = now;
        if (tokens < 1) return;
        tokens -= 1;
        let msg;
        try { msg = JSON.parse(data); } catch { return; }
        if (!msg || typeof msg !== 'object') return;
        if (!(room.host === id ? FROM_HOST : FROM_GUEST).has(msg.k)) return;
        if (msg.k === 'pick' && msg.team !== 'ct' && msg.team !== 't') return;
        if (room.host !== id) send(host(), { ...msg, from: id });
        else for (const other of room.all.values()) if (other !== ws) send(other, msg);
      });
      ws.on('close', () => {
        room.all.delete(id);
        if (room.host === id) { for (const other of room.all.values()) other.close(4001, 'host left'); if (rooms.get(code) === room) rooms.delete(code); }
        else if (room.all.size) send(host(), { k: 'left', from: id });
        else if (rooms.get(code) === room) rooms.delete(code); // a new room may reuse the code
      });
    });
  });
}
