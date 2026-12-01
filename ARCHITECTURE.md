# 系統架構提案

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

建議 Modular Monolith：單一 API 部署與資料庫，按領域分開，不把每個「Agent」做成微服務。這是候選方案，未建立正式套件或執行 migration。

```mermaid
flowchart TD
    W[React TypeScript UI] --> A[FastAPI application boundary]
    A --> L[Life / Consent]
    A --> P[Planning / Time Lens / Guardian]
    A --> I[Intelligence / Evidence]
    A --> C[Culture / Exploration / Records]
    A --> G[Group / Charity]
    A --> AI[AI orchestration]
    AI --> P
    AI --> I
    P --> T[Transit and Routing adapters]
    I --> E[Weather / Place / Event adapters]
    C --> K[Licensed knowledge adapters]
    L --> CAL[Calendar adapters]
    A --> DB[(PostgreSQL + PostGIS)]
    J[Explicit worker process] --> DB
    J --> T
    J --> E
    J --> N[Notification provider]
```

AI 的工具只能呼叫 application 層，不能直接寫入任意資料表或任意 URL。所有模組以同一 consent / ownership 規則查資料。交通規劃不依賴 LLM 可用性。Worker 與 API 同一 codebase，必要時分程序，沒有微服務通訊層。

## 候選選型比較

| 需求 | 建議 | 替代與取捨 | 成本與鎖定風險 |
|---|---|---|---|
| 互動前端 | React / TypeScript strict / Vite | Next.js 若需要 SSR 再評估；目前互動地圖不要求全站 SSR | 社群成熟；需管理 bundle 與地圖延遲載入 |
| 樣式 | CSS Modules + CSS tokens | Tailwind 可行，但不預設元件模板 | 學習成本低；原創設計依自身系統 |
| 資料查詢 | TanStack Query / React Router / Zod | 原生 fetch 更少依賴但重試/取消/快取要自建 | 不引入 Zustand 直到跨頁狀態真的需要 |
| API / domain | Python FastAPI / Pydantic | 全 TypeScript 可減少語言負擔；Python 較利時間/空間研究 | Python container 需獨立部署與維運 |
| 儲存 | PostgreSQL + PostGIS | SQLite 只供無空間依賴的 unit test，不冒充 PostGIS integration | 開源成熟；managed extension、連線與備份要核對 |
| 地圖/規劃 | Google Maps / Routes + TDX，待權限研究 | MapLibre + 合法圖磚 + OSM + routing provider；不是免費無限 OSM tile | Google 需 billing、授權與歸屬；adapter 降低但不能消除資料鎖定 |
| AI | Provider interface + schema tool calling | 多家 provider 可替換，不先架多 agent 系統 | 按 tokens / calls；無 key 時核心操作仍可用 |
| Motion | CSS / SVG 起步 | Motion 供 component 狀態；GSAP 只在敘事時間軸需要時 | 不同時採多套 runtime；GSAP 授權另核對 |
| 3D | 原型先 SVG | Three.js / R3F 僅方向 A 確認後 POC | GPU、資產、無障礙成本；靜態 HTML 替代 |
| 工作排程 | 同 repo worker + DB jobs | Redis/專用 queue 在鎖、重試、流量證明需要時導入 | 禁止 web process 內假設永久存活 timer |
| 知識檢索 | 引用來源 + PostgreSQL 搜尋 | pgvector 待有檢索評估集時新增 | 不先導入圖資料庫、向量庫或 OR-Tools |

正式版本號在 P1 初始化時以相容測試及 lockfile 固定；本輪未安裝前後端依賴，不捏造相容性測試。

## 邊界與資料流

UI → application command → domain decision → adapter → normalized evidence → domain result → UI。外部 schema 在 adapter 邊界驗證，domain 不持有 Google response 型別。UI 只負責顯示，不寫排程演算法。

每次規劃產生 snapshot_id、request_id、as_of、valid_until、source status、plan version。使用者更改期限或資料更新會產生新版本；舊回應不可覆蓋新畫面。任何 LLM 結果都再次經 domain 硬條件驗證。

## 部署選項與限制

Cloudflare Pages 僅作靜態前端候選，不能把 FastAPI / PostGIS 當作可直接部署的 Pages 專案。後端需支援 Python container 的服務；資料庫可用 Supabase 或其他 managed PostgreSQL，但必須驗證 PostGIS、區域、連線池、備份與刪除流程。

學生專案候選：Pages + 一個 API container + 小型 managed PostgreSQL；替代為單台 VPS 同時運行 API/DB，月費較可預測但需要更新、防火牆與備份責任。Serverless runtime 的 cold start、執行期限、排程、網路出站、WebSocket 與 job 常駐限制均需檢查，不能以免費方案名稱推定可用。

官方價目已讀：Google各SKU免費上限/起始價格、Render Free休眠/DB到期、Supabase Free暫停/備份與Pages限制已記於API_REGISTRY.md。這不是成本上限核准；TDX/AI等成本仍未知，帳號建立、付費與部署未進行。

## 建議後續目錄（尚未生成應用）

