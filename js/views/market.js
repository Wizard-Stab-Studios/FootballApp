import { S } from '../state.js';
import * as G from '../game.js';
import { POSITIONS } from '../scoring.js';
import { esc, icon, sheet, run, toast, managerAvatar, playerAvatar, posBadge, crest, ago, $$ } from '../ui.js';
import { playerFilter, openPlayer } from './players.js';

// ------------------------------------------------------------------ Players tab (free agents)

export function renderMarket(el, L0) {
  let L = L0;
  const me = S.user.uid;
  let mode = 'fa';
  const filters = { q: '', league: 'all', pos: 'all', sort: 'tot', comps: L.settings.comps };
  el.innerHTML = `
    <div class="seg" id="mode"><button data-m="fa" class="active">Free agents</button><button data-m="all">All players</button><button data-m="mine">My squad</button></div>
    <p class="muted small" style="margin:10px 2px 0">Sign any free agent instantly by releasing a player in the same position. Players lock once their match kicks off.</p>
    <div id="pf" class="mt"></div>`;
  const pf = playerFilter({
    root: el.querySelector('#pf'),
    filters,
    filterFn: (p) => {
      if (!G.inPool(L, p)) return false;
      const o = G.ownerOf(L, p.id);
      return mode === 'fa' ? !o : mode === 'mine' ? o === me : true;
    },
    rowExtra: (p) => {
      const o = G.ownerOf(L, p.id);
      return o ? managerAvatar(L.managers[o], 'xs') : `<span class="badge green">FA</span>`;
    },
    onPick: (pid) => playerActions(L, pid),
  });
  $$('#mode button', el).forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.m;
        $$('#mode button', el).forEach((x) => x.classList.toggle('active', x === b));
        pf.redraw();
      })
  );
  return {
    update(next) {
      L = next;
      pf.redraw();
    },
  };
}

export function playerActions(L, pid) {
  const me = S.user.uid;
  const owner = G.ownerOf(L, pid);
  const actions = [];
  if (L.status === 'active') {
    if (!owner) actions.push({ label: `${icon('plus')} Sign player`, disabled: S.D.isLocked(pid), onClick: (close) => (close(), setTimeout(() => signFlow(L, pid), 220)) });
    else if (owner !== me) actions.push({ label: `${icon('swap')} Propose trade`, onClick: (close) => (close(), setTimeout(() => tradeBuilder(L, owner, { get: [pid] }), 220)) });
    else actions.push({ label: `${icon('swap')} Offer in a trade`, cls: 'ghost', onClick: (close) => (close(), setTimeout(() => pickManager(L, (u) => tradeBuilder(L, u, { give: [pid] })), 220)) });
  }
  openPlayer(pid, { L, actions });
}

function signFlow(L, addPid) {
  const me = S.user.uid;
  const add = S.D.player(addPid);
  const options = L.rosters[me].map((id) => S.D.player(id)).filter((p) => p.p === add.p);
  sheet((el, close) => {
    el.innerHTML = `<h3>Sign ${esc(add.n)}</h3><p class="muted small">Choose a ${add.p} to release. They become a free agent anyone can sign.</p>
      <div class="card flush mt">${options
        .map((p) => {
          const locked = S.D.isLocked(p.id);
          return `<div class="list-row ${locked ? '' : 'pressable'}" data-drop="${p.id}" style="${locked ? 'opacity:.45' : ''}">${playerAvatar(p, 'sm')}<div class="grow"><div class="title">${esc(p.n)}</div><div class="meta">${crest(S.D.team(p.t))}${esc(S.D.team(p.t)?.short || '')} · ${p.tot} pts · form ${(p.form || 0).toFixed(1)}</div></div>${locked ? icon('lock') : '<span class="btn xs danger">Release</span>'}</div>`;
        })
        .join('')}</div>`;
    $$('[data-drop]', el).forEach(
      (r) =>
        (r.onclick = () => {
          const drop = Number(r.dataset.drop);
          if (S.D.isLocked(drop)) return;
          run(null, async () => {
            await S.store.mutate(L.id, (x) => G.freeAgentSwap(x, me, addPid, drop, S.D));
            toast(`Signed ${add.n} 🖊️`);
            close();
          });
        })
    );
  });
}

