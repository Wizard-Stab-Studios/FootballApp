#!/usr/bin/env node
// Smoke test of the game engine against whatever is in /data. Run: npm test
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createDataContext } from '../js/data.js';
import * as G from '../js/game.js';
import { isValidFormation, scoreLine } from '../js/scoring.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
const meta = read('meta.json');
const gwData = {};
for (const g of meta.gwWithData) gwData[g] = read(`gw/${g}.json`);
const D = createDataContext({ meta, teams: read('teams.json'), players: read('players.json'), fixtures: read('fixtures.json'), gwData });

// Scoring sanity
assert.equal(scoreLine({ min: 90, g: 1, a: 1, gc: 0, r: 8.1 }, 'DEF').pts, 2 + 6 + 3 + 4 + 2);
assert.equal(scoreLine({ min: 90, gc: 4, sv: 7, yc: 1 }, 'GK').pts, 2 - 2 + 2 - 1);
assert.equal(scoreLine({ min: 0 }, 'FWD').pts, 0);

// Pretend the league was created just before GW2 so there are finished gameweeks to score.
const gw2 = D.gw(2);
const t0 = Date.parse(gw2.start) + 1000;
const L = G.createLeague({ name: 'Test', user: { uid: 'me', name: 'Me' }, settings: { maxTeams: 7 } });
for (let i = 0; i < 6; i++) G.addBot(L);
assert.throws(() => G.addBot(L), /full/);
G.startDraft(L, t0);
let guard = 0;
while (L.status === 'drafting' && guard++ < 1000) {
  const st = G.draftState(L);
  G.makePick(L, st.uid, G.autoPickChoice(L, st.uid, D), D, { now: t0, auto: true });
}
assert.equal(L.status, 'active');
for (const u of L.members) {
  assert.equal(L.rosters[u].length, 15);
  const lu = G.lineupFor(L, u, L.startGw);
  assert.ok(isValidFormation(lu.xi.map((p) => D.player(p).p)), 'valid formation');
  assert.equal(G.lineupError(L, u, lu, D), null);
}
assert.equal(new Set(L.members.flatMap((u) => L.rosters[u])).size, 7 * 15, 'no duplicate ownership');
console.log('Draft OK. startGw', L.startGw, 'endGw', L.endGw, 'schedule gws', Object.keys(L.schedule).length);

const later = Date.now();
const table = G.standings(L, D, later);
console.log('Standings:', table.map((r) => `${L.managers[r.uid].team} ${r.w}-${r.d}-${r.l} ${r.pts}pts (${r.pf})`).join(' | '));
assert.ok(table.every((r) => r.p > 0));

const s = G.teamScore(L, 'me', L.startGw, D);
console.log('My GW', L.startGw, 'score', s.total, 'autosubs', s.subs.length, 'captain', D.player(s.capPid)?.n);

// Free agent swap + trade (at a time when nothing is locked)
const tFree = Date.parse(D.gw(D.lastGw()).start) - 3 * 86400e3;
const mine = L.rosters.me;
const myDef = mine.find((p) => D.player(p).p === 'DEF');
const fa = D.players().find((p) => p.p === 'DEF' && !G.ownerOf(L, p.id) && G.inPool(L, p));
G.freeAgentSwap(L, 'me', fa.id, myDef, D, tFree);
assert.ok(L.rosters.me.includes(fa.id) && !L.rosters.me.includes(myDef));
assert.equal(G.lineupError(L, 'me', G.lineupFor(L, 'me', D.editGw(tFree)), D), null);

const bot = L.members.find((u) => u !== 'me');
const give = [L.rosters.me.find((p) => D.player(p).p === 'MID')];
const get = [L.rosters[bot].find((p) => D.player(p).p === 'MID')];
assert.throws(() => G.proposeTrade(L, 'me', bot, give, [L.rosters[bot].find((p) => D.player(p).p === 'GK')], D, tFree), /same positions/);
const tr = G.proposeTrade(L, 'me', bot, give, get, D, tFree);
G.respondTrade(L, tr.id, bot, true, D, tFree);
assert.ok(L.rosters.me.includes(get[0]) && L.rosters[bot].includes(give[0]));
assert.equal(G.lineupError(L, bot, G.lineupFor(L, bot, D.editGw(tFree)), D), null);

// Season end
const end = Date.parse(D.gw(L.endGw).end) + 1000;
assert.ok(G.checkComplete(L, D, end));
assert.equal(L.status, 'complete');
console.log('Champion:', L.managers[L.final.champion].team);
console.log('All engine tests passed ✓');
