import { S, navigate, isCommish } from '../state.js';
import * as G from '../game.js';
import { LEAGUE_BY_ID } from '../leagues.js';
import { POSITIONS } from '../scoring.js';
import { esc, icon, sheet, toast, run, confirmSheet, managerAvatar, posBadge, fmtRange, ago, shortName, $$ } from '../ui.js';
import { topbar, ensureLeagueData, statusBadge, formatLabel } from './common.js';
import { renderDraftRoom } from './draft.js';
import { renderTeam, openManager } from './team.js';
import { renderMarket, renderTrades } from './market.js';
import { openPlayer } from './players.js';

function tabsFor(L) {
  if (L.status === 'predraft') return [['lobby', 'Lobby'], ['rules', 'Rules']];
  if (L.status === 'drafting') return [['draft', 'Draft room'], ['board', 'Board'], ['squads', 'Squads']];
  const t = [['table', 'Table'], ['team', 'My team'], ['matchups', L.settings.format === 'h2h' ? 'Matchups' : 'Gameweeks'], ['players', 'Players'], ['trades', 'Trades'], ['feed', 'Activity']];
  return t;
}

export function renderLeague(root, [id, tabParam, ...rest]) {
  let L = null;
  let tab = tabParam;
  let ctl = null;
  let unsub = null;
  let lastStatus = null;

  root.innerHTML = `${topbar({ title: 'Loading…', back: '#/' })}<div class="skeleton" style="height:180px"></div>`;

  const shell = () => {
    const tabs = tabsFor(L);
    if (!tab || !tabs.some(([k]) => k === tab) && !['board', 'rules'].includes(tab)) tab = tabs[0][0];
    const pending = (L.trades || []).filter((t) => t.status === 'pending' && t.to === S.user.uid).length;
    root.innerHTML = `${topbar({
      title: L.name,
      sub: `${statusBadge(L)} <span style="margin-left:6px">${formatLabel(L)} · ${L.members.length} managers</span>`,
      back: '#/',
      actions: `<button class="icon-btn" id="settings" aria-label="League settings">${icon('gear')}</button>`,
      below: `<nav class="seg" id="tabs">${tabs
        .map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'active' : ''}">${l}${k === 'trades' && pending ? ` <span class="badge pink" style="height:18px;padding:0 6px">${pending}</span>` : ''}</button>`)
        .join('')}</nav>`,
    })}
    <div id="tab" class="mt"></div>`;
    root.querySelector('#settings').onclick = () => openSettings(L);
    $$('#tabs [data-tab]', root).forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.tab;
          history.replaceState(null, '', `#/league/${id}/${tab}`);
          shell();
        })
    );
    mountTab();
  };

  const mountTab = () => {
    ctl?.destroy?.();
    const el = root.querySelector('#tab');
    const R = { lobby: renderLobby, rules: renderLeagueRules, draft: renderDraftRoom, board: renderBoard, squads: renderSquads, table: renderTable, team: renderTeam, matchups: renderMatchups, players: renderMarket, trades: renderTrades, feed: renderFeed }[tab];
    ctl = R(el, L, { id, rest }) || null;
  };

  unsub = S.store.watchLeague(id, async (next) => {
    if (!next) {
      root.innerHTML = `${topbar({ title: 'League', back: '#/' })}<div class="card empty"><div class="big">🫥</div><h3>League not found</h3><p>It may have been deleted.</p><a class="btn mt" href="#/">Home</a></div>`;
      return;
    }
    if (!next.members.includes(S.user.uid)) {
      navigate(`#/join/${next.code}`, { replace: true });
      return;
    }
    const first = !L;
    L = next;
    if (await ensureLeagueData(L)) {
      /* loaded extra gameweeks — fall through and render with them */
    }
    if (first || lastStatus !== L.status) {
      if (!first && lastStatus !== L.status) tab = null;
      lastStatus = L.status;
      shell();
    } else {
      // Refresh the header badges cheaply, then the tab
      const pending = (L.trades || []).filter((t) => t.status === 'pending' && t.to === S.user.uid).length;
      const tb = root.querySelector('[data-tab="trades"]');
      if (tb) tb.innerHTML = `Trades${pending ? ` <span class="badge pink" style="height:18px;padding:0 6px">${pending}</span>` : ''}`;
      if (ctl?.update) ctl.update(L);
      else mountTab();
    }
  });
  return () => {
    unsub?.();
    ctl?.destroy?.();
  };
}

