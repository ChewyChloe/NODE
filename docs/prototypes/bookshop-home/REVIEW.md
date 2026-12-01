# 節點｜騎樓書店首頁

2026-11-28（Asia/Taipei）・Phase 0 單頁視覺提案。

從使用者提供的 Stitch 畫面取用近距離角色構圖與粉彩筆觸。橄欖綠旅伴背著蜜桃色布包，站在台灣騎樓的小書店入口。場景為本次生成的插畫，圖片轉成 WebP，短螢幕以較寬取景保留旅伴。角色與配色待視覺審閱。

首頁順序為旅伴場景、河岸小書屋、當日狀態。點「看看這個地方」開啟示意介紹。畫面中的地點、天氣與時間皆為設計資料。探索與護照連到 v2 原型。此頁呈現 NODE-F033 的推薦入口。

[手機設計稿](home.png)・[首頁原型](index.html)・[本地字型來源與修改紀錄](assets/font-manifest.json)。

以儲存庫根目錄執行 `python3 -m http.server 8080 --bind 127.0.0.1`，在瀏覽器開啟 `/docs/prototypes/bookshop-home/index.html`。

Playwright／Chromium 156 版面驗證 Passed。320、360、390、430 與 1280 CSS px 無水平溢出。手機測試尺寸的主按鈕均在首屏。鍵盤 Enter、模擬觸控、Escape 關閉、焦點回復及導覽連結通過。320px 的 200% 根字級模擬無水平溢出。真機與螢幕閱讀器 Not Run。
