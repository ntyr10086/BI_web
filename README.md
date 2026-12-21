# 商業智慧學習地圖

《商業智慧與大數據分析》課本的互動學習網站：從全書知識地圖進入 14 章，每章先看知識階層再讀重點；課文裡的專有名詞點一下就打開白話解釋卡（附圖解、在知識樹的位置、相關名詞）。

網站：https://ntyr10086.github.io/BI_web/

- 純靜態網站，直接用 GitHub Pages 發佈（Settings → Pages → Deploy from a branch → `main` / root）。
- `data.json`：章節、知識階層、262 個名詞；`fig/`：138 張圖解；`ui/`：ToffeeCraft UI Bundle（Cozy、Pastel）切圖。
- 每張名詞卡都連到「課本重點」（本章提到它的重點條目，可跳到那一節）和「考點」（相關的填空卡、課本章末選擇題／問答題，答案先遮住）；填空卡也反向連回名詞卡與課本重點。連結是 `data.json` 的 `terms[].key`、`terms[].exam` 與 `exam`，以及 `cloze/data.json` 的 `cards[].terms`、`cards[].key`。
- 「參考題」頁（`#exam`、`#exam-123`）：BI 規劃師參考題 260 題逐題列出，答案先藏起來，每題連到課本重點條目、考點名詞卡與填空卡。課本章末選擇題答案以老師提供的〈選擇題解答〉為準。
- `cloze/`：重點填空練習（https://ntyr10086.github.io/BI_web/cloze/）。把 BI 規劃師 260 題參考題整理成 241 張填空卡，答案預設遮住、點格子或按鈕才顯示；`cloze/data.json` 含卡片與原題。素材：ToffeeCraft Cat Mega Pack 免費版。
