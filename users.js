// Signed-in players, kept in Firestore so data survives restarts and redeploys.
// Needs FIREBASE_SERVICE_ACCOUNT: the whole service account JSON file as one value.
import { fileURLToPath } from 'node:url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

try { process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url))); } catch { /* not there */ }

export const isConfigured = () => !!process.env.FIREBASE_SERVICE_ACCOUNT;

function app() {
  return getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
}
export const auth = () => getAuth(app());
const doc = (id) => getFirestore(app()).collection('users').doc(id);

const newUser = () => ({
  stats: { kills: 0, deaths: 0, heads: 0 },
  loadout: { primary: 'ak47', secondary: 'usps' },
  credits: 1000,
  skins: { credits: 1000, owned: [], equipped: {} },
});

export const users = {
  get: async (id) => (await doc(id).get()).data() ?? null,
  // Creates the player on first sign-in; later only refreshes the profile.
  signIn: async (id, profile) => {
    const old = await users.get(id);
    const shortId = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
    const user = old ? { ...old, ...profile } : { id, shortId, ...newUser(), ...profile, createdAt: Date.now() };
    await doc(id).set(user);
    return user;
  },
  // update() replaces only the named field.
  update: async (id, fields) => { await doc(id).update(fields); return users.get(id); },
  addCredits: (id, amount) => users.update(id, { credits: FieldValue.increment(amount) }),
};
