// Shared sign-in (Firebase) API for the dev server (vite.config.js) and the
// production server (server.js). Handles session cookies and user data.
import { users, auth, isConfigured } from './users.js';
import { event, spend, claim } from './rewards.js';
import { cleanNick } from './src/game/nickname.js';

const SESSION_COOKIE = 'amnesis_session';
const SESSION_MAX_AGE = 14 * 24 * 60 * 60 * 1000; // 14 days is Firebase's maximum

// The session is a signed Firebase cookie, so it still works after a restart.
async function getSession(req) {
  const match = req.headers.cookie?.match(/(?:^|; )amnesis_session=([^;]+)/);
  if (!match) return null;
  try { return { userId: (await auth().verifySessionCookie(match[1])).uid }; } catch { return null; }
}

function cookie(req, value, maxAgeMs) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeMs / 1000}${secure}`;
}

const publicUser = ({ id, shortId, nick, email, name, picture, stats, loadout, credits, skins }) =>
  ({ id, shortId, nick, email, name, picture, stats, loadout, credits, skins });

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

const sendJson = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  if (!isConfigured()) return sendJson(res, pathname === '/auth/me' ? 401 : 500, { error: 'Sign-in is not configured on the server.' });

  // POST /auth/google/login: verify a Firebase ID token and start a session
  if (pathname === '/auth/google/login' && req.method === 'POST') {
    let body;
    try { body = await readBody(req, 6000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
    let token, session;
    try {
      token = await auth().verifyIdToken(body.idToken);
      session = await auth().createSessionCookie(body.idToken, { expiresIn: SESSION_MAX_AGE });
    } catch (err) {
      console.error('Sign-in rejected:', err.message);
      return sendJson(res, 401, { error: 'Could not verify the Google sign-in.' });
    }
    const user = await users.signIn(token.uid, { email: token.email ?? '', name: token.name ?? '', picture: token.picture ?? '' });
    res.setHeader('Set-Cookie', cookie(req, session, SESSION_MAX_AGE));
    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }

  if (pathname === '/auth/logout' && req.method === 'POST') {
    res.setHeader('Set-Cookie', cookie(req, '', 0));
    return sendJson(res, 200, { ok: true });
  }

  const session = await getSession(req);
  if (!session) return sendJson(res, 401, { error: 'Not signed in.' });
  const id = session.userId;
  const user = await users.get(id);
  if (!user) return sendJson(res, 401, { error: 'User not found.' });

  if (pathname === '/auth/me' && req.method === 'GET') return sendJson(res, 200, publicUser(user));

  if (req.method === 'GET') {
    if (url.searchParams.get('id') !== id) return sendJson(res, 403, { error: 'Forbidden.' });
    if (pathname === '/api/user/stats') return sendJson(res, 200, { stats: user.stats, loadout: user.loadout, credits: user.credits });
    if (pathname === '/api/user/skins') return sendJson(res, 200, { skins: user.skins });
  }

  if (req.method === 'POST') {
    let body;
    try { body = await readBody(req, 4000); } catch { return sendJson(res, 400, { error: 'Bad request.' }); }
    if (body.id !== id) return sendJson(res, 403, { error: 'Forbidden.' });
    const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const amount = body.amount;
    let saved;
    if (pathname === '/api/user/event') {
      const result = await event(id, body.key);
      return sendJson(res, 200, { ...publicUser(result.user), messages: result.messages });
    }
    if (pathname === '/api/user/claim') return sendJson(res, 200, publicUser(await claim(id)));
    if (pathname === '/api/user/skins') {
      const done = isObject(body.skins) && await spend(id, body.skins);
      return done ? sendJson(res, 200, publicUser(done)) : sendJson(res, 400, { error: 'That change is not allowed.' });
    }
    if (pathname === '/api/user/nick') {
      const nick = cleanNick(body.nick);
      if (!nick) return sendJson(res, 400, { error: 'Use 3-16 letters or numbers, and no rude or reserved words.' });
      saved = await users.update(id, { nick });
    }
    else if (pathname === '/api/user/loadout' && isObject(body.loadout)) saved = await users.update(id, { loadout: body.loadout });
    else return sendJson(res, 400, { error: 'Bad request.' });
    return sendJson(res, 200, { ok: true, ...publicUser(saved) });
  }

  return sendJson(res, 404, { error: 'Auth endpoint not found.' });
}

export function authMiddleware() {
  return async (req, res, next) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (!pathname.startsWith('/auth/') && !pathname.startsWith('/api/user/')) return next();
    try { await handle(req, res); } catch (err) {
      console.error('Auth error:', err);
      sendJson(res, 503, { error: 'Auth service is not answering. Try again.' });
    }
  };
}

export { sendJson };
