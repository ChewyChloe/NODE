# 節點 NODE

熟悉的路上，還有沒去過的地方。

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

這是 App-first 城市探索產品的研究與規格儲存庫，尚無正式應用程式。最新版 Design Direction Update v2 改為手繪繪本、陪伴與收藏；三案與角色待選，舊「城市接線台」選擇保留為歷史。目前沒有已串接的交通或 AI API。

## 閱讀順序

1. [執行計畫](docs/PHASE0_PLAN.md)與[交付狀態](docs/PHASE0_REPORT.md)
2. [產品定位](PRODUCT.md)、[需求追溯](REQUIREMENTS.md)、[完整 Backlog](BACKLOG.md)
3. [架構提案](ARCHITECTURE.md)、[資料模型](DATABASE.md)、[核心演算法](specs/time-lens-guardian.md)
4. [v2 設計系統](DESIGN.md)、[三案手機原型](docs/prototypes/v2/index.html)、[18 頁圖集／線框／情緒版](docs/prototypes/v2/overview.html)、[角色提案](docs/design-v2/CHARACTERS.md)
5. [來源與 API](API_REGISTRY.md)、[Skills](SKILLS_REGISTRY.md)、[測試](TESTING.md)

## 本機檢視

僅需 Python 3。於儲存庫根目錄執行 `python3 -m http.server 8080 --bind 0.0.0.0`，再從本機開啟 docs/prototypes/v2/index.html。此頁是明確標示模擬內容的設計草圖，不是正式網站，也不連線任何外部 API。

文件一致性檢查：`python3 tools/validate_phase0.py`。

研究紀錄位於docs/research/。目前已讀官方文件並驗證2個公開活動來源；TDX文件頁仍遇provider WAF，真實交通尚未驗證。v2 三套新方向及三種角色尚待選擇，下一階段仍須通過架構/成本審查與必要API可行性。完整需求全部保留。

## 隔離的Phase0技術驗證

`python3 -m unittest discover -s experiments -p 'test_*.py' -v` 執行8個合成時間窗實驗。

`python3 tools/check_prototype.py` 用環境既有Playwright/Chromium驗證原三案與A案深化原型；無新增套件。

`python3 tools/probe_public_sources.py` 只對文化部/觀光署公開活動來源做唯讀shape probe，需網路，不使用付費API或憑證；它不將資料接入畫面。

## 四張參考圖的 App 原型

[開啟節點 App 介面](docs/prototypes/color-node/index.html)・[畫面與驗證](docs/prototypes/color-node/REVIEW.md)

## 首頁視覺提案

[騎樓書店首頁設計稿](docs/prototypes/bookshop-home/home.png)・[可操作原型](docs/prototypes/bookshop-home/index.html)・[設計與驗證紀錄](docs/prototypes/bookshop-home/REVIEW.md)

## v2 三案比較

[三案比較](docs/design-v2/DIRECTIONS.md)、[驗收報告](docs/design-v2/REVIEW.md)。`python3 tools/check_design_v2.py` 驗證新版 18 頁並重建畫面、線框、情緒版及分享 PNG；使用既有 Python Playwright／Chromium，不需安裝套件。`python3 tools/validate_design_v2.py` 檢查交付、字型雜湊及結果完整性。舊原型與技術驗證保留，不代表新版品牌方向。

## 正式產品第一階段

[啟動入口](apps/web/index.html)｜[需求](PRD.md)｜[設計系統](DESIGN_SYSTEM.md)｜[資料模型](DATA_MODEL.md)｜[驗收](TASKS.md)。

在儲存庫根目錄執行 `python3 -m http.server 8080 --bind 127.0.0.1`，以瀏覽器開啟 `/apps/web/`。應用不需安裝 npm 套件。測試執行 `npm --prefix apps/web test` 和 `python3 apps/web/tests/browser.py`，瀏覽器測試使用 Chromium 及 Python Playwright。

## P2 通勤探索開發

在儲存庫根目錄執行 `python3 services/planning/server.py`，瀏覽器開啟 `/apps/web/`。此入口接同源路廊來源。純靜態伺服器仍可檢視 P1 示意版。可從行程設定明確啟動「示意驗證」，查看完整段落。

測試：`npm --prefix apps/web test`、`python3 apps/web/tests/browser.py`。啟動 P2 服務後執行 `python3 apps/web/tests/planning_browser.py`。參閱 [P2 驗收](docs/phase2/REVIEW.md) 與 [API 清冊](API_REGISTRY.md)。

## 本機個人工作區

從「我的」開啟個人設定、通勤、行事曆與資料備份；從「護照」開啟站點打卡和分享，從「探索」可看任務與地方資料。運行 `python3 -m http.server 8080 --bind 127.0.0.1` 後開啟 `/apps/web/`。地理打卡需 HTTPS 或受信任的本機地址。

[驗收與手機截圖](docs/local-first/REVIEW.md)。TDX 真實交通為 BLOCKED。
