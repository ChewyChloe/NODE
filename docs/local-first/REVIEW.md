# 節點本機工作區驗收

2026-11-30（Asia/Taipei）。**P2 真實交通 BLOCKED**，保留引擎、Adapter 與原有測試。此切片可在同一瀏覽器本機操作。

[手機互動預覽](mobile-preview.html)・[全部截圖與 PNG 輸出](index.html)・[功能驗收清單](../../TASKS.md)。

## 測試與資料分類

- 單元／整合由 `npm --prefix apps/web test` 執行，包含 P2 與本地邏輯。地理距離、精確度、過期、來源隔離與每週重複均有邊界測試。
- `python3 apps/web/tests/local_browser.py` 建立隔離瀏覽器資料，操作各頁並輸出截圖。定位權限、精確度與成功由 Chromium 模擬，人工輸入暱稱、照片、日誌和時光機資料均為驗收素材；不是實際造訪或史料。
- 分享 PNG 由 Canvas 原始輸出，文字使用公開站名與摘要。實體手機的權限對話框、原生分享面板、螢幕閱讀器與實機定位仍 Not Run。
- 政府活動是有擷取時間的真實快照，展演變動以主辦方為準。氣象、步行及場館證據見 [API 清冊](../../API_REGISTRY.md)。真實交通、Google Calendar、CWA、帳號及跨裝置同步暫緩。
- 時光機無正式史料時提供空狀態；比較截圖使用兩張有標示的測試圖。公益預設關閉；開啟後仍無未核實的場次或資格判斷。

## 視覺檢查

規範優先採用現有 NODE Design System、Motion Design 和使用者確認的行程圖。依本地 Impeccable 4.11.1 Operate 與 [Hallmark 固定版本](https://github.com/Nutlope/hallmark/blob/04977e15f3dfd6ee4b74c887dac3eb52665d6c92/skills/hallmark/SKILL.md) 做人工畫面檢查，沒有執行第三方下載腳本。保留深藍文字、淡紫／粉紅／萊姆色塊、圓形幾何角色。觀察圖示裁切、領域標題、錯誤提示、空狀態、文字長度、焦點與行動版操作。截圖採 390 CSS px；縮窄測試到 320 px。依可讀性修正了跨頁殘留通知及未在地化的原生檔案選擇樣式。

最終複驗（2026-12-01，Asia/Taipei）：21 項單元／整合測試通過，本機工作區 Playwright 通過。圖集包含 36 張手機畫面及 12 張 Canvas 實際輸出。
