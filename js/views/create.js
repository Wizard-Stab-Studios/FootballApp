import { S, navigate } from '../state.js';
import * as G from '../game.js';
import { LEAGUES } from '../leagues.js';
import { esc, icon, run, toast, managerAvatar } from '../ui.js';
import { topbar } from './common.js';

function teamFields(defaultTeam = '') {
  return `<div class="field"><label>Your team name</label><input class="input" name="team" maxlength="26" required value="${esc(defaultTeam)}" placeholder="e.g. Real Madrink"></div>
  <div class="field"><label>Team colour</label><div class="chips" id="colors">${G.MANAGER_COLORS.slice(0, 12)
    .map((c, i) => `<button type="button" class="chip ${i === 0 ? 'active' : ''}" data-color="${c}" style="width:32px;padding:0;background:${c};border-color:${i === 0 ? '#fff' : 'transparent'}" aria-label="colour ${c}"></button>`)
    .join('')}</div></div>`;
}
function bindColors(root, state) {
  root.querySelectorAll('[data-color]').forEach(
    (b) =>
      (b.onclick = () => {
        state.color = b.dataset.color;
        root.querySelectorAll('[data-color]').forEach((x) => (x.style.borderColor = x === b ? '#fff' : 'transparent'));
      })
  );
}

export function renderCreate(root) {
  const st = { max: 8, format: 'h2h', timer: 90, captain: true, length: 'season', comps: new Set(LEAGUES.map((l) => l.id)), color: G.MANAGER_COLORS[0] };
  const draw = () => {
    root.innerHTML = `${topbar({ title: 'Create a league', back: '#/' })}
    <form id="f" class="col" style="gap:0">
      <div class="card">
        <div class="field"><label>League name</label><input class="input" name="name" maxlength="32" required placeholder="e.g. Sunday League Legends"></div>
        ${teamFields(`${(S.profile?.name || S.user.name || 'My').split(' ')[0]} FC`)}
      </div>

      <div class="card-title"><h2>Format</h2></div>
      <div class="card">
        <div class="seg" id="fmt"><button type="button" data-v="h2h" class="${st.format === 'h2h' ? 'active' : ''}">Head-to-head</button><button type="button" data-v="classic" class="${st.format === 'classic' ? 'active' : ''}">Classic (total points)</button></div>
        <p class="muted small" style="margin:10px 2px 0">${st.format === 'h2h' ? 'Play one manager each gameweek. Win = 3, draw = 1. Just like FPL Draft H2H.' : 'Every point counts. Highest season total wins.'}</p>
        <div class="row between mt"><div><b>Managers</b><div class="muted small">Up to 16 · add bots to fill spots</div></div>
          <div class="stepper"><button type="button" id="minus">−</button><span id="max">${st.max}</span><button type="button" id="plus">+</button></div></div>
        <div class="row between mt"><div><b>Captains</b><div class="muted small">Captain scores double</div></div><label class="toggle"><input type="checkbox" id="cap" ${st.captain ? 'checked' : ''}><span></span></label></div>
      </div>

      <div class="card-title"><h2>Draft & season</h2></div>
      <div class="card">
        <div class="field"><label>Pick timer</label><select class="input" id="timer">
          ${[[30, '30 seconds'], [60, '60 seconds'], [90, '90 seconds'], [180, '3 minutes'], [3600, '1 hour (slow draft)'], [0, 'No limit']].map(([v, l]) => `<option value="${v}" ${st.timer === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></div>
        <div class="field" style="margin:0"><label>Season length</label><select class="input" id="len">
          ${[['season', 'Rest of the season'], ['4', '4 gameweeks (mini league)'], ['10', '10 gameweeks'], ['19', 'Half season (19 GWs)']].map(([v, l]) => `<option value="${v}" ${st.length === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></div>
      </div>

      <div class="card-title"><h2>Player pool</h2><span class="muted small">${st.comps.size} of 6 leagues</span></div>
      <div class="card flush">${LEAGUES.map(
        (l) => `<div class="list-row"><span style="font-size:22px">${l.flag}</span><div class="grow"><div class="title">${esc(l.name)}</div><div class="meta">${esc(l.country)} · ${S.D.teams().filter((t) => t.l === l.id).length} clubs</div></div>
          <label class="toggle"><input type="checkbox" data-comp="${l.id}" ${st.comps.has(l.id) ? 'checked' : ''}><span></span></label></div>`
      ).join('')}</div>

      <button class="btn block mt-l" id="go">${icon('trophy')} Create league</button>
    </form>`;
    bind();
  };
  const bind = () => {
    const f = root.querySelector('#f');
    const keep = () => {
      st.name = f.name.value;
      st.team = f.team.value;
    };
    root.querySelectorAll('#fmt button').forEach((b) => (b.onclick = () => (keep(), (st.format = b.dataset.v), draw(), restore())));
    root.querySelector('#minus').onclick = () => ((st.max = Math.max(2, st.max - 1)), (root.querySelector('#max').textContent = st.max));
    root.querySelector('#plus').onclick = () => ((st.max = Math.min(16, st.max + 1)), (root.querySelector('#max').textContent = st.max));
    root.querySelector('#cap').onchange = (e) => (st.captain = e.target.checked);
    root.querySelector('#timer').onchange = (e) => (st.timer = Number(e.target.value));
    root.querySelector('#len').onchange = (e) => (st.length = e.target.value);
    root.querySelectorAll('[data-comp]').forEach(
      (c) =>
        (c.onchange = () => {
          const id = Number(c.dataset.comp);
          if (c.checked) st.comps.add(id);
          else if (st.comps.size > 1) st.comps.delete(id);
          else c.checked = true;
          root.querySelector('.card-title .muted').textContent = `${st.comps.size} of 6 leagues`;
        })
    );
    bindColors(root, st);
    f.onsubmit = (e) => {
      e.preventDefault();
      run(root.querySelector('#go'), async () => {
        const me = S.profile || {};
        const L = G.createLeague({
          name: f.name.value,
          season: S.D.meta.season,
          user: { uid: S.user.uid, name: me.name || S.user.name, team: f.team.value.trim(), color: st.color },
          settings: { maxTeams: st.max, format: st.format, pickSeconds: st.timer, captain: st.captain, length: st.length, comps: [...st.comps] },
        });
        const id = await S.store.createLeague(L);
        toast('League created — share the invite code!');
        navigate(`#/league/${id}`, { replace: true });
      });
    };
  };
  const restore = () => {
    const f = root.querySelector('#f');
    if (st.name) f.name.value = st.name;
    if (st.team) f.team.value = st.team;
  };
  draw();
}

export function renderJoin(root, [codeParam]) {
  const st = { color: G.MANAGER_COLORS[1], L: null };
  const draw = () => {
    root.innerHTML = `${topbar({ title: 'Join a league', back: '#/' })}
      <div class="card">
        <p class="muted" style="margin-top:0">Enter the 6-character invite code your commissioner shared.</p>
        <input class="input code-input" id="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(codeParam || '')}" placeholder="••••••">
        <button class="btn block mt" id="find">Find league</button>
      </div>
      <div id="found"></div>
      ${
        S.store.mode === 'local'
          ? `<div class="notice warn mt">${icon('info')}<div>This app is running in <b>local mode</b>, so only leagues created on this device can be found. Set up Firebase (see README) so friends can join from anywhere.</div></div>`
          : ''
      }`;
    const code = root.querySelector('#code');
    code.oninput = () => (code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    root.querySelector('#find').onclick = (e) => find(e.currentTarget);
    if (codeParam) find(root.querySelector('#find'));
  };
  const find = (btn) =>
    run(btn, async () => {
      const code = root.querySelector('#code').value.trim();
      if (code.length !== 6) throw new Error('Codes are 6 characters.');
      const L = await S.store.findLeagueByCode(code);
      if (!L) throw new Error('No league with that code.');
      if (L.members.includes(S.user.uid)) return navigate(`#/league/${L.id}`);
      st.L = L;
      showFound();
    });
  const showFound = () => {
    const L = st.L;
    const full = L.members.length >= L.settings.maxTeams;
    const box = root.querySelector('#found');
    box.innerHTML = `<div class="card mt">
      <div class="row"><div class="grow"><div class="muted small">You’ve been invited to</div><h2 style="font-size:22px">${esc(L.name)}</h2>
      <div class="muted small">${L.members.length}/${L.settings.maxTeams} managers · ${L.settings.format === 'h2h' ? 'Head-to-head' : 'Classic'}</div></div></div>
      <div class="row wrap gap-s mt">${L.members.map((u) => `<span class="row gap-s small">${managerAvatar(L.managers[u], 'xs')}${esc(L.managers[u].team)}</span>`).join(' · ')}</div>
      ${
        L.status !== 'predraft'
          ? `<div class="notice warn mt">${icon('info')}<div>This league has already drafted, so it can’t take new managers.</div></div>`
          : full
            ? `<div class="notice warn mt">${icon('info')}<div>This league is full.</div></div>`
            : `<form id="jf" class="mt">${teamFields(`${(S.profile?.name || S.user.name || 'My').split(' ')[0]} United`)}<button class="btn block">${icon('users')} Join league</button></form>`
      }
    </div>`;
    const jf = box.querySelector('#jf');
    if (!jf) return;
    bindColors(box, st);
    jf.onsubmit = (e) => {
      e.preventDefault();
      run(jf.querySelector('button'), async () => {
        await S.store.mutate(L.id, (x) => {
          if (x.members.includes(S.user.uid)) return false;
          G.addManager(x, { uid: S.user.uid, name: S.profile?.name || S.user.name, team: jf.team.value.trim(), color: st.color });
        });
        toast(`Welcome to ${L.name}!`);
        navigate(`#/league/${L.id}`, { replace: true });
      });
    };
  };
  draw();
}
