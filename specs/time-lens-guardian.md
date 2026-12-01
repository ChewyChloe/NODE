# Time Lens 與 Journey Guardian 規格

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

追溯：NODE-F007–F019、NODE-F037、NODE-S005–S008、NODE-S015。情境：通勤者有下一個必到目的地，希望知道可停多久並能隨時放棄探索。

## 輸入／輸出與不變量

輸入：aware now、origin、next_destination、deadline、arrival_buffer、walk/transfer limits、provider snapshots、候選地點營業及活動時間窗、排隊上界、最小停留與公益專屬不可壓縮時間、使用者同意。

輸出：feasible / infeasible / unknown、候選點、具體 go/return segments、可停留 interval、最晚離開 instant、資料時效、來源與排除理由。不得將 unknown 壓成 0 分鐘後暗示安全。

不變量：return_arrival + arrival_buffer <= deadline；段落有序且銜接步行/轉乘可達；候車只算一次；每段與用到的證據在決策有效期間內；停留時間覆蓋排隊/入場/必要休息；最晚離開是當時快照的條件性估計，不保證準時。

## 演算法提案

1. 驗證地點、時區、時間窗、快照新鮮度與來源條款。未能確認必要路段，回 unknown 並優先原行程。
2. 先求直接到下一目的地的 baseline。若直接行程已可能晚於 deadline，停用探索，提供可用替代與風險說明。
3. 對每個候選，以時變路網求 go itinerary；包含步行、候車、轉乘。若 provider 的 duration 已含候車，不再扣額外 wait。adapter 需提供 wait_included 與 segment 分解，無法確認則不得宣稱精確可行。
4. go 到達後套用營業/活動窗口。需要完整參加、預約、入場資格或官方取消是硬條件，先排除再排序。
5. 在離開地點的有效候選時間集合上求 return itinerary。枚舉可搭班次與步行接駁上界，逆向 latest-arrival routing 或逐事件檢查；不要假設時變可行性連續或單調，不能未驗 FIFO 就二分搜尋。
6. 對每個可行 departure d，計算可探索 = d − go_arrival − queue − entry − protected_rest。需 >= minimum_visit；若某段已包含 queue/rest 必須由 normalized segment 標記，避免重算。有效停留窗口也須落在營業時間內。
7. 選擇最大可行 departure 作 latest_departure，回傳對應確切班次；Time Lens 的時間值僅限制停留上限，不能放寬硬期限。候選排序最後才採興趣、稀缺性、多樣性等權重。
8. 地圖呈現候選及可行路線；只有完成時變路網等時範圍運算才能畫 isochrone。未做多邊形時用站點與路線，不畫任意圓形假裝可達。

第一版只評估單一探索節點，保留多站最佳化於 backlog；這是求解範圍提案，不刪多站需求。多站可採 label-setting / bounded beam search，須記錄近似解不宣稱全局最優。

## Guardian 狀態機

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> planning: 手動或同意後發起
    planning --> ready: 新鮮且可行
    planning --> degraded: 必要資料未知
    ready --> exploring: 使用者確認
    exploring --> returnNow: 接近最晚離開或風險升高
    exploring --> replanning: 延誤或使用者改期限
    replanning --> exploring: 新計畫可行
    replanning --> returnNow: 不可行
    exploring --> degraded: 過期或背景停止
    degraded --> replanning: 回前景或資料恢復
    returnNow --> completed: 抵達且使用者確認
    exploring --> stopped: 使用者停止
```

重大交通警示立即中斷故事與動畫；不等待 AI。倒數由 absolute latest_departure-now 計算，不用 setInterval 累減作真相。前景更新頻率與有效期按 provider 能力設定，尚無足夠證據給出固定 SLA。

visibilitychange / resume 必須標示資料停止時間並重算。網頁背景不能承諾持續 GPS 與精準提醒；本機通知失敗需顯示 capability，不冒稱已監控。通知需明確同意、冪等 key(session,version,type)、計畫變更取消舊通知。保存靜態資訊可離線閱讀，但離線不可顯示「即時安全」。

## 獨立測試規格（產品程式尚未實作）

| Case | 輸入 | 預期 |
|---|---|---|
| ALG-01 | synthetic 180 分鐘窗口；去回交通合計 90、額外等候20、緩衝30且未包含於交通 | 探索40分鐘，只能驗算 fixture |
| ALG-02 | duration 已含20候車 | 不再扣20；禁止雙算 |
| ALG-03 | 23:50 出發、次日00:30班次 | service_date 正確、不負時長 |
| ALG-04 | 地點時間足夠但接不上末班車 | infeasible，不以直線距離放行 |
| ALG-05 | 班次取消、備線無有效快照 | unknown / returnNow，停止新推薦 |
| ALG-06 | 新期限版本2先返回、版本1後返回 | 只渲染版本2 |
| ALG-07 | 開放時間17:00截止、到達16:55需15分鐘 | 排除 |
| ALG-08 | 捐血剩餘時間不足且休息不可縮 | 排除或收藏，不產生較短健康流程 |
| ALG-09 | API/GPS失效、now超valid_until | degraded，顯示資料時間 |
| ALG-10 | 單點 departure 可行集合不連續 | event-based枚舉不漏班次 |
| ALG-11 | 轉乘時間不夠即使兩列車時間相接 | 排除不合法 transfer |
| ALG-12 | 任意 snapshot / wait decomposition | property：任何 feasible 均滿足 deadline 不變量 |

驗證狀態：以上全部 Not Run；本輪沒有以 trivial unit test 冒充交通系統驗證。下一輪 TDD 先寫上述 fixture cases，再寫 domain solver。

## 隔離概念實驗的實際證據

experiments/time_window_poc.py只驗證「已給定、假設合法完整的回程事件集合」的時間窗選取，不是production router。8個unittest已通過：期限邊界/晚1分鐘、晚出發快車反例、取消班次、stale/incomplete回unknown、protected休息不可壓縮、跨午夜與naive時間拒絕。

這只支持事件枚舉與保守狀態的有限概念，不涵蓋真實routing、wait分解、GPS、營業、provider授權、通知、實際deadline安全或完整ALG/AC驗收。上表產品測試仍Not Run。
