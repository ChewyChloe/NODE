# ADR-001：模組化單體與交通／AI 邊界

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

狀態 Proposed。問題：單人開發但有八個領域及外部 API，不應以 Agent 數量增加部署與除錯成本。

提案：前端獨立靜態應用，後端單一 FastAPI codebase + PostgreSQL/PostGIS；job worker 共用 domain。交通可行性完全確定性計算，LLM 僅語意與解釋。

替代：全 TypeScript 可少一語言；微服務可隔離獨立團隊但目前沒有需求；全部交給 LLM 不具可驗證性。

後果：單部署故障範圍較大，需 timeout、隔離外部依賴與監測；不先引入 Redis、OTP、pgvector。未決：部署服務、provider 契約與成本。

核准者：產品負責人。核准紀錄：尚無。驗證需求：P1 先做一條真實交通可行性契約測試與 PostGIS integration。
