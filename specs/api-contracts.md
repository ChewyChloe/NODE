# 應用層 API Contract 草案

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

以下是節點自身候選 API，並非第三方端點，也尚未實作。實作前由 OpenAPI 固定 schema 並生成前端 types。

`POST /v1/plans/evaluate`

```json
{
  "origin": {"lat": 25.0, "lon": 121.0},
  "destination": {"place_ref": "synthetic-destination"},
  "depart_at": "2026-12-01T09:30:00+08:00",
  "arrive_by": "2026-12-01T13:00:00+08:00",
  "max_exploration_seconds": 2700,
  "arrival_buffer_seconds": 1200,
  "candidate_refs": ["synthetic-place-a"],
  "mode": "fixture",
  "request_version": 1
}
```

本例完全 synthetic；數值不對應真實班次。驗證經緯度、aware timestamp、deadline > depart、秒數非負整數與上限、允許的 provider ref。production 不接受 client 宣稱某地點 verified。限制候選點數與 request body 大小以控制成本。

200 envelope：request_id, request_version, plan_version, snapshot_id, mode, as_of, valid_until, result_status(feasible/infeasible/unknown), candidates[place_ref, earliest_arrival, latest_departure, usable_seconds, feasibility, reasons[], segments[], evidence_refs[]], warnings[]。

每段含 kind、depart_at、arrive_at、wait_included、provider、snapshot_id；不可只給加總分鐘。無資料是 unknown，不能等同 infeasible。前端只採用符合當前 request_version 的回應。

422：INVALID_TIME / INVALID_LOCATION / INVALID_BUDGET；401/403：身份/資源授權；429：quota + Retry-After；503：provider unavailable，仍附 request_id 與有限回復建議。錯誤不含 credential、個人地址或完整 provider payload。

`PATCH /v1/sessions/{id}` 需 If-Match plan_version；409 處理同時變更。`POST /v1/sessions/{id}/stop` 冪等並取消舊提醒。`POST /v1/ai/interpret` 只產生 proposed_command，不越權執行，命令通過同一 schema 與 feasibility 檢查。

未定契約：OAuth callback、calendar sync cursor、share export、group membership；在各領域進入階段前補寫，不在本輪冒充已完成。
