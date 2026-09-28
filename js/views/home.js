import { S, onChange } from '../state.js';
import { LEAGUES } from '../leagues.js';
import { esc, icon, managerAvatar, playerAvatar, crest, posBadge, countdownParts, fmtRange, fmtDay, fmtTime, ago } from '../ui.js';
import { ensureLeagueData, statusBadge, leagueSummary, formatLabel } from './common.js';
import { openPlayer } from './players.js';

export function renderHome(root) {
  let tick;
  const draw = () => {
    const D = S.D;
    const cur = D.currentGw();
    const edit = D.editGw();
    const g = D.gw(edit);
    const now = Date.now();
    const next = D.fixturesInGw(edit).filter((f) => f.t > now).sort((a, b) => a.t - b.t)[0];
    const live = D.fixturesInGw(cur).filter((f) => f.st === 'LIVE').length;
    const me = S.profile || {};
    const hour = new Date().getHours();
    const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const pending = [];
    for (const L of S.myLeagues) {
      for (const t of L.trades || []) if (t.status === 'pending' && t.to === S.user.uid) pending.push({ L, t });
    }

    root.innerHTML = `
      <div class="greet">
        <div class="grow"><div class="hi">${hello}</div><h1 class="ellipsis">${esc(me.name || S.user.name)}</h1></div>
        <a href="#/profile" aria-label="Profile">${managerAvatar({ name: me.name, team: me.name, color: me.color })}</a>
      </div>

      <section class="hero gw-hero">
        <div class="row between">
          <span class="eyebrow">${D.meta.season ? esc(D.meta.season) + ' · ' : ''}Gameweek</span>
          ${D.meta.source === 'sample' ? `<span class="badge gold" title="Run the FotMob sync workflow to load real data">Demo data</span>` : `<span class="badge cyan">FotMob · ${ago(Date.parse(D.meta.updatedAt))}</span>`}
        </div>
        <h2>Gameweek ${edit}</h2>
        <div class="small" style="color:var(--text-2)">${g ? fmtRange(g.s, g.e) : ''} · ${D.fixturesInGw(edit).length} matches across 6 leagues${live ? ` · <b style="color:var(--green)">${live} live now</b>` : ''}</div>
        ${
          next
            ? `<div class="small mt" style="color:var(--text-2)">Next kickoff · ${fmtDay(next.t)} ${fmtTime(next.t)}</div><div class="countdown" id="cd"></div>`
            : `<div class="small mt" style="color:var(--text-2)">All matches underway or finished.</div>`
        }
        <div class="league-logos">${LEAGUES.map((l) => `<span><i class="lg-dot" style="background:${l.color}"></i>${l.short}</span>`).join('')}</div>
      </section>

      <div class="quick">
        <a class="card pressable" href="#/create"><span class="ico" style="background:rgba(0,255,135,.14);color:var(--green)">${icon('plus')}</span><span><b>Create league</b><small>Invite your mates</small></span></a>
        <a class="card pressable" href="#/join"><span class="ico" style="background:rgba(4,245,255,.12);color:var(--cyan)">${icon('users')}</span><span><b>Join league</b><small>Got a code?</small></span></a>
      </div>

      ${
        pending.length
          ? `<div class="card-title"><h2>Needs your attention</h2></div>
        <div class="card flush">${pending
          .map(
            ({ L, t }) => `<a class="list-row pressable" href="#/league/${L.id}/trades">${managerAvatar(L.managers[t.from], 'sm')}<div class="grow"><div class="title">Trade offer from ${esc(L.managers[t.from]?.team)}</div><div class="meta">${esc(L.name)} · ${t.give.length} for ${t.get.length}</div></div>${icon('chev')}</a>`
          )
          .join('')}</div>`
          : ''
      }

      <div class="card-title"><h2>My leagues</h2>${S.myLeagues.length ? `<a href="#/create">+ New</a>` : ''}</div>
      <div id="leagues">${leaguesHtml()}</div>

      <div class="card-title"><h2>Top performers · GW${topGw()}</h2><a href="#/players">All players</a></div>
      <div class="hscroll" id="perf">${performersHtml()}</div>
    `;
    root.querySelectorAll('[data-pid]').forEach((el) => (el.onclick = () => openPlayer(Number(el.dataset.pid))));
    if (next) startCountdown(next.t);
    // Load gameweek data the league cards need, then redraw once.
    Promise.all(S.myLeagues.map(ensureLeagueData)).then((r) => r.some(Boolean) && draw());
  };

  const topGw = () => {
    const cur = S.D.currentGw();
    return S.D.hasGw(cur) && Object.keys(S.D.gwData[cur] || {}).length > 50 ? cur : cur - 1;
  };

  const leaguesHtml = () => {
    if (!S.myLeagues.length)
      return `<div class="card empty"><div class="big">🏟️</div><h3>No leagues yet</h3><p>Create a private league and share the invite code, or join a friend’s.</p>
        <div class="btn-row mt"><a class="btn" href="#/create">Create league</a><a class="btn ghost" href="#/join">Join</a></div></div>`;
    return S.myLeagues
      .map((L) => {
        const m = L.managers[S.user.uid] || {};
        const s = leagueSummary(L);
        return `<a class="card lcard pressable" href="#/league/${L.id}" style="--c:${m.color}">
          <div class="grow">
            <div class="row gap-s" style="margin-bottom:4px">${statusBadge(L)}<span class="badge">${formatLabel(L)}</span></div>
            <div style="font-weight:750;font-size:16.5px" class="ellipsis">${esc(L.name)}</div>
            <div class="muted small ellipsis">${esc(m.team || '')} · ${L.members.length} managers</div>
          </div>
          <div class="rank">${esc(s.big)}<small>${esc(s.small)}</small></div>
        </a>`;
      })
      .join('');
  };

  const performersHtml = () => {
    const gw = topGw();
    const data = S.D.gwData[gw];
    if (!data) return `<div class="muted small" style="padding:8px 2px">No points yet this season.</div>`;
    const top = Object.keys(data)
      .map((id) => ({ p: S.D.player(Number(id)), pts: S.D.gwPoints(Number(id), gw).pts }))
      .filter((x) => x.p)
      .sort((a, b) => b.pts - a.pts)
      .slice(0, 12);
    return top
      .map(
        ({ p, pts }) => `<div class="card perf pressable" data-pid="${p.id}">
          ${playerAvatar(p)}
          <div class="small ellipsis" style="font-weight:700">${esc(p.n)}</div>
          <div class="row" style="justify-content:center;gap:5px;margin:4px 0">${crest(S.D.team(p.t))}${posBadge(p.p)}</div>
          <div class="pts">${pts}</div><div class="tiny muted">points</div>
        </div>`
      )
      .join('');
  };

  const startCountdown = (t) => {
    clearInterval(tick);
    const el = root.querySelector('#cd');
    const upd = () => {
      const c = countdownParts(t - Date.now());
      if (el) el.innerHTML = [['d', 'days'], ['h', 'hrs'], ['m', 'min'], ['s', 'sec']].map(([k, l]) => `<div><b>${String(c[k]).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
    };
    upd();
    tick = setInterval(upd, 1000);
  };

  draw();
  const off = onChange((what) => (what === 'leagues' || what === 'data' || what === 'profile') && draw());
  return () => {
    off();
    clearInterval(tick);
  };
}
