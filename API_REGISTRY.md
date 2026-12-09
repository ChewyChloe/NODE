# 外部 API 與成本登錄

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

重要：目前已實際讀取多份官方文件並驗證兩個公開活動來源，詳見[研究結果](docs/research/api-findings.md)。API狀態與產品整合分開；兩公開feed的Verified僅涵蓋來源讀取/最小schema，不是產品已整合。沒有authenticated交通/天氣/日曆/AI測試。

| 來源 | 文件指標 | API 狀態 | 權限/成本判斷 |
|---|---|---|---|
| TDX 運輸資料流通服務 | https://tdx.transportdata.tw/ | Unknown | 首頁可讀，但Swagger/pricing觸發provider WAF；endpoint/schema/auth/quota/費用未確認 |
| Google Routes API | https://developers.google.com/maps/documentation/routes | Documented | 需核對 billing、用途限制、attribution、保存條款與各 SKU；不可推定免費 |
| Google Places API | https://developers.google.com/maps/documentation/places/web-service/overview | Documented | 需核對 billing、用途限制、attribution、保存條款與各 SKU；不可推定免費 |
| Google Maps Platform | https://developers.google.com/maps | Documented（部分服務） | 需核對 billing、用途限制、attribution、保存條款與各 SKU；不可推定免費 |
| OpenStreetMap | https://www.openstreetmap.org/ | Documented | 已讀ODbL/attribution與tile policy；公共tile非production SLA，非免費無限routing |
| OpenTripPlanner | https://www.opentripplanner.org/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 中央氣象署開放資料 | https://opendata.cwa.gov.tw/ | Permission Required（已讀文件） | 官方Swagger YAML與授權方式已讀；需要會員key，細粒度/UV等dataset另核對 |
| Google Calendar API | https://developers.google.com/workspace/calendar/api/guides/overview | Permission Required（已讀文件） | 需核對 billing、用途限制、attribution、保存條款與各 SKU；不可推定免費 |
| Apple EventKit | https://developer.apple.com/documentation/eventkit | Documented（原生framework） | 原生 Apple framework 候選；網頁直接存取不可假設，需驗證原生/匯入替代 |
| Microsoft Graph | https://learn.microsoft.com/en-us/graph/api/resources/calendar | Documented（resource） | 已讀calendar resource/calendarView；實際tenant scope、OAuth與費用仍待核對 |
| Google Places UI Kit | https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview | Documented（呈現/授權邊界） | 已讀元件overview及特殊non-Google map條款；沒有驗證原始人潮數值可取 |
| Anthropic Claude API | https://platform.claude.com/docs | Integrated（未實測金鑰） | Worker `services/edge/ai/handler.mjs`：旅伴分類、公告判讀、海報解析、推薦白話說明、車窗導覽改寫。按 token 計費；未設定 `ANTHROPIC_API_KEY` 時全部隱藏。模型預設 `claude-opus-5-5`，可用 `NODE_LLM_MODEL` 改（如 `claude-haiku-5-5`）。每個 isolate 每分鐘上限 `NODE_AI_MINUTE_LIMIT`（預設 20）。使用者每次工作階段須同意。 |
| TDX 票價（臺鐵 ODFare v3、高鐵 ODFare v2、桃園市區公車 RouteFare v2） | https://tdx.transportdata.tw | Integrated（未以正式金鑰實測） | Worker `services/edge/traffic/fares.mjs` 與 Python `services/planning/fares.py`。只取官方成人單程票價：臺鐵取各車種最高、高鐵取標準車廂、公車取路線最高段次；免費公車為 0。快取 24 小時；查不到或格式不符即為未知，不會估算。 |
| Google Places API (New) Text Search | https://developers.google.com/maps/documentation/places/web-service | Integrated（未啟用、未實測） | Worker `services/edge/places/price.mjs`：只查 App 內 6 家餐廳的價位（$–$$$$）與每人價格區間。付費服務，未設定 `GOOGLE_PLACES_KEY` 時不呼叫；位置差距超過 150 公尺視為查無。畫面標示「資料來自 Google 地圖」並連到 Google 地圖；結果只在記憶體保留 10 分鐘。 |
| Google Maps Tools MCP（search_places、compute_routes） | https://mapstools.googleapis.com/mcp | Integrated（本機以 Demo Key 實測 2026-12-09） | Worker `services/edge/places/facts.mjs`（正式）與 Python `services/planning/google_maps.py`（本機），端點 `/api/place-facts?id=`。只用結構化欄位：車站到地點的步行距離與時間、Google 地圖連結與 attribution。營業時間只在摘要文字中，不解析，改放「在 Google 地圖查看營業時間」連結；不開 `includeExtendedDetails`（會轉 Pro 計費）。地點與本地座標差距超過 400 公尺即不採用。金鑰只在伺服器：Worker secret／環境變數 `GOOGLE_MAPS_API_KEY`，未設定時不呼叫、畫面不顯示；沙盒由出口代理注入時設 `GOOGLE_MAPS_KEY_INJECTED=1`。記憶體快取 6 小時、不寫檔；每分鐘本機上限 20 次。保存條款與正式金鑰額度尚未核對。 |
| Threads API | https://developers.facebook.com/docs/threads/ | Permission Required | scope、帳號類型、app review及可查資料邊界需確認，不能任意抓取公開貼文 |
| Instagram API | https://developers.facebook.com/docs/instagram-platform/ | Documented（overview；所需scope待確認） | scope、帳號類型、app review及可查資料邊界需確認，不能任意抓取公開貼文 |
| Facebook Graph API | https://developers.facebook.com/docs/graph-api/ | Documented（overview；所需scope待確認） | scope、帳號類型、app review及可查資料邊界需確認，不能任意抓取公開貼文 |
| inline | https://inline.app/ | Unknown | 母文件提合作需求，本輪無官方可讀證據；合作資格與費用 Unknown |
| OpenTable API | https://docs.opentable.com/ | Partnership Required | 官方partner政策明確需要申請/review，核准後Sandbox；OAuth2/HTTPS；費用未確認 |
| YouTube Data API | https://developers.google.com/youtube/v3 | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 文化部 iCulture | https://iculture.moc.gov.tw/ | Unknown | API與逐資產授權分開核對；公開展示不等於可再利用 |
| 文化部活動資料 | https://data.gov.tw/dataset/6478 | Verified（source probe） | 官方OpenAPI1.4+公開JSON已probe；UID可多分類/場次；免費與政府開放授權v1 |
| 文化部附近活動查詢 | https://data.gov.tw/dataset/10044 | Documented（資料集） | API與逐資產授權分開核對；公開展示不等於可再利用 |
| 交通部觀光署 | https://www.taiwan.net.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 觀光署活動資料庫 | https://data.gov.tw/dataset/7778 | Verified（source probe） | 官方免費/每日更新/政府開放授權v1；ZIP+EventList.json已probe，非活動狀態保證 |
| 政府資料開放平臺 | https://data.gov.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 國家文化記憶庫 | https://tcmb.culture.tw/ | Unknown | API與逐資產授權分開核對；公開展示不等於可再利用 |
| 國家文化資產網 | https://nchdb.boch.gov.tw/ | Unknown | API與逐資產授權分開核對；公開展示不等於可再利用 |
| 國家圖書館 | https://www.ncl.edu.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 中央研究院 | https://www.sinica.edu.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 台灣血液基金會 | https://www.blood.org.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 捐血地點查詢 | https://www.blood.org.tw/xcevent | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 台北捐血中心 | https://www.tp.blood.org.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 臺中市巡迴捐血點開放資料 | https://opendata.taichung.gov.tw/search/80689b0b-d3ff-4fc3-b1ec-332a0475650a | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |
| 志願服務資訊網 | https://vol.mohw.gov.tw/ | Unknown | 尚未核對 endpoint、schema、quota、授權與費用 |

