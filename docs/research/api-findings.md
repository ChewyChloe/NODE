# 官方文件與小型資料驗證

日期：2026-11-28（Asia/Taipei）。研究狀態不等於產品整合狀態。網路revision 2後，公開官方文件可讀；最初403保存在web-results-initial-blocked.json。

## Google Routes（Documented）

來源：[transit guide](https://developers.google.com/maps/documentation/routes/transit-route)、[REST computeRoutes](https://developers.google.com/maps/documentation/routes/reference/rest/v2/TopLevel/computeRoutes)、[usage/billing](https://developers.google.com/maps/documentation/routes/usage-and-billing)。

`POST https://routes.googleapis.com/directions/v2:computeRoutes`，以key及field mask存取；transit設定travelMode=TRANSIT。官方明確不支援intermediate waypoints，因此起點→探索點與探索點→最終目的地需分段並保留出發/抵達時間約束。arrivalTime與departureTime擇一，未設定預設now；文件窗口為now前7天至後100天，實際地區班次覆蓋仍需實測。

Transit matrix支援，但每次最多100 elements；不是100個起點乘100終點。matrix計費依elements，不是單一HTTP call。step transitDetails提供站名、stopDetails.arrivalTime/departureTime、方向等；等待時間仍須靠實際分段資料核對，不以文檔就宣稱臺北路廊已可用。

## Places功能、計費與法律邊界（Documented）

來源：[Place Details](https://developers.google.com/maps/documentation/places/web-service/place-details)、[政策](https://developers.google.com/maps/documentation/places/web-service/policies)、[Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)。

`GET https://places.googleapis.com/v1/places/{PLACE_ID}`。field mask沒有預設，省略會錯誤；不要使用*取得不必要高價欄位。displayName屬Pro；currentOpeningHours/regularOpeningHours/rating/userRatingCount等觸發Enterprise；reviews/reviewSummary觸發Enterprise+Atmosphere，評論最多5筆，不是所有評論的輿情資料庫。

政策禁止任意prefetch/永久儲存/抓取與衍生內容；Place ID有例外可長存，經緯度暫存例外須依服務條款且最多30個連續日。官方政策舉例限制將Places座標用於point-in-polygon分析；因此不能直接把所有Places資料灌進PostGIS做自有知識/範圍索引。這是架構必須處理的風險，不等於已取得特許。

Places API內容在地圖上顯示時須用Google Map；無地圖顯示仍須Google Maps及第三方attribution。Places UI Kit在Service Specific Terms §16.1有可配合non-Google map的特殊允許，但不因此取得原始人潮數值、任意保存或自由衍生權。不得將這兩種服務的授權混為一談。

提案：自有PostGIS索引先使用權利明確的政府/OSM/場館自有地理資料；Google結果只在合法adapter/UI範圍內處理。是否能用Google路由輸出做本產品特定最佳化仍需依完整條款評估，不因技術可呼叫就視為所有用途合法。

## 氣象署（Documented；Permission Required）

官方[使用說明](https://opendata.cwa.gov.tw/devManual/insrtuction)與Swagger UI實際載入的 [Swagger YAML](https://opendata.cwa.gov.tw/apidoc/v1)已讀。該文件是YAML，不可因HTTP200就假設JSON。

`GET https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-C0032-001`（縣市36小時預報）、W-C0033-001（警特報，須按目前schema再核對）；dataid各有不同欄位與空間/時間粒度。需要會員授權碼，官方說明免費會員申請。Authorization可放query或header，若同時有兩者header優先；本產品優先header避免query key進入logs。未取得key，不呼叫假key、不標Verified；路廊鄉鎮/逐時、UV/風勢另選dataset，不能以縣市36h包辦所有環境需求。

## Calendar、Apple與Microsoft

Google [events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)、[OAuth scopes](https://developers.google.com/workspace/calendar/api/auth)、[quota](https://developers.google.com/workspace/calendar/api/guides/quotas)已讀：GET `/calendar/v3/calendars/{calendarId}/events`，singleEvents可展開重複事件，syncToken需保留且有不可混用的查詢條件；timeMin是event end的exclusive lower bound，不能當event start filter。選最小scope（例如events.readonly視需求），不預設取得寫入/分享/刪除權。官方描述App verification；實際app是否需審核取決scope與發布方式，未設OAuth app。

Apple [EventKit JSON文檔](https://developer.apple.com/tutorials/data/documentation/eventkit.json)列出iOS/iPadOS/macOS等原生平台，沒有Web平台。網站不直接用EventKit讀Apple日曆；先手動/ICS，原生留P4。Microsoft [calendar resource](https://learn.microsoft.com/en-us/graph/api/resources/calendar)與calendarView可涵蓋occurrences/exceptions；scope、tenant與OAuth同意尚待完整契約研究。

## 文化部／觀光署：Verified僅限公開來源讀取與最小形狀

來源：[文化部資料集6478](https://data.gov.tw/dataset/6478)、[OpenAPI 1.4](https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJOpenApi&category=all)、[觀光署7778](https://data.gov.tw/dataset/7778)。兩資料集頁都標每1日更新、免費、政府資料開放授權條款第1版；應保留來源署名，圖片等逐項權利仍需確認。

`python3 tools/probe_public_sources.py`實際GET公開feed，文化部回傳1254筆/1230個UID；19組重複UID共多24筆，全非完全相同，19組category不同、2組showInfo亦不同。這可能是多分類/場次，不應當髒資料刪掉或last-write-wins。應以provider+UID建立活動主體，類別與場次保留多值並留原始來源證據；不同showInfo需逐場次去重。

觀光署ZIP含manifest.csv、EventList.json及schema CSV，不能把ZIP第一檔當JSON。EventList根物件含UpdateTime/UpdateInterval/Language/ProviderID/Events；目前1211筆EventID均唯一。欄位有EventStatus/StartDateTime/EndDateTime/PositionLat/PositionLon等，並非舊版活動ID欄位。不代表任一活動目前仍開放或未取消。

實際query時戳、body hash及schema觀察在public-source-probes.json，沒有把原始活動文案/照片提交到repo，也沒有接到產品。

## 社群、訂候位與文化公益

Threads [Get Started](https://developers.facebook.com/documentation/threads/get-started)實際瀏覽：Meta app+Threads use case、user token、threads_basic等權限；無app角色的一般使用者授權前需要各permission App Review及published app。不是任意搜尋所有社群內容的通行證。Instagram開發文檔可讀，但未核對本產品所需帳號類型/搜尋權限；Facebook首頁可讀不等於已核對Page內容存取。

OpenTable官方docs Postman collection已讀平台政策：需申請並經review，核准後取得Sandbox；OAuth2.0、HTTPS與provider agreement。標Partnership Required，未申請。inline官方網站只顯Initializing，未發現可驗證的公開API契約；維持Unknown，不推論有即時候位API。

血液基金會活動頁、文化記憶庫與文化資產網可讀網站，沒有驗證統一捐血API、庫存schema或全部歷史圖片可再利用；保持Unknown/人工來源研究。不要因頁面200標API Verified。

## TDX具體外部限制

首頁/JS可取得，但Chromium開Swagger及pricing路由時，provider WAF回HTTP500「Web Page Blocked」。不繞過WAF、不猜測正式endpoint或免費額度。最初探測的swagger.json URL為404，僅是失敗的猜測，不能列入契約。TDX路廊schema、最新收費、auth及rate limit尚待可用官方文件或正式授權，標Unknown。這項限制會阻止真實交通切片驗收，但不阻止研究文件與原型審查。
