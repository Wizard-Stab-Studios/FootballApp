import { S, onChange } from '../state.js';
import { LEAGUES } from '../leagues.js';
import { scoreLine } from '../scoring.js';
import { esc, icon, sheet, crest, posBadge, fmtRange, fmtDay, fmtTime, $$ } from '../ui.js';
import { topbar } from './common.js';
import { openPlayer } from './players.js';

let viewGw = null;
let viewLeague = 'all';

export function renderMatches(root, [gwParam]) {
  if (gwParam) viewGw = Number(gwParam);
  if (!viewGw) viewGw = S.D.editGw();
  const draw = async () => {
    const D = S.D;
    const gw = viewGw;
    await D.ensureGw(gw);
    const g = D.gw(gw);
    const fx = D.fixturesInGw(gw);
    root.innerHTML = `${topbar({ title: 'Matches', sub: 'All six leagues, one gameweek' })}
      <div class="gw-nav">
        <button class="icon-btn" id="prev">${icon('chevL')}</button>
        <div class="t"><b>Gameweek ${gw}</b><small>${g ? fmtRange(g.s, g.e) : ''} · ${fx.length} matches</small></div>
        <button class="icon-btn" id="next">${icon('chev')}</button>
      </div>
      <div class="chips mb"><button class="chip ${viewLeague === 'all' ? 'active' : ''}" data-l="all">All</button>${LEAGUES.map((l) => `<button class="chip ${viewLeague === l.id ? 'active' : ''}" data-l="${l.id}">${l.flag} ${l.name}</button>`).join('')}</div>
      ${LEAGUES.filter((l) => viewLeague === 'all' || viewLeague === l.id)
        .map((l) => {
          const list = fx.filter((f) => f.l === l.id).sort((a, b) => a.t - b.t);
          if (!list.length) return '';
          let lastDay = '';
          return `<div class="card flush mb"><div class="lhead"><span style="font-size:18px">${l.flag}</span><span class="grow">${esc(l.name)}</span><span class="lg-dot" style="background:${l.color}"></span></div>
          ${list
            .map((f) => {
              const day = fmtDay(f.t);
              const dayRow = day !== lastDay ? `<div class="tiny muted" style="padding:8px 14px 0;font-weight:700;text-transform:uppercase;letter-spacing:.08em">${(lastDay = day)}</div>` : '';
              const H = D.team(f.h);
              const A = D.team(f.a);
              const mid =
                f.st === 'NS'
                  ? `<div class="s" style="font-size:14px">${fmtTime(f.t)}</div>`
                  : f.st === 'PP' || f.st === 'CAN'
                    ? `<div class="s"><small>${f.st === 'PP' ? 'Postponed' : 'Cancelled'}</small></div>`
                    : `<div class="s ${f.st === 'LIVE' ? 'live' : ''}">${f.hs ?? 0} – ${f.as ?? 0}<small>${f.st === 'LIVE' ? 'LIVE' : 'FT'}</small></div>`;
              return `${dayRow}<div class="fx pressable" data-f="${f.id}"><div class="t">${crest(H, 'md')}<span>${esc(H?.name || '')}</span></div>${mid}<div class="t a">${crest(A, 'md')}<span>${esc(A?.name || '')}</span></div></div>`;
            })
            .join('')}</div>`;
        })
        .join('') || `<div class="card empty"><div class="big">📅</div>No matches this gameweek.</div>`}`;
    root.querySelector('#prev').onclick = () => viewGw > 1 && (viewGw--, draw());
    root.querySelector('#next').onclick = () => viewGw < D.lastGw() && (viewGw++, draw());
    $$('[data-l]', root).forEach((b) => (b.onclick = () => ((viewLeague = b.dataset.l === 'all' ? 'all' : Number(b.dataset.l)), draw())));
    $$('[data-f]', root).forEach((r) => (r.onclick = () => openMatch(fx.find((f) => f.id === Number(r.dataset.f)))));
  };
  draw();
  return onChange((w) => w === 'data' && draw());
}

function openMatch(f) {
  const D = S.D;
  const H = D.team(f.h);
  const A = D.team(f.a);
  const lines = [];
  for (const [pid, ls] of Object.entries(D.gwData[f.gw] || {})) {
    for (const l of ls) if (l.m === f.id) lines.push({ p: D.player(Number(pid)), l });
  }
  const teamBlock = (team) => {
    const rows = lines
      .filter((x) => x.p && x.l.t === team.id)
      .map((x) => ({ ...x, s: scoreLine(x.l, x.p.p) }))
      .sort((a, b) => b.s.pts - a.s.pts);
    if (!rows.length) return '';
    return `<div class="card flush mt"><div class="lhead">${crest(team)}<span class="grow">${esc(team.name)}</span><span class="tiny muted">pts</span></div>${rows
      .map(
        (r) => `<div class="list-row pressable" data-pid="${r.p.id}" style="min-height:48px">${posBadge(r.p.p)}<div class="grow"><div class="title ellipsis" style="font-size:14px">${esc(r.p.n)}</div><div class="meta">${r.l.min}′${r.l.g ? ` · ⚽×${r.l.g}` : ''}${r.l.a ? ` · 🅰️×${r.l.a}` : ''}${r.l.yc ? ' · 🟨' : ''}${r.l.rc ? ' · 🟥' : ''}${r.l.r ? ` · ${r.l.r.toFixed(1)}★` : ''}</div></div><div class="val" style="font-size:17px">${r.s.pts}</div></div>`
      )
      .join('')}</div>`;
  };
  sheet((el) => {
    el.innerHTML = `
      <div class="vs" style="margin:6px 0 10px">
        <div class="side">${crest(H, 'lg')}<b>${esc(H?.name || '')}</b></div>
        <div class="sc">${f.st === 'NS' ? `<span style="font-size:18px">${fmtTime(f.t)}</span>` : `${f.hs ?? 0}<span class="dash">–</span>${f.as ?? 0}`}</div>
        <div class="side">${crest(A, 'lg')}<b>${esc(A?.name || '')}</b></div>
      </div>
      <div class="center small muted">${fmtDay(f.t)} · ${f.st === 'FT' ? 'Full time' : f.st === 'LIVE' ? 'Live' : f.st === 'NS' ? 'Kick-off ' + fmtTime(f.t) : 'Postponed'}</div>
      ${lines.length ? teamBlock(H) + teamBlock(A) : `<div class="empty">${f.st === 'NS' ? 'Fantasy points appear once the match kicks off.' : 'Player stats not synced yet — check back after the next FotMob update.'}</div>`}`;
    $$('[data-pid]', el).forEach((r) => (r.onclick = () => openPlayer(Number(r.dataset.pid), { gw: f.gw })));
  });
}
