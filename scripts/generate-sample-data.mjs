#!/usr/bin/env node
// Generates a realistic DEMO dataset (real clubs, fictional players, simulated matches)
// in the same format the FotMob sync writes. The app shows a "Demo data" badge until the
// first real sync replaces it. Run: node scripts/generate-sample-data.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEAGUES } from '../js/leagues.js';
import { buildGameweeks, gwForTime } from '../js/gameweeks.js';
import { scoreLines } from '../js/scoring.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');

// Deterministic RNG so re-running gives the same world.
let seed = 20262027;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pickOne = (arr) => arr[Math.floor(rnd() * arr.length)];
function poisson(lambda) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rnd();
  } while (p > L);
  return k - 1;
}
function weighted(items, w) {
  const total = w.reduce((a, b) => a + b, 0);
  let x = rnd() * total;
  for (let i = 0; i < items.length; i++) if ((x -= w[i]) <= 0) return items[i];
  return items[items.length - 1];
}

const CLUBS = {
  47: [
    ['Arsenal', 'ARS'], ['Manchester City', 'MCI'], ['Liverpool', 'LIV'], ['Chelsea', 'CHE'], ['Newcastle United', 'NEW'],
    ['Aston Villa', 'AVL'], ['Tottenham Hotspur', 'TOT'], ['Manchester United', 'MUN'], ['Brighton', 'BHA'], ['Nottingham Forest', 'NFO'],
    ['Crystal Palace', 'CRY'], ['Brentford', 'BRE'], ['Bournemouth', 'BOU'], ['Fulham', 'FUL'], ['Everton', 'EVE'],
    ['West Ham United', 'WHU'], ['Leeds United', 'LEE'], ['Sunderland', 'SUN'], ['Wolverhampton', 'WOL'], ['Burnley', 'BUR'],
  ],
  87: [
    ['Real Madrid', 'RMA'], ['Barcelona', 'BAR'], ['Atlético Madrid', 'ATM'], ['Athletic Club', 'ATH'], ['Villarreal', 'VIL'],
    ['Real Betis', 'BET'], ['Real Sociedad', 'RSO'], ['Celta Vigo', 'CEL'], ['Sevilla', 'SEV'], ['Valencia', 'VAL'],
    ['Osasuna', 'OSA'], ['Girona', 'GIR'], ['Rayo Vallecano', 'RAY'], ['Getafe', 'GET'], ['Mallorca', 'MLL'],
    ['Espanyol', 'ESP'], ['Alavés', 'ALA'], ['Levante', 'LEV'], ['Elche', 'ELC'], ['Real Oviedo', 'OVI'],
  ],
  54: [
    ['Bayern München', 'FCB'], ['Bayer Leverkusen', 'B04'], ['Borussia Dortmund', 'BVB'], ['RB Leipzig', 'RBL'], ['VfB Stuttgart', 'VFB'],
    ['Eintracht Frankfurt', 'SGE'], ['SC Freiburg', 'SCF'], ['VfL Wolfsburg', 'WOB'], ['Mainz 05', 'M05'], ["Borussia M'gladbach", 'BMG'],
    ['Union Berlin', 'FCU'], ['Werder Bremen', 'SVW'], ['FC Augsburg', 'FCA'], ['Hoffenheim', 'TSG'], ['Heidenheim', 'HDH'],
    ['St. Pauli', 'STP'], ['Hamburger SV', 'HSV'], ['1. FC Köln', 'KOE'],
  ],
  55: [
    ['Inter', 'INT'], ['Napoli', 'NAP'], ['AC Milan', 'MIL'], ['Juventus', 'JUV'], ['Atalanta', 'ATA'],
    ['Roma', 'ROM'], ['Lazio', 'LAZ'], ['Como', 'COM'], ['Bologna', 'BOL'], ['Fiorentina', 'FIO'],
    ['Torino', 'TOR'], ['Udinese', 'UDI'], ['Genoa', 'GEN'], ['Cagliari', 'CAG'], ['Parma', 'PAR'],
    ['Lecce', 'LEC'], ['Hellas Verona', 'VER'], ['Sassuolo', 'SAS'], ['Pisa', 'PIS'], ['Cremonese', 'CRE'],
  ],
  53: [
    ['Paris Saint-Germain', 'PSG'], ['Marseille', 'OM'], ['Monaco', 'ASM'], ['Lille', 'LIL'], ['Lyon', 'OL'],
    ['Nice', 'NIC'], ['Lens', 'RCL'], ['Strasbourg', 'RCS'], ['Rennes', 'REN'], ['Toulouse', 'TFC'],
    ['Brest', 'SB29'], ['Nantes', 'FCN'], ['Auxerre', 'AJA'], ['Angers', 'SCO'], ['Le Havre', 'HAC'],
    ['Lorient', 'FCL'], ['Paris FC', 'PFC'], ['Metz', 'FCM'],
  ],
  71: [
    ['Galatasaray', 'GS'], ['Fenerbahçe', 'FB'], ['Beşiktaş', 'BJK'], ['Trabzonspor', 'TS'], ['Başakşehir', 'IBFK'],
    ['Samsunspor', 'SAM'], ['Göztepe', 'GOZ'], ['Eyüpspor', 'EYP'], ['Kasımpaşa', 'KAS'], ['Antalyaspor', 'ANT'],
    ['Alanyaspor', 'ALN'], ['Konyaspor', 'KON'], ['Çaykur Rizespor', 'RIZ'], ['Gaziantep FK', 'GFK'], ['Kayserispor', 'KAY'],
    ['Kocaelispor', 'KOC'], ['Gençlerbirliği', 'GNC'], ['Fatih Karagümrük', 'KGM'],
  ],
};

