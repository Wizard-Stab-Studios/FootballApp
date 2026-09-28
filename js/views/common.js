import { S } from '../state.js';
import * as G from '../game.js';
import { esc, icon, ordinal } from '../ui.js';

export function topbar({ title, sub = '', back = null, actions = '', below = '' }) {
  return `<header class="topbar">
    ${back ? `<a class="icon-btn" href="${back}" aria-label="Back">${icon('back')}</a>` : ''}
    <div class="grow"><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    ${actions}
    ${below ? `<div class="below">${below}</div>` : ''}
  </header>`;
}

/** Load every gameweek file a league's standings need. */
export async function ensureLeagueData(L) {
  if (!L?.startGw) return;
  const gws = G.gwRange(L, S.D);
  const missing = gws.filter((g) => !S.D.hasGw(g) && (S.D.meta.gwWithData || []).includes(g));
  if (missing.length) await S.D.ensureGws(missing);
  return missing.length > 0;
}

export function statusBadge(L) {
  if (L.status === 'predraft') return `<span class="badge cyan">Pre-draft</span>`;
  if (L.status === 'drafting') return `<span class="badge pink live">Drafting</span>`;
  if (L.status === 'complete') return `<span class="badge gold">🏆 Final</span>`;
  const cur = S.D.currentGw();
  return S.D.gwInProgress(cur) ? `<span class="badge green live">GW${cur} live</span>` : `<span class="badge green">GW${S.D.editGw()}</span>`;
}

export function leagueSummary(L) {
  const uid = S.user.uid;
  if (L.status === 'predraft') return { big: `${L.members.length}/${L.settings.maxTeams}`, small: 'managers' };
  if (L.status === 'drafting') {
    const st = G.draftState(L);
    return { big: st.uid === uid ? 'You' : `#${st.pick + 1}`, small: st.uid === uid ? 'on the clock' : 'pick' };
  }
  const table = G.standings(L, S.D);
  const me = table.find((r) => r.uid === uid);
  if (!me) return { big: '–', small: '' };
  return { big: ordinal(me.rank), small: L.settings.format === 'h2h' ? `${me.pts} pts` : `${me.pf} pts` };
}

export const formatLabel = (L) => (L.settings.format === 'h2h' ? 'Head-to-head' : 'Classic');