// ------------------------------------------------------------------ lobby (pre-draft)

function inviteUrl(L) {
  return `${location.origin}${location.pathname}#/join/${L.code}`;
}

async function share(L) {
  const url = inviteUrl(L);
  const text = `Join my Continental XI fantasy league “${L.name}”! Code: ${L.code}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Continental XI', text, url });
      return;
    } catch {
      /* cancelled */
    }
  }
  await navigator.clipboard?.writeText(`${text}\n${url}`);
  toast('Invite link copied');
}

function renderLobby(el, L) {
  const draw = (L) => {
    const commish = isCommish(L);
    const slots = L.settings.maxTeams - L.members.length;
    el.innerHTML = `
      <section class="hero center">
        <div class="eyebrow">Invite code</div>
        <div class="invite-code">${esc(L.code)}</div>
        <div class="small" style="color:var(--text-2)">Friends open the app → Join league → enter this code.</div>
        <div class="btn-row mt"><button class="btn" id="share">${icon('share')} Share invite</button><button class="btn ghost" id="copy">${icon('copy')} Copy code</button></div>
      </section>

      <div class="card-title"><h2>Managers</h2><span class="muted small">${L.members.length} / ${L.settings.maxTeams}</span></div>
      <div class="card flush">
        ${L.members
          .map((u) => {
            const m = L.managers[u];
            return `<div class="list-row">${managerAvatar(m)}<div class="grow"><div class="title ellipsis">${esc(m.team)}</div><div class="meta">${esc(m.name)}${u === L.commissioner ? ' · <span class="badge gold" style="height:18px">Commissioner</span>' : ''}${u === S.user.uid ? ' · You' : ''}${m.bot ? ' · Bot' : ''}</div></div>
            ${commish && u !== L.commissioner ? `<button class="icon-btn" data-rm="${u}" aria-label="Remove">${icon('x')}</button>` : ''}</div>`;
          })
          .join('')}
        ${Array.from({ length: slots })
          .map(() => `<div class="list-row" style="opacity:.5"><span class="avatar" style="background:transparent;border:2px dashed var(--border-2)"></span><div class="grow muted">Waiting for a manager…</div></div>`)
          .join('')}
      </div>

      ${
        commish
          ? `<div class="btn-row mt">${slots > 0 ? `<button class="btn ghost" id="bot">${icon('robot')} Add bot</button>` : ''}<button class="btn" id="start" ${L.members.length < 2 ? 'disabled' : ''}>${icon('bolt')} Start draft</button></div>
             <p class="muted small center">Start whenever everyone’s in. Empty spots don’t need filling — or add bots to make it lively.</p>`
          : `<div class="notice mt">${icon('clock')}<div>Waiting for <b>${esc(L.managers[L.commissioner]?.name)}</b> to start the draft. Keep this page open — you’ll be taken to the draft room automatically.</div></div>`
      }

      <div class="card-title"><h2>League settings</h2></div>
      ${settingsSummary(L)}`;
    el.querySelector('#share').onclick = () => share(L);
    el.querySelector('#copy').onclick = async () => {
      await navigator.clipboard?.writeText(L.code);
      toast('Code copied');
    };
    const bot = el.querySelector('#bot');
    if (bot) bot.onclick = () => run(bot, () => S.store.mutate(L.id, (x) => G.addBot(x)));
    const start = el.querySelector('#start');
    if (start)
      start.onclick = async () => {
        const ok = await confirmSheet({
          title: 'Start the draft?',
          text: `${L.members.length} managers · snake order is randomised · ${L.settings.pickSeconds ? `${L.settings.pickSeconds}s per pick (autopick when time runs out)` : 'no pick timer'}. New managers can’t join after this.`,
          ok: 'Start draft',
        });
        if (ok) run(start, () => S.store.mutate(L.id, (x) => G.startDraft(x)));
      };
    $$('[data-rm]', el).forEach((b) => (b.onclick = () => run(b, () => S.store.mutate(L.id, (x) => G.removeManager(x, b.dataset.rm)))));
  };
  draw(L);
  return { update: draw };
}

function settingsSummary(L) {
  const s = L.settings;
  const rows = [
    ['Format', formatLabel(L)],
    ['Squad', '15 players · 2 GK, 5 DEF, 5 MID, 3 FWD'],
    ['Captains', s.captain ? 'On (double points)' : 'Off'],
    ['Pick timer', s.pickSeconds ? (s.pickSeconds >= 3600 ? `${s.pickSeconds / 3600} hour` : `${s.pickSeconds} seconds`) : 'No limit'],
    ['Season', s.length === 'season' ? 'Rest of the season' : `${s.length} gameweeks`],
    ['Leagues', s.comps.map((c) => LEAGUE_BY_ID[c]?.flag).join(' ')],
  ];
  if (L.startGw) rows.push(['Gameweeks', `GW${L.startGw} – GW${L.endGw}`]);
  return `<div class="card flush">${rows.map(([k, v]) => `<div class="list-row" style="min-height:48px"><div class="grow muted">${k}</div><div style="font-weight:650;text-align:right">${v}</div></div>`).join('')}</div>`;
}

function renderLeagueRules(el, L) {
  el.innerHTML = `${settingsSummary(L)}<a class="btn ghost block mt" href="#/rules">${icon('info')} How scoring works</a>`;
}

// ------------------------------------------------------------------ draft board & squads

function renderBoard(el, L) {
  const draw = (L) => {
    if (!L.draft) {
      el.innerHTML = `<div class="card empty">The draft hasn’t started.</div>`;
      return;
    }
    const order = L.draft.order;
    const n = order.length;
    const st = G.draftState(L);
    const rows = [];
    for (let r = 0; r < 15; r++) {
      const cells = order.map((u, c) => {
        const i = r * n + (r % 2 === 0 ? c : n - 1 - c);
        const pk = L.draft.picks[i];
        if (!pk) return `<td class="${st && !st.done && st.pick === i ? 'now' : ''}"><span class="muted">${i + 1}</span></td>`;
        const p = S.D.player(pk.pid);
        return `<td class="${p.p}" data-pid="${p.id}"><b>${esc(shortName(p.n))}</b><span class="muted">${esc(S.D.team(p.t)?.short || '')} · ${p.p}</span></td>`;
      });
      rows.push(`<tr><td class="rd">${r + 1}</td>${cells.join('')}</tr>`);
    }
    el.innerHTML = `<div class="board"><table><thead><tr><th></th>${order.map((u) => `<th><div class="row gap-s">${managerAvatar(L.managers[u], 'xs')}<span class="ellipsis">${esc(L.managers[u].team)}</span></div></th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    $$('[data-pid]', el).forEach((c) => (c.onclick = () => openPlayer(Number(c.dataset.pid), { L })));
  };
  draw(L);
  return { update: draw };
}

function renderSquads(el, L) {
  const draw = (L) => {
    el.innerHTML = L.members
      .map((u) => {
        const m = L.managers[u];
        const ps = (L.rosters[u] || []).map((id) => S.D.player(id));
        return `<div class="card flush"><div class="lhead">${managerAvatar(m, 'sm')}<span class="grow">${esc(m.team)}</span><span class="muted small">${ps.length}/15</span></div>
        ${POSITIONS.map((pos) => {
          const list = ps.filter((p) => p.p === pos);
          return `<div class="list-row" style="min-height:44px">${posBadge(pos)}<div class="grow small">${list.length ? list.map((p) => esc(p.n)).join(', ') : '<span class="muted">—</span>'}</div></div>`;
        }).join('')}</div>`;
      })
      .join('');
  };
  draw(L);
  return { update: draw };
}

// ------------------------------------------------------------------ standings

function renderTable(el, L) {
  const draw = (L) => {
    const table = G.standings(L, S.D);
    const h2h = L.settings.format === 'h2h';
    const cur = S.D.currentGw();
    const liveGw = cur >= L.startGw && cur <= L.endGw && S.D.gwInProgress(cur);
    const champ = L.status === 'complete' ? L.managers[L.final.champion] : null;
    el.innerHTML = `
      ${
        champ
          ? `<div class="champion"><div class="cup">🏆</div><div class="eyebrow" style="color:var(--gold);font-weight:800;letter-spacing:.12em;font-size:12px">CHAMPIONS</div><h2 style="font-size:26px;margin-top:4px">${esc(champ.team)}</h2><div class="muted">${esc(champ.name)}</div></div>`
          : ''
      }
      ${
        L.status === 'active' && cur < L.startGw
          ? `<div class="notice" style="margin-bottom:12px">${icon('clock')}<div>Your league kicks off in <b>Gameweek ${L.startGw}</b>. Set your lineup in <b>My team</b>.</div></div>`
          : ''
      }
      <div class="card flush">
        <table class="table">
          <thead><tr><th class="l">#</th><th class="l">Team</th>${h2h ? '<th>W</th><th>D</th><th>L</th><th>+/-</th>' : '<th>GW</th>'}<th>${h2h ? 'Pts' : 'Total'}</th></tr></thead>
          <tbody>${table
            .map((r) => {
              const m = L.managers[r.uid];
              return `<tr class="${r.uid === S.user.uid ? 'me' : ''} pressable" data-uid="${r.uid}">
                <td class="pos-n ${r.rank <= 3 ? 'medal-' + r.rank : ''}">${r.rank}</td>
                <td class="l"><div class="team-cell">${managerAvatar(m, 'sm')}<div style="min-width:0"><b class="ellipsis">${esc(m.team)}</b><small>${esc(m.name)}${liveGw ? ` · <span style="color:var(--green)">${r.live} live</span>` : ''}</small></div></div></td>
                ${h2h ? `<td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.pf - r.pa > 0 ? '+' : ''}${r.pf - r.pa}</td>` : `<td>${r.gws[Math.min(cur, L.endGw)] ?? '–'}</td>`}
                <td class="pts">${h2h ? r.pts : r.pf}</td></tr>`;
            })
            .join('')}</tbody>
        </table>
      </div>
      <p class="muted small center">${h2h ? `Win 3 · Draw 1 · tiebreak: points scored${liveGw ? ` · GW${cur} counts when it finishes` : ''}` : 'Total fantasy points'} · GW${L.startGw}–${L.endGw}</p>
      <a class="btn ghost block mt" href="#/league/${L.id}/board">${icon('list')} Draft recap</a>`;
    $$('[data-uid]', el).forEach((tr) => (tr.onclick = () => openManager(L, tr.dataset.uid, Math.min(Math.max(cur, L.startGw), L.endGw))));
  };
  draw(L);
  return { update: draw };
}

// ------------------------------------------------------------------ matchups / gameweeks

function renderMatchups(el, L) {
  const cur = S.D.currentGw();
  let gw = Math.min(Math.max(cur, L.startGw), L.endGw);
  let latest = L;
  const draw = async () => {
    const L = latest;
    await S.D.ensureGw(gw);
    const g = S.D.gw(gw);
    const scores = G.gwScores(L, gw, S.D);
    const finished = S.D.gwFinished(gw);
    const started = S.D.gwStarted(gw);
    const h2h = L.settings.format === 'h2h';
    let body;
    if (h2h) {
      const pairs = [...(L.schedule?.[gw] || [])].sort((a, b) => (b.h === S.user.uid || b.a === S.user.uid) - (a.h === S.user.uid || a.a === S.user.uid));
      body = pairs
        .map((m, i) => {
          const name = (u) => (u === G.AVG ? { team: 'League average', name: 'Bye week', color: '#555' } : L.managers[u]);
          const hs = started ? scores[m.h] : '–';
          const as = started ? scores[m.a] : '–';
          const mine = m.h === S.user.uid || m.a === S.user.uid;
          return `<div class="card ${mine ? '' : 'tight'} pressable" data-m="${i}" style="${mine ? 'border-color:rgba(0,255,135,.35)' : ''}">
            ${mine ? `<div class="eyebrow center small" style="color:var(--green);font-weight:800;letter-spacing:.1em;margin-bottom:8px">YOUR MATCHUP</div>` : ''}
            <div class="vs">
              <div class="side">${managerAvatar(name(m.h), mine ? '' : 'sm')}<b class="ellipsis">${esc(name(m.h).team)}</b><small>${esc(name(m.h).name)}</small></div>
              <div class="sc" style="${mine ? '' : 'font-size:28px'}">${hs}<span class="dash">:</span>${as}</div>
              <div class="side">${managerAvatar(name(m.a), mine ? '' : 'sm')}<b class="ellipsis">${esc(name(m.a).team)}</b><small>${esc(name(m.a).name)}</small></div>
            </div>
            ${started && !finished ? '<div class="center mt"><span class="badge green live">Live</span></div>' : finished ? '<div class="center small muted mt">Final</div>' : ''}
          </div>`;
        })
        .join('');
      el._pairs = pairs;
    } else {
      const ranked = L.members.map((u) => ({ u, s: scores[u] })).sort((a, b) => b.s - a.s);
      body = `<div class="card flush">${ranked
        .map(
          (r, i) => `<div class="list-row pressable" data-uid="${r.u}"><span class="num" style="width:22px;font-weight:800">${i + 1}</span>${managerAvatar(L.managers[r.u], 'sm')}<div class="grow"><div class="title">${esc(L.managers[r.u].team)}</div><div class="meta">${esc(L.managers[r.u].name)}</div></div><div class="val">${started ? r.s : '–'}<small>pts</small></div></div>`
        )
        .join('')}</div>`;
    }
    el.innerHTML = `
      <div class="gw-nav">
        <button class="icon-btn" id="prev" ${gw <= L.startGw ? 'disabled style="opacity:.3"' : ''}>${icon('chevL')}</button>
        <div class="t"><b>Gameweek ${gw}</b><small>${g ? fmtRange(g.s, g.e) : ''}</small></div>
        <button class="icon-btn" id="next" ${gw >= L.endGw ? 'disabled style="opacity:.3"' : ''}>${icon('chev')}</button>
      </div>${body}`;
    el.querySelector('#prev').onclick = () => gw > L.startGw && (gw--, draw());
    el.querySelector('#next').onclick = () => gw < L.endGw && (gw++, draw());
    $$('[data-m]', el).forEach((c) => (c.onclick = () => openMatchup(L, el._pairs[Number(c.dataset.m)], gw)));
    $$('[data-uid]', el).forEach((c) => (c.onclick = () => openManager(L, c.dataset.uid, gw)));
  };
  draw();
  return {
    update(L) {
      latest = L;
      draw();
    },
  };
}

function openMatchup(L, m, gw) {
  if (m.h === G.AVG || m.a === G.AVG) return openManager(L, m.h === G.AVG ? m.a : m.h, gw);
  const A = G.teamScore(L, m.h, gw, S.D);
  const B = G.teamScore(L, m.a, gw, S.D);
  const row = (x, right = false) => {
    if (!x) return '<div></div>';
    const p = S.D.player(x.pid);
    return `<div class="p ${right ? 'r' : ''}">${posBadge(p.p)}<span class="ellipsis">${esc(shortName(p.n))}${x.mult > 1 ? ' <b style="color:var(--gold)">(C)</b>' : ''}${x.subIn ? ' ↑' : ''}</span></div>`;
  };
  sheet((el) => {
    el.innerHTML = `<div class="vs" style="margin-bottom:12px">
        <div class="side">${managerAvatar(L.managers[m.h])}<b>${esc(L.managers[m.h].team)}</b></div>
        <div class="sc">${A.total}<span class="dash">:</span>${B.total}</div>
        <div class="side">${managerAvatar(L.managers[m.a])}<b>${esc(L.managers[m.a].team)}</b></div></div>
      <div class="card flush">${A.rows
        .map((a, i) => {
          const b = B.rows[i];
          return `<div class="mrow">${row(a)}<div class="n">${a.pts * a.mult}</div><div class="n">${b ? b.pts * b.mult : ''}</div>${row(b, true)}</div>`;
        })
        .join('')}</div>
      <p class="tiny muted center mt">GW${gw} · automatic substitutions applied when a starter doesn’t play.</p>`;
  });
}

// ------------------------------------------------------------------ activity feed

function feedText(L, a) {
  const mg = (u) => `<b>${esc(L.managers[u]?.team || 'A manager')}</b>`;
  const pl = (id) => `<b>${esc(S.D.player(id)?.n || 'player')}</b>`;
  switch (a.type) {
    case 'create': return ['🏟️', `${mg(a.uid)} created the league`];
    case 'join': return ['👋', `${mg(a.uid)} joined`];
    case 'bot': return ['🤖', `${mg(a.uid)} (bot) joined`];
    case 'draftStart': return ['⚡', 'The draft has started'];
    case 'draftDone': return ['✅', `Draft complete — the season starts in GW${a.gw}`];
    case 'fa': return ['🔁', `${mg(a.uid)} signed ${pl(a.add)} and released ${pl(a.drop)}`];
    case 'tradeOffer': return ['📨', `${mg(a.uid)} sent a trade offer to ${mg(a.to)}`];
    case 'tradeReject': return ['🙅', `${mg(a.uid)} rejected a trade from ${mg(a.to)}`];
    case 'trade': return ['🤝', `${mg(a.uid)} and ${mg(a.to)} completed a trade: ${a.give.map(pl).join(', ')} ⇄ ${a.get.map(pl).join(', ')}`];
    case 'complete': return ['🏆', `${mg(a.uid)} are the champions!`];
    default: return ['•', esc(a.type)];
  }
}

function renderFeed(el, L) {
  const draw = (L) => {
    const draftPicks = (L.draft?.picks || []).length;
    el.innerHTML = `<div class="card flush">${(L.activity || [])
      .map((a) => {
        const [ic, txt] = feedText(L, a);
        return `<div class="feed-item"><span class="ic">${ic}</span><div class="grow">${txt}<div class="muted tiny" style="margin-top:3px">${ago(a.at)}</div></div></div>`;
      })
      .join('')}</div>${draftPicks ? `<p class="muted small center">${draftPicks} draft picks · see the <a href="#/league/${L.id}/board">draft recap</a></p>` : ''}`;
  };
  draw(L);
  return { update: draw };
}

// ------------------------------------------------------------------ settings sheet

function openSettings(L) {
  const me = L.managers[S.user.uid];
  const commish = isCommish(L);
  sheet((el, close) => {
    el.innerHTML = `<h3>League settings</h3>
      <form id="mine" class="mt">
        <div class="field"><label>Your team name</label><input class="input" name="team" maxlength="26" value="${esc(me.team)}"></div>
        <div class="field"><label>Colour</label><div class="chips">${G.MANAGER_COLORS.map((c) => `<button type="button" class="chip" data-c="${c}" style="width:30px;padding:0;background:${c};border:2px solid ${c === me.color ? '#fff' : 'transparent'}"></button>`).join('')}</div></div>
        ${commish ? `<div class="field"><label>League name</label><input class="input" name="lname" maxlength="32" value="${esc(L.name)}"></div>` : ''}
        <button class="btn block">Save</button>
      </form>
      <div class="card-title"><h2 style="font-size:15px">Invite</h2></div>
      <div class="card tight row"><div class="grow"><div class="muted small">Code</div><div class="num" style="font-size:22px;font-weight:800;letter-spacing:.15em">${esc(L.code)}</div></div><button class="btn sm ghost" id="sh">${icon('share')} Share</button></div>
      ${L.status === 'predraft' && !commish ? `<button class="btn danger block mt" id="leave">Leave league</button>` : ''}
      ${commish ? `<button class="btn danger block mt" id="del">${icon('trash')} Delete league</button>` : ''}
      <div class="mt">${settingsSummary(L)}</div>`;
    let color = me.color;
    $$('[data-c]', el).forEach(
      (b) =>
        (b.onclick = () => {
          color = b.dataset.c;
          $$('[data-c]', el).forEach((x) => (x.style.borderColor = x === b ? '#fff' : 'transparent'));
        })
    );
    el.querySelector('#sh').onclick = () => share(L);
    const f = el.querySelector('#mine');
    f.onsubmit = (e) => {
      e.preventDefault();
      run(f.querySelector('button'), async () => {
        await S.store.mutate(L.id, (x) => {
          const taken = Object.entries(x.managers).some(([u, m]) => u !== S.user.uid && m.color === color);
          x.managers[S.user.uid].team = f.team.value.trim() || x.managers[S.user.uid].team;
          if (!taken) x.managers[S.user.uid].color = color;
          if (commish && f.lname?.value.trim()) x.name = f.lname.value.trim();
        });
        toast('Saved');
        close();
      });
    };
    const leave = el.querySelector('#leave');
    if (leave)
      leave.onclick = () =>
        run(leave, async () => {
          if (!(await confirmSheet({ title: 'Leave league?', text: 'You can re-join with the code before the draft starts.', ok: 'Leave', danger: true }))) return;
          await S.store.mutate(L.id, (x) => {
            x.members = x.members.filter((u) => u !== S.user.uid);
            delete x.managers[S.user.uid];
            delete x.rosters[S.user.uid];
          });
          navigate('#/');
        });
    const del = el.querySelector('#del');
    if (del)
      del.onclick = () =>
        run(del, async () => {
          if (!(await confirmSheet({ title: `Delete “${L.name}”?`, text: 'This permanently removes the league for everyone. Finished leagues stay in each manager’s trophy history.', ok: 'Delete', danger: true }))) return;
          await S.store.deleteLeague(L.id);
          toast('League deleted');
          navigate('#/');
        });
  });
}
