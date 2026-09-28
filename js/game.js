// Pure fantasy-league logic. Every function takes a plain `league` object (as stored in
// Firestore / localStorage) and mutates or reads it. `D` is the data context from data.js.
// Nothing in here touches the network or the DOM, so the same rules apply whether the
// league lives in the cloud or in local demo mode.

import { POSITIONS, POS_INFO, SQUAD_SIZE, isValidFormation, countPositions } from './scoring.js';
import { LEAGUES } from './leagues.js';

export const MANAGER_COLORS = ['#00ff87', '#04f5ff', '#e90052', '#ffd23f', '#a78bfa', '#fb923c', '#38bdf8', '#f472b6', '#4ade80', '#facc15', '#f87171', '#2dd4bf', '#c084fc', '#94a3b8', '#fda4af', '#bef264'];
export const AVG = '__avg__';
const BOT_NAMES = [
  ['Otto Bott', 'Robo Rovers'], ['Ada Pixel', 'Byte Albion'], ['Max Algo', 'Inter Mainframe'], ['Cyra Byte', 'Silicon Sporting'],
  ['Deep Blue', 'Real Robotica'], ['R2 Kicks', 'Borussia Binary'], ['Lina Loop', 'Olympique Logic'], ['Neo Nodes', 'AC Automata'],
  ['Vera Vector', 'Atlético Algorithm'], ['Glitch', 'Galatasaray GPU'], ['Tess T.', 'Circuit City'], ['Hal 9', 'Cache United'],
];

const uid6 = () => Math.random().toString(36).slice(2, 8);
export function inviteCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// ------------------------------------------------------------------ league setup

export function createLeague({ name, settings, user, season }) {
  const L = {
    name: name.trim() || 'My League',
    code: inviteCode(),
    season: season || null,
    createdAt: Date.now(),
    commissioner: user.uid,
    members: [],
    managers: {},
    settings: {
      maxTeams: 8,
      format: 'h2h',
      pickSeconds: 90,
      captain: true,
      length: 'season',
      comps: LEAGUES.map((l) => l.id),
      ...settings,
    },
    status: 'predraft',
    draft: null,
    rosters: {},
    lineups: {},
    schedule: null,
    startGw: null,
    endGw: null,
    trades: [],
    activity: [],
  };
  addManager(L, user);
  log(L, { type: 'create', uid: user.uid });
  return L;
}

export function addManager(L, { uid, name, team, color, bot = false }) {
  if (L.members.includes(uid)) return;
  if (L.members.length >= L.settings.maxTeams) throw new Error('This league is full.');
  if (L.status !== 'predraft') throw new Error('The draft has already started — new managers can’t join.');
  const used = new Set(Object.values(L.managers).map((m) => m.color));
  L.members.push(uid);
  L.managers[uid] = {
    name: name || 'Manager',
    team: team || `${(name || 'Manager').split(' ')[0]} FC`,
    color: color && !used.has(color) ? color : MANAGER_COLORS.find((c) => !used.has(c)) || MANAGER_COLORS[0],
    ...(bot ? { bot: true } : {}),
  };
  L.rosters[uid] = [];
  log(L, { type: bot ? 'bot' : 'join', uid });
}

export function addBot(L) {
  const used = new Set(Object.values(L.managers).map((m) => m.team));
  const [name, team] = BOT_NAMES.find(([, t]) => !used.has(t)) || [`Bot ${L.members.length + 1}`, `Bot United ${L.members.length + 1}`];
  addManager(L, { uid: `bot_${uid6()}`, name, team, bot: true });
}

export function removeManager(L, uid) {
  if (L.status !== 'predraft') throw new Error('Managers can only be removed before the draft.');
  if (uid === L.commissioner) throw new Error('The commissioner can’t be removed.');
  L.members = L.members.filter((m) => m !== uid);
  delete L.managers[uid];
  delete L.rosters[uid];
}

export const isBot = (L, uid) => !!L.managers[uid]?.bot;
export const humans = (L) => L.members.filter((u) => !isBot(L, u));

// ------------------------------------------------------------------ draft

export function startDraft(L, now = Date.now()) {
  if (L.status !== 'predraft') throw new Error('Draft already started.');
  if (L.members.length < 2) throw new Error('You need at least 2 managers to draft. Invite friends or add bots.');
  const order = [...L.members];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  L.status = 'drafting';
  L.draft = { order, picks: [], startedAt: now, pickStartedAt: now };
  log(L, { type: 'draftStart' });
}

