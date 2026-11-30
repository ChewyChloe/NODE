# 節點｜原圖互動預覽

2026-11-30（Asia/Taipei）。四張由使用者上傳的 941 × 1672 PNG 直接作為預設畫面。控制區以原圖座標換算成比例，因此畫面縮到手機寬度時，操作區會一起縮放。搜尋、篩選、詳情、分類、護照及「我的」以對話框呈現。時間、交通、活動與探索紀錄均為示意。

- [網頁版](index.html)｜從同一儲存庫讀取四張原圖。
- [單檔手機版](mobile-preview.html)｜內嵌完整原圖、樣式與行為，開啟後可離線切換。
- [原圖資料夾](../pic)｜首頁、地圖、探索、護照原始點陣圖。
- [比較紀錄](pixel-results.json)｜每頁逐像素比對結果與原檔 SHA-256。
- [前一版重繪](redrawn.html)｜較早的元件式原型及[對位紀錄](ALIGNMENT.md)。

在儲存庫根目錄執行 `python3 -m http.server 8080 --bind 127.0.0.1`，再開啟 `/docs/prototypes/color-node/`。手機可下載單檔 HTML，以支援執行 JavaScript 的瀏覽器開啟。

更新後執行 `python3 docs/prototypes/color-node/build_mobile_preview.py` 重新產生單檔。使用 Chromium、Playwright 和 Pillow 執行 `python3 docs/prototypes/color-node/check_reference_preview.py`，可重現原尺寸畫面比對與模擬手機操作測試。逐像素比對只涵蓋 941 × 1672 的預設畫面；手機照比例縮放，開啟對話框與收藏時會顯示互動狀態。實體手機與真實交通資料未在本輪驗證。

前一版重繪使用開源粉圓子集，授權見[粉圓 OFL](../v2/assets/fonts/huninn-OFL.txt)及[上游 Apache 2.0](../v2/assets/fonts/Apache-2.0.txt)。
