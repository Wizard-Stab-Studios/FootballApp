// Small UI toolkit: escaping, icons, avatars, crests, kits, bottom sheets, toasts, formatting.
import { LEAGUE_BY_ID } from './leagues.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ------------------------------------------------------------------ icons (24px stroke)
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 4.5h-5L8 10z"/><path d="M12 3v4M16 10l4.5-1.5M14.5 14.5 17 19M9.5 14.5 7 19M8 10 3.5 8.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a4 4 0 0 1-3.5 4M7 5H4v2a4 4 0 0 0 3.5 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  chevL: '<path d="m15 5-7 7 7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
  shirt: '<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>',
  robot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/>',
  crown: '<path d="m3 7 4.5 4L12 5l4.5 6L21 7l-2 12H5z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.8-3.5M4 4v4h4M4 13a8 8 0 0 0 14.8 3.5M20 20v-4h-4"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};
export const icon = (name, cls = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

export const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00ff87"/><stop offset="1" stop-color="#04f5ff"/></linearGradient></defs><path d="M32 3 8 12v18c0 15 10.5 25.5 24 31 13.5-5.5 24-16 24-31V12z" fill="#1c0f33" stroke="url(#lg)" stroke-width="3"/><g fill="none" stroke="url(#lg)" stroke-width="2.6" stroke-linejoin="round"><path d="m32 20 8 6-3 9.5H27L24 26z"/><path d="M32 20v-6M40 26l6-2M37 35.5l4 6M27 35.5l-4 6M24 26l-6-2"/></g><text x="32" y="55" text-anchor="middle" font-family="Outfit,system-ui" font-weight="900" font-size="9" fill="#f6f3ff">XI</text></svg>`;

// ------------------------------------------------------------------ colours
export function hashHue(str) {
  let h = 0;
  for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
}
export const teamColor = (team) => `hsl(${hashHue(team?.name || team?.id || 'x')} 70% 45%)`;
export const teamColor2 = (team) => `hsl(${(hashHue(team?.name || 'x') + 180) % 360} 80% 88%)`;

export const initials = (name) =>
  String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

// ------------------------------------------------------------------ images
let useRemoteImages = false;
export const setRemoteImages = (v) => (useRemoteImages = v);
const hide = `onerror="this.remove()"`;

export function crest(team, size = '') {
  if (!team) return `<span class="crest ${size}" style="background:#333"></span>`;
  const img = useRemoteImages ? `<img loading="lazy" alt="" src="https://images.fotmob.com/image_resources/logo/teamlogo/${team.id}.png" ${hide}>` : '';
  return `<span class="crest ${size}" style="background:${teamColor(team)}">${esc((team.short || team.name).slice(0, 3))}${img}</span>`;
}

export function playerAvatar(p, size = '') {
  if (!p) return `<span class="avatar pavatar ${size}"></span>`;
  const img = useRemoteImages ? `<img loading="lazy" alt="" src="https://images.fotmob.com/image_resources/playerimages/${p.id}.png" ${hide}>` : '';
  return `<span class="avatar pavatar ${size}">${esc(initials(p.n))}${img}</span>`;
}

export function managerAvatar(m, size = '') {
  const name = m?.name || '?';
  const bot = m?.bot ? `<span style="position:absolute;bottom:-1px;right:-1px;font-size:10px">🤖</span>` : '';
  return `<span class="avatar ${size}" style="background:${m?.color || '#00ff87'}">${esc(initials(m?.team || name))}${bot}</span>`;
}

export function shirt(team, gk = false) {
  const c1 = gk ? '#ffcf3f' : teamColor(team);
  const c2 = gk ? '#1a1030' : teamColor2(team);
  return `<svg class="shirt" viewBox="0 0 64 64" aria-hidden="true"><path d="M22 6 8 13l4 14 6-2v33h28V25l6 2 4-14-14-7c-1 5-5 8-10 8s-9-3-10-8z" fill="${c1}" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/><path d="M22 6c1 5 5 8 10 8s9-3 10-8" fill="none" stroke="${c2}" stroke-width="3"/><path d="M18 25v33M46 25v33" stroke="${c2}" stroke-width="2" opacity=".5"/></svg>`;
}

export function leagueTag(lid) {
  const L = LEAGUE_BY_ID[lid];
  return L ? `<span class="lg-dot" style="background:${L.color}"></span>` : '';
}

export const posBadge = (pos) => `<span class="pos ${pos}">${pos}</span>`;

// ------------------------------------------------------------------ formatting
const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' }) : null;
export function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (!rtf) return '';
  if (Math.abs(s) < 60) return 'just now';
  const [v, u] = Math.abs(s) < 3600 ? [s / 60, 'minute'] : Math.abs(s) < 86400 ? [s / 3600, 'hour'] : [s / 86400, 'day'];
  return rtf.format(-Math.round(v), u);
}
export const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const fmtDay = (ts) => new Date(ts).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDate = (ts) => new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short' });
export function fmtRange(a, b) {
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}
export function countdownParts(ms) {
  ms = Math.max(0, ms);
  const d = Math.floor(ms / 86400e3);
  const h = Math.floor((ms % 86400e3) / 3600e3);
  const m = Math.floor((ms % 3600e3) / 60e3);
  const s = Math.floor((ms % 60e3) / 1000);
  return { d, h, m, s };
}
export const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// ------------------------------------------------------------------ toasts & sheets
let toastWrap;
export function toast(msg, kind = 'ok', ms = 2600) {
  if (!toastWrap) {
    toastWrap = document.createElement('div');
    toastWrap.className = 'toast-wrap';
    document.body.appendChild(toastWrap);
  }
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = `${kind === 'err' ? '⚠️' : kind === 'ok' ? '✅' : 'ℹ️'} <span>${esc(msg)}</span>`;
  toastWrap.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 260);
  }, ms);
}

