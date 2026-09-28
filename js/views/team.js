import { S } from '../state.js';
import * as G from '../game.js';
import { POSITIONS, isValidFormation, formationLabel } from '../scoring.js';
import { LEAGUE_BY_ID } from '../leagues.js';
import { esc, icon, sheet, run, toast, shirt, managerAvatar, fmtRange, haptic, shortName, $$ } from '../ui.js';
import { openPlayer } from './players.js';

function fixtureLabel(pid, gw) {
  const p = S.D.player(pid);
  const fx = S.D.teamFixtures(p.t, gw);
  if (!fx.length) return '—';
  return fx
    .map((f) => {
      const home = f.h === p.t;
      const opp = S.D.team(home ? f.a : f.h);
      return `${opp?.short || '?'} (${home ? 'H' : 'A'})`;
    })
    .join(', ');
}

function pcardHtml({ pid, gw, showPts, score, lu, cls = '', captains = true }) {
  const p = S.D.player(pid);
  const team = S.D.team(p.t);
  const s = S.D.gwPoints(pid, gw);
  const mult = score && score.capPid === pid ? 2 : 1;
  const subbedOut = score?.subs?.some((x) => x.out === pid);
  const subbedIn = score?.subs?.some((x) => x.in === pid);
  const last = shortName(p.n);
  const locked = !showPts && S.D.isLocked(pid);
  return `<div class="pcard ${cls} ${subbedOut ? 'subbed' : ''}" data-pid="${pid}">
    ${captains && lu?.c === pid ? '<span class="cap">C</span>' : captains && lu?.vc === pid ? '<span class="cap vc">V</span>' : ''}
    <span class="flag tiny">${LEAGUE_BY_ID[p.l]?.flag || ''}</span>
    ${locked ? `<span class="lock">${icon('lock')}</span>` : ''}
    ${shirt(team, p.p === 'GK')}
    <div class="nm">${esc(last)}${p.inj ? ' 🚑' : ''}</div>
    ${
      showPts
        ? `<div class="inf pts">${s.pts * mult}${subbedIn ? ' ↑' : ''}${S.D.playerGwLive(pid, gw) ? ' •' : ''}</div>`
        : `<div class="inf">${esc(fixtureLabel(pid, gw))}</div>`
    }
  </div>`;
}

export function pitchHtml({ L, lu, gw, score, showPts, selected = null, targets = new Set(), editable = false }) {
  const byPos = (pos) => lu.xi.filter((pid) => S.D.player(pid).p === pos);
  const card = (pid) =>
    pcardHtml({
      pid,
      gw,
      showPts,
      score,
      lu,
      captains: L.settings.captain,
      cls: selected === pid ? 'selected' : selected !== null ? (targets.has(pid) ? 'target' : 'dim') : '',
    });
  return `
    <div class="pitch">
      <span class="formation-tag">${formationLabel(lu.xi.map((p) => S.D.player(p).p))}</span>
      ${showPts ? `<span class="score-tag"><b>${score.total}</b><span>${score.live ? 'live pts' : 'points'}</span></span>` : ''}
      <div style="height:18px"></div>
      ${POSITIONS.map((pos) => `<div class="pitch-row">${byPos(pos).map(card).join('')}</div>`).join('')}
    </div>
    <div class="bench">
      <div class="bench-label">Substitutes${editable ? ' · order = auto-sub priority' : ''}</div>
      <div class="pitch-row">${lu.bench.map(card).join('')}</div>
    </div>`;
}

