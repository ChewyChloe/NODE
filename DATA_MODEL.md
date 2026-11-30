# 資料模型

前端資料快照以 catalog 表示。Station 有 id、名稱與簡介。Place 有 id、類型、站點 id、名稱與說明。Snapshot 有天氣、行程、探索進度與 Passport 紀錄，全部標記 fixture。目前 fixture 用固定陣列索引作本機 ID，正式資料匯入前須切換供應商無關的穩定 ID。收藏以版本化 localStorage 儲存站點 id 陣列，載入時驗證並清除非法項目。試用版不儲存定位、帳號或憑證。

後續後端實體：User、Consent、Commute、TripIntent、Station、Place、ServiceLeg、SourceSnapshot、Plan、Visit、Stamp、Badge、Bookmark。時刻以有時區 instant 儲存，展示使用 Asia/Taipei；來源含 asOf、validUntil、status。Plan 須綁定來源版本與使用者抵達期限，資料過期不視為安全。正式 migration、auth 和 PostGIS 未建置，詳 [DATABASE.md](DATABASE.md)。
