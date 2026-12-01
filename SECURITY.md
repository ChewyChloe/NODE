# 安全設計與審查範圍

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

這是設計期威脅清單與安全要求，不是已執行的漏洞掃描或合規認證。尚無正式服務可驗證。

信任邊界：匿名/已登入瀏覽器 → API授權 → domain → 資料庫；外部交通/社群/圖片與 LLM 工具均為不可信邊界。資產：OAuth token、日曆、精確位置、共遊邀請、來源授權、規劃可行性與提醒可靠性。

| 威脅 | 防護設計 | 必要測試 |
|---|---|---|
| 他人行程 ID / BOLA | 每個讀寫與export檢查 owner/member，DB RLS作縱深 | 雙使用者跨帳號讀寫/訂閱/刪除均拒絕 |
| OAuth token竊取/CSRF | OAuth state、PKCE適用時、固定redirect白名單、最小scope、server-side加密token | state replay、code replay、撤銷後停止同步 |
| 網頁或公告prompt injection | 資料與指令隔離、固定tool schema、allowlist、輸出驗證 | 公告要求洩漏日曆/呼叫外站均不執行 |
| SSRF / 網頁抓取 | 僅審查過的 HTTPS adapter目的地；禁止任意URL，阻擋私網/metadata/redirect逃逸 | localhost/link-local、DNS/redirect跳轉、協議注入 |
| XSS / SQLi | 輸出encoding、受限rich text、參數化SQL、CSP | 公告/地名/投稿payload不執行 |
| 偽造來源與過期交通 | provenance、effective window、provider schema與freshness gate | snapshot過期/取消班次不顯可安全探索 |
| 憑證外洩 | secrets不入前端，key按用途限制，log redaction；禁止dump env | bundle/source map/log secret scan |
| 成本與DoS | 每用戶與全域quota、body/candidate/token限制、timeout與circuit breaker | quota耗盡不造成無限重試/LLM loop |
| 上傳惡意圖片 | MIME實際驗證、尺寸上限、解碼重編碼、去EXIF、物件儲存私有、隔離OCR | polyglot/過大圖片/外部可執行內容 |
| 共遊邀請濫用 | token hash、期限、可撤銷、最小共享 | 猜測/重放/退出後讀取拒絕 |
| 通知錯誤與競態 | versioned plan、outbox、idempotency、撤銷舊版 | 改期限後舊提醒不發送；背景狀態顯示正確 |
| 第三方技能供應鏈 | pin SHA、逐檔審查、不執行未審腳本、不關sandbox | 看 SKILLS_REGISTRY.md；Impeccable完整runtime暫不採用 |

正式公開前需對 OWASP Top 10 相關邊界逐項驗證、依賴稽核與具來源的威脅模型更新。MVP不處理支付或醫療資格；不保存不必要健康資料。服務端授權不可依賴前端隱藏按鈕。

漏洞回報入口尚未建立；不得捏造聯絡信箱或向外部發布安全資料。待部署前由負責人設定私密回報途徑與處理期限。
