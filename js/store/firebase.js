// Cloud mode: Firebase Authentication + Cloud Firestore (free "Spark" plan is plenty).
// Every league is one Firestore document; all game rules run in the browser via game.js and
// are written back inside a transaction so simultaneous draft picks can't collide.

const V = '10.12.5';
const clean = (x) => JSON.parse(JSON.stringify(x)); // Firestore rejects `undefined`

export async function createFirebaseStore(config) {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const app = initializeApp(config);
  const auth = A.getAuth(app);
  await A.setPersistence(auth, A.browserLocalPersistence);
  const db = F.getFirestore(app);
  const leagues = F.collection(db, 'leagues');
  let authCb = () => {};

  const toUser = (u) => (u ? { uid: u.uid, name: u.displayName || u.email?.split('@')[0] || 'Manager', email: u.email } : null);
  const ensureProfile = async (u) => {
    if (!u) return;
    const ref = F.doc(db, 'users', u.uid);
    const snap = await F.getDoc(ref);
    if (!snap.exists()) {
      await F.setDoc(ref, { uid: u.uid, name: u.name, color: '#00ff87', titles: 0, history: {}, createdAt: Date.now() });
    }
  };

  const firstAuth = new Promise((resolve) => {
    const off = A.onAuthStateChanged(auth, async (u) => {
      off();
      resolve(toUser(u));
    });
  });
  A.onAuthStateChanged(auth, async (u) => {
    const user = toUser(u);
    await ensureProfile(user);
    authCb(user);
  });

  const withId = (snap) => (snap.exists() ? { ...snap.data(), id: snap.id } : null);

  return {
    mode: 'cloud',
    async init() {
      const u = await firstAuth;
      await ensureProfile(u);
      return u;
    },
    onAuthChange(cb) {
      authCb = cb;
    },
    async signUp(email, password, name) {
      const cred = await A.createUserWithEmailAndPassword(auth, email, password);
      await A.updateProfile(cred.user, { displayName: name });
      const u = toUser(cred.user);
      u.name = name;
      await F.setDoc(F.doc(db, 'users', u.uid), { uid: u.uid, name, color: '#00ff87', titles: 0, history: {}, createdAt: Date.now() }, { merge: true });
      authCb(u);
      return u;
    },
    async signIn(email, password) {
      const cred = await A.signInWithEmailAndPassword(auth, email, password);
      return toUser(cred.user);
    },
    async signInGoogle() {
      const cred = await A.signInWithPopup(auth, new A.GoogleAuthProvider());
      return toUser(cred.user);
    },
    async resetPassword(email) {
      await A.sendPasswordResetEmail(auth, email);
    },
    async signOut() {
      await A.signOut(auth);
    },
    async getProfile(uid) {
      const s = await F.getDoc(F.doc(db, 'users', uid));
      return s.exists() ? s.data() : null;
    },
    async saveProfile(uid, patch) {
      await F.setDoc(F.doc(db, 'users', uid), clean(patch), { merge: true });
      if (patch.name && auth.currentUser?.uid === uid) await A.updateProfile(auth.currentUser, { displayName: patch.name });
      return this.getProfile(uid);
    },
    async createLeague(L) {
      const ref = F.doc(leagues);
      await F.setDoc(ref, clean(L));
      return ref.id;
    },
    async getLeague(id) {
      return withId(await F.getDoc(F.doc(db, 'leagues', id)));
    },
    async findLeagueByCode(code) {
      const q = F.query(leagues, F.where('code', '==', code.toUpperCase()), F.limit(1));
      const s = await F.getDocs(q);
      return s.empty ? null : { ...s.docs[0].data(), id: s.docs[0].id };
    },
    watchLeague(id, cb) {
      return F.onSnapshot(F.doc(db, 'leagues', id), (s) => cb(withId(s)), (e) => console.error(e));
    },
    watchMyLeagues(uid, cb) {
      const q = F.query(leagues, F.where('members', 'array-contains', uid));
      return F.onSnapshot(
        q,
        (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.createdAt - a.createdAt)),
        (e) => console.error(e)
      );
    },
    async mutate(id, fn) {
      const ref = F.doc(db, 'leagues', id);
      return F.runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new Error('League not found');
        const L = s.data();
        const r = await fn(L);
        if (r === false) return false;
        tx.set(ref, clean(L));
        return true;
      });
    },
    async deleteLeague(id) {
      await F.deleteDoc(F.doc(db, 'leagues', id));
    },
    async hallOfFame() {
      const q = F.query(F.collection(db, 'users'), F.orderBy('titles', 'desc'), F.limit(50));
      const s = await F.getDocs(q);
      return s.docs.map((d) => d.data());
    },
  };
}
