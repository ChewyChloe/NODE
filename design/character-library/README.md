# NODE／節點 Character Asset Library

八角色合照是外觀與配件基準。綠寶單張是 3 欄 × 4 列的版型參考，圖鑑用來理解動作，物件表屬於獨立素材類別。這套角色資產供設計檢查與前端試用。App 已選擇性接入旅伴位置。

## 角色 ID 與配件

| ID | 合照位置 | 輪廓與專屬配件 |
|---|---|---|
| `green_explorer` | 上 1 | 草綠圓身、奶油色斜肩帶、黃包；無帽 |
| `yellow_cloud` | 上 2 | 淡奶黃雲形、淡紫棒球帽與背包 |
| `pink_traveler` | 上 3 | 粉紅花瓣形、奶油色領巾及粉紅定位針扣；無帽 |
| `blue_mapper` | 上 4 | 寶藍碗形、奶油帽配紫帽帶、摺地圖 |
| `purple_photographer` | 下 1 | 淡紫梨形、奶油色圓眼鏡與肩帶、紫色相機 |
| `orange_observer` | 下 2 | 橘色拱形、奶油色頸帶、紫色望遠鏡 |
| `mint_flag_guide` | 下 3 | 薄荷綠斜身、奶油色斜包、粉旗與深色旗桿 |
| `yellow_star_companion` | 下 4 | 亮金黃鈍角星形、淡紫寬帽配奶油帽帶、淡紫背包 |

## 版型與命名

| 列 | 左 | 中 | 右 |
|---|---|---|---|
| 1 | `idle` 基本站姿 | `happy` 開心 | `laugh` 大笑 |
| 2 | `wave` 揮手 | `wink` 眨一眼 | `surprised` 驚訝 |
| 3 | `thinking` 思考 | `exploring` 探索或使用專屬配件 | `walking` 前進 |
| 4 | `success` 成功 | `rest` 清醒休息 | `sleep` 睡著 |

```text
character-library/
  README.md
  manifest.json
  originals/<character_id>.png
  sheets/<character_id>.png
  sprites/<character_id>/<state>.png
  overview.png
  index.html
```

全部用小寫英文與底線，以路徑分隔角色和狀態。程式以 `manifest.json` 讀取相對路徑與替代文字。單格使用透明 PNG、固定等尺寸畫布、底部基準對齊與安全留邊。網頁用 `object-fit: contain` 保留帽沿、包袋與旗桿。插畫旁已有同義文字時，設 `alt=""`。任何角色缺少可用圖件時，只可回到同角色的 `idle`。狀態圖為靜態切換，提供減少動態偏好時可直接換圖。

## App 使用情境

| 畫面 | 角色與姿態 | 觸發 |
|---|---|---|
| 首頁與旅伴招呼 | 使用者選定角色的 `idle`、`wave`、`happy` | 初次進頁預設站姿，點擊後短暫揮手或開心 |
| 地圖／時間透鏡 | 藍色地圖員 `exploring`、綠寶 `thinking` | 地圖操作提示、調整探索時間；未知交通以文字呈現 |
| 沿線探索與車窗 | 綠寶 `walking`、薄荷旗手 `exploring` | 正在探索或手動查看站序；角色動作不代替定位 |
| 景點詳情與活動預覽 | 橘色觀察員 `exploring`、粉紅旅人 `happy` | 查看景點細節、讀到推薦行程 |
| 探索相機與相片日誌 | 紫色攝影師 `idle`、`exploring` | 拍照提示，完成儲存可用 `success` |
| 任務卡及站點打卡 | 薄荷旗手 `wave`；已選角色 `success` | 任務公布；資料確認完成後顯示成功 |
| 護照、印章及成就 | 黃星旅伴 `success`、粉紅旅人 `happy` | 以已解鎖的徽章或印章為依據 |
| 空狀態或暫停 | 淡黃雲朵 `rest`、`sleep` | 尚無紀錄可休息；睡姿適合晚間或陪伴暫停，與錯誤提醒分開 |
| 分享圖 | 旅程用粉紅旅人 `walking`，探索紀念用綠寶 `exploring`，徽章用黃星旅伴 `success` | 角色當透明素材置入核准的分享構圖 |
| 旅伴微互動 | 選定角色的 `wink`、`laugh`、`surprised` | 互動回饋。重要交通警示由明確文字與圖示承擔 |

採用使用者提供的圖作基準後生成不同動作，因此像素不會與合照相同，配件及姿態仍需以總覽核對。

## 前端讀取範例

```js
const manifestUrl = new URL('./character-library/manifest.json', location.href);
const response = await fetch(manifestUrl);
if (!response.ok) throw new Error('角色素材索引載入失敗');
const {characters} = await response.json();

function showCharacter(img, id, state, decorative = false) {
    const character = Object.hasOwn(characters, id) ? characters[id] : null;
    if (!character) return false;
    const sprite = Object.hasOwn(character.sprites, state)
        ? character.sprites[state]
        : character.sprites.idle;
    img.alt = decorative ? '' : sprite.alt;
    img.src = new URL(sprite.src, manifestUrl).href;
    return true;
}
```

技術驗收範圍：角色數量、狀態名稱、透明通道、尺寸、留邊與素材表格位。每張 960 × 1280，單格 320 × 320。正式 App 動態及無障礙實機測試待整合。

[逐格品質紀錄](QUALITY.md) · [開發驗收工具](playground.html)。請由專案 HTTP 開發伺服器開啟驗收工具。正式 App 沒有此工具入口。已選擇性接入首頁、角色頁、規則旅伴、行程進行中與重規劃提示。其餘品牌、場景與分享替換仍保留原範圍。
