# 節點｜四張參考圖的手機介面

2026-11-30（Asia/Taipei）。依使用者提供的節點設計圖重製首頁、地圖、探索、護照。底部「我的」提供補充畫面，可檢視這次操作收藏的站點。角色、插畫與圖示按參考畫面重繪，字體使用開源粉圓子集。地圖、班次、活動與紀錄為模擬資料。

[互動原型](index.html)・[首頁](home.png)・[地圖](map.png)・[探索](explore.png)・[護照](passport.png)。

在儲存庫根目錄執行 `python3 -m http.server 8080 --bind 127.0.0.1`，再開啟 `/docs/prototypes/color-node/`。

瀏覽器驗證包含四頁截圖、320／390／480／1280 px 版面、導覽、站點搜尋與收藏、分類、對話框及未解鎖印章。真機與正式資料串接不在本次測試範圍。字型子集已改名，授權見[粉圓 OFL](../v2/assets/fonts/huninn-OFL.txt)及[上游 Apache 2.0](../v2/assets/fonts/Apache-2.0.txt)。
