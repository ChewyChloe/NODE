# 核心資料模型提案

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

尚無資料庫、migration 或 schema 實測。UUID 為內部 PK；外部 ID 使用 (provider, external_id) unique，不混同不同供應商地點。時間用 timestamptz，排班保留 service_date、service_timezone 與相對 service-day offset；跨午夜以 offset > 86400 表示，不對時間做 mod 24h。

```mermaid
erDiagram
    USER ||--o{ CONSENT : grants
    USER ||--o{ CALENDAR_EVENT : owns
    USER ||--o{ COMMUTE_ROUTE : owns
    USER ||--o{ EXPLORATION_SESSION : owns
    EXPLORATION_SESSION ||--o{ ITINERARY_SEGMENT : contains
    EXPLORATION_SESSION ||--o{ RISK_ASSESSMENT : assessed
    EXPLORATION_SESSION ||--o{ REMINDER : schedules
    PLACE ||--o{ EVIDENCE : supported_by
    PLACE ||--o{ EXPLORATION_RECORD : visited
    USER ||--o{ EXPLORATION_RECORD : owns
    USER ||--o{ USER_STAMP : collects
    GROUP_SESSION ||--o{ GROUP_MEMBER : includes
    USER ||--o{ GROUP_MEMBER : joins
```

| 領域 | 實體與主要欄位 | 關聯與存取 |
|---|---|---|
| 身份同意 | users(id, auth_subject)；consent_records(user_id, scope, granted_at, revoked_at, version) | 所有私有表 owner_id；token 獨立加密儲存，不混入公開 profile |
| 生活 | user_preferences(user_id, version, long_term, session_overrides)；calendar_events(provider_id, instance_id, starts_at, ends_at, timezone, destination)；commute_routes | event end > start；provider+instance 去重；授權撤銷停止同步 |
| 交通 | transit_stops(provider_id, point geography(Point,4326))；transit_routes；route_stop_sequence；transit_snapshots(fetched_at, expires_at, content_ref) | GiST 站點索引；snapshot 短存，依 provider 條款覆寫 |
| 地點證據 | places；place_sources；business_status；events；event_sources；social_insights | evidence 含 source_url, publisher, published_at, fetched_at, effective_from/to, expires_at, license_ref, confidence, conflict_group |
| 文化 | cultural_assets；historical_media(rights_holder, license, attribution, use_scope)；local_stories；knowledge_edges(subject_id, predicate, object_id, evidence_id) | RAG 只讀可用授權來源；邊亦需 evidence |
| 公益 | donation_sites；charity_events | 母文件 donations_sites 原名保留於對照，正式候選名稱 donation_sites；不記病史或資格 |
| 行程 | exploration_sessions(owner_id, deadline, state, plan_version)；itinerary_segments(kind, start/end, wait_included, snapshot_id)；risk_assessments；reminders(idempotency_key) | sessions+version 樂觀鎖；段落時間單調；提醒需撤銷舊版 |
| 探索 | exploration_records(visit_state, evidence, user_confirmed)；stamps；user_stamps；missions；mission_completions | 經過不等於到訪；unique user+stamp+edition；地理飄移不直接發章 |
| 共遊 | group_sessions；group_members；group_votes；invitations(expires_at, token_hash) | 成員只能看到同意共享摘要；邀請單次或可撤銷 |
| 分享 | journals；share_cards；user_reports；recommendation_feedback | 作者私有預設；publish 使用去識別快照，不直接讀完整行程 |
| 管理 | data_source_policies；deletion_jobs；outbox_jobs | 來源保存期限/權利撤回可追蹤；job 冪等與重試上限 |

所有外部原始內容依授權決定是否保存；不合法時只存允許的識別碼/來源連結，不以本表宣告永久複製權。未知政策＝禁止持久儲存原始內容直到核對。

一致性：session+segments+reminder 更新採 transaction；outbox 與計畫同 transaction；worker 以 idempotency_key 防重。刪帳先撤 OAuth/通知，刪私有表/物件檔案，再處理備份 tombstone；精確 SLA 待資料處理政策審查。

待驗證：RLS/租戶隔離、空間查詢計畫、migration rollback、備份還原及來源到期清除。個人資料保留期間仍待核准，不憑空宣稱法規合規。

## 公開來源probe對schema的影響

文化部目前同UID可能帶不同category與showInfo；events的(provider,external_id)仍作活動主體唯一鍵，但event_categories與event_sessions需多值/子表，匯入保留差異證據，不能last-write-wins抹掉場次。觀光署V2.1 ZIP中的EventList.json是含Events的物件，不沿用舊XML鍵名。

PostGIS站點/地點索引使用權利允許的座標；Google Places資料不因欄位宣告為geography就取得永久儲存或衍生計算權。具體限制見docs/research/api-findings.md。
