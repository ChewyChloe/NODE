# 資料來源與權利管理

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

母文件§13是預計介接清單，不代表授權或endpoint已確認。最新研究已可讀多份官方文件並probe兩個公開活動feed，狀態參考API_REGISTRY.md；TDX官方路由仍遭provider WAF，不能與初始環境403混為一談。GitHub README可讀不代表產品API已驗證。

資料必備欄位：source_id、original_url、publisher、external_id、published_at（未知可null）、fetched_at、source_updated_at（未知可null）、effective_from/to、expires_at、license_ref、permitted_use、attribution、verification_status、conflicts[]。不能用 fetched_at 冒充資料發布日期。

證據狀態與API狀態分開：內容 confirmed / estimated / unknown / conflict；API Verified / Documented / Permission Required / Partnership Required / Unavailable / Unknown。來源文件可讀也不能自動把每筆資料標confirmed。

| 類型 | 處理規則 |
|---|---|
| 即時交通 | 快照保留provider時間與取得時間；依授權定TTL；過期不作即時安全依據 |
| 天氣 | 依地點與預計時段取適用預報；警特報與一般預報分開 |
| 商家與活動 | 分店、日期、時區、票種、取消與適用時窗核對；官方公告衝突保留 |
| 社群與評論 | 無權限不抓取；不宣稱可取得完整貼文或人潮數值；最小化個資 |
| 文化史料 | 每個資產獨立授權/引用；公開可看不等於可複製再散布 |
| 地圖 | provider attribution保留、圖磚/routing/geocode授權分別核對；不可跨底圖隨意重用受限內容 |
| 公益與捐血 | 只用官方活動/庫存分類與單位，保留更新時間；統一API未確認 |
| 投稿與照片 | EXIF處理、取得同意、來源核對與人工審查；投稿不是可信事實 |

快取策略提案：每來源data_source_policies管控允許欄位與TTL；未知政策時不持久保存原始內容。證據到期觸發推薦重驗與畫面stale，不以「曾讀過」延長可信度。

錯誤策略提案：read-only可重試最多2次，指數backoff+jitter並尊重Retry-After；OAuth、寫入或非冪等操作不可盲重試。單provider timeout預算按操作決定，必須小於總請求deadline；失敗走unknown/手動/官方連結，不捏造成功。

研究證據：docs/research/public-source-probes.json記來源時間、hash與最小schema結果。文化部重複UID主要涉及多分類，部分場次不同，應保留多值而非盲刪；觀光署zip需按manifest/指定EventList.json讀取。這些是資料接入規格，不是活動真實營業/取消驗證。

圖像素材：小城市天空的太陽、月亮與雲取自 Kenney「Background Elements Redux」（CC0，經 OpenGameArt 下載，2026-12-09），授權檔在 apps/web/assets/city/sky/LICENSE-kenney-CC0.txt。