function pickManager(L, cb) {
  sheet((el, close) => {
    el.innerHTML = `<h3>Trade with…</h3><div class="card flush mt">${L.members
      .filter((u) => u !== S.user.uid)
      .map((u) => `<div class="list-row pressable" data-u="${u}">${managerAvatar(L.managers[u])}<div class="grow"><div class="title">${esc(L.managers[u].team)}</div><div class="meta">${esc(L.managers[u].name)}${L.managers[u].bot ? ' · bot' : ''}</div></div>${icon('chev')}</div>`)
      .join('')}</div>`;
    $$('[data-u]', el).forEach((r) => (r.onclick = () => (close(), setTimeout(() => cb(r.dataset.u), 220))));
  });
}

function tradeBuilder(L, to, { give = [], get = [] } = {}) {
  const me = S.user.uid;
  const sel = { give: new Set(give), get: new Set(get) };
  sheet((el, close) => {
    const list = (uid, key) =>
      POSITIONS.map((pos) => {
        const ps = L.rosters[uid].map((id) => S.D.player(id)).filter((p) => p.p === pos);
        return ps
          .map((p) => {
            const on = sel[key].has(p.id);
            const locked = S.D.isLocked(p.id);
            return `<div class="list-row pressable" data-k="${key}" data-id="${p.id}" style="min-height:50px;${locked ? 'opacity:.45' : ''}"><span class="check ${on ? 'on' : ''}">${on ? icon('check') : ''}</span>${posBadge(p.p)}<div class="grow"><div class="title ellipsis" style="font-size:14px">${esc(p.n)}</div><div class="meta">${esc(S.D.team(p.t)?.short || '')} · ${p.tot} pts${locked ? ' · 🔒' : ''}</div></div></div>`;
          })
          .join('');
      }).join('');
    const draw = () => {
      const err = G.tradeError(L, me, to, [...sel.give], [...sel.get], S.D);
      el.innerHTML = `<h3>Trade with ${esc(L.managers[to].team)}</h3>
        <p class="muted small">Pick players on both sides. Positions must match so both squads stay 2 GK · 5 DEF · 5 MID · 3 FWD.</p>
        <div class="card-title"><h2 style="font-size:14px">You send</h2><span class="muted small">${sel.give.size} selected</span></div>
        <div class="card flush" style="max-height:32vh;overflow:auto">${list(me, 'give')}</div>
        <div class="card-title"><h2 style="font-size:14px">You receive</h2><span class="muted small">${sel.get.size} selected</span></div>
        <div class="card flush" style="max-height:32vh;overflow:auto">${list(to, 'get')}</div>
        ${err && (sel.give.size || sel.get.size) ? `<div class="notice warn mt">${icon('info')}<div>${esc(err)}</div></div>` : ''}
        <button class="btn block mt" id="send" ${err ? 'disabled' : ''}>${icon('swap')} Send offer</button>`;
      $$('[data-k]', el).forEach(
        (r) =>
          (r.onclick = () => {
            const k = r.dataset.k;
            const id = Number(r.dataset.id);
            if (S.D.isLocked(id)) return;
            sel[k].has(id) ? sel[k].delete(id) : sel[k].add(id);
            const scroll = [...el.querySelectorAll('.card.flush')].map((c) => c.scrollTop);
            draw();
            [...el.querySelectorAll('.card.flush')].forEach((c, i) => (c.scrollTop = scroll[i] || 0));
          })
      );
      el.querySelector('#send').onclick = (e) =>
        run(e.currentTarget, async () => {
          await S.store.mutate(L.id, (x) => G.proposeTrade(x, me, to, [...sel.give], [...sel.get], S.D));
          toast(L.managers[to].bot ? 'Offer sent — the bot is thinking… 🤖' : 'Trade offer sent');
          close();
        });
    };
    draw();
  });
}

