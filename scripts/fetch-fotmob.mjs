#!/usr/bin/env node
// Pulls fixtures, squads and per-match player stats for the six leagues from FotMob
// and writes the static JSON files the app reads from /data.
//
// Runs on a schedule in GitHub Actions (.github/workflows/deploy.yml), so the site
// never talks to FotMob directly (browsers would be blocked by CORS anyway).
//
//   node scripts/fetch-fotmob.mjs            # full sync
//   node scripts/fetch-fotmob.mjs --leagues 47,87   # only some leagues (debugging)
//
// FotMob has no official public API. This reads the data FotMob embeds in its public
// web pages (the __NEXT_DATA__ JSON every browser receives): league pages for fixtures
// and tables, team pages for squads (refreshed once a day), match pages for player stats.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEAGUES } from '../js/leagues.js';
import { buildGameweeks, gwForTime } from '../js/gameweeks.js';
import { scoreLines } from '../js/scoring.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CACHE = path.join(DATA, 'cache');
const BASE = 'https://www.fotmob.com';
const DELAY_MS = Number(process.env.FOTMOB_DELAY_MS || 350);

const args = process.argv.slice(2);
const onlyLeagues = (() => {
  const i = args.indexOf('--leagues');
  return i >= 0 ? args[i + 1].split(',').map(Number) : null;
})();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- HTTP

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
  'Accept-Language': 'en-GB,en;q=0.9',
  Referer: 'https://www.fotmob.com/',
};

async function get(url, { json = true, tries = 3 } = {}) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      await sleep(DELAY_MS);
      const res = await fetch(url, { headers: HEADERS, redirect: 'follow' });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!json) return text;
      return JSON.parse(text);
    } catch (e) {
      if (attempt === tries) {
        log(`  ! ${url} failed: ${e.message}`);
        return null;
      }
      await sleep(1000 * attempt * attempt);
    }
  }
}

