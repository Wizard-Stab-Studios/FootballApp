import { S, onChange, emit } from '../state.js';
import { MANAGER_COLORS } from '../game.js';
import { RULES_TABLE } from '../scoring.js';
import { LEAGUES } from '../leagues.js';
import { esc, icon, sheet, run, toast, managerAvatar, ordinal, ago, confirmSheet, $$ } from '../ui.js';
import { topbar } from './common.js';

function careerStats(p) {
  const h = Object.values(p?.history || {});
  const titles = h.filter((x) => x.rank === 1).length;
  const podiums = h.filter((x) => x.rank <= 3).length;
  const best = h.length ? Math.min(...h.map((x) => x.rank)) : null;
  const avg = h.length ? h.reduce((s, x) => s + x.rank, 0) / h.length : null;
  return { played: h.length, titles, podiums, best, avg, winRate: h.length ? Math.round((titles / h.length) * 100) : 0, history: h.sort((a, b) => (b.at || 0) - (a.at || 0)) };
}

export function renderProfile(root) {
  const draw = () => {
    const p = S.profile || {};
    const c = careerStats(p);
    const active = S.myLeagues.filter((L) => L.status !== 'complete').length;
    root.innerHTML = `${topbar({ title: 'Profile', actions: `<button class="icon-btn" id="edit" aria-label="Edit profile">${icon('gear')}</button>` })}
      <section class="hero center">
        <div style="display:flex;justify-content:center">${managerAvatar({ name: p.name, team: p.name, color: p.color }, 'lg')}</div>
        <h2 style="margin-top:10px">${esc(p.name || S.user.name)}</h2>
        <div class="small" style="color:var(--text-2)">${S.store.mode === 'cloud' ? esc(S.user.email || '') : 'Local profile on this device'}</div>
        <div class="row" style="justify-content:center;gap:6px;margin-top:10px">${'🏆'.repeat(Math.min(c.titles, 10)) || '<span class="small" style="color:var(--text-2)">No titles yet — go win one!</span>'}</div>
      </section>

      <div class="stats mt">
        <div class="stat gold"><b>${c.titles}</b><span>Titles</span></div>
        <div class="stat"><b>${c.played}</b><span>Seasons</span></div>
        <div class="stat hl"><b>${c.winRate}%</b><span>Win rate</span></div>
        <div class="stat"><b>${c.podiums}</b><span>Podiums</span></div>
        <div class="stat"><b>${c.best ? ordinal(c.best) : '–'}</b><span>Best finish</span></div>
        <div class="stat"><b>${active}</b><span>Active</span></div>
      </div>

      <div class="card-title"><h2>Trophy cabinet</h2></div>
      ${
        c.history.filter((h) => h.rank <= 3).length
          ? `<div class="cabinet">${c.history
              .filter((h) => h.rank <= 3)
              .map((h) => `<div class="trophy ${h.rank === 2 ? 'silver' : h.rank === 3 ? 'bronze' : ''}"><div class="cup">${h.rank === 1 ? '🏆' : h.rank === 2 ? '🥈' : '🥉'}</div><b>${esc(h.name)}</b><small>${esc(h.season || '')}</small></div>`)
              .join('')}</div>`
          : `<div class="card empty"><div class="big">🗄️</div><h3>Empty… for now</h3><p>Finish top 3 in a league to earn silverware. Titles are tracked across every league you play.</p></div>`
      }

      ${
        c.history.length
          ? `<div class="card-title"><h2>League history</h2></div><div class="card flush">${c.history
              .map((h) => `<div class="list-row"><span class="num ${h.rank <= 3 ? 'medal-' + h.rank : ''}" style="font-size:20px;font-weight:800;width:44px">${ordinal(h.rank)}</span><div class="grow"><div class="title">${esc(h.name)}</div><div class="meta">${esc(h.season || '')} · of ${h.of} · ${h.format === 'h2h' ? 'H2H' : 'Classic'}</div></div><div class="val">${h.pts}<small>pts</small></div></div>`)
              .join('')}</div>`
          : ''
      }

      <div class="card-title"><h2>More</h2></div>
      <div class="card flush">
        <a class="list-row pressable" href="#/rules">${icon('info')}<div class="grow title">How scoring works</div>${icon('chev')}</a>
        <a class="list-row pressable" href="#/hall">${icon('trophy')}<div class="grow title">Hall of Legends</div>${icon('chev')}</a>
        <div class="list-row pressable" id="install">${icon('phone')}<div class="grow title">Install on iPhone / Android</div>${icon('chev')}</div>
        <div class="list-row">${icon('cloud')}<div class="grow"><div class="title">Data</div><div class="meta">${S.D.meta.source === 'fotmob' ? `FotMob · updated ${ago(Date.parse(S.D.meta.updatedAt))}` : 'Demo data — run the FotMob sync workflow'}</div></div></div>
        <div class="list-row pressable" id="out" style="color:var(--red)">${icon('logout')}<div class="grow title">Sign out</div></div>
      </div>
      <p class="tiny muted center mt">Continental XI · unofficial fan project · stats via FotMob</p>`;
    root.querySelector('#edit').onclick = editProfile;
    root.querySelector('#install').onclick = installHelp;
    root.querySelector('#out').onclick = async () => {
      const ok = await confirmSheet({
        title: 'Sign out?',
        text: S.store.mode === 'local' ? 'Your local leagues stay on this device.' : 'You can sign back in on any device.',
        ok: 'Sign out',
      });
      if (ok) S.store.signOut();
    };
  };
  draw();
  return onChange((w) => (w === 'profile' || w === 'leagues') && draw());
}

