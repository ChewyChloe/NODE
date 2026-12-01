# NODE／節點 Location Asset Library

**12 張透明素材已裁切，待使用者視覺核准。** 1122 × 1402 的原檔逐位元保留。PNG 為原生裁切尺寸，`overview.png` 用於總覽。

## 素材範圍

- `place_impression` 指對特定地方的插畫意象。臺北與鶯歌圖可依站點識別碼搜尋，陶博館與陶瓷老街依景點識別碼對應。
- `generic` 是通用類別。中壢等尚無專屬圖的車站可在車站類別圖核准後採用通用車站。校園入口、河濱公園、商店及文化場館等依類別配對，文案仍應保留真實站名或景點名。
- 待補的專屬圖包含中壢車站及國立中央大學入口。若未來新增單一市集、店家或場館的專屬圖，在索引補 `placeIds` 即可。

## 裁切與驗收

原始 PNG 由 `prepare.py` 原樣保存在 `originals/`。每張採原生裁切尺寸，總覽圖才縮小。由原圖 Alpha 的連通區分配至 12 格，去除與主體分離的殘屑，保留相鄰抗鋸齒與河濱獨立雲。使用者提供檔案已實測，未縮放、重畫或改動保留像素的顏色。工程端已核對總覽和透明資料，正式視覺仍待核准。

`SOURCE_MISSING` 表示欠原檔。裁切成功後是 `EXTRACTED` / `NOT_REVIEWED`，驗收核准後再改成 `APPROVED`。正式畫面端在核准前不會選取待審圖。

## 前端使用

`manifest.json` 記錄順序、名稱、用途、來源、裁切尺寸、站點、景點、類別與兩種驗收狀態。由 [共用索引查詢](../../apps/web/src/core/location-assets.js) 決定採用哪張圖。

```js
const registry = createLocationAssetRegistry(manifest);
const asset = registry.resolve({stationId: 'yingge', placeType: 'station', context: 'map'});
if (asset) image.src = new URL(asset.src, manifestUrl).href;
```

解析優先依素材 ID、景點、站點、通用類別。類別替代限於 `generic`。未找到核准的素材時沿用既有占位。使用 `object-fit: contain` 並保留比例；插畫在文字旁僅為裝飾時，使用空的替代文字。分享圖最後才合成獨立圖資。

從專案 HTTP 開發伺服器開啟 [驗收工具](index.html)。工具獨立於 App，提供 12 個索引項目、三種背景、五種顯示尺寸，以及景點卡與地圖標記樣式。