let openSheetEl = null;
/** Open a bottom sheet. `render(el, close)` fills it. Returns close(). */
export function sheet(render, { onClose } = {}) {
  closeSheet(true);
  const bd = document.createElement('div');
  bd.className = 'sheet-backdrop';
  const el = document.createElement('div');
  el.className = 'sheet';
  el.setAttribute('role', 'dialog');
  el.innerHTML = '<div class="grab"></div><div class="sheet-body"></div>';
  document.body.append(bd, el);
  document.body.style.overflow = 'hidden';
  const close = () => {
    if (!el.isConnected) return;
    el.classList.add('closing');
    bd.style.opacity = '0';
    bd.style.transition = 'opacity .2s';
    setTimeout(() => {
      el.remove();
      bd.remove();
      if (openSheetEl?.el === el) openSheetEl = null;
      if (!document.querySelector('.sheet')) document.body.style.overflow = '';
    }, 200);
    onClose?.();
  };
  bd.addEventListener('click', close);
  // Swipe down to dismiss
  let y0 = null;
  el.addEventListener('touchstart', (e) => (y0 = el.scrollTop <= 0 ? e.touches[0].clientY : null), { passive: true });
  el.addEventListener('touchend', (e) => {
    if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) close();
    y0 = null;
  });
  openSheetEl = { el, close };
  render(el.querySelector('.sheet-body'), close);
  return close;
}
export function closeSheet(instant = false) {
  if (!openSheetEl) return;
  if (instant) {
    openSheetEl.el.previousElementSibling?.remove();
    openSheetEl.el.remove();
    openSheetEl = null;
    document.body.style.overflow = '';
  } else openSheetEl.close();
}

export function confirmSheet({ title, text, ok = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    sheet(
      (el, close) => {
        el.innerHTML = `<h3>${esc(title)}</h3><p class="muted">${esc(text)}</p>
          <div class="btn-row mt"><button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'pink' : ''}" data-yes>${esc(ok)}</button></div>`;
        el.querySelector('[data-no]').onclick = () => close();
        el.querySelector('[data-yes]').onclick = () => {
          done = true;
          resolve(true);
          close();
        };
      },
      { onClose: () => !done && resolve(false) }
    );
  });
}

/** Wrap an async action: disables the button, shows errors as toasts. */
export async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    toast(e.message || String(e), 'err', 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
}

export function haptic() {
  try {
    navigator.vibrate?.(8);
  } catch {
    /* ignore */
  }
}

const PARTICLES = new Set(['de', 'van', 'von', 'da', 'di', 'del', 'della', 'dos', 'das', 'du', 'le', 'la', 'el', 'al', 'ter', 'ten', 'mac', 'st.', 'den', 'der']);
/** Name for a shirt: "Kevin De Bruyne" → "De Bruyne", "Mohamed Salah" → "Salah". */
export function shortName(n) {
  const w = String(n || '').split(/\s+/).filter(Boolean);
  if (w.length <= 1) return w[0] || '';
  let i = w.length - 1;
  while (i > 1 && PARTICLES.has(w[i - 1].toLowerCase())) i--;
  if (i === w.length - 1 && PARTICLES.has(w[i - 1].toLowerCase())) i--;
  return w.slice(i).join(' ');
}
