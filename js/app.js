import { CONFIG } from './config.js';
import { loadData } from './data.js';
import { localStore } from './store/local.js';
import { S, emit } from './state.js';
import * as G from './game.js';
import { esc, icon, LOGO, setRemoteImages, closeSheet, toast } from './ui.js';
import { renderAuth } from './views/auth.js';
import { renderHome } from './views/home.js';
import { renderCreate, renderJoin } from './views/create.js';
import { renderLeague } from './views/league.js';
import { renderMatches } from './views/matches.js';
import { renderPlayers } from './views/players.js';
import { renderProfile, renderHall, renderRules } from './views/profile.js';

const app = document.getElementById('app');
const ROUTES = {
  home: renderHome,
  create: renderCreate,
  join: renderJoin,
  league: renderLeague,
  matches: renderMatches,
  players: renderPlayers,
  profile: renderProfile,
  hall: renderHall,
  rules: renderRules,
};
const TABS = [
  ['home', '#/', 'home', 'Home', ['home', 'create', 'join', 'league']],
  ['matches', '#/matches', 'calendar', 'Matches', ['matches']],
  ['players', '#/players', 'shirt', 'Players', ['players']],
  ['hall', '#/hall', 'trophy', 'Legends', ['hall']],
  ['profile', '#/profile', 'user', 'Profile', ['profile', 'rules']],
];

let cleanup = null;
let unwatchLeagues = null;
let dataLoadedAt = 0;

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const name = parts[0] && ROUTES[parts[0]] ? parts[0] : 'home';
  return { name, params: parts.slice(1) };
}

function renderTabbar(active) {
  let bar = document.querySelector('.tabbar');
  if (!bar) {
    bar = document.createElement('nav');
    bar.className = 'tabbar';
    document.body.appendChild(bar);
  }
  bar.innerHTML = TABS.map(
    ([, href, ic, label, owns]) => `<a href="${href}" class="${owns.includes(active) ? 'active' : ''}" aria-label="${label}">${icon(ic)}<span>${label}</span></a>`
  ).join('');
}

function route() {
  closeSheet(true);
  if (cleanup) cleanup();
  cleanup = null;
  if (!S.user) {
    document.querySelector('.tabbar')?.remove();
    cleanup = renderAuth(app);
    return;
  }
  S.route = parseRoute();
  renderTabbar(S.route.name);
  app.innerHTML = '';
  const view = document.createElement('main');
  view.className = 'view';
  app.appendChild(view);
  window.scrollTo(0, 0);
  cleanup = ROUTES[S.route.name](view, S.route.params) || null;
}

// Keep the topbar border in sync with scroll position
window.addEventListener(
  'scroll',
  () => document.querySelector('.topbar')?.classList.toggle('scrolled', window.scrollY > 4),
  { passive: true }
);

// ------------------------------------------------------------------ league driver
// Clients cooperatively run the "server" jobs: bot picks, draft timeouts, bot lineups/trades,
// end-of-season. Every change goes through store.mutate (a transaction), so duplicates are harmless.
const timers = new Map();
const lastTick = new Map();

function drive(L) {
  const me = S.user?.uid;
  if (!me || !L) return;
  clearTimeout(timers.get(L.id));
  const commish = L.commissioner === me;
  const local = S.store.mode === 'local';
  const lead = local || commish;

  if (L.status === 'drafting') {
    const st = G.draftState(L);
    if (!st || st.done) return;
    let delay = null;
    if (G.isBot(L, st.uid) || L.draft.auto?.[st.uid]) delay = lead ? 850 : 8000 + Math.random() * 4000;
    else if (st.deadline) delay = Math.max(0, st.deadline - Date.now()) + (st.uid === me ? 250 : lead ? 1500 : 6000 + Math.random() * 4000);
    if (delay !== null) {
      timers.set(
        L.id,
        setTimeout(() => {
          S.store
            .mutate(L.id, (x) => {
              const s = G.draftState(x);
              if (!s || s.done || s.pick !== st.pick) return false;
              G.makePick(x, s.uid, G.autoPickChoice(x, s.uid, S.D), S.D, { auto: true });
            })
            .catch((e) => console.warn('autopick', e));
        }, delay)
      );
    }
  }

  if (L.status === 'active') {
    const pendingBotTrade = L.trades?.some((t) => t.status === 'pending' && G.isBot(L, t.to));
    const due = Date.now() - (lastTick.get(L.id) || 0) > 60e3;
    if (lead && (due || pendingBotTrade)) {
      timers.set(
        L.id,
        setTimeout(() => {
          lastTick.set(L.id, Date.now());
          S.store
            .mutate(L.id, (x) => {
              const a = G.botTick(x, S.D);
              const b = G.checkComplete(x, S.D);
              return a || b ? undefined : false;
            })
            .catch((e) => console.warn('botTick', e));
        }, pendingBotTrade ? 1800 : 400)
      );
    } else if (S.D.gwFinished(L.endGw) && due) {
      lastTick.set(L.id, Date.now());
      S.store.mutate(L.id, (x) => (G.checkComplete(x, S.D) ? undefined : false)).catch(() => {});
    }
  }

  if (L.status === 'complete') recordHistory(L);
}

