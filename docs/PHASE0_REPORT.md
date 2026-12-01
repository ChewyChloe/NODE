# Phase 0 審閱版交付

日期：2026-11-28（Asia/Taipei）。維護：產品負責人與後續研究／開發代理。

**本文件為 v1 歷史交付；藝術方向段落已被使用者 Design Direction Update v2 取代，當前三套新方向與三種角色待選。最新版見 [v2 報告](design-v2/REVIEW.md)。架構與成本仍 Proposed。** 研究、需求基線、設計原型和隔離技術驗證已建立；TDX官方文件WAF、需要授權的實際API與未完成的審查列為限制。沒有正式產品、真實行程守護、公開部署、付費、commit或push。

## 20項交付對照

| 交付 | 實際檔案／狀態 |
|---|---|
| 1 產品需求完整性 | PRODUCT.md、docs/source/MANIFEST.md；母文件23章與憲章原文保存；所有示例均非真實成果 |
| 2 全功能追溯 | REQUIREMENTS.md、docs/requirements.json；64主項逐字對照+42組正文細項；複合需求的逐原子驗收尚需在各切片排期時細化 |
| 3 技術棧及替代 | ARCHITECTURE.md；React/TS/Vite、FastAPI、PostgreSQL/PostGIS候選與全TS/其他地圖替代，未安裝正式依賴 |
| 4 架構圖 | ARCHITECTURE.md Mermaid；模組化單體、AI與交通分離、worker同codebase |
| 5 目錄結構 | ARCHITECTURE.md；目前只有研究/原型/experiments，應用目錄仍為提案 |
| 6 資料模型 | DATABASE.md；entity/關聯/owner/來源授權/到期/刪除；未建DB或migration |
| 7 API可用性/權限 | API_REGISTRY.md、docs/research/api-findings.md；2公開feed source probe Verified，其餘逐項Documented/Permission/Partnership/Unknown |
| 8 成本/免費評估 | API_REGISTRY.md；官方USD/SKU、free限制、假設負載敏感度；不以報價取代使用者成本上限 |
| 9 Skills建議 | SKILLS_REGISTRY.md；20 GitHub專案HEAD/README/授權觀察；第三方未安裝，完整bundle審查覆蓋明列 |
| 10 專屬Skills | .agents/skills/ 13個純Markdown領域Skill；frontmatter/引用結構Passed，host自動觸發Not Verified |
| 11 三套藝術方向 | DESIGN.md、docs/prototypes/directions.html；A/B/C原創構圖；使用者已選A並深化city-switchboard.html |
| 12 核心流程 | INTERACTION.md；五主入口+Journey、手動路徑、AI提案預覽/拒絕、降級 |
| 13 演算法 | specs/time-lens-guardian.md、specs/api-contracts.md；aware time/班次事件/硬條件/保守unknown；8個合成POC測試Passed |
| 14 安全/隱私 | SECURITY.md、PRIVACY.md；威脅/控制/測試對照，尚非正式掃描或合規認證 |
| 15 測試策略 | TESTING.md；20例外、12ALG計畫、分層品質門；產品驗收仍Not Run |
| 16 MVP計畫 | ROADMAP.md；手動行程→真實路廊→單點探索→最晚離開→前景守護，權限/成本gates |
| 17 完整Backlog | BACKLOG.md；全部64主項+42細項保留，分階段不是刪除或全部完成 |
| 18 未決 | 本文下節、API_REGISTRY.md、ADR-001；架構、budget、TDX、合作、正式美術與能力限制 |
| 19 實際檔案 | README.md索引、全部根文件、docs/source/research/decisions/prototypes、7領域spec+API/演算法、13 Skills、design/tokens.json、tools/、experiments/ |
| 20 下一階段條件 | 架構/成本審查、取得必要真實API資料/權限、第一切片完整spec/原子cases；本輪不自動進入P1 |

## 已有證據的主要發現

