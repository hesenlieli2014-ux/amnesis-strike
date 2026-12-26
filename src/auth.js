// Google Sign-In (registration + login) for Amnesis Strike.
// Uses Google Identity Services: a "Sign in with Google" button returns an ID
// token, which the server verifies and turns into a session cookie.
// When no one is signed in, everything keeps using localStorage as before.
const CLIENT_ID = '962853172079-021emp0rm8se08foi4etln1938vgoviv.apps.googleusercontent.com';
let gsiReady = false;
let onAuthState = () => {};   // (user: User | null)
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
  onAuthState(currentUser);
}

export function isLoggedIn() { return !!currentUser; }
export function getUser() { return currentUser; }
export function onAuthChange(callback) { onAuthState = callback; if (currentUser) callback(currentUser); }

// Call once from the page that should offer Google sign-in (index.html).
// Restore an existing session from the cookie (used by game.html and index.html).
export async function restoreSession() {
  try {
    const res = await fetch('/auth/me', { credentials: 'include', cache: 'no-store' });
    if (res.ok) {
      const user = await res.json();
      setUser({ id: user.id, googleId: user.googleId, email: user.email, name: user.name, picture: user.picture, stats: user.stats, loadout: user.loadout, credits: user.credits });
      return user;
    }
  } catch { /* offline or server down; stay logged out */ }
  return null;
}

export async function initGoogleSignIn(buttonContainer, options = {}) {
  if (typeof google === 'undefined' || !google.accounts?.id) {
    throw new Error('Google Identity Services script did not load.');
  }

  google.accounts.id.initialize({
    client_id: CLIENT_ID,
    callback: (response) => handleGoogleCredential(response.credential),
    auto_select: false,
    cancel_on_tap_outside: false,
    context: 'signin',
    ue: options.ue ?? 'signin',
  });

  if (buttonContainer) {
    buttonContainer.innerHTML = '';
    google.accounts.id.renderButton(buttonContainer, {
      theme: options.theme ?? 'outline',
      size: options.size ?? 'large',
      width: options.width ?? '100%',
      text: options.text ?? 'continue_with',
      shape: options.shape ?? 'rectangular',
      logo_alignment: 'center',
    });
  }

  gsiReady = true;
  await restoreSession();
}

async function handleGoogleCredential(idToken) {
  try {
    const res = await fetch('/auth/google/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Google sign-in failed.');
    setUser(data.user);
  } catch (err) {
    console.error('Google sign-in error:', err);
    alert(err.message || 'Could not sign in with Google.');
  }
}

export async function signOut() {
  try {
    await fetch('/auth/logout', { method: 'POST', credentials: 'include', cache: 'no-store' });
  } catch { /* best effort */ }
  // Also revoke the Google session on the client so the button doesn't re-sign-in.
  if (typeof google !== 'undefined' && google.accounts?.id) {
    try { google.accounts.id.disableAutoSelect(); } catch {}
  }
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
  const res = await fetch(`/api/user/stats`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: currentUser.id, stats }),
  });
  return res.ok;
}

export async function saveUserLoadout(loadout) {
  if (!currentUser) return false;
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
