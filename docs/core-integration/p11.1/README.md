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

根目錄的 `wrangler.jsonc` 將首頁與 `/api/*` 交由 Worker 處理。交通代理僅開放 `/api/corridors`、`/api/corridor-evidence` 和 `/api/boarding-arrivals` 的 GET，日期、班次及 TDX 用量仍由原本的 Python 後端管控。登入、OCR 和模型服務不經此代理開放。

1. 在可持續執行的主機上，使用既有 `TDX_CLIENT_ID` 與 `TDX_CLIENT_SECRET`，另產生一組至少 32 位元組的 `NODE_TRAFFIC_KEY`。執行 `python services/planning/traffic_origin.py --port 3312`。
2. 將持續運行的 HTTPS 來源（例如命名 Cloudflare Tunnel）連到本機的 3312。將該根網址設為 Worker 的 `NODE_TRAFFIC_ORIGIN`，同一組 `NODE_TRAFFIC_KEY` 設成 Worker 機密。
3. Workers Builds 由儲存庫根目錄執行 `npx wrangler deploy`。未設定來源和機密時，交通端點回傳 503，首頁仍可使用本機功能。
4. 從公開 HTTPS 站點確認 `/api/corridors` 回傳 JSON，再查一次 `/api/corridor-evidence`。使用帶有已匯入行程的既有裝置檢查首頁推薦。檢查完成前保留為待驗收。

來源主機只接受帶有 Worker 機密的請求。正式憑證保存在各自後端，無需放入 Git、前端或部署命令。
