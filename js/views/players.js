import { S, onChange } from '../state.js';
import * as G from '../game.js';
import { LEAGUES, LEAGUE_BY_ID } from '../leagues.js';
import { POS_INFO } from '../scoring.js';
import { esc, icon, sheet, playerAvatar, crest, posBadge, managerAvatar } from '../ui.js';
import { topbar } from './common.js';

export const SORTS = [
  ['tot', 'Total points'],
  ['form', 'Form'],
  ['g', 'Goals'],
  ['a', 'Assists'],
  ['r', 'Avg rating'],
  ['cs', 'Clean sheets'],
  ['min', 'Minutes'],
];
const fmtSort = (p, k) => (k === 'r' ? (p.r ? p.r.toFixed(2) : '–') : k === 'form' ? (p.form ?? 0).toFixed(1) : p[k] ?? 0);

/** Filterable player list used by the Players tab, the draft room and the league Players tab. */
export function playerFilter({ root, filters, onPick, rowExtra = () => '', filterFn = () => true, limit = 60 }) {
  const f = filters;
  const draw = () => {
    const q = f.q.trim().toLowerCase();
    let list = S.D.players().filter(
      (p) =>
        !p.x &&
        (f.league === 'all' || p.l === f.league) &&
        (f.pos === 'all' || p.p === f.pos) &&
        (!q || p.n.toLowerCase().includes(q) || (S.D.team(p.t)?.name || '').toLowerCase().includes(q)) &&
        filterFn(p)
    );
    const k = f.sort;
    list.sort((a, b) => (b[k] ?? -1) - (a[k] ?? -1) || (b.tot || 0) - (a.tot || 0));
    const shown = list.slice(0, f.limit || limit);
    root.querySelector('[data-list]').innerHTML = shown.length
      ? shown
          .map((p) => {
            const t = S.D.team(p.t);
            return `<div class="list-row pressable" data-pid="${p.id}">
          ${playerAvatar(p)}
          <div class="grow"><div class="title ellipsis">${esc(p.n)}${p.inj ? ' <span title="Injured">🚑</span>' : ''}</div>
          <div class="meta">${posBadge(p.p)} ${crest(t)} <span class="ellipsis">${esc(t?.short || '')}</span> ${LEAGUE_BY_ID[p.l]?.flag || ''}</div></div>
          ${rowExtra(p)}
          <div class="val">${fmtSort(p, k)}<small>${SORTS.find((s) => s[0] === k)[1].replace('Total points', 'pts')}</small></div>
        </div>`;
          })
          .join('') + (list.length > shown.length ? `<button class="btn ghost block" data-more style="border-radius:0">Show more (${list.length - shown.length})</button>` : '')
      : `<div class="empty"><div class="big">🔍</div>No players match.</div>`;
    root.querySelectorAll('[data-pid]').forEach((el) =>
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-act]')) return;
        onPick(Number(el.dataset.pid), e);
      })
    );
    const more = root.querySelector('[data-more]');
    if (more) more.onclick = () => ((f.limit = (f.limit || limit) + 60), draw());
  };
  root.innerHTML = `
    <div class="search">${icon('search')}<input class="input" data-q placeholder="Search players or clubs" value="${esc(f.q)}"></div>
    <div class="chips mt" data-leagues><button class="chip ${f.league === 'all' ? 'active' : ''}" data-l="all">All leagues</button>${LEAGUES.filter((l) => !f.comps || f.comps.includes(l.id))
      .map((l) => `<button class="chip ${f.league === l.id ? 'active' : ''}" data-l="${l.id}">${l.flag} ${l.short}</button>`)
      .join('')}</div>
    <div class="row mt" style="gap:8px">
      <div class="chips grow" data-pos><button class="chip ${f.pos === 'all' ? 'active' : ''}" data-p="all">All</button>${Object.keys(POS_INFO)
        .map((p) => `<button class="chip ${f.pos === p ? 'active' : ''}" data-p="${p}">${p}</button>`)
        .join('')}</div>
      <select class="input" data-sort style="width:auto;height:34px;font-size:13px;padding:0 30px 0 10px;background-position:calc(100% - 16px) 15px,calc(100% - 11px) 15px">${SORTS.map(([k, l]) => `<option value="${k}" ${f.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div class="card flush mt" data-list></div>`;
  let deb;
  root.querySelector('[data-q]').oninput = (e) => {
    clearTimeout(deb);
    deb = setTimeout(() => ((f.q = e.target.value), (f.limit = limit), draw()), 120);
  };
  root.querySelectorAll('[data-l]').forEach(
    (b) =>
      (b.onclick = () => {
        f.league = b.dataset.l === 'all' ? 'all' : Number(b.dataset.l);
        root.querySelectorAll('[data-l]').forEach((x) => x.classList.toggle('active', x === b));
        f.limit = limit;
        draw();
      })
  );
  root.querySelectorAll('[data-p]').forEach(
    (b) =>
      (b.onclick = () => {
        f.pos = b.dataset.p;
        root.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('active', x === b));
        f.limit = limit;
        draw();
      })
  );
  root.querySelector('[data-sort]').onchange = (e) => ((f.sort = e.target.value), draw());
  draw();
  return { redraw: draw };
}

const globalFilters = { q: '', league: 'all', pos: 'all', sort: 'tot' };

export function renderPlayers(root) {
  root.innerHTML = `${topbar({ title: 'Players', sub: `${S.D.players().filter((p) => !p.x).length.toLocaleString()} players · 6 leagues` })}<div id="pf"></div>`;
  const pf = playerFilter({ root: root.querySelector('#pf'), filters: globalFilters, onPick: (pid) => openPlayer(pid) });
  return onChange((w) => w === 'data' && pf.redraw());
}

// ------------------------------------------------------------------ player sheet

function fdrColor(rank, n) {
  if (!rank) return 'var(--surface-3)';
  const x = (rank - 1) / Math.max(1, n - 1); // 0 = top of the table (hard)
  return x < 0.2 ? '#e90052' : x < 0.45 ? '#ff8a5c' : x < 0.7 ? '#9aa0b5' : '#00d673';
}

/**
 * @param pid player id
 * @param opts { L: league context, actions: [{ label, cls, onClick(close) }], gw }
 */
export function openPlayer(pid, opts = {}) {
  const D = S.D;
  const p = D.player(pid);
  if (!p) return;
  const t = D.team(p.t);
  const lg = LEAGUE_BY_ID[p.l];
  const L = opts.L;
  sheet((el, close) => {
    const draw = () => {
      const cur = D.currentGw();
      const histGws = (D.meta.gwWithData || []).filter((g) => g <= cur).slice(-10);
      const hist = histGws.map((g) => ({ g, pts: D.hasGw(g) ? D.gwPoints(pid, g).pts : null }));
      const max = Math.max(4, ...hist.map((h) => h.pts || 0));
      const detailGw = opts.gw || [...histGws].reverse().find((g) => D.hasGw(g) && D.gwPoints(pid, g).min > 0) || cur;
      const det = D.gwPoints(pid, detailGw);
      const upcoming = [];
      for (let g = D.editGw(); g <= Math.min(D.lastGw(), D.editGw() + 4); g++) {
        const fx = D.teamFixtures(p.t, g);
        upcoming.push({ g, fx });
      }
      const owner = L ? G.ownerOf(L, pid) : null;
      el.innerHTML = `
        <div class="phead">
          ${playerAvatar(p, 'lg')}
          <div class="grow">
            <h3>${esc(p.n)}</h3>
            <div class="row gap-s small muted" style="margin-top:4px">${crest(t)} ${esc(t?.name || '')}</div>
            <div class="row gap-s mt" style="margin-top:8px">${posBadge(p.p)}<span class="badge">${lg?.flag || ''} ${esc(lg?.name || '')}</span>${p.no ? `<span class="badge">#${p.no}</span>` : ''}${p.inj ? '<span class="badge pink">Injured</span>' : ''}${p.x ? '<span class="badge">Left league</span>' : ''}</div>
          </div>
        </div>
        ${
          L
            ? `<div class="notice" style="margin-bottom:12px">${owner ? managerAvatar(L.managers[owner], 'xs') : icon('check')}<div>${owner ? `Owned by <b>${esc(L.managers[owner].team)}</b>${owner === S.user.uid ? ' (you)' : ''}` : '<b>Free agent</b> in this league'}${D.isLocked(pid) ? ' · 🔒 locked this GW' : ''}</div></div>`
            : ''
        }
        ${opts.actions?.length ? `<div class="btn-row" style="margin-bottom:14px">${opts.actions.map((a, i) => `<button class="btn ${a.cls || ''}" data-a="${i}" ${a.disabled ? 'disabled' : ''}>${a.label}</button>`).join('')}</div>` : ''}
        <div class="stats">
          <div class="stat hl"><b>${p.tot || 0}</b><span>Points</span></div>
          <div class="stat"><b>${(p.form || 0).toFixed(1)}</b><span>Form</span></div>
          <div class="stat"><b>${p.r ? p.r.toFixed(2) : '–'}</b><span>Rating</span></div>
          <div class="stat"><b>${p.g || 0}</b><span>Goals</span></div>
          <div class="stat"><b>${p.a || 0}</b><span>Assists</span></div>
          <div class="stat"><b>${p.p === 'GK' || p.p === 'DEF' ? p.cs || 0 : p.min || 0}</b><span>${p.p === 'GK' || p.p === 'DEF' ? 'Clean sh.' : 'Minutes'}</span></div>
        </div>

        <div class="card-title" style="margin-top:18px"><h2 style="font-size:15px">Points history</h2></div>
        <div class="card tight">
          ${
            hist.length
              ? `<div class="bars">${hist.map((h) => `<div class="${h.pts ? '' : 'zero'}" style="height:${h.pts ? Math.max(4, (Math.max(0, h.pts) / max) * 100) : 2}%"><span>${h.pts ?? ''}</span></div>`).join('')}</div>
            <div class="bars-x">${hist.map((h) => `<span>${h.g}</span>`).join('')}</div>`
              : '<div class="muted small">No matches yet.</div>'
          }
        </div>

        <div class="card-title" style="margin-top:18px"><h2 style="font-size:15px">GW${detailGw} breakdown</h2><span class="muted small">${det.min}′ played</span></div>
        <div class="card tight">
          ${
            det.matches.length
              ? `<table class="breakdown">${det.matches
                  .flatMap((m) => m.items)
                  .map((i) => `<tr><td>${esc(i.label)}</td><td>${esc(i.value)}</td><td style="color:${i.pts < 0 ? 'var(--red)' : 'var(--green)'}">${i.pts > 0 ? '+' : ''}${i.pts}</td></tr>`)
                  .join('')}<tr class="tot"><td><b>Total</b></td><td></td><td>${det.pts}</td></tr></table>`
              : `<div class="muted small">${D.hasFixture(pid, detailGw) ? 'Hasn’t played yet this gameweek.' : 'No fixture this gameweek.'}</div>`
          }
        </div>

        <div class="card-title" style="margin-top:18px"><h2 style="font-size:15px">Upcoming</h2></div>
        <div class="row" style="gap:6px">${upcoming
          .map(({ g, fx }) => {
            if (!fx.length) return `<div class="stat" style="flex:1;padding:8px 4px"><span>GW${g}</span><b style="font-size:13px">—</b></div>`;
            return `<div class="stat" style="flex:1;padding:8px 4px"><span>GW${g}</span>${fx
              .map((f) => {
                const home = f.h === p.t;
                const opp = D.team(home ? f.a : f.h);
                return `<b style="font-size:12.5px;margin-top:4px;border-radius:6px;padding:3px 0;color:#0a0614;background:${fdrColor(opp?.rank, D.teamsInLeague(opp?.l))}">${esc(opp?.short || '?')} ${home ? '(H)' : '(A)'}</b>`;
              })
              .join('')}</div>`;
          })
          .join('')}</div>
        <p class="tiny muted center mt">Colours show opponent strength by league position. Data: FotMob.</p>`;
      el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => opts.actions[Number(b.dataset.a)].onClick(close)));
    };
    draw();
    const need = (D.meta.gwWithData || []).filter((g) => g <= D.currentGw()).slice(-10).filter((g) => !D.hasGw(g));
    if (need.length) D.ensureGws(need).then(() => el.isConnected && draw());
  });
}