其他無具體連結候選：PTT、Dcard、部落格、店家官網、地方文化局/觀光局、博物館、美術館、ACCUPASS、KKTIX、校園、各區捐血中心、社福與環保機關、OCR/TTS/LLM provider、ICS匯入。全部 Unknown，需逐來源確認，不將「開放資料」當成通用授權。

## 狀態使用標準

- Verified：實際操作成功並有去識別證據；本輪2個公開來源讀取成功，產品整合仍為0。
- Documented：實際讀過官方文件並記版本/日期，但未實測。
- Permission Required / Partnership Required：已讀官方文件支持需要授權/合作，詳api-findings；不據母文件單獨判定。
- Unavailable：已確認功能不能取得，不由403直接推論。
- Unknown：尚未確認或現有證據不足。

## P1最小可行性研究清單

| 服務 | 必須查證 | 可行替代 |
|---|---|---|
| TDX | token endpoint、scope、台鐵/路廊公車資料覆蓋、時區、誤點更新、服務日與quota | 官方時刻/公開資料若授權允許；無即時資料不能宣稱即時守護 |
| Routes | transit 是否支援指定出發/抵達、跨日、matrix限制、費用、分段候車語義 | 替代routing供應商或自有合法路網；不以直線距離換算班次 |
| Places | field mask、opening hours/特殊營業、評論量、attribution/保存 | 自選可核對的文化場館資料；不聲稱完整商家情報 |
| CWA | 路廊預報與警特報dataset ID、空間/時間粒度、quota | 官方連結與明確unknown狀態 |
| 文化/觀光 | 實際下載網址、schema、取消更新、授權與更新頻率 | 人工核對少量合法資料並標更新時間 |
| Calendar | OAuth最小scope、審核、refresh、撤銷、recurrent事件 | 手動行程與經確認的ICS匯入 |

