import { S } from '../state.js';
import * as G from '../game.js';
import { POSITIONS } from '../scoring.js';
import { esc, icon, run, managerAvatar, haptic, toast } from '../ui.js';
import { playerFilter, openPlayer } from './players.js';

export function renderDraftRoom(el, L0) {
  let L = L0;
  const me = S.user.uid;
  const filters = { q: '', league: 'all', pos: 'all', sort: 'tot', comps: L.settings.comps };
  let lastPick = L.draft.picks.length;

  el.innerHTML = `
    <div class="card" id="clock"></div>
    <div class="needs mt" id="needs"></div>
    <div class="row between mt"><div class="upnext grow" id="upnext"></div></div>
    <div class="row between mt">
      <div class="small muted" id="recent"></div>
      <label class="row gap-s small" style="flex:none;cursor:pointer"><span class="muted">Autopick</span><span class="toggle" style="transform:scale(.8)"><input type="checkbox" id="auto"><span></span></span></label>
    </div>
    <div id="pool" class="mt"></div>`;

  const pick = (pid, btn) =>
    run(btn, async () => {
      await S.store.mutate(L.id, (x) => G.makePick(x, me, pid, S.D));
      haptic();
      toast(`Drafted ${S.D.player(pid).n}`);
    });

  const canTake = (p) => {
    const st = G.draftState(L);
    if (!st || st.done || st.uid !== me) return false;
    const n = G.squadNeeds(L, me, S.D)[p.p];
    return n.have < n.need;
  };

  const owned = () => new Set(L.members.flatMap((u) => L.rosters[u] || []));
  let ownedSet = owned();
  const pf = playerFilter({
    root: el.querySelector('#pool'),
    filters,
    filterFn: (p) => G.inPool(L, p) && !ownedSet.has(p.id),
    rowExtra: (p) => `<button class="btn xs" data-act="draft" data-id="${p.id}" ${canTake(p) ? '' : 'disabled'}>Draft</button>`,
    onPick: (pid) =>
      openPlayer(pid, {
        L,
        actions: [{ label: `${icon('bolt')} Draft`, disabled: !canTake(S.D.player(pid)), onClick: (close) => (close(), pick(pid)) }],
      }),
  });
  el.querySelector('#pool').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="draft"]');
    if (b) pick(Number(b.dataset.id), b);
  });
  el.querySelector('#auto').onchange = (e) => {
    const on = e.target.checked;
    run(null, () =>
      S.store.mutate(L.id, (x) => {
        x.draft.auto ||= {};
        if (on) x.draft.auto[me] = true;
        else delete x.draft.auto[me];
      })
    );
  };

  const drawClock = () => {
    const st = G.draftState(L);
    if (!st || st.done) return;
    const m = L.managers[st.uid];
    const mine = st.uid === me;
    const total = L.settings.pickSeconds;
    const left = st.deadline ? Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000)) : null;
    const C = 2 * Math.PI * 28;
    const frac = total && left !== null ? left / total : 1;
    const clock = el.querySelector('#clock');
    clock.classList.toggle('my-turn', mine);
    clock.innerHTML = `<div class="clock">
        <div class="ring ${left !== null && left <= 10 ? 'warn' : ''}"><svg viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="28"/><circle class="fg" cx="32" cy="32" r="28" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/></svg>
          <b>${left === null ? '∞' : left >= 3600 ? Math.ceil(left / 3600) + 'h' : left >= 120 ? Math.ceil(left / 60) + 'm' : left}</b></div>
        <div class="grow">
          <div class="small" style="color:${mine ? 'var(--green)' : 'var(--muted)'};font-weight:800;letter-spacing:.08em;text-transform:uppercase">${mine ? 'You’re on the clock!' : 'On the clock'}</div>
          <div class="row gap-s" style="margin-top:4px">${managerAvatar(m, 'sm')}<b class="ellipsis" style="font-size:17px">${esc(m.team)}</b></div>
          <div class="muted small" style="margin-top:3px">Round ${st.round} of 15 · Pick ${st.pick + 1} of ${st.total}${m.bot || L.draft.auto?.[st.uid] ? ' · autopicking…' : ''}</div>
        </div>
      </div>`;
  };

  const drawRest = () => {
    const needs = G.squadNeeds(L, me, S.D);
    el.querySelector('#needs').innerHTML = POSITIONS.map(
      (p) => `<div class="need ${needs[p].have >= needs[p].need ? 'full' : ''}"><span style="color:var(--${p.toLowerCase()})">${p}</span><b>${needs[p].have}/${needs[p].need}</b></div>`
    ).join('');
    const st = G.draftState(L);
    const next = [];
    if (st && !st.done) for (let i = st.pick + 1; i < Math.min(st.total, st.pick + 9); i++) next.push(G.pickOwner(L, i));
    el.querySelector('#upnext').innerHTML = next.length
      ? `<span class="small muted" style="flex:none;align-self:center">Next:</span>` +
        next.map((u) => `<div style="${u === me ? 'border-color:var(--green)' : ''}">${managerAvatar(L.managers[u], 'xs')}${esc(u === me ? 'You' : L.managers[u].team.split(' ')[0])}</div>`).join('')
      : '';
    const last = L.draft.picks.slice(-1)[0];
    el.querySelector('#recent').innerHTML = last ? `Last pick: <b style="color:var(--text)">${esc(S.D.player(last.pid).n)}</b> → ${esc(L.managers[last.uid].team)}${last.auto ? ' (auto)' : ''}` : 'Waiting for the first pick…';
    el.querySelector('#auto').checked = !!L.draft.auto?.[me];
  };

  const drawAll = () => {
    drawClock();
    drawRest();
    ownedSet = owned();
    pf.redraw();
  };
  drawAll();
  const timer = setInterval(drawClock, 1000);

  return {
    update(next) {
      L = next;
      if (L.status !== 'drafting') return;
      const st = G.draftState(L);
      if (L.draft.picks.length !== lastPick) {
        lastPick = L.draft.picks.length;
        if (st && st.uid === me && !st.done) {
          haptic();
          toast('Your pick! ⏱️', 'info', 2000);
        }
      }
      drawAll();
    },
    destroy() {
      clearInterval(timer);
    },
  };
}

