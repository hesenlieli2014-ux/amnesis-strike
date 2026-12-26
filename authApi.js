// Shared Google Sign-In API for the dev server (vite.config.js) and the
// production server (server.js). Handles session cookies and user data.
import { openUsers, EMPTY_USER } from './users.js';
import crypto from 'node:crypto';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? '';
const users = openUsers();
const sessions = new Map();
const SESSION_COOKIE = 'amnesis_session';
const SESSION_MAX_AGE = 30 * 24 * 60 * 60 * 1000; // 30 days

function createSession(user) {
  const sid = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, { userId: user.id, googleId: user.googleId, email: user.email, name: user.name, picture: user.picture, createdAt: Date.now() });
  return sid;
}

function getSession(req) {
  const cookie = req.headers.cookie;
  if (!cookie) return null;
  const match = cookie.match(/(?:^|; )amnesis_session=([^;]+)/);
  if (!match) return null;
  return sessions.get(match[1]) || null;
}

function destroySession(req) {
  const cookie = req.headers.cookie;
  if (!cookie) return;
  const match = cookie.match(/(?:^|; )amnesis_session=([^;]+)/);
  if (match) sessions.delete(match[1]);
}

const readBody = (req, limit) => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > limit) req.destroy();
  });
  req.on('end', () => {
    try { resolve(JSON.parse(body)); } catch { reject(Object.assign(new Error('The request could not be read.'), { status: 400 })); }
  });
  req.on('error', reject);
});

async function verifyGoogleIdToken(idToken) {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Invalid Google ID token.');
  if (data.aud !== GOOGLE_CLIENT_ID) throw new Error('Google token audience mismatch.');
  if (data.iss !== 'accounts.google.com' && data.iss !== 'https://accounts.google.com') throw new Error('Invalid token issuer.');
  if (data.exp && Date.now() >= Number(data.exp) * 1000) throw new Error('Google ID token has expired.');
  return {
    googleId: data.sub,
    email: data.email,
    name: data.name,
    picture: data.picture,
    emailVerified: data.email_verified === 'true',
  };
}

const sendJson = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

export function authMiddleware() {
  return async (req, res, next) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    if (!pathname.startsWith('/auth/') && !pathname.startsWith('/api/user/')) return next();

    const session = getSession(req);

    // GET /auth/me — current signed-in user (or 401)
    if (pathname === '/auth/me' && req.method === 'GET') {
      if (!session) return sendJson(res, 401, { error: 'Not signed in.' });
      const user = users.get(session.userId);
      if (!user) return sendJson(res, 401, { error: 'User not found.' });
      return sendJson(res, 200, {
        id: user.id, googleId: user.googleId, email: user.email, name: user.name, picture: user.picture,
        stats: user.stats, loadout: user.loadout, credits: user.credits,
      });
    }

    // POST /auth/google/login — verify a Google ID token and create a session
    if (pathname === '/auth/google/login' && req.method === 'POST') {
      if (!GOOGLE_CLIENT_ID) return sendJson(res, 500, { error: 'Google login is not configured on the server.' });
      let body;
      try { body = await readBody(req, 6000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
      const { idToken } = body;
      if (!idToken) return sendJson(res, 400, { error: 'Missing Google ID token.' });
      try {
        const profile = await verifyGoogleIdToken(idToken);
        let user = users.findByGoogleId(profile.googleId);
        if (!user) {
          user = users.create({ googleId: profile.googleId, email: profile.email, name: profile.name, picture: profile.picture });
        } else {
          if (user.email !== profile.email || user.name !== profile.name || user.picture !== profile.picture) {
            user.email = profile.email; user.name = profile.name; user.picture = profile.picture; user.updatedAt = Date.now();
            users.set(user.id, user);
          }
        }
        const sid = createSession(user);
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Set-Cookie': `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`,
        });
        res.end(JSON.stringify({ ok: true, user: { id: user.id, email: user.email, name: user.name, picture: user.picture, stats: user.stats, loadout: user.loadout, credits: user.credits } }));
      } catch (err) {
        return sendJson(res, 401, { error: err.message });
      }
      return;
    }

    // POST /auth/logout — clear the session cookie
    if (pathname === '/auth/logout' && req.method === 'POST') {
      destroySession(req);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // ---- User game data (requires a session) ----
    if (!session) return sendJson(res, 401, { error: 'Not signed in.' });

    if (pathname === '/api/user/stats' && req.method === 'GET') {
      const id = url.searchParams.get('id');
      const user = users.get(id);
      if (!user || user.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      return sendJson(res, 200, { stats: user.stats, loadout: user.loadout, credits: user.credits });
    }

    if (pathname === '/api/user/stats' && req.method === 'POST') {
      let body;
      try { body = await readBody(req, 2000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
      if (body.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      const user = users.updateStats(session.userId, body.stats);
      if (!user) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { ok: true, stats: user.stats });
    }

    if (pathname === '/api/user/loadout' && req.method === 'POST') {
      let body;
      try { body = await readBody(req, 2000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
      if (body.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      const user = users.updateLoadout(session.userId, body.loadout);
      if (!user) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { ok: true, loadout: user.loadout });
    }

    if (pathname === '/api/user/credits' && req.method === 'POST') {
      let body;
      try { body = await readBody(req, 2000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
      if (body.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      if (!Number.isInteger(body.amount) || body.amount < 1 || body.amount > 100000) return sendJson(res, 400, { error: 'Invalid credit amount.' });
      const user = users.addCredits(session.userId, body.amount);
      if (!user) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { ok: true, credits: user.credits });
    }

    if (pathname === '/api/user/credits/set' && req.method === 'POST') {
      let body;
      try { body = await readBody(req, 2000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
      if (body.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      if (!Number.isInteger(body.amount) || body.amount < 0) return sendJson(res, 400, { error: 'Invalid credit amount.' });
      const user = users.setCredits(session.userId, body.amount);
      if (!user) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { ok: true, credits: user.credits });
    }

    if (pathname === '/api/user/skins' && req.method === 'GET') {
      const id = url.searchParams.get('id');
      const user = users.get(id);
      if (!user || user.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      return sendJson(res, 200, { skins: user.skins || EMPTY_USER.skins });
    }

    if (pathname === '/api/user/skins' && req.method === 'POST') {
      let body;
      try { body = await readBody(req, 4000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
      if (body.id !== session.userId) return sendJson(res, 403, { error: 'Forbidden.' });
      const user = users.setSkins(session.userId, body.skins);
      if (!user) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { ok: true, skins: user.skins });
    }

    return sendJson(res, 404, { error: 'Auth endpoint not found.' });
  };
}

export { GOOGLE_CLIENT_ID, users, sessions, getSession, createSession, destroySession, verifyGoogleIdToken, sendJson };