## 成本及免費方案評估（2026-11-28官方網頁觀察，USD，非承諾報價）

來源：[Google價目](https://developers.google.com/maps/billing-and-pricing/pricing)、[Supabase](https://supabase.com/pricing)、[Render](https://render.com/pricing)、[Render Free限制](https://render.com/docs/free)、[Pages限制](https://developers.cloudflare.com/pages/platform/limits/)。未開帳號或啟用計費，未含稅、匯率、區域差異與額外用量。

| Google SKU | 每月免費上限（該SKU） | 起始付費tier，每1000 billable events | 注意 |
|---|---:|---:|---|
| Dynamic Maps | 10,000 | $7 | map loads，非route calls |
| Compute Routes Essentials | 10,000 | $5 | 具體features可能觸發更高SKU |
| Compute Route Matrix Essentials | 10,000 | $5 | elements=origins×destinations |
| Geocoding | 10,000 | $5 | 不代表長存/自由衍生權 |
| Place Details Essentials | 10,000 | $5 | 不包含opening hours |
| Place Details Pro | 5,000 | $17 | displayName等 |
| Place Details Enterprise | 1,000 | $20 | opening hours/rating等 |
| Place Details Enterprise+Atmosphere | 1,000 | $25 | reviews最多5筆等 |
| Nearby/Text Search Pro | 5,000 | $32 | mask欄位可能觸發Enterprise |
| Places UI Kit Query | 10,000 | $1 | 僅特定元件計價，非原始人潮資料API |

不能把已結束的每月$200 credit當現行預算，也不能把所有SKU免費上限合成一個可轉移池。具體SKU需在實測請求選欄位後再核對。

純假設負載：100人×每月20次=2000次規劃；每次5候選×2段=20000次routing，若全部落Essentials且同SKU免費10000，約$50。若每候選都查opening hours，10000次Enterprise details扣1000免費後約$180；加上Render單服務$7及Supabase Pro起$25，粗示例約$262/月，未含更新、LLM、TTS、maps、圖檔、稅與超量，不是正式報價。

若只對最後選定點查hours，每月2000次Enterprise details在同假設下約$20，與routing及上述hosting合計約$102；候選可用權利明確的政府活動資料先篩。但未知hours不能因此被當安全營業，節省查詢須尊重必要驗證。

Supabase Free：500MB DB、5GB egress、1GB storage、50k MAU，閒置1週會pause、最多2 active projects；free無自動備份。Pro起$25/月，第一project含micro compute credit條件；資料庫PostGIS有官方extension指南但尚未建立DB測試。

Render Hobby workspace $0不含compute；web service起$7/月，Free會15分鐘無流量後休眠、約1分鐘冷啟動，每workspace每月750 free instance hours；Free Postgres30天到期，不適合長期正式資料。Worker與cron另外計價，不能把$7當完整背景守護總成本。

Pages Free目前500 builds/月、20000 files/site、單資產25MiB；Pages Functions算Workers quota/CPU，不能從靜態部署免費推論Python後端可免費常駐。其他provider、TDX與AI價格仍待研究；使用者成本上限未定，方案保持Proposed。

成本公式：hosting+DB/backup+storage/egress+各map/routing/place SKU×billable units+LLM tokens+TTS+worker/notifications。合法快取、field mask、候選粗篩、去重/取消、每天硬quota及429 backoff都是控制手段；budget alert不等於硬止付。

## 憑證與網路

目前環境設定沒有secrets/runtime variables，實機只檢查候選變數名稱是否存在，不讀值。本輪只有研究不需申請API key，沒有新增secret需求或要求在聊天貼key。下一輪真正需要的provider確定後，再於安全設定宣告缺少的名稱與destinations。

最新HTTP/文件研究證據見docs/research/web-results.json，初次403為歷史觀測。TDX WAF與尚未取得的權限仍需後續處理；不因其他網站已可讀而將其標成功。

## P1-UI 產品連線狀態

瀏覽器只載入專案資產與本機 fixtures。TDX／台鐵需驗證授權、路廊班次及更新頻率；CWA 需確認額度與 dataset；地圖／路由需核對 SKU、條款、圖資授權；Calendar 需 OAuth、scope 與同步撤銷。文化部與觀光署公開探測未接進產品。商家營業、即時人潮與活動取消缺少可用合約證據，不能視為已取得。費用、限制與確認等級沿用上文研究，服務實測及具體配額列待辦。

## P2 路廊來源查核（2026-11-30，Asia/Taipei）

| 來源 | 文件、授權／費用與限制 | 實際狀態 |
|---|---|---|
| TDX 軌道 v3 | [官方 OpenAPI](https://tdx.transportdata.tw/webapi/File/Swagger/V3/5fa88b0c-120b-43f1-b188-c379ddb2593d) 確認 Station、StationOfLine、DailyTrainTimetable、TrainLiveBoard 及包裝欄位。班表按服務日，即時列車離站時更新，確切間隔要讀實際 UpdateInterval／SrcUpdateInterval。OAuth client credentials；帳號可用額度、條款及方案費用以會員所見為準 | 車站、日班表匿名 401。已實作 OAuth 和欄位採樣。缺憑證，正式資料未驗證 |
| 桃園市區公車 v2（TDX） | [官方 OpenAPI](https://tdx.transportdata.tw/webapi/File/Swagger/V3/2998e851-81d0-40f5-b26d-77e2f5ac4118) 確認 Route、Stop、StopOfRoute、N1 ETA。城市 N1 是批次更新；桃園間隔、權限及額度須登入核對，勿由文件推定免費 | 路線匿名 401。未核實中壢至中央大學的實際 route、方向或配對 ETA |
| OpenStreetMap＋FOSSGIS | [服務條款](https://routing.openstreetmap.de/about.html) 顯示來源歸屬、最多每秒一請求、禁止大量使用。開源路網 ODbL，服務供少量試用，無 SLA 或公開營運保證。圖資從 OSM 載入，無固定路網更新承諾；本機步行快取一小時 | 以 OSM 節點核對五個座標。實測鶯歌站至陶博館雙向 Geometry 和路程。尚未涵蓋完整站間步行 |
| 鶯歌陶瓷博物館 | [館方開放時間](https://www.ceramics.ntpc.gov.tw/xmdoc/cont?xsmsid=0L196418676818644838&sid=0L196422589861814951)。公開閱覽及引用時間與連結，無自動化營業狀態 SLA 或固定更新頻率 | 查核成功，館內一般平日 09:30–17:00、假日 09:30–18:00，首週一及公告例外。尚無當日即時營業／商家 feed |
| Open-Meteo | [免費 API 條款](https://open-meteo.com/en/terms) 非商業使用、CC BY 4.0、低於 10,000/日、5,000/時、600/分。標記來源及模型時間；本機每地點快取 10 分鐘、過舊不使用。公開營運前須重新確認商業與流量條款 | 校園模型目前溫度與降水成功。非實測雨量站；CWA未接。可用 `NODE_DISABLE_PUBLIC_WEATHER=1` 關閉 |
| 中央氣象署 | [官方平台](https://opendata.cwa.gov.tw/) 已讀，資料授權、更新頻率與配額按資料集及身分核對 | 待取得授權碼及選定資料集；本輪使用 Open-Meteo |
| 觀光署與文化部 | 舊公開活動 探測證據保留上文，探測與產品整合分開 | 本階段未接進規劃 |

### 需要使用者提供的設定

到 [TDX 註冊入口](https://tdx.transportdata.tw/register) 建立或登入帳號。在會員中心的服務金鑰管理建立 Client ID 與 Client Secret，確認允許讀取基礎服務軌道 v3 與桃園公車 v2。方案條款及額度以帳號顯示為準，無須自行選付費服務。將值放入**後端執行環境**的 `TDX_CLIENT_ID` 和 `TDX_CLIENT_SECRET`，勿貼到聊天或提交 Git。OIDC metadata 已核實 client credentials token endpoint。配置後仍需執行實際契約與路廊驗收。若後續改用中央氣象署資料，於氣象署開放資料平台會員中心申請授權碼並由後端管理。

## 暫緩授權的本地切片

TDX 真實交通驗收標 **BLOCKED**。Google Calendar OAuth、CWA 授權碼與正式帳號同步同樣暫不申請。本地行事曆在 Asia/Taipei 展開每日／每週重複，與正式 OAuth 無關。

- [文化部活動資料](https://data.gov.tw/dataset/6478)：由官方列出的公開 JSON 取得 1,183 筆回應，選取經 UID 去重且具有有效期的臺北／鶯歌／中壢區 12 筆快照。本地顯示擷取時間、來源、授權，逾期不列出。未宣稱即時取消、票況或活動可行性；[官方中繼資料](https://data.gov.tw/api/v2/rest/dataset/6478)標記免費、每日更新。本地為單次快照，未開啟定時輪詢。
- Open-Meteo／FOSSGIS、鶯歌陶博館時段：保留 P2 來源與驗證。Open-Meteo 加讀公開現況天氣代碼，使用明確晴天代碼與降水分別觸發旅伴情境；條款及低量快取依 P2。
- [台灣血液基金會](https://www.blood.org.tw/xcevent)：本機提供官方參考連結。活動座標和更新／授權未確認，圖層及詳情顯示空狀態。
- 城市時光機：使用者可在裝置登錄有權使用的照片及來源。官方歷史圖層尚無具備權利證據的資產。

## 核心整合新增與限制

- 地方知識首筆使用新北市立鶯歌陶瓷博物館的官方參觀資訊，僅引用連結及自撰摘要。未取得可發佈的同地點年代對照史料。
- 文化部快照保留擷取時間，七日後停列，資料明列取消時排除。取消與延期尚無即時來源。捐血維持官方連結與空狀態。
- 相機使用瀏覽器 MediaDevices，語音使用本機 zh-TW／zh-Hant 語音，有拒絕或不可用備援。無新增服務金鑰，未啟用 OCR 或模型服務。
- TDX、日曆 OAuth、LLM 未啟用，待後續統一處理。現階段無需註冊或申請。

## 智慧行程與個人化探索

- ICS 與圖片核對完全在本機處理，瀏覽器 TextDetector 依相容性選用。無 OAuth、雲端 OCR、模型金鑰或付費請求。
- 活動雷達沿用文化部公開快照與既有授權。只有來源提供的時間、分類、費用、預約和參與方式才能用於篩選。商家及社群來源暫留現有規格的 Adapter 邊界，沒有新增 Instagram、Threads、Facebook、inline 讀取。
- TDX 及真正到站驗收持續 BLOCKED。前景瀏覽器通知依使用者許可；沒有背景定位或推播服務。PWA 只快取靜態殼。

## 靜態路廊與地方來源

- 臺鐵官方站點、座標與費率採人工查核快照。官方查詢頻率限制未知，沒有抓取班次的排程。TDX 即時資料維持 BLOCKED。
- 國土測繪中心 `EMAP6_OPENDATA` 使用公開 WMTS，顯示署名，圖磚不寫入 Service Worker。遠端圖磚手機驗收待補，已內建 CC0 2010 行政界線作為回退。
- 臺北 YouBike 和旅遊資料採政府資料快照，限制與更新以來源公告為準。已驗 FOSSGIS 步行快照只涵蓋鶯歌站與陶博館，無服務足以保證其餘地點可達。
- 台灣血液基金會與桃園公車目前為官方查詢入口，動態資料授權及穩定更新尚未驗證。
- OCR 只透過本機選配端點執行，使用 Apache-2.0 授權的 Tesseract fast 語言模型，無外部金鑰或呼叫費用。一次執行一張，8 MB／1200 萬像素上限，15 秒程序逾時。

逐筆來源與驗收