export function draftState(L) {
  const d = L.draft;
  if (!d) return null;
  const n = d.order.length;
  const total = n * SQUAD_SIZE;
  const i = d.picks.length;
  if (i >= total) return { done: true, total, pick: i };
  const round = Math.floor(i / n);
  const inRound = i % n;
  const uid = round % 2 === 0 ? d.order[inRound] : d.order[n - 1 - inRound];
  return { done: false, total, pick: i, round: round + 1, inRound: inRound + 1, uid, deadline: L.settings.pickSeconds ? d.pickStartedAt + L.settings.pickSeconds * 1000 : null };
}

/** Which manager picks at overall pick index i (snake order). */
export function pickOwner(L, i) {
  const n = L.draft.order.length;
  const round = Math.floor(i / n);
  const inRound = i % n;
  return round % 2 === 0 ? L.draft.order[inRound] : L.draft.order[n - 1 - inRound];
}

export function ownerOf(L, pid) {
  for (const uid of L.members) if ((L.rosters[uid] || []).includes(pid)) return uid;
  return null;
}

export function squadNeeds(L, uid, D) {
  const c = countPositions((L.rosters[uid] || []).map((p) => D.player(p)?.p).filter(Boolean));
  const out = {};
  for (const p of POSITIONS) out[p] = { have: c[p], need: POS_INFO[p].squad };
  return out;
}

export function inPool(L, p) {
  return p && !p.x && L.settings.comps.includes(p.l);
}

export function pickError(L, uid, pid, D) {
  const st = draftState(L);
  if (!st || st.done) return 'The draft is over.';
  if (st.uid !== uid) return 'It’s not your pick.';
  const p = D.player(pid);
  if (!inPool(L, p)) return 'That player isn’t available in this league.';
  if (ownerOf(L, pid)) return 'Already drafted.';
  const needs = squadNeeds(L, uid, D);
  if (needs[p.p].have >= needs[p.p].need) return `You already have ${needs[p.p].need} ${POS_INFO[p.p].label.toLowerCase()}s.`;
  return null;
}

export function makePick(L, uid, pid, D, { now = Date.now(), auto = false } = {}) {
  const err = pickError(L, uid, pid, D);
  if (err) throw new Error(err);
  L.rosters[uid].push(pid);
  L.draft.picks.push({ uid, pid, at: now, ...(auto ? { auto: true } : {}) });
  L.draft.pickStartedAt = now;
  if (draftState(L).done) finishDraft(L, D, now);
}

/** Heuristic player value, used for autopick, bots and "best XI". */
export function playerValue(p, D) {
  if (!p) return 0;
  const team = D.team(p.t);
  const teamsInLeague = D.teamsInLeague(p.l);
  const strength = team?.rank ? 1 - (team.rank - 1) / Math.max(1, teamsInLeague - 1) : 0.5;
  const gwsPlayed = Math.max(1, D.gwsWithData().length);
  const perGw = (p.tot || 0) / gwsPlayed;
  const minsShare = Math.min(1, (p.min || 0) / (gwsPlayed * 90));
  return perGw * 1.2 + (p.form || 0) * 0.9 + ((p.r || 6.4) - 6.4) * 1.5 + strength * 1.6 + minsShare * 1.5 - (p.inj ? 3 : 0);
}

export function autoPickChoice(L, uid, D) {
  const needs = squadNeeds(L, uid, D);
  const round = Math.floor(L.draft.picks.length / L.draft.order.length) + 1;
  const owned = new Set(L.members.flatMap((u) => L.rosters[u]));
  let best = null;
  let bestV = -Infinity;
  for (const p of D.players()) {
    if (owned.has(p.id) || !inPool(L, p)) continue;
    if (needs[p.p].have >= needs[p.p].need) continue;
    let v = playerValue(p, D);
    if (p.p === 'GK' && round < 8 && needs.GK.have >= 1) v -= 2.5;
    if (p.p === 'GK' && round < 5) v -= 1;
    v += Math.random() * 0.6; // a little personality
    if (v > bestV) {
      bestV = v;
      best = p.id;
    }
  }
  return best;
}