// ------------------------------------------------------------------ Trades tab

export function renderTrades(el, L0) {
  let L = L0;
  const me = S.user.uid;
  const side = (ids) =>
    ids
      .map((id) => {
        const p = S.D.player(id);
        return `<div class="pl" data-pid="${id}">${posBadge(p.p)}<span class="ellipsis">${esc(p.n)}</span></div>`;
      })
      .join('');
  const card = (t, actions = '') => `
    <div class="card tight">
      <div class="row between small"><span class="row gap-s">${managerAvatar(L.managers[t.from], 'xs')}<b>${esc(L.managers[t.from]?.team)}</b> → ${managerAvatar(L.managers[t.to], 'xs')}<b>${esc(L.managers[t.to]?.team)}</b></span><span class="muted tiny">${ago(t.resolvedAt || t.at)}</span></div>
      <div class="row mt" style="align-items:stretch">
        <div class="trade-side"><div class="tiny muted">${esc(L.managers[t.from]?.team)} sends</div>${side(t.give)}</div>
        <div class="swap-ico">${icon('swap')}</div>
        <div class="trade-side"><div class="tiny muted">${esc(L.managers[t.to]?.team)} sends</div>${side(t.get)}</div>
      </div>
      ${actions}
    </div>`;
  const draw = (L) => {
    const inc = L.trades.filter((t) => t.status === 'pending' && t.to === me);
    const out = L.trades.filter((t) => t.status === 'pending' && t.from === me);
    const others = L.trades.filter((t) => t.status === 'pending' && t.from !== me && t.to !== me);
    const done = L.trades.filter((t) => t.status !== 'pending').slice(-25).reverse();
    const label = { accepted: '<span class="badge green">Accepted</span>', rejected: '<span class="badge pink">Rejected</span>', cancelled: '<span class="badge">Withdrawn</span>', void: '<span class="badge">Void</span>', failed: '<span class="badge">Failed</span>' };
    el.innerHTML = `
      <button class="btn block" id="new" ${L.status !== 'active' ? 'disabled' : ''}>${icon('swap')} Propose a trade</button>
      ${inc.length ? `<div class="card-title"><h2>Offers for you</h2></div>${inc.map((t) => card(t, `<div class="btn-row mt"><button class="btn sm ghost" data-rej="${t.id}">Reject</button><button class="btn sm" data-acc="${t.id}">Accept</button></div>`)).join('')}` : ''}
      ${out.length ? `<div class="card-title"><h2>Your offers</h2></div>${out.map((t) => card(t, `<button class="btn sm ghost block mt" data-cancel="${t.id}">Withdraw</button>`)).join('')}` : ''}
      ${others.length ? `<div class="card-title"><h2>Pending in the league</h2></div>${others.map((t) => card(t)).join('')}` : ''}
      <div class="card-title"><h2>History</h2></div>
      ${done.length ? done.map((t) => card(t, `<div class="mt">${label[t.status] || ''}</div>`)).join('') : `<div class="card empty"><div class="big">🤝</div>No trades yet. Wheel and deal!</div>`}`;
    el.querySelector('#new').onclick = () => pickManager(L, (u) => tradeBuilder(L, u));
    $$('[data-acc]', el).forEach((b) => (b.onclick = () => run(b, async () => (await S.store.mutate(L.id, (x) => G.respondTrade(x, b.dataset.acc, me, true, S.D)), toast('Trade complete 🤝')))));
    $$('[data-rej]', el).forEach((b) => (b.onclick = () => run(b, () => S.store.mutate(L.id, (x) => G.respondTrade(x, b.dataset.rej, me, false, S.D)))));
    $$('[data-cancel]', el).forEach((b) => (b.onclick = () => run(b, () => S.store.mutate(L.id, (x) => G.cancelTrade(x, b.dataset.cancel, me)))));
    $$('[data-pid]', el).forEach((p) => (p.onclick = () => playerActions(L, Number(p.dataset.pid))));
  };
  draw(L);
  return {
    update(next) {
      L = next;
      draw(L);
    },
  };
}