```text
apps/web/src/{app,features,components,design,motion}
services/api/src/node/{api,application,domain,infrastructure}
services/api/tests/{unit,integration,contract}
services/worker/
contracts/               # OpenAPI exports, generated client
specs/                  # 單一規格來源
fixtures/{transit,culture,weather}/ # 明確 synthetic
migrations/
.tests/e2e/             # 提案，實作時可調為 tests/e2e
.agents/skills/
docs/{source,research,adr,prototypes}
```

待決：供應商、成本上限、Python / TS 雙語維護接受度、身份服務與通知承諾。ADR-001 未核准前不建立正式 stack。

## 官方文件研究後的架構修訂（仍Proposed）

Google Transit不支援intermediate waypoints，所以兩段routing必須各帶正確時間，而不是把探索點塞進單次transit route。Transit matrix每request最多100 elements；不可用HTTP call數代替elements估費。

Places座標/內容的永久儲存、非Google底圖與衍生分析有明確政策限制，不能將API回傳全部灌入PostGIS形成自有地點庫/point-in-polygon系統。資料層應保存權利明確的自有/政府/合規OSM地理資料，Google identifier和受限制的暫時顯示資料分開。此邊界須在正式架構核准前完成用途/條款核對。

替代選項：MapLibre+經授權圖磚/步行routing+TDX路網，降低Google內容衍生限制，但須付出路由覆蓋/更新與圖磚供應商成本；OSM公開tile不是免費無限production服務。沒有在本輪切換技術棧或安裝MapLibre。

A藝術方向已確認，僅影響design/motion prototype；不等於Three.js或架構已核准。SVG已有可操作A案驗證，因此暫無技術理由引入3D runtime。

## 正式開發前盤點與第一階段決策

既有專案是靜態 HTML／CSS／JavaScript 原型，無套件清單或前後端框架。color-node 原圖版本以整頁 PNG 疊座標點按，重繪版本則把視圖、事件和資料集中在 app.js。v2 另有樣式、角色與分享實驗。時間窗 Python POC 是隔離驗證。沒有後端、資料庫 migration、密碼登入、OAuth 會話，也沒有產品使用的外部 API。兩個公開活動探測成功不代表產品已接通。

第一階段維持靜態 Web 與 ES modules，新增 apps/web，依 UI 元件、各頁、型別驗證、fixture repository、本機收藏分層，保留研究原型。React/FastAPI/PostGIS 是後續候選，待真實路廊 contract 和身分需求確認。主要技術債為舊版全圖熱區、固定示意時間、匿名收藏未同步和缺少正式憑證邊界。第一階段禁止將敏感資料放在 localStorage，fixture 文字不當作真實資訊。任何真實 API 憑證須留在後端。

## P2 實作狀態

- `services/planning/data/corridors.json` 保存路廊、真實節點、來源與限定步行對。服務只接受已配置的路廊 ID，沒有前端任意 URL、憑證或目前定位上傳。
- `services/planning/providers.py` 隔離步行、氣象及 TDX 讀取；憑證只有後端使用。快取與呼叫限制屬於 adapter。供應商錯誤不退回到示意班次。TDX 有 OAuth 和契約採樣程式，目前無授權回傳可核對。
- `apps/web/src/planning/engine.js` 是純規劃模組。查找原始路線、依抵達截止逆推最晚離開，再按實際離開時間正向驗證。結果列出候車、轉乘、停留、步行與交通段。車次必須提供具備服務日與時區的時刻、取消／延誤及新鮮度；若同車跨站不需重複候車，下一步正規化時產生可連續搭乘的完整段。
- 即時結果只接收具備 `source`、`complete`、`asOf`、`validUntil` 的正規化證據。因缺少即時台鐵及同車公車到離站契約，現階段真實來源回 `complete:false`。單一站點的公車 ETA 無法證明目的地抵達。
- 規劃頁與既有元件分離，包含報告式重新規劃與探索期間期限檢查。示意結果無法啟動真實探索。未實作背景執行、推播、將官方公告轉成即時閉館訊號或自動定位。

## 本地工作區

`apps/web/src/local/store.js` 是瀏覽器的 Repository 邊界，採單一版本化 JSON 交易，留有 load、save、export、import、clear。第一版與既有車站收藏可遷移。IndexDB 為後續大容量媒體候選；目前選擇無依賴、可原子替換的小型資料。本機圖檔重編碼為 640 px 內 JPEG 移除一般 EXIF，使用配額失敗時的提示。

日曆外部同步可沿用 event 形狀、日期／時區與本機修改邊界。未來 adapter 需另處理 provider id、寫入衝突、刪除同步、OAuth 撤銷與存放期限。任務由純規則評估事件，不依賴語言模型。日誌來源保留日期、站點、類別、文本與照片，未來 AI 如需讀取應另行同意。未驗證地址、精確定位與私人行事曆不傳入 Canvas 分享模型。

## 核心整合模組

`apps/web/src/core` 將時間透鏡交給既有 P2 規劃引擎，區分寫明為示意的班表和可用的正式證據。規則工具以固定 schema 和確認訊號管理本機寫入。歷史登錄、照片日誌、護照和小城市沿用本機 Repository。新增素材集中登錄，分享資料與測試渲染分檔，正式素材可獨立換入。