export function finishDraft(L, D, now = Date.now()) {
  L.status = 'active';
  const editGw = D.editGw(now);
  L.startGw = editGw;
  const lastGw = D.lastGw();
  L.endGw = L.settings.length === 'season' ? lastGw : Math.min(lastGw, editGw + Number(L.settings.length) - 1);
  for (const uid of L.members) {
    L.lineups[uid] = { [L.startGw]: bestLineup(L.rosters[uid], D) };
  }
  if (L.settings.format === 'h2h') L.schedule = buildSchedule(L.members, L.startGw, L.endGw);
  log(L, { type: 'draftDone', gw: L.startGw });
}

export function buildSchedule(members, startGw, endGw) {
  const ids = [...members];
  if (ids.length % 2) ids.push(AVG);
  const n = ids.length;
  const rounds = [];
  const arr = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) pairs.push(r % 2 ? { h: arr[n - 1 - i], a: arr[i] } : { h: arr[i], a: arr[n - 1 - i] });
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  const schedule = {};
  for (let gw = startGw, k = 0; gw <= endGw; gw++, k++) schedule[gw] = rounds[k % rounds.length];
  return schedule;
}

// ------------------------------------------------------------------ lineups

export function bestLineup(pids, D) {
  const ps = pids.map((id) => D.player(id)).filter(Boolean);
  const val = new Map(ps.map((p) => [p.id, playerValue(p, D) + (D.hasFixture(p.id, D.editGw()) ? 0 : -8)]));
  const by = (pos) => ps.filter((p) => p.p === pos).sort((a, b) => val.get(b.id) - val.get(a.id));
  const xi = [];
  xi.push(...by('GK').slice(0, 1));
  xi.push(...by('DEF').slice(0, 3));
  xi.push(...by('MID').slice(0, 2));
  xi.push(...by('FWD').slice(0, 1));
  const rest = ps.filter((p) => p.p !== 'GK' && !xi.includes(p)).sort((a, b) => val.get(b.id) - val.get(a.id));
  for (const p of rest) {
    if (xi.length >= 11) break;
    const c = countPositions(xi.map((x) => x.p));
    if (c[p.p] < POS_INFO[p.p].max) xi.push(p);
  }
  const bench = ps.filter((p) => !xi.includes(p)).sort((a, b) => (a.p === 'GK' ? -1 : b.p === 'GK' ? 1 : val.get(b.id) - val.get(a.id)));
  xi.sort((a, b) => POSITIONS.indexOf(a.p) - POSITIONS.indexOf(b.p));
  const caps = [...xi].sort((a, b) => val.get(b.id) - val.get(a.id));
  return { xi: xi.map((p) => p.id), bench: bench.map((p) => p.id), c: caps[0]?.id ?? null, vc: caps[1]?.id ?? null };
}

/** The lineup that applies in `gw` — the latest one saved on or before that gameweek. */
export function lineupFor(L, uid, gw) {
  const all = L.lineups?.[uid] || {};
  let best = null;
  let bestGw = -1;
  for (const [k, v] of Object.entries(all)) {
    const g = Number(k);
    if (g <= gw && g > bestGw) {
      best = v;
      bestGw = g;
    }
  }
  if (!best) {
    // Before the league started: use the earliest one.
    const first = Object.keys(all).map(Number).sort((a, b) => a - b)[0];
    best = first !== undefined ? all[first] : null;
  }
  return best ? { xi: [...best.xi], bench: [...best.bench], c: best.c, vc: best.vc } : null;
}

export function lineupError(L, uid, lu, D) {
  const roster = new Set(L.rosters[uid]);
  const all = [...lu.xi, ...lu.bench];
  if (lu.xi.length !== 11 || lu.bench.length !== SQUAD_SIZE - 11) return 'You need 11 starters and 4 substitutes.';
  if (new Set(all).size !== all.length || !all.every((p) => roster.has(p)) || all.length !== roster.size) return 'Lineup doesn’t match your squad.';
  if (!isValidFormation(lu.xi.map((p) => D.player(p).p))) return 'Invalid formation: 1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD.';
  if (L.settings.captain && (!lu.xi.includes(lu.c) || !lu.xi.includes(lu.vc) || lu.c === lu.vc)) return 'Pick a captain and a different vice-captain from your starting XI.';
  return null;
}