- des13全文20案例已讀；指定10網站取得HTML並瀏覽1440桌面與390手機。另實際操作Colin作品入口、Es Devlin時間軸、Siteinspire風格分類、HOVERSTAT.ES Archive、Codrops Hub。Bruno只驗到載入/canvas階段，未完成駕車或低階GPU驗證，不冒稱全站可用。
- 使用者已選A。原創SVG城市量體、連接路網、HTML節點控制與時間/期限/未知狀態構成深化原型。B/C是比較紀錄。Token初始基線及4組文字色對比檢查已建立，非正式WCAG認證。
- Google Transit不支援中途waypoint；須拆段、保留時變銜接。Transit matrix每次100 elements上限，計費不是單一HTTP call。
- Places營業時間等觸發Enterprise SKU，評論最多5筆；保存/衍生分析/地圖搭配有明確限制，不能把所有Places資料放PostGIS任意再利用。架構已補獨立開放地理資料與provider內容分界。
- 文化部公開feed本次1254筆、1230個UID；19組重複UID涉及category，2組亦有showInfo差異，不能盲刪或last-write-wins。觀光署ZIP含manifest和EventList.json，本次1211個EventID均唯一。Verified只指來源讀取及最小shape，不是活動狀態或產品整合。
- CWA官方說明會員授權碼且可用Authorization header；Google Calendar scopes與重複/增量語義已讀；OpenTable需partner申請/review後Sandbox。未申請、未填key、不做付費或authenticated測試。

## 實際驗證

| 指令 | 結果與界線 |
|---|---|
| `python3 tools/validate_phase0.py` | Passed：64主項逐字一致、唯一ID、106項backlog/AC引用、13Skills metadata/引用、文件連結、來源hash、必要檔案、A Tokens指定色對比 |
| `python3 tools/check_prototype.py` | Passed：原三案與A深化原型操作、320/390/768/1280/1600無橫向溢出、鍵盤/Reduced Motion、選站/預算/連接詳情、模擬中斷保持unknown直到恢復、無JS錯誤或外部requests；見validation-results.json |
| `python3 -m unittest discover -s experiments -p 'test_*.py' -v` | 8 tests Passed：合成回程事件的跨午夜、邊界/晚1分鐘、晚班快車反例、取消、過期/不完整、必要休息與naive時間拒絕；不是真實router |
| `python3 tools/probe_public_sources.py` | 2公開來源HTTP/必要shape Passed；時戳/hash/資料觀察見research/public-source-probes.json；不把資料連入畫面 |

已視覺檢查桌面與手機截圖。初版底部連結點擊高度不足44px已修正；B案手機標題地名斷行已修正；A案手機期限文字改為完整語意片段換行。文件檢查初次因報告未生成失敗，已生成後通過。不把初次失敗隱藏成一次全綠。

正式產品unit/integration/API/E2E、PostGIS、OAuth、語音、推播、axe/screen reader、200%實機縮放、真實touch/低階裝置、production build/Web Vitals仍Not Run。桌面模擬不能代替真機。

## 外部與決策限制

1. **TDX**：HTTP首頁可讀，但官方Swagger/pricing在瀏覽器由provider WAF回500「Web Page Blocked」。未繞過；token、路廊schema、quota、最新費用仍Unknown。需要可用官方文件／正式資料權限後才能驗證真實台鐵/公車切片。
2. **授權API**：CWA/Google Calendar/Routes/Places/Threads等沒有對應應用key/OAuth app或測試授權。本輪只研究，不要求在聊天貼secret、不花費；真正介接前再用安全環境設定宣告必要名稱與destinations。
3. **架構/成本**：ADR-001仍Proposed。Google衍生使用與provider licensing需釐清；免費服務有休眠/到期，未收到使用者月費上限，不擅自選購或部署。
4. **第三方Skills**：frontend-design單一兩檔文字包預審PASS且未安裝；Impeccable完整預設runtime採用BLOCK（文件描述Live Copy fallback使用bypass參數）；webapp-testing入口/helper需REVIEW；其他未讀子參考各為INCOMPLETE。沒有把整包複製進發現路徑或執行installer/hooks/binary。
5. **正式品牌資產**：A方向已選，不等於正式logo/字型/插畫/所有功能介面已核准或完成。原型SVG是原創；參考站截圖只作內部研究，不能再當產品資產發布。

## 環境與流程技能

使用本會話的 [setup](skill://plugin_connector_1p_ed5feb9070a08191b08c81c47947bc16/setup)、[check-skills](skill://Plugin_1e648473be9c8191a91ac3947151af55/check-skills)、[cloud-desktop](skill://plugin_connector_1p_c5b7d5df5d7081918f2c4be5a633ed5d/cloud-desktop)及本地領域規範。沒有外部訊息或公開發布。

環境runtime最新觀測為revision2、unrestricted且已可讀主要網站；先前restricted網域草稿只是歷史設定，不代表本代理解除網路限制。已儲存start_skill說明保留檔案、研究/原型驗證與服務重啟。沒有安裝依賴需求，因此未新增boilerplate install_script。草稿儲存不等於發布或新任務還原測試。

依使用者憲章§21/22，本輪停在Phase0與審閱，不自動開始正式功能實作。藝術方向A已記錄；下一個決策是ARCHITECTURE.md/ADR-001與資料/成本邊界。
