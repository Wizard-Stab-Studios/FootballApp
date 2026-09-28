// Shared scoring rules. Imported by the browser app AND by scripts/fetch-fotmob.mjs,
// so points are always calculated the same way everywhere.
//
// A "stat line" is one player's numbers for one match:
//   { m: matchId, min, g, a, gc, sv, ps, pm, yc, rc, og, r, cbi, rec }
//   min = minutes, g = goals, a = assists, gc = goals conceded while on the pitch,
//   sv = saves, ps = penalties saved, pm = penalties missed, yc/rc = cards,
//   og = own goals, r = FotMob match rating, cbi = clearances+blocks+interceptions+tackles,
//   rec = ball recoveries

export const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'];

export const POS_INFO = {
  GK: { label: 'Goalkeeper', short: 'GK', squad: 2, min: 1, max: 1 },
  DEF: { label: 'Defender', short: 'DEF', squad: 5, min: 3, max: 5 },
  MID: { label: 'Midfielder', short: 'MID', squad: 5, min: 2, max: 5 },
  FWD: { label: 'Forward', short: 'FWD', squad: 3, min: 1, max: 3 },
};

export const SQUAD_SIZE = 15;
export const STARTERS = 11;

// Premier League Fantasy style points, with FotMob match ratings replacing the bonus system.
export const RULES = {
  appearance: 1, // played 1-59 minutes
  appearance60: 2, // played 60+ minutes
  goal: { GK: 10, DEF: 6, MID: 5, FWD: 4 },
  assist: 3,
  cleanSheet: { GK: 4, DEF: 4, MID: 1, FWD: 0 },
  savesPer: 3, // +1 per 3 saves
  penaltySave: 5,
  penaltyMiss: -2,
  concededPer: 2, // -1 per 2 goals conceded (GK/DEF)
  yellow: -1,
  red: -3,
  ownGoal: -2,
  // Defensive contributions: +2 when reaching the threshold in a match
  defcon: { DEF: 10, MID: 12, FWD: 12 },
  defconPoints: 2,
  // FotMob rating bonus (min rating -> bonus points)
  ratingBonus: [
    [8.5, 3],
    [8.0, 2],
    [7.5, 1],
  ],
};

export const RULES_TABLE = [
  ['Playing 1–59 minutes', '+1'],
  ['Playing 60+ minutes', '+2'],
  ['Goal by a goalkeeper', '+10'],
  ['Goal by a defender', '+6'],
  ['Goal by a midfielder', '+5'],
  ['Goal by a forward', '+4'],
  ['Assist', '+3'],
  ['Clean sheet (GK / DEF, 60+ min)', '+4'],
  ['Clean sheet (MID, 60+ min)', '+1'],
  ['Every 3 saves (GK)', '+1'],
  ['Penalty save', '+5'],
  ['Defensive contributions (DEF 10 CBIT / MID-FWD 12 CBIRT)', '+2'],
  ['FotMob rating 7.5+ / 8.0+ / 8.5+', '+1 / +2 / +3'],
  ['Every 2 goals conceded (GK / DEF)', '−1'],
  ['Penalty miss', '−2'],
  ['Yellow card', '−1'],
  ['Red card', '−3'],
  ['Own goal', '−2'],
  ['Captain', '×2'],
];

function ratingBonus(r) {
  if (!r) return 0;
  for (const [min, pts] of RULES.ratingBonus) if (r >= min) return pts;
  return 0;
}

/** Score one match stat line for a player in position `pos`. Returns { pts, items }. */
export function scoreLine(line, pos) {
  const items = [];
  const add = (label, value, pts) => {
    if (pts) items.push({ label, value, pts });
  };
  const min = line.min || 0;
  if (min <= 0) return { pts: 0, items };

  add('Minutes played', min, min >= 60 ? RULES.appearance60 : RULES.appearance);
  if (line.g) add('Goals', line.g, line.g * RULES.goal[pos]);
  if (line.a) add('Assists', line.a, line.a * RULES.assist);

  const gc = line.gc || 0;
  if (min >= 60 && gc === 0) add('Clean sheet', 1, RULES.cleanSheet[pos]);
  if ((pos === 'GK' || pos === 'DEF') && gc >= RULES.concededPer) {
    add('Goals conceded', gc, -Math.floor(gc / RULES.concededPer));
  }
  if (pos === 'GK' && line.sv) add('Saves', line.sv, Math.floor(line.sv / RULES.savesPer));
  if (line.ps) add('Penalties saved', line.ps, line.ps * RULES.penaltySave);
  if (line.pm) add('Penalties missed', line.pm, line.pm * RULES.penaltyMiss);

  if (pos !== 'GK') {
    const dc = (line.cbi || 0) + (pos === 'DEF' ? 0 : line.rec || 0);
    if (dc >= RULES.defcon[pos]) add('Defensive contributions', dc, RULES.defconPoints);
  }

  if (line.yc) add('Yellow card', line.yc, line.yc * RULES.yellow);
  if (line.rc) add('Red card', line.rc, line.rc * RULES.red);
  if (line.og) add('Own goals', line.og, line.og * RULES.ownGoal);
  if (line.r) add('FotMob rating', Number(line.r).toFixed(1), ratingBonus(line.r));

  const pts = items.reduce((s, i) => s + i.pts, 0);
  return { pts, items };
}

/** Score all of a player's matches in a gameweek (double gameweeks sum up). */
export function scoreLines(lines, pos) {
  if (!lines || !lines.length) return { pts: 0, min: 0, matches: [] };
  const matches = lines.map((l) => ({ m: l.m, ...scoreLine(l, pos), line: l }));
  return {
    pts: matches.reduce((s, x) => s + x.pts, 0),
    min: lines.reduce((s, l) => s + (l.min || 0), 0),
    matches,
  };
}

/** Is a starting XI (array of positions) a legal formation? */
export function isValidFormation(positions) {
  if (positions.length !== STARTERS) return false;
  const c = countPositions(positions);
  return POSITIONS.every((p) => c[p] >= POS_INFO[p].min && c[p] <= POS_INFO[p].max);
}

export function countPositions(positions) {
  const c = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of positions) c[p]++;
  return c;
}

export function formationLabel(positions) {
  const c = countPositions(positions);
  return `${c.DEF}-${c.MID}-${c.FWD}`;
}
