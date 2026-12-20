// 가계부 로그인·동기화 (하루결·lune과 같은 Firebase 프로젝트, 같은 계정)
// 기록은 users/{uid}/budget/current 문서 하나에 저장돼요.
import * as sdk from './vendor/firebase-vendor.js';

// 공개용 웹 설정이에요. 비밀번호나 관리자 키가 아니에요.
const CONFIG = {
  apiKey: 'AIzaSyClFQlfSb4XzKaJh9rsPFCHjHLomJukjLc',
  authDomain: 'harugyeol-e7866.firebaseapp.com',
  projectId: 'harugyeol-e7866',
  appId: '1:498163753241:web:18e06bae3e82f117cca588'
};
const REV_KEY = 'budget:rev';
const OWNER_KEY = 'budget:owner';

const fbApp = sdk.getApps().find((a) => a.name === 'budget') || sdk.initializeApp(CONFIG, 'budget');
const auth = sdk.getAuth(fbApp);
const fdb = sdk.initializeFirestore(fbApp, {});

const cloud = { state: 'loading', email: '', sync: '', error: '', signIn, signOut: doSignOut, syncNow: () => push() };
window.budgetCloud = cloud;
const emit = () => window.dispatchEvent(new CustomEvent('budget-cloud'));
const app = () => window.budgetApp;
let revision = Number(localStorage.getItem(REV_KEY) || 0);
let unsubscribe = null, pushTimer = null, pushing = false, again = false;

const ref = () => sdk.doc(fdb, 'users', auth.currentUser.uid, 'budget', 'current');
const setRev = (r) => { revision = r; localStorage.setItem(REV_KEY, String(r)); };
const message = (e) => {
  const code = (e && e.code) || '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found') || code.includes('invalid-email')) return '이메일 또는 비밀번호가 올바르지 않습니다.';
  if (code.includes('too-many-requests')) return '잠시 후 다시 시도해 주세요.';
  if (code.includes('network')) return '인터넷 연결을 확인해 주세요.';
  if (code.includes('permission-denied')) return '서버 저장 권한이 없습니다. Firebase 규칙을 추가해 주세요.';
  return '오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
};

async function signIn(email, password) {
  cloud.error = '';
  try {
    await sdk.setPersistence(auth, sdk.browserLocalPersistence);
    const cred = await sdk.signInWithEmailAndPassword(auth, email, password);
    if (!cred.user.emailVerified) { await sdk.signOut(auth); cloud.error = '이메일 인증을 완료한 계정만 사용할 수 있습니다.'; emit(); return false; }
    return true;
  } catch (e) { cloud.error = message(e); emit(); return false; }
}
async function doSignOut() {
  if (unsubscribe) unsubscribe(); unsubscribe = null;
  await sdk.signOut(auth);
}

// 서버와 맞추기: 서버 기록과 이 기기 기록을 합친 뒤 올려요
async function start() {
  const uid = auth.currentUser.uid;
  if (localStorage.getItem(OWNER_KEY) !== uid) { setRev(0); localStorage.setItem(OWNER_KEY, uid); }
  try {
    const snap = await sdk.getDocFromServer(ref());
    if (snap.exists()) {
      const d = snap.data();
      app().replace(app().merge(JSON.parse(d.payload), app().get()));
      setRev(d.revision);
    }
    cloud.sync = '동기화됨';
    listen();
    await push();
  } catch (e) { cloud.sync = message(e); }
  emit();
}
function listen() {
  if (unsubscribe) unsubscribe();
  unsubscribe = sdk.onSnapshot(ref(), (snap) => {
    if (!snap.exists() || snap.metadata.hasPendingWrites) return;
    const d = snap.data();
    if (d.revision > revision) {
      app().replace(app().merge(JSON.parse(d.payload), app().get()));
      setRev(d.revision);
      cloud.sync = '동기화됨'; emit();
    }
  }, (e) => { cloud.sync = message(e); emit(); });
}
async function push() {
  if (!auth.currentUser) return;
  if (pushing) { again = true; return; }
  pushing = true;
  try {
    const result = await sdk.runTransaction(fdb, async (tx) => {
      const snap = await tx.get(ref());
      let data = app().get();
      let rev = 0;
      if (snap.exists()) {
        const d = snap.data(); rev = d.revision;
        if (d.revision !== revision) data = app().merge(JSON.parse(d.payload), data);
      }
      const payload = JSON.stringify(data);
      if (payload.length > 900000) throw Object.assign(new Error('too big'), { code: 'too-big' });
      tx.set(ref(), { revision: rev + 1, payload, updated_at: new Date().toISOString() });
      return { rev: rev + 1, data, merged: snap.exists() && snap.data().revision !== revision };
    });
    setRev(result.rev); dirty = false;
    if (result.merged) app().replace(result.data);
    cloud.sync = '동기화됨';
  } catch (e) {
    cloud.sync = e.code === 'too-big' ? '데이터가 너무 커서 서버에 저장하지 못했습니다.' : message(e);
  }
  pushing = false; emit();
  if (again) { again = false; push(); }
}
let dirty = false, lastResync = 0, hiddenAt = 0;
window.addEventListener('budget-saved', () => {
  if (!auth.currentUser) return;
  dirty = true; cloud.sync = '저장 중…';
  clearTimeout(pushTimer); pushTimer = setTimeout(() => { pushTimer = null; push(); }, 400);
});
// 홈 화면 앱은 뒤로 가면 멈춰요. 나갈 때는 바로 올리고, 돌아오면 서버에서 새로 받아요.
async function resync() {
  if (!auth.currentUser || Date.now() - lastResync < 2000) return;
  lastResync = Date.now();
  try {
    const snap = await sdk.getDocFromServer(ref());
    if (snap.exists()) {
      const d = snap.data();
      if (d.revision > revision) { app().replace(app().merge(JSON.parse(d.payload), app().get())); setRev(d.revision); }
    }
    if (hiddenAt && Date.now() - hiddenAt > 30000) listen();
    hiddenAt = 0;
    if (dirty) await push();
    cloud.sync = '동기화됨'; emit();
  } catch (e) { cloud.sync = message(e); emit(); }
}
function flush() { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; push(); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); flush(); } else resync(); });
window.addEventListener('pagehide', flush);
window.addEventListener('focus', resync);
window.addEventListener('online', resync);

auth.onAuthStateChanged((user) => {
  if (user && user.emailVerified) {
    cloud.state = 'signedIn'; cloud.email = user.email || ''; cloud.sync = '불러오는 중…';
    emit(); start();
  } else {
    cloud.state = 'signedOut'; cloud.email = ''; cloud.sync = '';
    emit();
  }
});
