# 需求追溯表

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

完整讀取母文件 23 章；第 19 章七組為 6+13+11+10+10+7+7=64 主項。另列 42 組正文細項，複合細項在對應規格中繼續拆驗收，不以主項標題取代正文。原文完整保存，不刪除任何需求。

所有功能：Not Implemented；所有產品驗收：Not Run。表中的 AC 是計畫識別碼，不是已存在或已通過的測試。機器可讀對應見 docs/requirements.json。

| ID | 原需求 | 來源 | 模組／頁面 | 階段提案 | 規格 | 驗收 ID |
|---|---|---|---|---|---|---|
| NODE-F001 | Google Calendar 串接 | §19.1; §3 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-F001 |
| NODE-F002 | Apple 行事曆串接 | §19.1; §3 | life / Profile | P4 | [specs/life.md](specs/life.md) | AC-F002 |
| NODE-F003 | Outlook 行事曆串接 | §19.1; §3 | life / Profile | P3 | [specs/life.md](specs/life.md) | AC-F003 |
| NODE-F004 | ICS 與課表圖片匯入 | §19.1; §3 | life / Profile | P3 | [specs/life.md](specs/life.md) | AC-F004 |
| NODE-F005 | 日常通勤路線管理 | §19.1; §3 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-F005 |
| NODE-F006 | 個人興趣與情境偏好 | §19.1; §3 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-F006 |
| NODE-F007 | 多運具交通查詢 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F007 |
| NODE-F008 | 即時公車到站資訊 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F008 |
| NODE-F009 | 即時列車動態 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F009 |
| NODE-F010 | 站點及轉乘資訊 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F010 |
| NODE-F011 | 交通費用計算 | §19.2; §4 | transit / Map / Journey | P4 | [specs/transit.md](specs/transit.md) | AC-F011 |
| NODE-F012 | 地圖步行距離計算 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F012 |
| NODE-F013 | 多段交通路線最佳化 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F013 |
| NODE-F014 | Time Lens 時間透鏡 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F014 |
| NODE-F015 | 最晚離開時間計算 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F015 |
| NODE-F016 | 動態行程重規劃 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F016 |
| NODE-F017 | 交通異常備用路線 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F017 |
| NODE-F018 | 下車及轉乘提醒 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F018 |
| NODE-F019 | 手機推播與行程倒數 | §19.2; §4 | transit / Map / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-F019 |
| NODE-F020 | 即時天氣感知 | §19.3; §5 | intelligence / Today / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-F020 |
| NODE-F021 | 氣象警特報分析 | §19.3; §5 | intelligence / Today / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-F021 |
| NODE-F022 | 商家營業時間查詢 | §19.3; §5 | intelligence / Today / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-F022 |
| NODE-F023 | AI 臨時公休公告解析 | §19.3; §5 | intelligence / Today / Map | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-F023 |
| NODE-F024 | 社群輿情及評論分析 | §19.3; §5 | intelligence / Today / Map | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-F024 |
| NODE-F025 | 人潮與排隊分析 | §19.3; §5 | intelligence / Today / Map | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-F025 |
| NODE-F026 | inline 訂候位資訊介接 | §19.3; §5 | intelligence / Today / Map | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-F026 |
| NODE-F027 | 即時活動雷達 | §19.3; §5 | intelligence / Today / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-F027 |
| NODE-F028 | 活動入場規則解析 | §19.3; §5 | intelligence / Today / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-F028 |
| NODE-F029 | 活動取消及延期查證 | §19.3; §5 | intelligence / Today / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-F029 |
| NODE-F030 | 期間限定活動主動推播 | §19.3; §5 | intelligence / Today / Map | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-F030 |
| NODE-F031 | AI 文字及語音旅伴 | §19.4; §6–7 | ai / Explore / Journey | P1 | [specs/ai.md](specs/ai.md) | AC-F031 |
| NODE-F032 | 多來源資訊可信度評估 | §19.4; §6–7 | ai / Explore / Journey | P1 | [specs/ai.md](specs/ai.md) | AC-F032 |
| NODE-F033 | 個人化推薦 | §19.4; §6–7 | ai / Explore / Journey | P1 | [specs/ai.md](specs/ai.md) | AC-F033 |
| NODE-F034 | 驚喜性及隨機探索推薦 | §19.4; §6–7 | ai / Explore / Journey | P2 | [specs/ai.md](specs/ai.md) | AC-F034 |
| NODE-F035 | 可解釋推薦理由 | §19.4; §6–7 | ai / Explore / Journey | P1 | [specs/ai.md](specs/ai.md) | AC-F035 |
| NODE-F036 | 偏好回饋學習 | §19.4; §6–7 | ai / Explore / Journey | P3 | [specs/ai.md](specs/ai.md) | AC-F036 |
| NODE-F037 | AI 行程守護者 | §19.4; §6–7 | ai / Explore / Journey | P1 | [specs/ai.md](specs/ai.md) | AC-F037 |
| NODE-F038 | 即時車窗語音導覽 | §19.4; §6–7 | ai / Explore / Journey | P2 | [specs/ai.md](specs/ai.md) | AC-F038 |
| NODE-F039 | 動態導覽長度控制 | §19.4; §6–7 | ai / Explore / Journey | P2 | [specs/ai.md](specs/ai.md) | AC-F039 |
| NODE-F040 | 多模態探索相機 | §19.4; §6–7 | ai / Explore / Journey | P3 | [specs/ai.md](specs/ai.md) | AC-F040 |
| NODE-F041 | 個人探索版圖 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F041 |
| NODE-F042 | 經過與實際造訪辨識 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F042 |
| NODE-F043 | 城市護照 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F043 |
| NODE-F044 | 站點及地方集章 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F044 |
| NODE-F045 | 期間限定及主題印章 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F045 |
| NODE-F046 | 探索成就 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F046 |
| NODE-F047 | AI 動態探索任務 | §19.5; §8 | culture / Explore / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-F047 |
| NODE-F048 | 地方知識圖譜 | §19.5; §8 | culture / Explore / Passport | P4 | [specs/culture.md](specs/culture.md) | AC-F048 |
| NODE-F049 | 城市時光機 | §19.5; §8 | culture / Explore / Passport | P3 | [specs/culture.md](specs/culture.md) | AC-F049 |
| NODE-F050 | AR 歷史場景探索 | §19.5; §8 | culture / Explore / Passport | P4 | [specs/culture.md](specs/culture.md) | AC-F050 |
| NODE-F051 | 朋友邀請與共遊媒合 | §19.6; §9 | community / Map / Explore | P3 | [specs/community.md](specs/community.md) | AC-F051 |
| NODE-F052 | 多人時間及交通最佳化 | §19.6; §9 | community / Map / Explore | P3 | [specs/community.md](specs/community.md) | AC-F052 |
| NODE-F053 | 共同探索任務 | §19.6; §9 | community / Map / Explore | P3 | [specs/community.md](specs/community.md) | AC-F053 |
| NODE-F054 | 全台捐血地圖 | §19.6; §9 | community / Map / Explore | P2 | [specs/community.md](specs/community.md) | AC-F054 |
| NODE-F055 | 巡迴捐血活動查詢 | §19.6; §9 | community / Map / Explore | P2 | [specs/community.md](specs/community.md) | AC-F055 |
| NODE-F056 | 官方血液庫存資訊 | §19.6; §9 | community / Map / Explore | P2 | [specs/community.md](specs/community.md) | AC-F056 |
| NODE-F057 | 公益活動及志工媒合 | §19.6; §9 | community / Map / Explore | P2 | [specs/community.md](specs/community.md) | AC-F057 |
| NODE-F058 | 個人探索歷程 | §19.7; §10 | records / Passport | P2 | [specs/records.md](specs/records.md) | AC-F058 |
| NODE-F059 | AI 城市日誌 | §19.7; §10 | records / Passport | P3 | [specs/records.md](specs/records.md) | AC-F059 |
| NODE-F060 | IG 限時動態圖片生成 | §19.7; §10 | records / Passport | P2 | [specs/records.md](specs/records.md) | AC-F060 |
| NODE-F061 | 月度及年度探索回顧 | §19.7; §10 | records / Passport | P4 | [specs/records.md](specs/records.md) | AC-F061 |
| NODE-F062 | 公開探索卡片 | §19.7; §10 | records / Passport | P2 | [specs/records.md](specs/records.md) | AC-F062 |
| NODE-F063 | 地方資訊及公告投稿 | §19.7; §10 | records / Passport | P3 | [specs/records.md](specs/records.md) | AC-F063 |
| NODE-F064 | 匿名城市探索成效分析 | §19.7; §10 | records / Passport | P4 | [specs/records.md](specs/records.md) | AC-F064 |
| NODE-S001 | 手動新增、事件地點、提前抵達與相鄰事件空檔 | §3.1 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-S001 |
| NODE-S002 | 多條路線、常用站點與授權後減少重複輸入 | §3.2 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-S002 |
| NODE-S003 | 興趣、預算、步行、運具、環境、人潮、時間、探索、公益、通知十類偏好 | §3.3 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-S003 |
| NODE-S004 | 首末班車、接續班次、路線收藏與資料可用時的無障礙資訊 | §4.1 | transit / Map | P4 | [specs/transit.md](specs/transit.md) | AC-S004 |
| NODE-S005 | 偏離原通勤路線但受最終期限約束的候選地點 | §4.3 | transit / Map | P1 | [specs/transit.md](specs/transit.md) | AC-S005 |
| NODE-S006 | Time Lens 以真實路網與下一目的地限制計算，不以圓形冒充 | §4.4 | transit / Map | P1 | [specs/transit.md](specs/transit.md) | AC-S006 |
| NODE-S007 | 出發、下車、結束探索、離開倒數、停止探索與資料中斷 | §4.5 | transit / Journey | P1 | [specs/transit.md](specs/transit.md) | AC-S007 |
| NODE-S008 | 未來鎖定畫面、動態島、手錶、語音及震動提醒 | §4.5 | transit / Journey | P4 | [specs/transit.md](specs/transit.md) | AC-S008 |
| NODE-S009 | 預報時段、體感、紫外線、風勢及重大氣象停止探索 | §5.1 | intelligence / Map | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-S009 |
| NODE-S010 | 臨休、售罄、包場、搬遷、歇業、重新開幕與分店適用日期 | §5.2 | intelligence / Place | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-S010 |
| NODE-S011 | 人潮未知時不冒稱即時，無合作 API 時連往官方頁面 | §5.3 | intelligence / Place | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-S011 |
| NODE-S012 | 預約、額滿、完整參與、自由進出、票價、取消與稀缺性 | §5.5 | intelligence / Today | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-S012 |
| NODE-S013 | 推播頻率由使用者指定，可停用主動建議 | §5.6 | intelligence / Profile | P3 | [specs/intelligence.md](specs/intelligence.md) | AC-S013 |
| NODE-S014 | 來源權威、發布日期、適用時間及衝突證據共同查證 | §6.1 | ai / Place | P1 | [specs/ai.md](specs/ai.md) | AC-S014 |
| NODE-S015 | 硬條件先於多目標排序，可調權重但不得繞過安全 | §6.2 | ai / Map | P1 | [specs/ai.md](specs/ai.md) | AC-S015 |
| NODE-S016 | 熟悉、半陌生、隨機探索滑桿與多樣性 | §6.3 | ai / Map | P2 | [specs/ai.md](specs/ai.md) | AC-S016 |
| NODE-S017 | 可問推薦與排除理由，可直接修改限制 | §6.4 | ai / Explore | P1 | [specs/ai.md](specs/ai.md) | AC-S017 |
| NODE-S018 | 長期興趣與當日情境分離，不以跳過直接推論不喜歡 | §6.5 | ai / Profile | P3 | [specs/ai.md](specs/ai.md) | AC-S018 |
| NODE-S019 | AI 改變地圖與時間限制前可預覽、拒絕及中止 | §7.1 | ai / Explore | P1 | [specs/ai.md](specs/ai.md) | AC-S019 |
| NODE-S020 | GPS、車次、站序、方向與下車提醒優先；30/60/90 秒及深度故事 | §7.2 | culture / Window | P2 | [specs/culture.md](specs/culture.md) | AC-S020 |
| NODE-S021 | 照片辨識文化、站牌、地名、作品、海報、公告、捐血並由使用者確認投稿 | §7.3 | ai / Camera | P3 | [specs/ai.md](specs/ai.md) | AC-S021 |
| NODE-S022 | 經過、下車、探索、深度、文化收藏、公益六層狀態不可混同 | §8.1 | culture / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-S022 |
| NODE-S023 | GPS、停留、照片、任務與合作 QR 的多種解鎖證據 | §8.2 | culture / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-S023 |
| NODE-S024 | 站點、街區、文化、活動與主題五類印章及非公益競爭性成就 | §8.2 | culture / Passport | P2 | [specs/culture.md](specs/culture.md) | AC-S024 |
| NODE-S025 | 任務依真實地點與時間，不進私人土地或危險區域 | §8.3 | culture / Explore | P2 | [specs/culture.md](specs/culture.md) | AC-S025 |
| NODE-S026 | 歷史/現況拖曳、舊地名、產業、消失建築；AI 重建與史料區分 | §8.4 | culture / TimeMachine | P3 | [specs/culture.md](specs/culture.md) | AC-S026 |
| NODE-S027 | 站點、人物、產業、地名、事件關係共用同一知識來源 | §8.5 | culture / Explore | P4 | [specs/culture.md](specs/culture.md) | AC-S027 |
| NODE-S028 | 邀請、興趣交集、集合點、個別 ETA、投票、共同紀錄及移動成本公平性 | §9.1 | community / Group | P3 | [specs/community.md](specs/community.md) | AC-S028 |
| NODE-S029 | 其中一人改行程即重算，不透露其他人的完整行事曆 | §9.1 | community / Group | P3 | [specs/community.md](specs/community.md) | AC-S029 |
| NODE-S030 | 自願公益含環保、志工、物資、循環、社區、動保及公共文化 | §9.2 | community / Map | P2 | [specs/community.md](specs/community.md) | AC-S030 |
| NODE-S031 | 捐血含排隊、健康評估、捐血、專業指示休息；不足時收藏而非壓縮 | §9.3 | community / Map | P2 | [specs/community.md](specs/community.md) | AC-S031 |
| NODE-S032 | 庫存依官方分類與單位，不重用示意數值；可收藏與自願提醒 | §9.3 | community / Map | P2 | [specs/community.md](specs/community.md) | AC-S032 |
| NODE-S033 | 紀錄可修改、刪除及決定公開範圍 | §10.1 | records / Passport | P2 | [specs/records.md](specs/records.md) | AC-S033 |
| NODE-S034 | 日誌只基於實際紀錄，不將推薦寫成造訪 | §10.2 | records / Passport | P3 | [specs/records.md](specs/records.md) | AC-S034 |
| NODE-S035 | 1080×1920 圖片下載、分享前預覽及預設隱藏敏感地點 | §10.3 | records / Share | P2 | [specs/records.md](specs/records.md) | AC-S035 |
| NODE-S036 | 年度發現與待探索清單，不冒稱虛構年度成果 | §10.4 | records / Passport | P4 | [specs/records.md](specs/records.md) | AC-S036 |
| NODE-S037 | 地方故事、冷門景點、海報、營業修正及主題路線投稿須審查 | §10.5 | records / Explore | P3 | [specs/records.md](specs/records.md) | AC-S037 |
| NODE-S038 | 不授權日曆及定位仍能手動規劃 | §11.1 | life / Today | P1 | [specs/life.md](specs/life.md) | AC-S038 |
| NODE-S039 | Today/Map/Explore/Passport/Profile 五入口加獨立 Journey | §12 | life / Navigation | P1 | [specs/life.md](specs/life.md) | AC-S039 |
| NODE-S040 | 重要資料四狀態：確認、推估、未知、衝突 | §17.1 | intelligence / All | P1 | [specs/intelligence.md](specs/intelligence.md) | AC-S040 |
| NODE-S041 | 撤銷定位、日曆、背景監測與學習；共遊及分享最小揭露 | §17.3 | life / Profile | P1 | [specs/life.md](specs/life.md) | AC-S041 |
| NODE-S042 | 成效指標定義與自願匿名分析，碳排需反事實基準 | §18 | records / Research | P4 | [specs/records.md](specs/records.md) | AC-S042 |

