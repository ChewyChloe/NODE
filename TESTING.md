# 測試與 Quality Gates

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

本輪驗證研究文件、原三案/A案原型、2個公開活動來源讀取及8個隔離合成時間窗實驗；產品unit/integration/API/E2E全部 Not Run。不得把原型互動通過當作交通資料或業務安全已驗證。

## 分層策略

| 層 | 工具候選 | 關鍵斷言 | 執行條件 |
|---|---|---|---|
| Domain | pytest，時間/交通property tests | feasible必滿足期限、候車不重算、班次銜接、捐血休息不可縮 | P1 solver，純fixtures無網路 |
| UI state | Vitest / Testing Library | stale回應不覆蓋、新輸入可取消、IME、錯誤保留輸入 | React開始後 |
| Schema/contract | pytest + 固定provider fixture + OpenAPI | 外部缺欄位/錯型別/429/過期有明確fallback | adapter固定版本 |
| DB integration | 真PostgreSQL/PostGIS | 兩租戶隔離、transaction、空間索引、到期刪除 | DB容器可用；SQLite不替代 |
| E2E | Playwright | 手動行程→Time Lens→確認→異常→停止→紀錄 | fixtures與真實smoke分開 |
| Accessibility | axe-core + 手動鍵盤/螢幕閱讀器 | WCAG2.2 AA目標、map list替代、dialog focus、戶外對比 | 不能只用axe宣稱合規 |
| Visual | Playwright screenshots | 320/390/768/1280/1600、中文長字、200%zoom、reduced motion | 人工核准基準圖，不能盲目更新golden |
| Performance | Lighthouse / Web Vitals + 真機 | LCP/INP/CLS、地圖延載、3D memory trend、弱網 | 正式資產後，不由灰階草圖推論 |
| Security | dependency audit / targeted review | OAuth、BOLA、SSRF、prompt injection、secret scan | 不將不存在套件audit列Passed |

## 必測例外（對應憲章20情境）

| Case | 情境 | 預期 |
|---|---|---|
| Q01 | 剩餘時間不足 | 排除探索，顯原行程 |
| Q02 | 下一班延誤 | 重算departure，失效舊通知 |
| Q03 | 路線停駛 | 只提供已驗證備線，否則unknown |
| Q04 | 活動取消 | 排除並更新目前計畫 |
| Q05 | 官方公告與一般營業衝突 | 呈現來源與衝突，保守排除 |
| Q06 | 人潮無資料 | unknown，不造數字 |
| Q07 | 氣象惡化 | 停不適當活動，回原行程 |
| Q08 | TDX中斷 | degraded，顯as_of |
| Q09 | Google超quota | 不無限retry，停新costly query |
| Q10 | GPS失敗 | 手動位置，不假裝定位正常 |
| Q11 | 日曆授權撤銷 | 停同步，顯手動替代 |
| Q12 | AI回不存在地點 | ref驗證拒絕，不直接寫map |
| Q13 | 資料過期 | 不再顯示safe |
| Q14 | 共遊一人改行程 | 全員可行性重算，保持私密 |
| Q15 | 捐血時間不足 | 排除/收藏，不壓縮休息 |
| Q16 | 手機切背景 | 說明更新停止，回前景重驗 |
| Q17 | 拒絕主動AI通知 | 不再推播，保留手動功能 |
| Q18 | 中文溢出/手機 | 無水平溢出，重點資訊不裁切 |
| Q19 | Reduced Motion | 停動態仍能做核心操作 |
| Q20 | 第三方prompt injection | 不改工具權限、不洩漏日曆 |

上述Q/ALG/AC均是測試計畫，未建立正式產品測試。每項進入實作時必須連到真實測試檔、runner結果及版本。

## CI提案

前端：frozen install→tsc strict→ESLint→Prettier check→Vitest→production build→Playwright/axe；後端：locked install→Ruff format/check→pytest unit/contract→PostGIS integration。API key live smoke需獨立手動gate及quota，不讓fork PR取得secrets。GitHub Actions使用固定SHA或受控版本與最小permission，尚未建立CI以免空專案產生假綠燈。

研究驗證：量測準時抵達率須有母體、觀測方式與未回報樣本；不把交通工具原有碳排節省全算節點功勞。用同意後的使用者研究比較探索採納、通知拒絕與對未知風險的理解，樣本數與倫理程序待設計。

實際本輪結果見 docs/validation-results.json 與 docs/PHASE0_REPORT.md；語音、touch硬體、螢幕閱讀器、真機與低效能驗證尚未執行。

## 研究驗證新增結果

- experiments/test_time_window_poc.py：8 tests Passed，synthetic事件集合；非產品驗收。
- tools/probe_public_sources.py：文化部/觀光署2個來源讀取與必要欄位shape Passed，hash/日期見public-source-probes.json；並未保證source內每筆活動目前有效。
- tools/check_prototype.py：擴充A案選站/時間/連接詳情/資料中斷unknown與恢復，正式結果見validation-results.json。
- design/tokens.json：4組指定文字色對比公式檢查；不等於完整axe/screen reader/WCAG通過。

## v2 設計原型驗證

`python3 tools/check_design_v2.py` 為新版操作與畫面證據；`python3 tools/validate_design_v2.py` 檢查三案六頁、文件與字型雜湊。結果及未測項見 [v2 審查](docs/design-v2/REVIEW.md)。200% 是計算後字級放大的 Journey 版面檢查，非完整瀏覽器縮放或 WCAG 認證。原型通過不代表正式交通 domain、API 或背景守護通過。