const NAMES = {
  ENG: [['Jack', 'Harry', 'Oliver', 'Callum', 'Reece', 'Mason', 'Ethan', 'Jude', 'Declan', 'Ollie', 'Tyler', 'Kieran', 'Jarrod', 'Morgan', 'Ben'], ['Walker', 'Hughes', 'Bennett', 'Clarke', 'Fletcher', 'Turner', 'Parker', 'Cole', 'Ward', 'Marsh', 'Holloway', 'Pritchard', 'Barnes', 'Ashworth', 'Kane', 'Thornton', 'Whitaker']],
  ESP: [['Pablo', 'Álvaro', 'Iker', 'Dani', 'Sergio', 'Marcos', 'Rodrigo', 'Hugo', 'Javi', 'Nico', 'Unai', 'Aitor', 'Mikel', 'Pedro', 'Raúl'], ['García', 'Moreno', 'Navarro', 'Romero', 'Ruiz', 'Castillo', 'Ortega', 'Vidal', 'Iglesias', 'Serrano', 'Domínguez', 'Gil', 'Prieto', 'Arrieta', 'Olmo']],
  GER: [['Leon', 'Jonas', 'Lukas', 'Florian', 'Maximilian', 'Niklas', 'Felix', 'Julian', 'Tim', 'Kai', 'Jamal', 'Robin', 'David', 'Joshua', 'Serge'], ['Müller', 'Schneider', 'Fischer', 'Wagner', 'Becker', 'Hoffmann', 'Schäfer', 'Koch', 'Richter', 'Klein', 'Wolf', 'Neuhaus', 'Brandt', 'Krämer', 'Vogel']],
  ITA: [['Lorenzo', 'Federico', 'Alessandro', 'Matteo', 'Nicolò', 'Davide', 'Giacomo', 'Sandro', 'Riccardo', 'Gianluca', 'Andrea', 'Marco', 'Stefano', 'Pietro', 'Mattia'], ['Rossi', 'Bianchi', 'Esposito', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Barella', 'Lombardi', 'Moretti']],
  FRA: [['Kylian', 'Antoine', 'Théo', 'Aurélien', 'Eduardo', 'Ousmane', 'Lucas', 'Jules', 'Rayan', 'Warren', 'Bradley', 'Désiré', 'Maxence', 'Hugo', 'Mathys'], ['Martin', 'Bernard', 'Dubois', 'Laurent', 'Lefèvre', 'Mercier', 'Girard', 'Bonnet', 'Fournier', 'Lambert', 'Rousseau', 'Faure', 'Chevalier', 'Blanc', 'Diallo']],
  TUR: [['Arda', 'Kerem', 'Emre', 'Burak', 'Hakan', 'Cengiz', 'Orkun', 'Ferdi', 'Kenan', 'Barış', 'Mert', 'Uğurcan', 'Oğuz', 'Semih', 'Yusuf'], ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Koç', 'Kurt', 'Aktürkoğlu', 'Kökçü', 'Çalhanoğlu', 'Yazıcı']],
  INT: [['Bruno', 'Vinícius', 'Victor', 'Mohamed', 'Kevin', 'Luis', 'Christian', 'Rafael', 'Sadio', 'Achraf', 'Takumi', 'Min-jae', 'Joško', 'Rasmus', 'Federico', 'Khvicha', 'Alexander', 'Andrés', 'Moisés', 'Youssef', 'Wataru', 'Dominik', 'Martin', 'Erling'], ['Silva', 'Santos', 'Osimhen', 'Salah', 'De Bruyne', 'Díaz', 'Pulisic', 'Leão', 'Mané', 'Hakimi', 'Minamino', 'Kim', 'Gvardiol', 'Højlund', 'Valverde', 'Kvaratskhelia', 'Isak', 'Almada', 'Caicedo', 'En-Nesyri', 'Endo', 'Szoboszlai', 'Ødegaard', 'Haaland', 'Mbeumo', 'Guimarães', 'Álvarez', 'Pedri', 'Olise', 'Wirtz']],
};
const CC = { ENG: 'ENG', ESP: 'ESP', GER: 'GER', ITA: 'ITA', FRA: 'FRA', TUR: 'TUR' };
const INT_CC = ['BRA', 'POR', 'ARG', 'NGA', 'EGY', 'BEL', 'COL', 'USA', 'SEN', 'MAR', 'JPN', 'KOR', 'CRO', 'DEN', 'URU', 'GEO', 'SWE', 'ECU', 'NOR', 'HUN'];

let usedNames = new Set();
function makeName(ccode) {
  for (let i = 0; i < 50; i++) {
    const pool = rnd() < 0.45 ? 'INT' : ccode;
    const [f, l] = NAMES[pool];
    const n = `${pickOne(f)} ${pickOne(l)}`;
    if (!usedNames.has(n)) {
      usedNames.add(n);
      return { n, cc: pool === 'INT' ? pickOne(INT_CC) : CC[ccode] };
    }
  }
  const n = `${pickOne(NAMES[ccode][0])} ${pickOne(NAMES[ccode][1])}-${pickOne(NAMES.INT[1])}`;
  usedNames.add(n);
  return { n, cc: CC[ccode] };
}

// ------------------------------------------------------------------ build world
const teams = [];
const players = [];
let tid = 9000;
let pid = 700000;
for (const L of LEAGUES) {
  usedNames = new Set(); // names only need to be unique within a league
  const clubs = CLUBS[L.id];
  clubs.forEach(([name, short], i) => {
    const strength = 1 - i / clubs.length; // 1 = best
    const t = { id: ++tid, name, short, l: L.id, rank: null, str: 0.55 + strength * 0.9 };
    teams.push(t);
    const shape = { GK: 3, DEF: 8, MID: 8, FWD: 6 };
    let shirt = 1;
    for (const [pos, n] of Object.entries(shape)) {
      for (let k = 0; k < n; k++) {
        const { n: name, cc } = makeName(L.ccode);
        const q = Math.max(0.15, Math.min(1, strength * 0.55 + rnd() * 0.5 - k * 0.06));
        players.push({ id: ++pid, n: name, t: t.id, l: L.id, p: pos, no: shirt++, cc, age: ri(18, 35), inj: rnd() < 0.03 ? 1 : 0, q });
      }
    }
  });
}
const teamById = new Map(teams.map((t) => [t.id, t]));
const squad = (teamId) => players.filter((p) => p.t === teamId);

// ------------------------------------------------------------------ fixtures
// Season 2026/27: weekend rounds from mid-August, skipping international breaks.
const INTL_BREAKS = ['2026-09-05', '2026-10-10', '2026-11-14', '2027-03-20'];
const startDates = { 47: '2026-08-22', 87: '2026-08-15', 54: '2026-08-29', 55: '2026-08-22', 53: '2026-08-15', 71: '2026-08-08' };

function roundRobin(ids) {
  const arr = [...ids];
  if (arr.length % 2) arr.push(null);
  const rounds = [];
  const n = arr.length;
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) pairs.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  return [...rounds, ...rounds.map((rd) => rd.map(([a, b]) => [b, a]))];
}

const fixtures = [];
let fid = 4800000;
for (const L of LEAGUES) {
  const ids = teams.filter((t) => t.l === L.id).map((t) => t.id);
  const rounds = roundRobin(ids);
  let sat = new Date(startDates[L.id] + 'T00:00:00Z');
  for (const rd of rounds) {
    while (INTL_BREAKS.includes(sat.toISOString().slice(0, 10)) || (sat.getUTCMonth() === 11 && sat.getUTCDate() > 26 && L.id !== 47)) {
      sat = new Date(sat.getTime() + 7 * 86400e3);
    }
    rd.forEach(([h, a], i) => {
      const day = i < rd.length * 0.55 ? 0 : 1; // Sat / Sun
      const hours = [12.5, 15, 17.5, 20][i % 4];
      const ko = new Date(sat.getTime() + day * 86400e3 + hours * 3600e3);
      fixtures.push({ id: ++fid, l: L.id, ko: ko.toISOString(), h, a, hs: null, as: null, st: 'NS' });
    });
    sat = new Date(sat.getTime() + 7 * 86400e3);
  }
}
fixtures.sort((a, b) => Date.parse(a.ko) - Date.parse(b.ko));

const now = Date.now();
const gameweeks = buildGameweeks(fixtures, [], now);
for (const f of fixtures) f.gw = gwForTime(gameweeks, Date.parse(f.ko));
const currentGw = gwForTime(gameweeks, now);

// ------------------------------------------------------------------ simulate played matches
const byGw = {};
const table = new Map(teams.map((t) => [t.id, { pl: 0, w: 0, d: 0, lo: 0, gf: 0, ga: 0, pts: 0 }]));

function pickXI(teamId) {
  const sq = squad(teamId).filter((p) => !p.inj);
  const by = (pos) => sq.filter((p) => p.p === pos).sort((a, b) => b.q + rnd() * 0.25 - (a.q + rnd() * 0.25));
  const form = pickOne([[4, 3, 3], [4, 2, 4], [3, 4, 3], [4, 4, 2], [3, 5, 2], [5, 3, 2]]);
  const xi = [by('GK')[0], ...by('DEF').slice(0, form[0]), ...by('MID').slice(0, form[1]), ...by('FWD').slice(0, form[2])];
  const bench = sq.filter((p) => !xi.includes(p) && p.p !== 'GK').sort((a, b) => b.q - a.q);
  return { xi, bench };
}

function simulate(f) {
  const H = teamById.get(f.h);
  const A = teamById.get(f.a);
  const hs = poisson(1.45 * (H.str / A.str) ** 0.9);
  const as = poisson(1.1 * (A.str / H.str) ** 0.9);
  f.hs = hs;
  f.as = as;
  f.st = 'FT';
  const th = table.get(H.id);
  const ta = table.get(A.id);
  th.pl++; ta.pl++;
  th.gf += hs; th.ga += as; ta.gf += as; ta.ga += hs;
  if (hs > as) { th.w++; ta.lo++; th.pts += 3; } else if (hs < as) { ta.w++; th.lo++; ta.pts += 3; } else { th.d++; ta.d++; th.pts++; ta.pts++; }

  const gwMap = (byGw[f.gw] ||= {});
  for (const [team, scored, conceded] of [[H, hs, as], [A, as, hs]]) {
    const { xi, bench } = pickXI(team.id);
    const lines = new Map();
    const subs = bench.slice(0, 3);
    const subTimes = subs.map(() => ri(55, 85));
    const offs = [...xi.filter((p) => p.p !== 'GK')].sort(() => rnd() - 0.5).slice(0, subs.length);
    for (const p of xi) lines.set(p.id, { m: f.id, t: team.id, min: 90, g: 0, a: 0, gc: conceded, sv: 0, ps: 0, pm: 0, yc: 0, rc: 0, og: 0, r: 0, cbi: 0, rec: 0 });
    subs.forEach((p, i) => {
      const off = offs[i];
      const t = subTimes[i];
      lines.get(off.id).min = t;
      lines.get(off.id).gc = Math.round((conceded * t) / 90);
      lines.set(p.id, { m: f.id, t: team.id, min: 90 - t, g: 0, a: 0, gc: conceded - lines.get(off.id).gc, sv: 0, ps: 0, pm: 0, yc: 0, rc: 0, og: 0, r: 0, cbi: 0, rec: 0 });
    });
    const onPitch = [...lines.keys()].map((id) => players.find((p) => p.id === id));
    const scorerW = { GK: 0.002, DEF: 0.12, MID: 0.45, FWD: 1 };
    const assistW = { GK: 0.01, DEF: 0.3, MID: 1, FWD: 0.6 };
    for (let g = 0; g < scored; g++) {
      if (rnd() < 0.04) continue; // own goal by the opponent (not modelled per player)
      const sc = weighted(onPitch, onPitch.map((p) => scorerW[p.p] * (0.4 + p.q) * lines.get(p.id).min));
      lines.get(sc.id).g++;
      if (rnd() < 0.72) {
        const others = onPitch.filter((p) => p !== sc);
        const as = weighted(others, others.map((p) => assistW[p.p] * (0.4 + p.q) * lines.get(p.id).min));
        lines.get(as.id).a++;
      }
    }
    for (const p of onPitch) {
      const l = lines.get(p.id);
      if (p.p === 'GK') l.sv = Math.max(0, poisson(2.6 + (1 - team.str) * 2));
      if (p.p === 'DEF') l.cbi = poisson(7.5 * (l.min / 90));
      if (p.p === 'MID') { l.cbi = poisson(4.5 * (l.min / 90)); l.rec = poisson(5.5 * (l.min / 90)); }
      if (p.p === 'FWD') { l.cbi = poisson(1.5 * (l.min / 90)); l.rec = poisson(3 * (l.min / 90)); }
      if (rnd() < 0.11) l.yc = 1;
      if (rnd() < 0.006) { l.rc = 1; l.yc = 0; }
      if (p.p === 'GK' && rnd() < 0.04) l.ps = 1;
      if (rnd() < 0.008 && p.p !== 'GK') l.pm = 1;
      let r = 6.3 + p.q * 0.6 + l.g * 0.9 + l.a * 0.55 + (l.gc === 0 && (p.p === 'GK' || p.p === 'DEF') ? 0.45 : 0) - l.gc * 0.12 + (scored > conceded ? 0.25 : scored < conceded ? -0.25 : 0) + (rnd() - 0.5) * 0.9 - l.rc * 1.2;
      if (p.p === 'GK') r += l.sv * 0.1;
      l.r = Math.round(Math.max(5.2, Math.min(9.9, r)) * 10) / 10;
      (gwMap[p.id] ||= []).push(l);
    }
  }
}

for (const f of fixtures) if (Date.parse(f.ko) + 2 * 3600e3 < now) simulate(f);

// League tables
for (const L of LEAGUES) {
  const lt = teams.filter((t) => t.l === L.id);
  for (const t of lt) Object.assign(t, table.get(t.id));
  lt.sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || b.str - a.str);
  lt.forEach((t, i) => (t.rank = i + 1));
}

// Aggregates
const agg = new Map();
const gws = Object.keys(byGw).map(Number).sort((a, b) => a - b);
const posById = new Map(players.map((p) => [p.id, p.p]));
for (const gw of gws) {
  for (const [id, lines] of Object.entries(byGw[gw])) {
    const s = scoreLines(lines, posById.get(Number(id)));
    const a = agg.get(Number(id)) || { tot: 0, apps: 0, min: 0, g: 0, a: 0, cs: 0, rs: 0, rn: 0, hist: {} };
    a.tot += s.pts;
    a.hist[gw] = s.pts;
    for (const l of lines) {
      a.apps++; a.min += l.min; a.g += l.g; a.a += l.a;
      if (l.min >= 60 && !l.gc) a.cs++;
      a.rs += l.r; a.rn++;
    }
    agg.set(Number(id), a);
  }
}
const lastDone = gws.filter((g) => g < currentGw).slice(-3);
const playersOut = players.map(({ q, ...p }) => {
  const a = agg.get(p.id);
  const form = lastDone.length ? lastDone.reduce((s, g) => s + (a?.hist[g] || 0), 0) / lastDone.length : 0;
  return { ...p, tot: a?.tot || 0, apps: a?.apps || 0, min: a?.min || 0, g: a?.g || 0, a: a?.a || 0, cs: a?.cs || 0, r: a?.rn ? Math.round((a.rs / a.rn) * 100) / 100 : null, form: Math.round(form * 10) / 10 };
});

const write = async (f, d) => {
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, JSON.stringify(d));
};
await fs.rm(path.join(DATA, 'gw'), { recursive: true, force: true });
for (const gw of gws) await write(path.join(DATA, 'gw', `${gw}.json`), byGw[gw]);
await write(path.join(DATA, 'fixtures.json'), fixtures);
await write(path.join(DATA, 'teams.json'), teams.map(({ str, ...t }) => t));
await write(path.join(DATA, 'players.json'), playersOut);
await write(path.join(DATA, 'meta.json'), {
  source: 'sample',
  season: '2026/2027',
  updatedAt: new Date(now).toISOString(),
  leagues: LEAGUES.map((l) => l.id),
  gameweeks,
  currentGw,
  gwWithData: gws,
});
console.log(`Sample data: ${teams.length} teams, ${players.length} players, ${fixtures.length} fixtures, ${gameweeks.length} GWs, current GW${currentGw}, ${gws.length} GWs played.`);