## 完整性界線

§1–2 → PRODUCT.md / ARCHITECTURE.md；§3–10 → 主表與細項；§11–12 → DESIGN_SYSTEM.md / specs/time-lens-guardian.md；§13 → API_REGISTRY.md / DATA_SOURCES.md；§14–15 → ARCHITECTURE.md / DATABASE.md；§16 → TASKS.md 使用者研究；§17 → SECURITY.md / PRIVACY.md；§18 → specs/records.md；§19 → 64 主項；§20 → ROADMAP.md / BACKLOG.md；§21 → ROADMAP.md 競賽研究；§22–23 → DESIGN.md / PRODUCT.md。

下一輪每個進入實作的複合主項，須再產生原子 acceptance cases 與具體檔案連結。尚未逐項產品負責人簽認，因此這是可追溯基線，不聲稱需求驗收已完成。

## 複合項目的分階段範圍

表中的階段表示開始交付，不代表該主項全部完成。F001在P1b做Google日曆但須OAuth可行；F004的ICS與OCR各自排期，不能因只做ICS就打勾整項；F007先台鐵/公車/步行，全台多運具P4；F013先單點探索中的多段交通，多探索點最佳化後續；F018/F019先前景下車/轉乘/倒數，可靠背景推播/原生提醒P4；F031先文字P1、語音P2；F054先經核對路廊捐血點P2，全台完整覆蓋P4；F057先可合法取得公益活動P2，完整媒合P4。主項須全部子範圍驗收後才能完成。
