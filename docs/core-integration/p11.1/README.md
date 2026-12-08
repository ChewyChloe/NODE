# P11.1 私人測試環境

選用 Cloud 擁有者專用的 HTTPS Preview 作同源入口，沿用 NODE Python 規劃服務、Web、PWA、IndexedDB 及原生專案。Cloudflare Pages 可代管靜態前端，現有 Python 規劃後端仍需獨立主機和存取控制。Workers 方案需額外驗證 Python 執行環境與既有網路呼叫。此環境未設定 Cloudflare 帳號部署憑證。

## 版本與回滾

- `python tools/deployment/private_preview.py stage p11.1-20261204.1` 建立固定版本目錄，只包含執行所需檔案，使用版本 ID 作為 PWA cache key。
- `python tools/deployment/private_preview.py serve p11.1-20261204.1 --host 0.0.0.0 --port 3311` 由私人 Cloud port 代理。使用者入口會從根網址導至 `/apps/web/`。
- 升級前以不同本機埠驗證新版本。切換時以相同埠啟動選定版本，檢查 `/api/preview-status`。回滾時啟動前一個保留版本。保持相同 HTTPS origin 與 `/apps/web/` scope，以沿用 IndexedDB；PWA 可從安裝頁檢查並套用更新。資料庫 Schema 改版前先驗倒退讀取與備份。
- 服務由既有環境變數取得提供者憑證。發行目錄無環境檔、平台簽章或測試程式。正式連線經同源，動態 JSON 為 no-store。查詢字串與送出內容不會出現在版本的 HTTP 存取紀錄。
- 此測試版本仰賴 Cloud 入口的登入與 TLS 保護。Cloud 尚未提供 3311 的 HTTPS Portal 時，不以公開網址代替。

## 手機驗收

- 網路正常時可使用地方資料與有證據的交通查詢。本機收藏、護照、繪本由裝置保存，示意工作區維持隔離。離線時只用已快取內容，不沿用失效 ETA。
- 到「我的 → 安裝」可下載測試診斷 JSON。僅有版本、網路／安全狀態、Service Worker 是否接管及錯誤類別計數，無網址、行程、座標、照片、對話或憑證。
- iPhone Safari 從已登入的私人 HTTPS 入口進入，在「分享 → 加入主畫面」後，用主畫面圖示重新開啟。核對定位允許及拒絕、飛航模式重啟、匯入 ICS、地圖、規劃、守護、護照、小城市、繪本和 PNG 儲存。平台若在安裝啟動時不沿用 Safari 登入，實測登入與重新啟動。
- 對實際入口驗證未登入時會要求登入，登入後版本與安裝路徑生效；這兩項目前等待 HTTPS Portal。Chromium 本機僅驗證發行服務，iPhone 實機尚未執行。

## NODE 測試帳號

「我的 → 登入」使用同源 HTTPS 的 NODE 規劃服務。透過後端機密設定 `NODE_ACCOUNT_NAME` 與 `NODE_ACCOUNT_PASSWORD`（至少 16 字元）開啟一個測試帳號。Session 使用 8 小時的 Secure、HttpOnly、SameSite=Strict Cookie，伺服器重啟時需再次登入。登入端點限制每分鐘 10 次嘗試。登出只撤銷 session，不改動本機 IndexedDB。帳號無自助註冊或跨裝置同步。此帳號不取代外部存取控制。靜態 Workers 預覽沒有此後端。

## 公開 Workers 網址的交通 API

2026-12-08 起，交通證據改由 Worker 直接計算，不再需要另一台持續運行的 Python 主機。`services/edge/traffic/` 逐模組移植 `services/planning/` 的 `traffic.py`、`tdx_client.py`、`bus_planning.py`、`guardian_evidence.py`、`bike_evidence.py` 與 `server.py` 的三個 GET 端點：`/api/corridors`、`/api/corridor-evidence`、`/api/boarding-arrivals`。Python 服務仍是本機開發與登入、OCR、模型服務的實作，兩者以一致性測試比對。

1. 在 Cloudflare Worker `node` 的設定中加入機密 `TDX_CLIENT_ID` 與 `TDX_CLIENT_SECRET`（`npx wrangler secret put TDX_CLIENT_ID`，或儀表板的 Settings → Variables and Secrets）。憑證不進 Git、前端或部署命令。
2. 選填：`NODE_TDX_HOURLY_BUDGET`（預設 120）、`NODE_TDX_MINUTE_BUDGET`（預設 20）是每個 Worker 執行個體的本機上限，不等於 TDX 配額；`NODE_DISABLE_PUBLIC_WEATHER=1` 停用 Open-Meteo。
3. Workers Builds 由儲存庫根目錄執行 `npx wrangler deploy`。未設定 TDX 機密時，交通端點回傳 503，首頁不加 `data-planning`，仍可使用本機功能。
4. 部署後從公開 HTTPS 站點確認 `/api/corridors` 回傳 JSON，再查 `/api/corridor-evidence?id=taipei-ncu`，核對 `transit.feeds.timetable.status` 為 `verified-sample`。以帶有已匯入行程的既有裝置檢查首頁推薦。檢查完成前保留為待驗收。

Worker 只開放上述 GET。`/api/account/session` 與 `/api/companion/status` 回傳「未設定」，登入、OCR 與模型服務不在 Worker 上提供。TDX 回應、步行路徑（FOSSGIS，每執行個體約每秒一次）與天氣在各執行個體內依原 TTL 快取；跨執行個體不共享。

驗證：`node --test services/edge/traffic/test/*.test.mjs`。`unit.test.mjs` 是 `test_traffic.py` 的移植加上傳輸層與 Worker 入口測試；`parity.test.mjs` 以 `parity/scenarios.py` 的合成 TDX 情境（非真實班表）分別執行 Python `server.py` 與 Worker，要求回應 JSON 與送出的 TDX 查詢完全相同。

先前的 `traffic_origin.py` 加 HTTPS 通道方式保留於本機使用，Worker 不再轉送到外部來源。
