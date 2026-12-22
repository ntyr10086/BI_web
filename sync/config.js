// Firebase 網頁設定。null＝還沒設定，網站照常運作，只是不會出現「登入同步」按鈕。
// 這些值本來就會公開在網頁裡，不是密碼；資料由 sync/firestore.rules 保護，每個人只能讀寫自己的紀錄。
export default {
  apiKey: 'AIzaSyA8l5ACRICylNIUnRBj_sxwoL3r6BuvbNs',
  authDomain: 'bi-web-c8c48.firebaseapp.com',
  projectId: 'bi-web-c8c48',
  storageBucket: 'bi-web-c8c48.firebasestorage.app',
  messagingSenderId: '962629719627',
  appId: '1:962629719627:web:93b98b7b06b18dc5d9dfce',
};