export function renderTeam(el, L0) {
  let L = L0;
  const me = S.user.uid;
  const editGw = S.D.editGw();
  let gw = Math.min(Math.max(editGw, L.startGw), L.endGw);
  let selected = null;

  const draw = async () => {
    await S.D.ensureGw(gw);
    const lu = G.lineupFor(L, me, gw);
    if (!lu) {
      el.innerHTML = `<div class="card empty">No lineup yet.</div>`;
      return;
    }
    const editable = gw === S.D.editGw() && L.status === 'active';
    const started = S.D.gwStarted(gw);
    const score = G.teamScore(L, me, gw, S.D);
    const g = S.D.gw(gw);
    const targets = new Set();
    if (selected !== null) {
      for (const pid of [...lu.xi, ...lu.bench]) if (pid !== selected && swapResult(lu, selected, pid)) targets.add(pid);
    }
    el.innerHTML = `
      <div class="gw-nav">
        <button class="icon-btn" id="prev" ${gw <= L.startGw ? 'disabled style="opacity:.3"' : ''}>${icon('chevL')}</button>
        <div class="t"><b>Gameweek ${gw}</b><small>${g ? fmtRange(g.s, g.e) : ''}${editable ? ' · editable' : ''}</small></div>
        <button class="icon-btn" id="next" ${gw >= Math.min(L.endGw, S.D.editGw()) ? 'disabled style="opacity:.3"' : ''}>${icon('chev')}</button>
      </div>
      ${
        editable
          ? `<div class="notice" style="margin-bottom:12px">${icon('info')}<div>${selected !== null ? `<b>Tap a highlighted player</b> to swap with ${esc(S.D.player(selected).n)}, or tap them again to cancel.` : `Tap a player to substitute or set captain. Players lock individually at their match’s kickoff 🔒.`}</div></div>`
          : ''
      }
      ${pitchHtml({ L, lu, gw, score, showPts: started, selected, targets, editable })}
      ${
        editable
          ? `<div class="btn-row mt"><button class="btn ghost" id="best">${icon('bolt')} Auto-pick best XI</button></div>`
          : ''
      }
      ${score.subs.length ? `<p class="small muted center mt">Auto-subs: ${score.subs.map((s) => `${esc(S.D.player(s.out).n)} → ${esc(S.D.player(s.in).n)}`).join(', ')}</p>` : ''}`;

    el.querySelector('#prev').onclick = () => gw > L.startGw && ((gw -= 1), (selected = null), draw());
    el.querySelector('#next').onclick = () => gw < Math.min(L.endGw, S.D.editGw()) && ((gw += 1), (selected = null), draw());
    const best = el.querySelector('#best');
    if (best)
      best.onclick = () =>
        run(best, async () => {
          await S.store.mutate(L.id, (x) => {
            const cur = G.lineupFor(x, me, gw);
            const lockedIds = x.rosters[me].filter((p) => S.D.isLocked(p));
            if (lockedIds.length) {
              // Keep locked players where they are; only optimise the rest.
              const b = G.bestLineup(x.rosters[me], S.D);
              const ok = lockedIds.every((p) => b.xi.includes(p) === cur.xi.includes(p));
              if (!ok) throw new Error('Some of your players are already locked — make swaps manually.');
              if (S.D.isLocked(cur.c)) (b.c = cur.c), (b.vc = b.vc === cur.c ? cur.vc : b.vc);
              G.saveLineup(x, me, b, S.D);
            } else G.saveLineup(x, me, G.bestLineup(x.rosters[me], S.D), S.D);
          });
          toast('Best XI selected');
        });

    $$('.pcard', el).forEach(
      (c) =>
        (c.onclick = () => {
          const pid = Number(c.dataset.pid);
          if (!editable) return openPlayer(pid, { L, gw });
          if (selected === null) return playerMenu(pid, lu);
          if (pid === selected) {
            selected = null;
            return draw();
          }
          const res = swapResult(lu, selected, pid);
          if (!res) return toast('That swap would break your formation or a player is locked.', 'err');
          selected = null;
          haptic();
          save(res);
        })
    );
  };

  const swapResult = (lu, a, b) => {
    if (S.D.isLocked(a) || S.D.isLocked(b)) return null;
    const next = { xi: [...lu.xi], bench: [...lu.bench], c: lu.c, vc: lu.vc };
    const ai = next.xi.indexOf(a);
    const bi = next.xi.indexOf(b);
    const abn = next.bench.indexOf(a);
    const bbn = next.bench.indexOf(b);
    if (ai >= 0 && bi >= 0) return null; // both starting: nothing to do
    if (abn >= 0 && bbn >= 0) {
      [next.bench[abn], next.bench[bbn]] = [next.bench[bbn], next.bench[abn]];
      return next;
    }
    const [xiP, bnP] = ai >= 0 ? [a, b] : [b, a];
    next.xi[next.xi.indexOf(xiP)] = bnP;
    next.bench[next.bench.indexOf(bnP)] = xiP;
    if (!isValidFormation(next.xi.map((p) => S.D.player(p).p))) return null;
    // Keep captaincy on the pitch
    if (next.c === xiP) next.c = bnP;
    if (next.vc === xiP) next.vc = bnP;
    if (next.c === next.vc) next.vc = next.xi.find((p) => p !== next.c);
    next.xi.sort((x, y) => POSITIONS.indexOf(S.D.player(x).p) - POSITIONS.indexOf(S.D.player(y).p));
    return next;
  };

  const save = (lu) =>
    run(null, async () => {
      await S.store.mutate(L.id, (x) => G.saveLineup(x, me, lu, S.D));
    });

  const playerMenu = (pid, lu) => {
    const p = S.D.player(pid);
    const inXI = lu.xi.includes(pid);
    const locked = S.D.isLocked(pid);
    sheet((el2, close) => {
      el2.innerHTML = `<div class="row" style="margin-bottom:14px">${shirt(S.D.team(p.t), p.p === 'GK').replace('class="shirt"', 'class="shirt" style="width:44px;height:44px"')}<div class="grow"><h3>${esc(p.n)}</h3><div class="muted small">${esc(S.D.team(p.t)?.name || '')} · ${esc(fixtureLabel(pid, gw))}${locked ? ' · 🔒 locked' : ''}</div></div></div>
        <div class="col">
          <button class="btn block" data-a="sub" ${locked ? 'disabled' : ''}>${icon('swap')} ${inXI ? 'Substitute' : 'Bring on / reorder'}</button>
          ${
            L.settings.captain && inXI
              ? `<div class="btn-row"><button class="btn ghost" data-a="c" ${lu.c === pid || (locked && true) || S.D.isLocked(lu.c) ? 'disabled' : ''}>Make captain</button><button class="btn ghost" data-a="vc" ${lu.vc === pid || locked || S.D.isLocked(lu.vc) ? 'disabled' : ''}>Make vice</button></div>`
              : ''
          }
          <button class="btn ghost block" data-a="info">${icon('info')} Player details</button>
        </div>`;
      el2.querySelector('[data-a="sub"]').onclick = () => {
        close();
        selected = pid;
        draw();
      };
      const setCap = (key) => {
        close();
        const next = { ...lu, xi: [...lu.xi], bench: [...lu.bench] };
        const other = key === 'c' ? 'vc' : 'c';
        if (next[other] === pid) next[other] = next[key];
        next[key] = pid;
        save(next);
      };
      el2.querySelector('[data-a="c"]')?.addEventListener('click', () => setCap('c'));
      el2.querySelector('[data-a="vc"]')?.addEventListener('click', () => setCap('vc'));
      el2.querySelector('[data-a="info"]').onclick = () => {
        close();
        setTimeout(() => openPlayer(pid, { L, gw }), 220);
      };
    });
  };

  draw();
  return {
    update(next) {
      L = next;
      draw();
    },
  };
}

/** Read-only view of any manager's team for a gameweek. */
export async function openManager(L, uid, gw) {
  await S.D.ensureGw(gw);
  const m = L.managers[uid];
  const lu = G.lineupFor(L, uid, gw);
  if (!lu) return;
  const score = G.teamScore(L, uid, gw, S.D);
  const started = S.D.gwStarted(gw);
  const table = G.standings(L, S.D);
  const row = table.find((r) => r.uid === uid);
  sheet((el) => {
    el.innerHTML = `<div class="row" style="margin-bottom:12px">${managerAvatar(m, 'lg')}<div class="grow"><h3>${esc(m.team)}</h3><div class="muted small">${esc(m.name)} · ${row ? `#${row.rank}` : ''} · GW${gw}</div></div></div>
      ${pitchHtml({ L, lu, gw, score, showPts: started })}
      <p class="tiny muted center mt">${started ? 'Points shown include captain bonus.' : 'Upcoming fixtures shown. Lineups can change until kickoff.'}</p>`;
    el.querySelectorAll('.pcard').forEach((c) => (c.onclick = () => openPlayer(Number(c.dataset.pid), { L, gw })));
  });
}
