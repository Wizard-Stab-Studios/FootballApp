// Gameweek builder shared by the data scripts.
// The six leagues all run on different calendars, so a "gameweek" is a
// Tuesday-to-Monday (UTC) window. Quiet weeks (international breaks) are
// merged into the following week so every gameweek has real football in it.

const DAY = 86400000;
export const MIN_FIXTURES_PER_GW = 12;

export function weekStart(ts) {
  const d = new Date(ts);
  d.setUTCHours(0, 0, 0, 0);
  const dow = d.getUTCDay(); // 0 Sun .. 6 Sat; weeks start Tuesday (2)
  const back = (dow - 2 + 7) % 7;
  return d.getTime() - back * DAY;
}

/**
 * @param fixtures array of { ko: ISO string }
 * @param frozen   previously published gameweeks; any whose end is in the past are kept as-is
 * @returns [{ gw, start, end }] with ISO strings
 */
export function buildGameweeks(fixtures, frozen = [], now = Date.now()) {
  const kept = frozen.filter((g) => Date.parse(g.end) < now);
  const lastKeptEnd = kept.length ? Date.parse(kept[kept.length - 1].end) : -Infinity;

  const byWeek = new Map();
  for (const f of fixtures) {
    const t = Date.parse(f.ko);
    if (!Number.isFinite(t) || t <= lastKeptEnd) continue;
    const w = weekStart(t);
    byWeek.set(w, (byWeek.get(w) || 0) + 1);
  }
  const weeks = [...byWeek.keys()].sort((a, b) => a - b);

  const out = kept.map((g) => ({ ...g }));
  let startW = null;
  let count = 0;
  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i];
    if (startW === null) startW = w;
    count += byWeek.get(w);
    const isLast = i === weeks.length - 1;
    if (count >= MIN_FIXTURES_PER_GW || isLast) {
      let start = startW;
      if (out.length) start = Math.max(start, Date.parse(out[out.length - 1].end) + 1);
      out.push({
        gw: out.length + 1,
        start: new Date(start).toISOString(),
        end: new Date(w + 7 * DAY - 1).toISOString(),
      });
      startW = null;
      count = 0;
    }
  }
  // Make consecutive gameweeks contiguous so every kickoff lands in exactly one.
  for (let i = 1; i < out.length; i++) {
    const prevEnd = Date.parse(out[i - 1].end);
    if (Date.parse(out[i].start) > prevEnd + 1 && Date.parse(out[i].end) >= now) {
      out[i].start = new Date(prevEnd + 1).toISOString();
    }
  }
  return out;
}

export function gwForTime(gameweeks, ts) {
  for (const g of gameweeks) {
    if (ts >= Date.parse(g.start) && ts <= Date.parse(g.end)) return g.gw;
  }
  // Before the season: GW1. After: last.
  if (gameweeks.length && ts < Date.parse(gameweeks[0].start)) return 1;
  // In a gap (shouldn't happen) pick the next gameweek.
  const next = gameweeks.find((g) => Date.parse(g.start) > ts);
  return next ? next.gw : gameweeks.length ? gameweeks[gameweeks.length - 1].gw : 1;
}
