// Local mode: everything lives in this browser's localStorage. Great for trying the app,
// playing against bots, or a single shared device. Configure Firebase (js/config.js) to let
// friends join from their own phones.

const KEY = 'cxi.db.v1';
const listeners = new Map(); // leagueId -> Set(cb)
const myListeners = new Set();
let authCb = () => {};

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { me: null, profiles: {}, leagues: {} };
  } catch {
    return { me: null, profiles: {}, leagues: {} };
  }
}
function save(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function emit(id) {
  const db = load();
  const L = db.leagues[id] ? { ...clone(db.leagues[id]), id } : null;
  for (const cb of listeners.get(id) || []) cb(L);
  for (const cb of myListeners) cb(myLeaguesFrom(db));
}
function myLeaguesFrom(db) {
  return Object.entries(db.leagues)
    .filter(([, L]) => L.members.includes(db.me))
    .map(([id, L]) => ({ ...clone(L), id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  for (const id of listeners.keys()) emit(id);
});

export const localStore = {
  mode: 'local',
  async init() {
    const db = load();
    const u = db.me ? { uid: db.me, name: db.profiles[db.me]?.name, email: null } : null;
    return u;
  },
  onAuthChange(cb) {
    authCb = cb;
  },
  async localSignIn(name) {
    const db = load();
    const uid = db.me || `u_${newId()}`;
    db.me = uid;
    db.profiles[uid] = { uid, name, color: '#00ff87', titles: 0, history: {}, createdAt: Date.now(), ...(db.profiles[uid] || {}), name };
    save(db);
    const u = { uid, name };
    authCb(u);
    return u;
  },
  async signOut() {
    const db = load();
    db.me = null;
    save(db);
    authCb(null);
  },
  async getProfile(uid) {
    return clone(load().profiles[uid] || null);
  },
  async saveProfile(uid, patch) {
    const db = load();
    db.profiles[uid] = { ...(db.profiles[uid] || { uid }), ...clone(patch) };
    save(db);
    return clone(db.profiles[uid]);
  },
  async createLeague(L) {
    const db = load();
    const id = newId();
    db.leagues[id] = clone(L);
    save(db);
    emit(id);
    return id;
  },
  async getLeague(id) {
    const L = load().leagues[id];
    return L ? { ...clone(L), id } : null;
  },
  async findLeagueByCode(code) {
    const db = load();
    const hit = Object.entries(db.leagues).find(([, L]) => L.code === code.toUpperCase());
    return hit ? { ...clone(hit[1]), id: hit[0] } : null;
  },
  watchLeague(id, cb) {
    if (!listeners.has(id)) listeners.set(id, new Set());
    listeners.get(id).add(cb);
    queueMicrotask(() => emit(id));
    return () => listeners.get(id)?.delete(cb);
  },
  watchMyLeagues(uid, cb) {
    myListeners.add(cb);
    queueMicrotask(() => cb(myLeaguesFrom(load())));
    return () => myListeners.delete(cb);
  },
  /** Read-modify-write. `fn` mutates the league; return false to skip saving. */
  async mutate(id, fn) {
    const db = load();
    if (!db.leagues[id]) throw new Error('League not found');
    const L = clone(db.leagues[id]);
    const r = await fn(L);
    if (r === false) return false;
    delete L.id;
    db.leagues[id] = L;
    save(db);
    emit(id);
    return true;
  },
  async deleteLeague(id) {
    const db = load();
    delete db.leagues[id];
    save(db);
    emit(id);
  },
  async hallOfFame() {
    const db = load();
    return Object.values(db.profiles).sort((a, b) => (b.titles || 0) - (a.titles || 0));
  },
};
