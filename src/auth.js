// Google sign-in through Firebase. The server turns the Firebase ID token into
// a session cookie. When no one is signed in, localStorage is used as before.
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut, inMemoryPersistence, initializeAuth, browserPopupRedirectResolver } from 'firebase/auth';

const app = initializeApp({
  apiKey: 'AIzaSyBdbCTqE0BTJ1xcWFLZQ9O5JS8kjC7AC30',
  authDomain: 'amnesis-strike.firebaseapp.com',
  projectId: 'amnesis-strike',
  storageBucket: 'amnesis-strike.firebasestorage.app',
  messagingSenderId: '481913590998',
  appId: '1:481913590998:web:19c3c48691477c422c6577',
});
const firebaseAuth = initializeAuth(app, { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
const listeners = [];   // each gets (user: User | null)
let currentUser = null;

export const User = {
  id: '', googleId: '', email: '', name: '', picture: '',
  stats: { kills: 0, deaths: 0, heads: 0 },
  loadout: { primary: 'ak47', secondary: 'usps' },
  credits: 1000,
};

function setUser(user) {
  currentUser = user;
  Object.assign(User, user ?? { id: '', googleId: '', email: '', name: '', picture: '', stats: { kills: 0, deaths: 0, heads: 0 }, loadout: { primary: 'ak47', secondary: 'usps' }, credits: 1000 });
  listeners.forEach((listener) => listener(currentUser));
}

export function isLoggedIn() { return !!currentUser; }
export function getUser() { return currentUser; }
export function onAuthChange(callback) { listeners.push(callback); callback(currentUser); }

// Call once from the page that should offer Google sign-in (index.html).
// Restore an existing session from the cookie (used by game.html and index.html).
export async function restoreSession() {
  try {
    const res = await fetch('/auth/me', { credentials: 'include', cache: 'no-store' });
    if (res.ok) {
      const user = await res.json();
      setUser(user);
      return user;
    }
  } catch { /* offline or server down; stay logged out */ }
  return null;
}

export async function initGoogleSignIn(buttonContainer) {
  if (buttonContainer) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Sign in with Google' });
    button.onclick = signIn;
    buttonContainer.replaceChildren(button);
  }
  await restoreSession();
}

async function signIn() {
  try {
    const result = await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
    const res = await fetch('/auth/google/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: await result.user.getIdToken() }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Google sign-in failed.');
    setUser(data.user);
  } catch (err) {
    console.error('Google sign-in error:', err);
    if (err.code !== 'auth/popup-closed-by-user') alert(err.message || 'Could not sign in with Google.');
  }
}

export async function signOut() {
  try {
    await fetch('/auth/logout', { method: 'POST', credentials: 'include', cache: 'no-store' });
    await firebaseSignOut(firebaseAuth);
  } catch { /* best effort */ }
  setUser(null);
}

// ---------- Server-backed game data (used when signed in) ----------

export async function fetchUserStats() {
  if (!currentUser) return null;
  const res = await fetch(`/api/user/stats?id=${encodeURIComponent(currentUser.id)}`, { credentials: 'include', cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

export async function saveUserStats(stats) {
  if (!currentUser) return false;
  currentUser.stats = { ...stats };
  const res = await fetch(`/api/user/stats`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, stats }),
  });
  return res.ok;
}

// Sends something to the server and takes over the stats and credits it answers with.
export async function sync(path, extra = {}) {
  const res = await fetch(`/api/user/${path}`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, ...extra }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not save.');
  Object.assign(currentUser, { stats: data.stats, skins: data.skins });
  return data;
}

export async function saveNick(nick) {
  if (!currentUser) throw new Error('Sign in to choose a name.');
  const res = await fetch('/api/user/nick', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, nick }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not save the name.');
  setUser({ ...currentUser, nick: data.nick });
}

export async function saveUserLoadout(loadout) {
  if (!currentUser) return false;
  currentUser.loadout = { ...loadout };
  const res = await fetch(`/api/user/loadout`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, loadout }),
  });
  return res.ok;
}

export async function addUserCredits(amount) {
  if (!currentUser || !amount) return currentUser;
  const res = await fetch(`/api/user/credits`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, amount }),
  });
  if (!res.ok) return currentUser;
  const data = await res.json();
  setUser({ ...currentUser, credits: data.credits });
  return data;
}

export async function setUserCredits(amount) {
  if (!currentUser) return currentUser;
  const res = await fetch(`/api/user/credits/set`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, amount }),
  });
  if (!res.ok) return currentUser;
  const data = await res.json();
  setUser({ ...currentUser, credits: data.credits });
  return data;
}