async function recordHistory(L) {
  const uid = S.user.uid;
  if (!L.final || !S.profile || S.profile.history?.[L.id]) return;
  const row = L.final.table.find((r) => r.uid === uid);
  if (!row) return;
  const history = { ...(S.profile.history || {}) };
  history[L.id] = {
    name: L.name,
    season: L.season || S.D.meta.season || '',
    rank: row.rank,
    of: L.members.length,
    pts: row.pts,
    format: L.settings.format,
    at: L.final.at,
  };
  const vals = Object.values(history);
  S.profile = await S.store.saveProfile(uid, {
    history,
    titles: vals.filter((h) => h.rank === 1).length,
    podiums: vals.filter((h) => h.rank <= 3).length,
    played: vals.length,
  });
  if (row.rank === 1) toast(`🏆 You won ${L.name}! Trophy added to your cabinet.`, 'ok', 5000);
  emit('profile');
}

// ------------------------------------------------------------------ boot
async function onSignedIn(user) {
  S.user = user;
  if (unwatchLeagues) unwatchLeagues();
  unwatchLeagues = null;
  if (!user) {
    S.profile = null;
    S.myLeagues = [];
    route();
    return;
  }
  S.profile = (await S.store.getProfile(user.uid)) || { uid: user.uid, name: user.name, history: {}, titles: 0 };
  unwatchLeagues = S.store.watchMyLeagues(user.uid, (list) => {
    S.myLeagues = list;
    list.forEach(drive);
    emit('leagues');
  });
  route();
}

async function refreshData() {
  try {
    const D = await loadData(CONFIG.dataBase);
    S.D = D;
    dataLoadedAt = Date.now();
    setRemoteImages(D.meta.source === 'fotmob');
    emit('data');
  } catch (e) {
    console.warn('Data refresh failed', e);
  }
}

async function boot() {
  app.innerHTML = `<div class="loader"><div class="col" style="align-items:center;gap:16px"><div class="ball-spin">${LOGO}</div><div class="muted small">Loading six leagues…</div></div></div>`;
  try {
    const storeP = CONFIG.firebase
      ? import('./store/firebase.js').then((m) => m.createFirebaseStore(CONFIG.firebase))
      : Promise.resolve(localStore);
    const [store, D] = await Promise.all([storeP, loadData(CONFIG.dataBase)]);
    S.store = store;
    S.D = D;
    dataLoadedAt = Date.now();
    setRemoteImages(D.meta.source === 'fotmob');
    store.onAuthChange((u) => {
      if ((u?.uid || null) !== (S.user?.uid || null)) onSignedIn(u);
    });
    const user = await store.init();
    window.addEventListener('hashchange', route);
    await onSignedIn(user);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="splash"><div class="logo">${LOGO}<b>Continental <span>XI</span></b></div>
      <div class="notice warn mt-l">${icon('info')}<div><b>Couldn’t start the app.</b><br>${esc(e.message || e)}<br><br>
      If you just deployed, make sure the <code>data/</code> folder exists (run <kbd>npm run sample</kbd> or the FotMob sync workflow).</div></div>
      <button class="btn mt" onclick="location.reload()">Try again</button></div>`;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.D && Date.now() - dataLoadedAt > 15 * 60e3) refreshData();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

boot();
