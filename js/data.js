// Loads the static JSON produced by the FotMob sync and exposes fast lookups ("D").
import { scoreLines } from './scoring.js';
import { gwForTime } from './gameweeks.js';

const FINAL = new Set(['FT', 'PP', 'CAN']);

export function createDataContext({ meta, teams, players, fixtures, gwData = {} }) {
  const playerById = new Map(players.map((p) => [p.id, p]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const teamsPerLeague = {};
  for (const t of teams) teamsPerLeague[t.l] = (teamsPerLeague[t.l] || 0) + 1;
  const fixturesByGw = new Map();
  const teamGw = new Map(); // `${teamId}:${gw}` -> fixtures
  for (const f of fixtures) {
    f.t = Date.parse(f.ko);
    if (!fixturesByGw.has(f.gw)) fixturesByGw.set(f.gw, []);
    fixturesByGw.get(f.gw).push(f);
    for (const side of [f.h, f.a]) {
      const k = `${side}:${f.gw}`;
      if (!teamGw.has(k)) teamGw.set(k, []);
      teamGw.get(k).push(f);
    }
  }
  const gws = meta.gameweeks || [];
  const gwByNum = new Map(gws.map((g) => [g.gw, { ...g, s: Date.parse(g.start), e: Date.parse(g.end) }]));
  const ptsCache = new Map();
  const loading = new Map();

  const D = {
    meta,
    gwData,
    player: (id) => playerById.get(Number(id)),
    players: () => players,
    team: (id) => teamById.get(id),
    teams: () => teams,
    teamsInLeague: (l) => teamsPerLeague[l] || 20,
    fixtures: () => fixtures,
    fixturesInGw: (gw) => fixturesByGw.get(gw) || [],
    teamFixtures: (teamId, gw) => teamGw.get(`${teamId}:${gw}`) || [],
    playerFixtures: (pid, gw) => {
      const p = playerById.get(Number(pid));
      return p ? D.teamFixtures(p.t, gw) : [];
    },
    gameweeks: () => gws,
    gw: (n) => gwByNum.get(n),
    lastGw: () => (gws.length ? gws[gws.length - 1].gw : 38),
    gwsWithData: () => (meta.gwWithData || []).filter((g) => g < D.currentGw()),
    currentGw: (now = Date.now()) => gwForTime(gws, now),
    /** The gameweek lineup changes apply to: this one, unless every match has kicked off. */
    editGw(now = Date.now()) {
      const cur = D.currentGw(now);
      const fx = D.fixturesInGw(cur);
      const allStarted = fx.length > 0 && fx.every((f) => f.t <= now || FINAL.has(f.st));
      const g = gwByNum.get(cur);
      if ((allStarted || (g && now > g.e)) && cur < D.lastGw()) return cur + 1;
      return cur;
    },
    gwFinished(gw, now = Date.now()) {
      const g = gwByNum.get(gw);
      return !!g && now > g.e;
    },
    /** Some match in the gameweek has kicked off and not every match is over yet. */
    gwInProgress(gw, now = Date.now()) {
      const fx = D.fixturesInGw(gw);
      return !D.gwFinished(gw, now) && fx.some((f) => f.t <= now) && fx.some((f) => !FINAL.has(f.st) && f.t + 3 * 3600e3 > now);
    },
    gwStarted(gw, now = Date.now()) {
      return D.fixturesInGw(gw).some((f) => f.t <= now);
    },
    hasFixture: (pid, gw) => D.playerFixtures(pid, gw).some((f) => f.st !== 'PP' && f.st !== 'CAN'),
    isLocked(pid, now = Date.now()) {
      const gw = D.editGw(now);
      return D.playerFixtures(pid, gw).some((f) => f.t <= now && f.st !== 'PP' && f.st !== 'CAN');
    },
    playerGwDone(pid, gw, now = Date.now()) {
      if (D.gwFinished(gw, now)) return true;
      return D.playerFixtures(pid, gw).every((f) => FINAL.has(f.st) || f.t + 3 * 3600e3 < now);
    },
    playerGwLive(pid, gw, now = Date.now()) {
      return D.playerFixtures(pid, gw).some((f) => f.st === 'LIVE' || (f.st === 'NS' && f.t <= now && f.t + 2.5 * 3600e3 > now));
    },
    gwPoints(pid, gw) {
      const k = `${pid}:${gw}`;
      if (ptsCache.has(k)) return ptsCache.get(k);
      const p = playerById.get(Number(pid));
      const lines = gwData[gw]?.[pid];
      const r = p && lines ? scoreLines(lines, p.p) : { pts: 0, min: 0, matches: [] };
      if (gwData[gw]) ptsCache.set(k, r);
      return r;
    },
    hasGw: (gw) => !!gwData[gw],
    async ensureGw(gw) {
      if (gwData[gw] || !(meta.gwWithData || []).includes(gw)) return;
      if (!loading.has(gw)) {
        loading.set(
          gw,
          fetchJson(`gw/${gw}.json`).then((j) => {
            gwData[gw] = j || {};
          })
        );
      }
      await loading.get(gw);
    },
    async ensureGws(list) {
      await Promise.all([...new Set(list)].map((g) => D.ensureGw(g)));
    },
  };
  return D;
}

let base = './data/';
async function fetchJson(file) {
  const res = await fetch(base + file, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load ${file}`);
  return res.json();
}

export async function loadData(dataBase = './data/') {
  base = dataBase.endsWith('/') ? dataBase : dataBase + '/';
  const [meta, teams, players, fixtures] = await Promise.all(['meta.json', 'teams.json', 'players.json', 'fixtures.json'].map(fetchJson));
  const D = createDataContext({ meta, teams, players, fixtures });
  const cur = D.currentGw();
  await D.ensureGws([cur, cur - 1].filter((g) => g > 0));
  return D;
}
