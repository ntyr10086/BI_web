# 商業智慧學習地圖

《商業智慧與大數據分析》課本的互動學習網站：從全書知識地圖進入 14 章，每章先看知識階層再讀重點；課文裡的專有名詞點一下就打開白話解釋卡（附圖解、在知識樹的位置、相關名詞）。

網站：https://ntyr10086.github.io/BI_web/

- 純靜態網站，直接用 GitHub Pages 發佈（Settings → Pages → Deploy from a branch → `main` / root）。
- `data.json`：章節、知識階層、262 個名詞；`fig/`：138 張圖解；`ui/`：ToffeeCraft UI Bundle（Cozy、Pastel）切圖。
- 每張名詞卡都連到「課本重點」（本章提到它的重點條目，可跳到那一節）和「考點」（相關的填空卡、課本章末選擇題／問答題，答案先遮住）；填空卡也反向連回名詞卡與課本重點。連結是 `data.json` 的 `terms[].key`、`terms[].exam` 與 `exam`，以及 `cloze/data.json` 的 `cards[].terms`、`cards[].key`。
- 「參考題」頁（`#exam`、`#exam-123`）：BI 規劃師參考題 260 題逐題列出，答案先藏起來，每題連到課本重點條目、考點名詞卡與填空卡。課本章末選擇題答案以老師提供的〈選擇題解答〉為準。
- 「測驗」頁的填答紀錄（`#quiz-log`）：每次交卷存下成績、錯題和當時的作答，點一次練習就能看那次的錯題檢討，保留最近 100 次。
- `cloze/`：重點填空練習（https://ntyr10086.github.io/BI_web/cloze/）。把 BI 規劃師 260 題參考題整理成 241 張填空卡，答案預設遮住、點格子或按鈕才顯示；`cloze/data.json` 含卡片與原題。素材：ToffeeCraft Cat Mega Pack 免費版。

## 跨裝置同步（`sync/`）

用 Google 登入後，看過的名詞、讀過的章節、測驗進度和填空卡標記會存到 Firebase Firestore，各裝置自動合併。學習地圖、`cloze/` 和 BI_word_web 在同一個網域，登入一次就共用。

- `sync/config.js`：Firebase 網頁設定；`null` 時不顯示同步按鈕，其他功能照常。
- `sync/firestore.rules`：貼到 Firebase 的 Firestore「規則」，每個人只能讀寫自己的紀錄。
- `sync/merge.js`：合併規則，測試 `node --test test/*.test.mjs`。
- `sync/sync.js`：登入、按鈕、同步時機（開啟網站、有新紀錄、切回分頁、恢復網路、開著時每分鐘）。