export function saveLineup(L, uid, lu, D, now = Date.now()) {
  const gw = D.editGw(now);
  const prev = lineupFor(L, uid, gw);
  const err = lineupError(L, uid, lu, D);
  if (err) throw new Error(err);
  // Players whose match has kicked off can't move between XI and bench.
  if (prev && gw === D.currentGw(now)) {
    for (const pid of L.rosters[uid]) {
      if (!D.isLocked(pid, now)) continue;
      const wasXI = prev.xi.includes(pid);
      if (wasXI !== lu.xi.includes(pid)) throw new Error(`${D.player(pid).n} has already played this gameweek.`);
      if ((prev.c === pid) !== (lu.c === pid) && (prev.c === pid || D.isLocked(lu.c, now))) throw new Error('Captain is locked once their match kicks off.');
    }
  }
  L.lineups[uid] ||= {};
  L.lineups[uid][gw] = { xi: lu.xi, bench: lu.bench, c: lu.c ?? null, vc: lu.vc ?? null };
}

/** After a roster change, keep the current lineup valid by slotting incoming players where outgoing ones were. */
function repairLineup(L, uid, outs, ins, D, now) {
  const gw = D.editGw(now);
  const lu = lineupFor(L, uid, gw) || bestLineup(L.rosters[uid], D);
  const insLeft = [...ins];
  for (const out of outs) {
    const pos = D.player(out).p;
    const k = insLeft.findIndex((p) => D.player(p).p === pos);
    const inn = k >= 0 ? insLeft.splice(k, 1)[0] : null;
    for (const arr of [lu.xi, lu.bench]) {
      const idx = arr.indexOf(out);
      if (idx >= 0) arr[idx] = inn;
    }
    if (lu.c === out) lu.c = null;
    if (lu.vc === out) lu.vc = null;
  }
  lu.xi = lu.xi.filter(Boolean);
  lu.bench = lu.bench.filter(Boolean);
  if (lu.xi.length !== 11 || lu.bench.length !== 4 || !isValidFormation(lu.xi.map((p) => D.player(p).p))) {
    Object.assign(lu, bestLineup(L.rosters[uid], D));
  }
  if (!lu.c || !lu.xi.includes(lu.c)) lu.c = lu.xi.find((p) => p !== lu.vc) ?? null;
  if (!lu.vc || !lu.xi.includes(lu.vc) || lu.vc === lu.c) lu.vc = lu.xi.find((p) => p !== lu.c) ?? null;
  L.lineups[uid] ||= {};
  L.lineups[uid][gw] = lu;
}

// ------------------------------------------------------------------ scoring

export function teamScore(L, uid, gw, D) {
  const lu = lineupFor(L, uid, gw);
  if (!lu) return { total: 0, rows: [], subs: [], live: false };
  const info = (pid) => {
    const s = D.gwPoints(pid, gw);
    return { pid, pts: s.pts, min: s.min, played: s.min > 0, done: D.playerGwDone(pid, gw), live: D.playerGwLive(pid, gw) };
  };
  const xi = lu.xi.map(info);
  const bench = lu.bench.map(info);
  const subs = [];
  // Automatic substitutions: a starter who didn't play (and whose matches are over)
  // is replaced by the first bench player who did, as long as the formation stays legal.
  for (let i = 0; i < xi.length; i++) {
    const s = xi[i];
    if (s.played || !s.done) continue;
    for (const b of bench) {
      if (b.used || !b.played) continue;
      const trial = xi.map((x, j) => (j === i ? b.pid : x.pid));
      if (!isValidFormation(trial.map((p) => D.player(p).p))) continue;
      b.used = true;
      subs.push({ out: s.pid, in: b.pid });
      xi[i] = { ...b, subIn: true };
      break;
    }
  }
  let capPid = null;
  if (L.settings.captain) {
    const cap = xi.find((x) => x.pid === lu.c);
    const vc = xi.find((x) => x.pid === lu.vc);
    const capOut = !cap || (!cap.played && cap.done);
    capPid = !capOut ? lu.c : vc && (vc.played || !vc.done) ? lu.vc : null;
  }
  let total = 0;
  const rows = xi.map((x) => {
    const mult = x.pid === capPid ? 2 : 1;
    total += x.pts * mult;
    return { ...x, mult };
  });
  return { total, rows, bench, subs, c: lu.c, vc: lu.vc, capPid, live: xi.some((x) => x.live) };
}