function editProfile() {
  const p = S.profile || {};
  let color = p.color || MANAGER_COLORS[0];
  sheet((el, close) => {
    el.innerHTML = `<h3>Edit profile</h3>
      <form class="mt" id="f">
        <div class="field"><label>Manager name</label><input class="input" name="name" maxlength="24" value="${esc(p.name || '')}" required></div>
        <div class="field"><label>Avatar colour</label><div class="chips">${MANAGER_COLORS.map((c) => `<button type="button" class="chip" data-c="${c}" style="width:30px;padding:0;background:${c};border:2px solid ${c === color ? '#fff' : 'transparent'}"></button>`).join('')}</div></div>
        <button class="btn block">Save</button>
      </form>`;
    $$('[data-c]', el).forEach((b) => (b.onclick = () => ((color = b.dataset.c), $$('[data-c]', el).forEach((x) => (x.style.borderColor = x === b ? '#fff' : 'transparent')))));
    const f = el.querySelector('#f');
    f.onsubmit = (e) => {
      e.preventDefault();
      run(f.querySelector('button'), async () => {
        S.profile = await S.store.saveProfile(S.user.uid, { name: f.name.value.trim(), color });
        emit('profile');
        toast('Profile updated');
        close();
      });
    };
  });
}

function installHelp() {
  sheet((el) => {
    el.innerHTML = `<h3>Install the app</h3>
      <p class="muted">Continental XI is a web app — no App Store needed. Once installed it opens full-screen like a native app.</p>
      <div class="card mt"><b>📱 iPhone / iPad (Safari)</b><ol class="small" style="color:var(--text-2);padding-left:18px;margin:8px 0 0;line-height:1.8">
        <li>Open this site in <b>Safari</b></li><li>Tap the <b>Share</b> button ${icon('share').replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"')}</li><li>Choose <b>Add to Home Screen</b></li><li>Tap <b>Add</b></li></ol></div>
      <div class="card"><b>🤖 Android (Chrome)</b><ol class="small" style="color:var(--text-2);padding-left:18px;margin:8px 0 0;line-height:1.8">
        <li>Tap the <b>⋮</b> menu</li><li>Choose <b>Install app</b> / <b>Add to Home screen</b></li></ol></div>
      <div class="card"><b>💻 Desktop</b><p class="small" style="color:var(--text-2);margin:6px 0 0">Works in any modern browser. Chrome & Edge show an install icon in the address bar.</p></div>`;
  });
}

// ------------------------------------------------------------------ Hall of Legends

