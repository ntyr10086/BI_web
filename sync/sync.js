// 跨裝置同步：Google 登入後，把這台瀏覽器的紀錄和雲端（Firestore）合併。
// 學習地圖、BI_web/cloze、BI_word_web 在同一個網域，共用同一份 localStorage 和登入狀態。
// 頁面存檔後發 'bi-change'；雲端帶來新紀錄時，這裡寫回 localStorage 再發 'bi-remote' 讓頁面重讀。
import config from './config.js?v=20261224a';
import {merge, canon} from './merge.js?v=20261224a';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const K = {seen: 'bi-seen', visited: 'bi-visited', quiz: 'bi-quiz', cloze: 'bi-cloze-v1', stamp: 'bi-cloze-t'};
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// 填空卡可以改標記、也可以清除，所以每張記下最後更改的時間，合併時以較新的為準
function stamp() {
  const marks = read(K.cloze, {}), first = localStorage.getItem(K.stamp) === null, st = read(K.stamp, {});
  let dirty = first;
  for (const id of new Set([...Object.keys(marks), ...Object.keys(st)])) {
    const v = marks[id] || '';
    if (!st[id] || st[id][0] !== v) { st[id] = [v, first ? 1 : Date.now()]; dirty = true; }
  }
  if (dirty) write(K.stamp, st);
  return st;
}
const local = () => ({seen: read(K.seen, []), visited: read(K.visited, []), quiz: read(K.quiz, null), cloze: stamp()});
function apply(s) {
  write(K.seen, s.seen); write(K.visited, s.visited);
  if (s.quiz) write(K.quiz, s.quiz);
  write(K.cloze, Object.fromEntries(Object.entries(s.cloze).filter(([, m]) => m[0]).map(([id, m]) => [id, m[0]])));
  write(K.stamp, s.cloze);
  dispatchEvent(new Event('bi-remote'));
}

/* ---------- 按鈕與面板 ---------- */
let fb = null, user = null, busy = null, again = false, timer = 0, last = 0, state = 'load', panel = null;
const LABEL = {load: '同步', out: '登入同步', busy: '同步中…', ok: '已同步', err: '未同步'};
const NOTE = {
  load: '正在連線。如果一直停在這裡，請檢查網路後重新整理。',
  out: '用 Google 帳號登入後，這台裝置的紀錄會和你其他裝置的紀錄合併，之後自動同步。',
  busy: '正在和雲端核對紀錄。', ok: '紀錄已經存到雲端。其他裝置用同一個帳號登入就會自動帶入。',
  err: '現在連不上雲端。紀錄還在這台裝置裡，連上網路後會自動再試。',
};
const slot = document.querySelector('[data-sync]');
const btn = document.createElement('button');
btn.type = 'button'; btn.className = slot?.dataset.sync || ''; btn.id = 'syncBtn';
let problem = '';
function show(s) {
  state = s; btn.textContent = LABEL[s];
  if (!panel) return;
  panel.querySelector('[data-p=who]').textContent = user ? `登入帳號：${user.email || user.displayName || ''}` : '';
  panel.querySelector('[data-p=note]').textContent = problem || NOTE[s];
  panel.querySelector('[data-p=time]').textContent = user && last ? `上次同步：${new Date(last).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit'})}` : '';
  panel.querySelector('[data-p=in]').hidden = !!user || s === 'load';
  panel.querySelector('[data-p=now]').hidden = panel.querySelector('[data-p=out]').hidden = !user;
}
function openPanel() {
  if (!panel) {
    const css = document.createElement('style');
    css.textContent = `#syncBox{width:min(420px,calc(100vw - 32px));padding:20px;border:4px solid #8a574e;background:#fffaf0;color:#3a2723;font:16px/1.7 "Noto Sans TC",sans-serif}
#syncBox::backdrop{background:rgba(20,12,10,.6)}#syncBox h2{margin:0 0 8px;font-size:20px}#syncBox p{margin:0 0 8px;overflow-wrap:anywhere}
#syncBox div{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}#syncBox button{min-height:44px;padding:0 16px;border:3px solid #8a574e;background:#f1e4d2;color:inherit;font:inherit;font-weight:700;cursor:pointer}#syncBox button[hidden]{display:none}`;
    document.head.append(css);
    panel = document.createElement('dialog'); panel.id = 'syncBox'; panel.setAttribute('aria-labelledby', 'syncTitle');
    panel.innerHTML = `<h2 id="syncTitle">跨裝置同步</h2><p data-p="who"></p><p data-p="note" role="status"></p><p data-p="time"></p>
<div><button type="button" data-p="in">用 Google 登入</button><button type="button" data-p="now">立即同步</button><button type="button" data-p="out">登出</button><button type="button" data-p="close">關閉</button></div>`;
    panel.addEventListener('click', e => {
      const p = e.target === panel ? 'close' : e.target.dataset.p;
      if (p === 'in') signIn(); else if (p === 'now') sync(); else if (p === 'out') fb.signOut(fb.auth); else if (p === 'close') panel.close();
    });
    document.body.append(panel);
  }
  show(state); panel.showModal();
}
const WHY = {
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許彈出視窗後再按一次。',
  'auth/unauthorized-domain': '這個網址還沒加進 Firebase 的「授權網域」，請先加入 ' + location.hostname + '。',
  'auth/operation-not-allowed': 'Firebase 還沒開啟 Google 登入，請到 Authentication 啟用 Google。',
  'auth/configuration-not-found': 'Firebase 還沒開啟 Google 登入，請到 Authentication 啟用 Google。',
  'permission-denied': 'Firestore 拒絕存取，請確認「規則」已經貼上並發布。',
  'not-found': 'Firebase 還沒建立 Firestore 資料庫。',
};
async function signIn() {
  problem = '';
  try { await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider()); panel?.close(); }
  catch (e) {
    if (/popup-closed|cancelled-popup/.test(e.code)) return;
    console.warn('[sync]', e);
    problem = WHY[e.code] || '登入沒有成功。如果是從 LINE 或其他 App 裡打開的，請改用 Chrome 開啟網站再登入。';
    show('out');
  }
}