export function gwRange(L, D, now = Date.now()) {
  if (!L.startGw) return [];
  const cur = D.currentGw(now);
  const out = [];
  for (let g = L.startGw; g <= Math.min(L.endGw, cur); g++) out.push(g);
  return out;
}

export function matchup(L, gw, uid) {
  const pairs = L.schedule?.[gw] || [];
  const m = pairs.find((p) => p.h === uid || p.a === uid);
  if (!m) return null;
  return { h: m.h, a: m.a, opp: m.h === uid ? m.a : m.h };
}

/** Scores of every manager for a gameweek, plus the league average (used for byes). */
export function gwScores(L, gw, D) {
  const scores = {};
  for (const uid of L.members) scores[uid] = teamScore(L, uid, gw, D).total;
  const vals = Object.values(scores);
  scores[AVG] = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  return scores;
}

export function standings(L, D, now = Date.now()) {
  const rows = Object.fromEntries(L.members.map((u) => [u, { uid: u, p: 0, w: 0, d: 0, l: 0, pf: 0, pa: 0, pts: 0, live: 0, gws: {} }]));
  if (L.status === 'active' || L.status === 'complete') {
    for (const gw of gwRange(L, D, now)) {
      const done = D.gwFinished(gw, now);
      const sc = gwScores(L, gw, D);
      for (const u of L.members) {
        rows[u].gws[gw] = sc[u];
        if (!done) rows[u].live = sc[u];
      }
      if (L.settings.format === 'h2h') {
        if (!done) continue;
        for (const m of L.schedule?.[gw] || []) {
          for (const [me, opp] of [[m.h, m.a], [m.a, m.h]]) {
            if (me === AVG) continue;
            const r = rows[me];
            if (!r) continue;
            r.p++;
            r.pf += sc[me];
            r.pa += sc[opp] ?? 0;
            if (sc[me] > sc[opp]) { r.w++; r.pts += 3; }
            else if (sc[me] === sc[opp]) { r.d++; r.pts += 1; }
            else r.l++;
          }
        }
      } else {
        for (const u of L.members) {
          rows[u].pf += sc[u];
          rows[u].pts += sc[u];
          if (done) rows[u].p++;
        }
      }
    }
  }
  const list = Object.values(rows);
  list.sort((a, b) => b.pts - a.pts || b.pf - a.pf || a.uid.localeCompare(b.uid));
  list.forEach((r, i) => (r.rank = i + 1));
  return list;
}

export function checkComplete(L, D, now = Date.now()) {
  if (L.status !== 'active' || !L.endGw) return false;
  if (!D.gwFinished(L.endGw, now)) return false;
  const table = standings(L, D, now);
  L.status = 'complete';
  L.final = {
    at: now,
    champion: table[0]?.uid ?? null,
    table: table.map((r) => ({ uid: r.uid, rank: r.rank, pts: r.pts, pf: r.pf, w: r.w, d: r.d, l: r.l })),
  };
  log(L, { type: 'complete', uid: table[0]?.uid });
  return true;
}

// ------------------------------------------------------------------ transactions

function assertActive(L) {
  if (L.status !== 'active') throw new Error('Transfers open once the draft is complete.');
}

export function freeAgentSwap(L, uid, addPid, dropPid, D, now = Date.now()) {
  assertActive(L);
  const add = D.player(addPid);
  const drop = D.player(dropPid);
  if (!inPool(L, add)) throw new Error('Player not available.');
  if (ownerOf(L, addPid)) throw new Error(`${add.n} is already on a team.`);
  if (!L.rosters[uid].includes(dropPid)) throw new Error('You don’t own that player.');
  if (add.p !== drop.p) throw new Error(`You must drop a ${POS_INFO[add.p].label.toLowerCase()} to add one.`);
  if (D.isLocked(addPid, now) || D.isLocked(dropPid, now)) throw new Error('Players whose match has kicked off this gameweek are locked.');
  L.rosters[uid] = L.rosters[uid].map((p) => (p === dropPid ? addPid : p));
  repairLineup(L, uid, [dropPid], [addPid], D, now);
  cancelTradesInvolving(L, [dropPid]);
  log(L, { type: 'fa', uid, add: addPid, drop: dropPid });
}