export function renderHall(root) {
  root.innerHTML = `${topbar({ title: 'Hall of Legends', sub: 'Most league titles, all time' })}<div id="list"><div class="skeleton" style="height:240px"></div></div>`;
  let alive = true;
  S.store
    .hallOfFame()
    .then((list) => {
      if (!alive) return;
      list = list.filter((u) => u && u.name);
      const el = root.querySelector('#list');
      if (!list.length) {
        el.innerHTML = `<div class="card empty"><div class="big">🏛️</div><h3>No legends yet</h3><p>Win a league to be immortalised here.</p></div>`;
        return;
      }
      const podium = list.slice(0, 3);
      el.innerHTML = `
        <div class="row" style="align-items:flex-end;gap:8px;margin:10px 0 16px">${[podium[1], podium[0], podium[2]]
          .map((u, i) => {
            if (!u) return '<div class="grow"></div>';
            const rank = [2, 1, 3][i];
            const h = [110, 140, 90][i];
            return `<div class="grow center"><div style="display:flex;justify-content:center">${managerAvatar({ name: u.name, team: u.name, color: u.color }, rank === 1 ? 'lg' : '')}</div>
              <div class="small ellipsis" style="font-weight:700;margin-top:6px">${esc(u.name)}</div>
              <div class="card" style="height:${h}px;margin-top:8px;display:grid;place-items:center;border-radius:14px 14px 4px 4px;background:${rank === 1 ? 'linear-gradient(180deg,rgba(255,207,63,.25),rgba(255,207,63,.04))' : 'var(--surface)'}">
              <div><div class="num medal-${rank}" style="font-size:30px;font-weight:900">${rank}</div><div class="tiny muted">${u.titles || 0} 🏆</div></div></div></div>`;
          })
          .join('')}</div>
        <div class="card flush">${list
          .map((u, i) => {
            const c = careerStats(u);
            return `<div class="list-row ${u.uid === S.user.uid ? 'me' : ''}" style="${u.uid === S.user.uid ? 'background:rgba(0,255,135,.06)' : ''}"><span class="num ${i < 3 ? 'medal-' + (i + 1) : ''}" style="width:24px;font-weight:800">${i + 1}</span>${managerAvatar({ name: u.name, team: u.name, color: u.color }, 'sm')}<div class="grow"><div class="title ellipsis">${esc(u.name)}</div><div class="meta">${c.played} seasons · ${c.podiums} podiums · ${c.winRate}% win rate</div></div><div class="val" style="color:var(--gold)">${u.titles || 0}<small>titles</small></div></div>`;
          })
          .join('')}</div>
        ${S.store.mode === 'local' ? `<p class="muted small center mt">Local mode shows managers on this device. Connect Firebase for a global leaderboard.</p>` : ''}`;
    })
    .catch((e) => (root.querySelector('#list').innerHTML = `<div class="card empty">Couldn’t load: ${esc(e.message)}</div>`));
  return () => (alive = false);
}

// ------------------------------------------------------------------ Rules

export function renderRules(root) {
  root.innerHTML = `${topbar({ title: 'How it works', back: '#/profile' })}
    <section class="hero"><div class="eyebrow">The idea</div><h2 style="font-size:22px">One draft. Six leagues.</h2>
      <p style="color:var(--text-2);margin-bottom:0">Continental XI is Premier League–style <b>draft</b> fantasy with a twist: your squad can mix players from ${LEAGUES.map((l) => l.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Every player belongs to exactly one manager in your league.</p></section>

    <div class="card-title"><h2>Squad & lineups</h2></div>
    <div class="card small" style="color:var(--text-2);line-height:1.6">
      • <b>15 players</b>: 2 GK, 5 DEF, 5 MID, 3 FWD — picked in a live <b>snake draft</b>.<br>
      • Start <b>11</b> each gameweek in any legal formation (1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD).<br>
      • <b>Captain</b> scores double; the vice steps in if the captain doesn’t play.<br>
      • <b>Auto-subs</b>: starters who don’t play are replaced by your bench in order, if the formation stays legal.<br>
      • Players <b>lock individually</b> at their own kick-off, so you can tinker until each match starts.<br>
      • A <b>gameweek</b> runs Tuesday → Monday (UTC). International-break weeks are merged into the next one.
    </div>

    <div class="card-title"><h2>Transfers</h2></div>
    <div class="card small" style="color:var(--text-2);line-height:1.6">
      • <b>Free agents</b>: sign anyone unowned by releasing a player in the same position. First come, first served.<br>
      • <b>Trades</b>: offer players to any manager; they accept or reject. Positions must balance so both squads stay 2-5-5-3.<br>
      • Players who’ve already played in the current gameweek can’t move until it’s over.
    </div>

    <div class="card-title"><h2>Points</h2><span class="muted small">per match</span></div>
    <div class="card flush"><table class="table">${RULES_TABLE.map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td class="pts" style="color:${v.startsWith('−') ? 'var(--red)' : 'var(--green)'}">${esc(v)}</td></tr>`).join('')}</table></div>
    <p class="muted small">Bonus points come from the <b>FotMob match rating</b> instead of FPL’s BPS. CBIT = clearances, blocks, interceptions & tackles; CBIRT adds recoveries.</p>

    <div class="card-title"><h2>Winning</h2></div>
    <div class="card small" style="color:var(--text-2);line-height:1.6">
      • <b>Head-to-head</b>: face one manager each gameweek. Win 3 pts, draw 1. Odd number of teams? The spare manager plays the league average.<br>
      • <b>Classic</b>: highest total points wins.<br>
      • When a league finishes, the top 3 get trophies in their <b>career cabinet</b> and titles count toward the <b>Hall of Legends</b>.
    </div>`;
}
