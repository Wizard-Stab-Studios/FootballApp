import { S } from '../state.js';
import { LEAGUES } from '../leagues.js';
import { esc, icon, LOGO, run, toast } from '../ui.js';

const FEATURES = [
  ['bolt', 'Live snake drafts'],
  ['users', 'Private leagues'],
  ['swap', 'Trades & waivers'],
  ['trophy', 'Career trophies'],
  ['table', 'H2H or classic'],
  ['ball', '6 leagues, 1 pool'],
];

export function renderAuth(root) {
  const cloud = S.store.mode === 'cloud';
  let mode = 'signin';

  const draw = () => {
    root.innerHTML = `
    <div class="splash">
      <div class="logo">${LOGO}<b>Continental <span>XI</span></b></div>
      <p class="tag">Draft fantasy football across Europe’s big six. Build one squad from the Premier League, LaLiga, Bundesliga, Serie A, Ligue 1 and Süper Lig — then beat your mates.</p>
      <div class="league-logos mb" style="margin-top:0">${LEAGUES.map((l) => `<span style="background:rgba(255,255,255,.06)"><i class="lg-dot" style="background:${l.color}"></i>${esc(l.name)}</span>`).join('')}</div>
      <div class="feature-list">${FEATURES.map(([i, t]) => `<div>${icon(i)}${t}</div>`).join('')}</div>
      <div class="card">
        ${cloud ? cloudForm(mode) : localForm()}
      </div>
      ${
        cloud
          ? ''
          : `<div class="notice mt">${icon('info')}<div><b>Local mode.</b> Leagues are saved on this device and you play against bot managers. To let friends join from their own phones, add a free Firebase project in <code>js/config.js</code> (see README).</div></div>`
      }
    </div>`;
    bind();
  };

  const localForm = () => `
    <form id="local">
      <div class="field"><label>Your manager name</label><input class="input" name="name" autocomplete="nickname" maxlength="24" placeholder="e.g. Alex Ferguson" required></div>
      <button class="btn block">Let’s play ${icon('chev')}</button>
    </form>`;

  const cloudForm = (m) => `
    <div class="seg mb"><button data-m="signin" class="${m === 'signin' ? 'active' : ''}">Sign in</button><button data-m="signup" class="${m === 'signup' ? 'active' : ''}">Create account</button></div>
    <form id="cloud">
      ${m === 'signup' ? `<div class="field"><label>Manager name</label><input class="input" name="name" maxlength="24" required placeholder="What your friends call you"></div>` : ''}
      <div class="field"><label>Email</label><input class="input" type="email" name="email" autocomplete="email" required></div>
      <div class="field"><label>Password</label><input class="input" type="password" name="password" minlength="6" autocomplete="${m === 'signup' ? 'new-password' : 'current-password'}" required></div>
      <button class="btn block">${m === 'signup' ? 'Create account' : 'Sign in'}</button>
    </form>
    <div class="divider">or</div>
    <button class="btn ghost block" id="google"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6c-.3 1.4-1 2.5-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.4-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8C3.9 20.5 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.7 14.1c-.2-.7-.4-1.4-.4-2.1s.1-1.5.4-2.1V7.1H2.1C1.4 8.6 1 10.2 1 12s.4 3.4 1.1 4.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2C17.4 2 15 1 12 1 7.7 1 3.9 3.5 2.1 7.1l3.6 2.8C6.6 7.4 9.1 5.4 12 5.4z"/></svg>Continue with Google</button>
    ${m === 'signin' ? `<button class="btn ghost sm block mt" id="reset" style="background:none;border:0">Forgot password?</button>` : ''}`;

  const bind = () => {
    root.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => ((mode = b.dataset.m), draw())));
    const lf = root.querySelector('#local');
    if (lf)
      lf.onsubmit = (e) => {
        e.preventDefault();
        const name = new FormData(lf).get('name').toString().trim();
        if (name) run(lf.querySelector('button'), () => S.store.localSignIn(name));
      };
    const cf = root.querySelector('#cloud');
    if (cf)
      cf.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(cf);
        run(cf.querySelector('button'), () =>
          mode === 'signup'
            ? S.store.signUp(f.get('email'), f.get('password'), f.get('name').toString().trim())
            : S.store.signIn(f.get('email'), f.get('password'))
        );
      };
    const g = root.querySelector('#google');
    if (g) g.onclick = () => run(g, () => S.store.signInGoogle());
    const r = root.querySelector('#reset');
    if (r)
      r.onclick = () => {
        const email = root.querySelector('[name=email]').value;
        if (!email) return toast('Enter your email first', 'err');
        run(r, async () => {
          await S.store.resetPassword(email);
          toast('Password reset email sent');
        });
      };
  };
  draw();
}