/* ---------- 同步 ---------- */
// 網路時好時壞時 SDK 會一直重試，超過時間就先放手；晚到的寫入也是合併過的，不會蓋掉紀錄
const slow = ms => new Promise((_, no) => setTimeout(() => no(new Error('sync timeout')), ms));
function sync() {
  clearTimeout(timer);
  if (!user) return;
  if (busy) { again = true; return busy; }
  if (!navigator.onLine) return show('err');   // 連上網路時 'online' 事件會再叫一次
  show('busy');
  const uid = user.uid;
  return busy = (async () => {
    try {
      const ref = fb.doc(fb.db, 'progress', uid);
      const merged = await Promise.race([slow(15000), fb.runTransaction(fb.db, async tx => {
        const snap = await tx.get(ref), cloud = snap.exists() ? JSON.parse(snap.data().json) : null;
        const m = merge(local(), cloud || {}), json = canon(m);
        if (!cloud || canon(cloud) !== json) tx.set(ref, {json, updated: fb.serverTimestamp()});
        return m;
      })]);
      if (user?.uid !== uid) return;
      // 等網路的時候使用者可能又看了新內容，所以跟現在的紀錄再合併一次
      const now = local(), next = merge(now, merged);
      if (canon(next) !== canon(merged)) again = true;
      if (canon(next) !== canon(now)) apply(next);
      last = Date.now(); problem = ''; show('ok');
    } catch (e) {
      console.warn('[sync]', e); problem = WHY[e.code] || '';
      if (user?.uid === uid) show('err');
    } finally {
      busy = null;
      if (again) { again = false; later(500); }
    }
  })();
}
const later = ms => { clearTimeout(timer); timer = setTimeout(sync, ms); };

async function start() {
  slot.append(btn); show('load');
  btn.addEventListener('click', () => state === 'out' && fb ? signIn().then(() => problem && openPanel()) : openPanel());
  stamp();
  addEventListener('bi-change', () => { stamp(); if (user) later(1500); });
  // 同一台裝置開了兩個分頁時，讓另一個分頁也跟上
  addEventListener('storage', e => { if (Object.values(K).includes(e.key) && e.key !== K.stamp) dispatchEvent(new Event('bi-remote')); });
  const [app, auth, fs] = await Promise.all(['app', 'auth', 'firestore-lite'].map(n => import(`${SDK}firebase-${n}.js`)));
  const a = app.initializeApp(config);
  fb = {...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a)};
  if (config.emulator) { auth.connectAuthEmulator(fb.auth, 'http://127.0.0.1:9099'); fs.connectFirestoreEmulator(fb.db, '127.0.0.1', 8080); }
  auth.onAuthStateChanged(fb.auth, u => { user = u; problem = ''; if (u) sync(); else { clearTimeout(timer); show('out'); } });
  document.addEventListener('visibilitychange', () => sync());   // 切回來時帶入、離開前送出
  addEventListener('online', () => sync());
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
}
if (slot && config) start().catch(e => { console.warn('[sync]', e); show('load'); });