export function tradeError(L, from, to, give, get, D, now = Date.now()) {
  if (L.status !== 'active') return 'Trading opens once the draft is complete.';
  if (from === to) return 'Pick another manager.';
  if (!give.length || !get.length) return 'Choose players on both sides.';
  if (!give.every((p) => L.rosters[from].includes(p))) return 'You no longer own one of those players.';
  if (!get.every((p) => L.rosters[to].includes(p))) return 'They no longer own one of those players.';
  const pos = (ids) => ids.map((p) => D.player(p).p).sort().join();
  if (pos(give) !== pos(get)) return 'Trades must swap the same positions (e.g. a DEF for a DEF) so both squads stay 2-5-5-3.';
  if ([...give, ...get].some((p) => D.isLocked(p, now))) return 'One of those players has already played this gameweek — try again after the gameweek.';
  return null;
}

export function proposeTrade(L, from, to, give, get, D, now = Date.now()) {
  const err = tradeError(L, from, to, give, get, D, now);
  if (err) throw new Error(err);
  const t = { id: uid6(), from, to, give, get, status: 'pending', at: now };
  L.trades.push(t);
  log(L, { type: 'tradeOffer', uid: from, to, trade: t.id });
  return t;
}

export function respondTrade(L, tradeId, uid, accept, D, now = Date.now()) {
  const t = L.trades.find((x) => x.id === tradeId);
  if (!t || t.status !== 'pending') throw new Error('This trade is no longer open.');
  if (t.to !== uid) throw new Error('Only the receiving manager can respond.');
  t.resolvedAt = now;
  if (!accept) {
    t.status = 'rejected';
    log(L, { type: 'tradeReject', uid, to: t.from, trade: t.id });
    return;
  }
  const err = tradeError(L, t.from, t.to, t.give, t.get, D, now);
  if (err) {
    t.status = 'failed';
    throw new Error(err);
  }
  t.status = 'accepted';
  L.rosters[t.from] = L.rosters[t.from].filter((p) => !t.give.includes(p)).concat(t.get);
  L.rosters[t.to] = L.rosters[t.to].filter((p) => !t.get.includes(p)).concat(t.give);
  repairLineup(L, t.from, t.give, t.get, D, now);
  repairLineup(L, t.to, t.get, t.give, D, now);
  cancelTradesInvolving(L, [...t.give, ...t.get], t.id);
  log(L, { type: 'trade', uid: t.from, to: t.to, give: t.give, get: t.get });
}

export function cancelTrade(L, tradeId, uid) {
  const t = L.trades.find((x) => x.id === tradeId);
  if (!t || t.status !== 'pending') return;
  if (t.from !== uid) throw new Error('Only the proposer can withdraw.');
  t.status = 'cancelled';
}

function cancelTradesInvolving(L, pids, except) {
  for (const t of L.trades) {
    if (t.status === 'pending' && t.id !== except && [...t.give, ...t.get].some((p) => pids.includes(p))) t.status = 'void';
  }
}

// ------------------------------------------------------------------ bots

/** Let bot managers act. Returns true if the league changed. */
export function botTick(L, D, now = Date.now()) {
  let changed = false;
  if (L.status === 'active') {
    const gw = D.editGw(now);
    for (const uid of L.members) {
      if (!isBot(L, uid)) continue;
      // Set a fresh best XI once per gameweek, before anything has kicked off for them.
      if (!L.lineups[uid]?.[gw] && !L.rosters[uid].some((p) => D.isLocked(p, now))) {
        L.lineups[uid] ||= {};
        L.lineups[uid][gw] = bestLineup(L.rosters[uid], D);
        changed = true;
      }
    }
    for (const t of L.trades) {
      if (t.status !== 'pending' || !isBot(L, t.to)) continue;
      const incoming = t.give.reduce((s, p) => s + playerValue(D.player(p), D), 0);
      const outgoing = t.get.reduce((s, p) => s + playerValue(D.player(p), D), 0);
      try {
        respondTrade(L, t.id, t.to, incoming >= outgoing * 0.97, D, now);
      } catch {
        /* trade became invalid */
      }
      changed = true;
    }
  }
  return changed;
}

// ------------------------------------------------------------------ activity

export function log(L, entry) {
  L.activity ||= [];
  L.activity.unshift({ at: Date.now(), ...entry });
  if (L.activity.length > 150) L.activity.length = 150;
}