/** Parse the Next.js page payload embedded in a fotmob.com HTML page. */
async function getNextData(url) {
  const html = await get(url, { json: false });
  if (!html) return null;
  // Match the tag whatever its attributes (FotMob added crossorigin="anonymous" in Dec 2026).
  const m = html.match(/<script[^>]*\bid="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** Depth-first search for the first object satisfying `pred`. */
function findDeep(obj, pred, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 12) return null;
  if (pred(obj)) return obj;
  for (const v of Object.values(obj)) {
    const r = findDeep(v, pred, depth + 1);
    if (r) return r;
  }
  return null;
}

async function fromPage(url, pred) {
  const nd = await getNextData(url);
  if (!nd) log(`  ! no page data at ${url}`);
  return nd ? findDeep(nd, pred) : null;
}

const fetchLeague = (id) => fromPage(`${BASE}/leagues/${id}/overview/league`, (o) => o.details && (o.fixtures || o.matches || o.table));

const fetchTeam = (id) => fromPage(`${BASE}/teams/${id}/squad/team`, (o) => o.details && o.squad);

// FotMob's match links look like /matches/home-vs-away/code#id; the part after # never reaches the server.
const fetchMatch = (f) => fromPage(`${BASE}${(f.u || `/match/${f.id}`).split('#')[0]}`, (o) => o.general && o.content && o.header);

// ---------------------------------------------------------------- parsing

function leagueTable(lj) {
  const t = Array.isArray(lj.table) ? lj.table[0] : lj.table;
  const d = t?.data || t;
  const rows = d?.table?.all || d?.tables?.[0]?.table?.all || [];
  return rows.map((r, i) => {
    const [gf, ga] = String(r.scoresStr || '0-0').split('-').map(Number);
    return {
      id: r.id,
      name: r.name,
      short: r.shortName || r.name,
      rank: r.idx || i + 1,
      pl: r.played,
      w: r.wins,
      d: r.draws,
      lo: r.losses,
      gf: gf || 0,
      ga: ga || 0,
      pts: r.pts,
    };
  });
}

function leagueMatches(lj) {
  return lj.fixtures?.allMatches || lj.matches?.allMatches || lj.allMatches || [];
}

function fixtureStatus(st = {}) {
  if (st.cancelled) return st.reason?.short === 'PP' || /postpon/i.test(st.reason?.long || '') ? 'PP' : 'CAN';
  if (st.finished) return 'FT';
  if (st.started) return 'LIVE';
  return 'NS';
}

function parseScore(st = {}, side) {
  const s = st.scoreStr || '';
  const m = s.match(/(\d+)\s*-\s*(\d+)/);
  if (!m) return null;
  return Number(side === 'h' ? m[1] : m[2]);
}

const GROUP_POS = { keepers: 'GK', keeper: 'GK', goalkeepers: 'GK', defenders: 'DEF', midfielders: 'MID', attackers: 'FWD', forwards: 'FWD' };

function squadPlayers(tj) {
  const groups = tj.squad?.squad || tj.squad;
  if (!Array.isArray(groups)) return [];
  const out = [];
  for (const g of groups) {
    // Old format: [title, members]. New format: { title, members }.
    const title = Array.isArray(g) ? g[0] : g.title;
    const members = Array.isArray(g) ? g[1] : g.members;
    const pos = GROUP_POS[String(title).toLowerCase()];
    if (!pos || !Array.isArray(members)) continue;
    for (const m of members) {
      const rk = m.role?.key || '';
      out.push({
        id: m.id,
        n: m.name,
        p: /keeper/.test(rk) ? 'GK' : /defender/.test(rk) ? 'DEF' : /midfielder/.test(rk) ? 'MID' : /attacker/.test(rk) ? 'FWD' : pos,
        no: m.shirtNumber ?? m.shirt ?? null,
        cc: m.ccode || null,
        age: m.age || null,
        inj: m.injured ? 1 : 0,
      });
    }
  }
  return out;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');

function flattenPlayerStats(p) {
  const out = {};
  const groups = Array.isArray(p.stats) ? p.stats : [];
  for (const g of groups) {
    const stats = g?.stats || {};
    for (const [title, s] of Object.entries(stats)) {
      const v = s?.stat?.value ?? s?.value;
      if (v === undefined || v === null) continue;
      out[norm(title)] = Number(v);
      if (s.key) out[norm(s.key)] = Number(v);
    }
  }
  return out;
}

const pick = (st, ...keys) => {
  for (const k of keys) if (Number.isFinite(st[k])) return st[k];
  return 0;
};

function eventsOf(mj) {
  const ev = mj.content?.matchFacts?.events?.events || [];
  return ev.filter((e) => !e.isPenaltyShootoutEvent);
}

const evPlayer = (e) => e.player?.id ?? e.playerId ?? null;
const evTime = (e) => (e.time || 0) + (e.overloadTime || 0) / 100;

/** Work out which minutes each player was on the pitch using substitution/red-card events. */
function onPitchInterval(pid, minutes, events) {
  let from = 0;
  let to = Infinity;
  for (const e of events) {
    if (e.type === 'Substitution' && Array.isArray(e.swap) && e.swap.some((s) => s.id === pid)) {
      const t = evTime(e);
      // Players subbed OFF at t have played about t minutes; players subbed ON have ~90-t.
      if (Math.abs(minutes - t) <= Math.abs(minutes - (90 - t))) to = Math.min(to, t);
      else from = Math.max(from, t);
    }
    if (e.type === 'Card' && /red/i.test(e.card || '') && evPlayer(e) === pid) to = Math.min(to, evTime(e));
  }
  return [from, to];
}

function matchStatLines(mj, fixture) {
  const homeId = mj.general?.homeTeam?.id ?? fixture.h;
  const awayId = mj.general?.awayTeam?.id ?? fixture.a;
  const hs = mj.header?.teams?.[0]?.score ?? fixture.hs ?? 0;
  const as = mj.header?.teams?.[1]?.score ?? fixture.as ?? 0;
  const events = eventsOf(mj);

  // Goal times per benefitting side. Validate against the score and fall back if the
  // event feed disagrees (own-goal attribution differs between FotMob versions).
  const goals = events.filter((e) => e.type === 'Goal');
  const sideOf = (e, ogFlip) => (e.ownGoal && ogFlip ? !e.isHome : e.isHome);
  let goalTimes = null;
  for (const flip of [false, true]) {
    const h = goals.filter((e) => sideOf(e, flip)).map(evTime);
    const a = goals.filter((e) => !sideOf(e, flip)).map(evTime);
    if (h.length === hs && a.length === as) {
      goalTimes = { home: h, away: a };
      break;
    }
  }

  const ps = mj.content?.playerStats || {};
  const lines = {};
  for (const [key, p] of Object.entries(ps)) {
    const pid = Number(p.id ?? key);
    const st = flattenPlayerStats(p);
    const min = pick(st, 'minutes_played');
    if (!min) continue;
    const isHome = (p.teamId ?? p.team?.id) === homeId;
    const conceded = isHome ? as : hs;
    let gc = conceded;
    if (min < 85) {
      const [from, to] = onPitchInterval(pid, min, events);
      if (goalTimes) {
        const against = isHome ? goalTimes.away : goalTimes.home;
        gc = against.filter((t) => t > from && t <= to).length;
      } else {
        gc = Math.round((conceded * min) / 90);
      }
    }
    const mine = (e) => evPlayer(e) === pid;
    const cardEvents = events.filter((e) => e.type === 'Card' && mine(e));
    const secondYellow = cardEvents.some((e) => /yellowred|second/i.test(e.card || ''));
    const straightRed = cardEvents.some((e) => /^red$/i.test(e.card || ''));
    const yellows = cardEvents.filter((e) => /^yellow$/i.test(e.card || '')).length;
    const evGoals = goals.filter((e) => mine(e) && !e.ownGoal).length;
    const evAssists = goals.filter((e) => (e.assistPlayerId ?? e.assist?.id) === pid).length;
    const og = goals.filter((e) => mine(e) && e.ownGoal).length;
    const pm = events.filter((e) => /missedpenalty|penaltymissed/i.test(e.type || '') && mine(e)).length;

    lines[pid] = {
      m: fixture.id,
      t: isHome ? homeId : awayId,
      min,
      g: pick(st, 'goals') || evGoals,
      a: pick(st, 'assists', 'goal_assist') || evAssists,
      gc,
      sv: pick(st, 'saves'),
      ps: pick(st, 'saved_penalties', 'penalties_saved', 'penalty_saves'),
      pm: Math.max(pm, pick(st, 'missed_penalty', 'penalties_missed', 'penalty_missed')),
      yc: secondYellow || straightRed ? 0 : Math.min(yellows, 1),
      rc: secondYellow || straightRed ? 1 : 0,
      og,
      r: Math.round(pick(st, 'rating_title', 'fotmob_rating', 'rating') * 10) / 10 || null,
      cbi:
        pick(st, 'clearances') +
        pick(st, 'shot_blocks', 'blocks', 'blocked_shots_defensive') +
        pick(st, 'interceptions') +
        pick(st, 'tackles_won', 'matchstats_headers_tackles', 'tackles_succeeded', 'won_tackles'),
      rec: pick(st, 'recoveries', 'ball_recoveries'),
      _n: p.name?.fullName || p.name || null,
      _gk: !!p.isGoalkeeper,
    };
  }
  return lines;
}

// ---------------------------------------------------------------- main

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
}

async function main() {
  const prevMeta = await readJson(path.join(DATA, 'meta.json'), {});
  const prevPlayers = await readJson(path.join(DATA, 'players.json'), []);
  const prevPos = new Map(prevPlayers.map((p) => [p.id, p]));
  const matchCache = await readJson(path.join(CACHE, 'match-lines.json'), {});

  const leagues = LEAGUES.filter((l) => !onlyLeagues || onlyLeagues.includes(l.id));
  const teams = [];
  const fixtures = [];
  let season = null;

  for (const L of leagues) {
    log(`League ${L.name} (${L.id})`);
    const lj = await fetchLeague(L.id);
    if (!lj) {
      log(`  ! could not load ${L.name}; skipping`);
      continue;
    }
    season = season || lj.details?.selectedSeason || lj.details?.latestSeason || null;
    const table = leagueTable(lj);
    const matches = leagueMatches(lj);
    const seen = new Set();
    for (const t of table) {
      teams.push({ ...t, l: L.id });
      seen.add(t.id);
    }
    for (const m of matches) {
      for (const side of [m.home, m.away]) {
        if (side?.id && !seen.has(side.id)) {
          seen.add(side.id);
          teams.push({ id: side.id, name: side.name, short: side.shortName || side.name, l: L.id, rank: null });
        }
      }
      const st = fixtureStatus(m.status);
      fixtures.push({
        id: Number(m.id),
        l: L.id,
        ko: m.status?.utcTime || m.utcTime,
        h: m.home?.id,
        a: m.away?.id,
        hs: st === 'NS' ? null : m.home?.score ?? parseScore(m.status, 'h'),
        as: st === 'NS' ? null : m.away?.score ?? parseScore(m.status, 'a'),
        st,
        u: m.pageUrl || null,
      });
    }
    log(`  ${table.length} teams, ${matches.length} fixtures`);
  }

  if (!fixtures.length) {
    console.error('No fixtures could be loaded from FotMob — leaving existing data untouched.');
    process.exit(1);
  }

  // Squads: team pages are ~1 MB each, so only refresh them once a day.
  const players = new Map();
  const teamIdSet = new Set(teams.map((t) => t.id));
  const squadCache = await readJson(path.join(CACHE, 'squads.json'), {});
  for (const t of teams) {
    let squad = squadCache[t.id]?.at > Date.now() - 20 * 3600e3 ? squadCache[t.id].squad : null;
    if (!squad) {
      const tj = await fetchTeam(t.id);
      squad = tj ? squadPlayers(tj) : squadCache[t.id]?.squad;
      if (tj && squad.length) squadCache[t.id] = { at: Date.now(), squad };
      log(`  squad ${t.name}: ${squad?.length ?? 'failed'}`);
    }
    for (const p of squad || []) players.set(p.id, { ...p, t: t.id, l: t.l });
  }
  if (players.size < 500) {
    console.error(`Only ${players.size} players loaded — refusing to overwrite data.`);
    process.exit(1);
  }

  // Gameweeks
  fixtures.sort((a, b) => Date.parse(a.ko) - Date.parse(b.ko));
  const gameweeks = buildGameweeks(fixtures, prevMeta.source === 'fotmob' ? prevMeta.gameweeks || [] : []);
  for (const f of fixtures) f.gw = gwForTime(gameweeks, Date.parse(f.ko));
  const now = Date.now();
  const currentGw = gwForTime(gameweeks, now);

  // Match stats: finished matches once (cached), live matches every run.
  const toFetch = fixtures.filter(
    (f) => (f.st === 'FT' && !matchCache[f.id]?.final) || (f.st === 'LIVE' && Date.parse(f.ko) > now - 4 * 3600e3)
  );
  log(`Fetching stats for ${toFetch.length} matches`);
  for (const f of toFetch) {
    const mj = await fetchMatch(f);
    if (!mj) continue;
    const lines = matchStatLines(mj, f);
    matchCache[f.id] = { final: f.st === 'FT' && !!mj.general?.finished, lines };
  }

  // Group stat lines per gameweek
  const byGw = {};
  for (const f of fixtures) {
    const c = matchCache[f.id];
    if (!c) continue;
    const gwMap = (byGw[f.gw] ||= {});
    for (const [pid, line] of Object.entries(c.lines)) {
      const { _n, _gk, ...clean } = line;
      if (!players.has(Number(pid))) {
        // Player no longer in any of the six squads (e.g. sold abroad) — keep their history.
        const prev = prevPos.get(Number(pid));
        players.set(Number(pid), {
          id: Number(pid),
          n: prev?.n || _n || `Player ${pid}`,
          p: prev?.p || (_gk ? 'GK' : 'MID'),
          t: teamIdSet.has(line.t) ? line.t : prev?.t ?? line.t,
          l: fixtures.find((x) => x.id === f.id)?.l,
          x: 1,
        });
      }
      (gwMap[pid] ||= []).push(clean);
    }
  }

  // Season aggregates
  const agg = new Map();
  const gws = Object.keys(byGw).map(Number).sort((a, b) => a - b);
  for (const gw of gws) {
    for (const [pid, lines] of Object.entries(byGw[gw])) {
      const p = players.get(Number(pid));
      if (!p) continue;
      const s = scoreLines(lines, p.p);
      const a = agg.get(p.id) || { tot: 0, apps: 0, min: 0, g: 0, a: 0, cs: 0, rs: 0, rn: 0, hist: {} };
      a.tot += s.pts;
      a.hist[gw] = s.pts;
      for (const l of lines) {
        a.apps++;
        a.min += l.min;
        a.g += l.g || 0;
        a.a += l.a || 0;
        if (l.min >= 60 && !l.gc) a.cs++;
        if (l.r) {
          a.rs += l.r;
          a.rn++;
        }
      }
      agg.set(p.id, a);
    }
  }
  const lastDone = gws.filter((g) => g < currentGw).slice(-3);
  const playersOut = [...players.values()].map((p) => {
    const a = agg.get(p.id);
    const form = lastDone.length ? lastDone.reduce((s, g) => s + (a?.hist[g] || 0), 0) / lastDone.length : 0;
    return {
      ...p,
      tot: a?.tot || 0,
      apps: a?.apps || 0,
      min: a?.min || 0,
      g: a?.g || 0,
      a: a?.a || 0,
      cs: a?.cs || 0,
      r: a?.rn ? Math.round((a.rs / a.rn) * 100) / 100 : null,
      form: Math.round(form * 10) / 10,
    };
  });

  // Write everything
  await fs.rm(path.join(DATA, 'gw'), { recursive: true, force: true });
  for (const gw of gws) await writeJson(path.join(DATA, 'gw', `${gw}.json`), byGw[gw]);
  await writeJson(path.join(DATA, 'fixtures.json'), fixtures.map(({ u, ...f }) => f));
  await writeJson(path.join(CACHE, 'squads.json'), squadCache);
  await writeJson(path.join(DATA, 'teams.json'), teams);
  await writeJson(path.join(DATA, 'players.json'), playersOut);
  await writeJson(path.join(CACHE, 'match-lines.json'), matchCache);
  await writeJson(path.join(DATA, 'meta.json'), {
    source: 'fotmob',
    season,
    updatedAt: new Date().toISOString(),
    leagues: leagues.map((l) => l.id),
    gameweeks,
    currentGw,
    gwWithData: gws,
  });
  log(`Done: ${playersOut.length} players, ${fixtures.length} fixtures, ${gameweeks.length} gameweeks (current GW${currentGw}).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
