// Global app state shared by the views.
export const S = {
  store: null, // localStore or firebase store
  D: null, // data context (players, fixtures, points)
  user: null, // { uid, name, email }
  profile: null, // users/{uid}
  myLeagues: [], // leagues I'm a member of (live)
  route: { name: 'home', params: [] },
};

const subs = new Set();
export const onChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const emit = (what) => subs.forEach((fn) => fn(what));

export function navigate(hash, { replace = false } = {}) {
  if (replace) location.replace(hash);
  else location.hash = hash;
}

export const myManager = (L) => L?.managers?.[S.user?.uid];
export const isCommish = (L) => L?.commissioner === S.user?.uid;
