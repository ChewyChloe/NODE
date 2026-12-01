# 指定設計網站研究

日期：2026-11-28（Asia/Taipei）。來源是實際HTML閱讀、1440×900桌面與390×844觸控模擬瀏覽、捲動及五個指定導覽操作。這是觀察研究，不是網站無障礙認證、真機效能評測或完整站內測試。

初次CONNECT403已在runtime網路revision2後解除。Chromium最初ERR_CERT_AUTHORITY_INVALID：環境CA其實已在NSS中（OpenAI-nebula-dns），重複匯入沒有新增不同憑證。調查發現瀏覽器在工具檔案限制內無法正常使用信任庫；取得必要檔案權限後同一瀏覽器正常HTTP200。沒有使用ignoreHTTPSErrors、ignore-certificate-errors或停用TLS驗證。不得將此次問題誤記成所有網站SSL無效。

原始觀測：browser-observations.json、reference-interactions.json；最初失敗紀錄browser-observations-before-ca.json。研究截圖位於reference-captures/，只供內部比較，不能直接當產品資產或宣稱已取得轉授權。

## des13文章：全文已閱讀

[20種漂亮的個人網站設計](https://des13.com/news/design/371-portfolio-website.html)，頁面標示原發布2012-08-16、更新2026-11-11。已讀全部20個案例的文章分析；除了使用者指定的實站，其他案例沒有逐站實際操作，以下是**文章觀點摘要**：

| 案例 | 文章指出的手法 | 節點取捨 |
|---|---|---|
| Bruno Simon | 作品集本身作3D作品 | 品牌可探索；交通功能必有直接入口 |
| Jasmine Star | 大字與人物影像重述目前定位 | 首句明確說「原有通勤中探索」，不沿用他人的人像構圖 |
| Robin Sharma | 主張與可查證背書 | 不放不存在的使用數據/合作logo |
| Brandon Johnson | 專業內容有互動層次 | 動態襯托交通關係，不取代文字 |
| Haruki Murakami | 減少入口直接進作品 | 趕時間可直接進交通/時間設定 |
| Gala Darling | 色彩與語氣一致 | 文案、圖形與動態共用品牌邏輯 |
| Scott Boms | 留白與內容清單 | 資訊少時不要假裝已有大量成果 |
| Gary Vaynerchuk | 大字快速傳遞重點 | 大字優先給離開時間，不把每段都喊成標語 |
| Craftaholic Witch | 大內容量依教學類型分類 | 地圖/文化/收藏使用合適索引 |
| ASHFAK | 復古配色需真實年代依據 | 圖片偏好不等於強制復古 |
| David Carson | 反網格與高密度 | 只學原創精神，交通警示不打破閱讀順序 |
| Alice Lee | 縮圖同時顯風格與作品脈絡 | 地方收藏要有來源與當地內容 |
| Mack & Pouya | 大照片與少字 | 車窗故事可讓影像主導，操作與風險仍外置 |
| Colin Moy | O字結合可點導覽 | 節點圖形可有操作意義，不能藏重要入口 |
| Anna Sabatini | 手繪與文字建立個性 | 原創地方插畫，不複製她的肖像/字體風格 |
| Björk | 高辨識字型及分流入口 | 品牌與產品分流，但新使用者仍需理解用途 |
| Es Devlin | List/Spectrum/Timeline多路徑 | 同一紀錄可依路線/時間/收藏閱讀 |
| Kimsooja | 影像與完整背景資訊分開 | 首頁敘事與來源詳情分層，不將證據完全隱藏 |
| Brett Land | 文案語氣本身展現能力 | 簡明地方敘事，不以空洞宣傳填版面 |
| Adam Ho | 高資訊量作實驗 | 品牌敘事可實驗，行程守護不採隨機重排 |

關鍵讀後結論：網站先完成其目的，特殊動畫不是優秀設計的充分條件；手機與資訊可找性不可犧牲。文章是二手評論，不代替下列第一手實站觀察。

## 實站分析

### Bruno Simon｜https://bruno-simon.com/

HTML可讀到駕車探索、WASD/方向鍵/手把/觸控、品質切換、音訊、respawn與behind-the-scenes。此版本自述使用Three.js/WebGPU、Rapier、Howler，字體說明為Amatic SC/Nunito；computed可見Nunito。

實際桌面/手機HTTP200且建立canvas，畫面停在發光弧線/地面網格的載入階段；桌面截圖有一次timeout，未完成可駕車場景的可靠操作。不能拿文章舊版的車場畫面當此版本實測，也不宣稱真機/低階GPU可順跑。可借用「內容是一個可探索世界」，不直接採駕車做必經導覽；A案先SVG城市切片。

### Colin Moy｜https://colin-moy.webflow.io/

芥末黃底、巨大幾何黑字、白色眼睛形O，眼睛/字形統一到About/Portfolio/Contact。字體computed包含Beckman、Oswald、Montserrat等，不能僅依一眼猜字型。桌面首屏姓名成為主圖形，角色文字以窄帶排列；手機仍保留主字，但初始截圖部分M/Y結構與內容未完整出現，不能因此推論手機已通過可用性。

實際click `a[href="#portfolio"]`後URL變#portfolio，顯示以垂直長橢圓裁切的作品列，圖形與首頁O呼應。捲動與字形互動有一致性；對節點可轉成車節接頭/站點可展開，不照抄眼睛、橢圓作品牆，也不把最晚離開藏在字形內。純鍵盤完整導覽尚未測。

### Sabanna｜https://www.sabanna.online/

鉛筆肖像、淺紙面、紫字與橘紅角標；單一固定側邊帶收納標誌與menu。computed含Cutive Mono、Fredericka the Great、Wolfdew等，材質與字體共同構成個人感。桌面人物在左、文字居中、menu側置；手機文字疊於人物上並以淺色底提高辨識，導航帶移到下方可見。

實際可捲至後續自述，沒有假裝已操作所有menu。可借「一套原創材質與地方語氣」；C案紋理應限制在插畫層，不把手繪字拿來顯示時刻或低對比警示。

### Es Devlin｜https://esdevlin.com/

以作品影像與大量留白建立作品檔案感，computed為Neue Haas Grotesk Text等；頂部Work/Information/Search與底部List/Spectrum/Timeline清楚分工。初始黑底白字intro後，捲動可看到大幅作品與白色導覽；手機首次截圖仍在intro，只有後續DOM/捲動證明內容存在，不能宣稱無開場阻礙。

實際click Timeline到`/work/timeline`，作品沿曲線排列，選取項目對應影像與年份。可借多維閱讀同一資料：探索歷程依路線、時間或收藏；對重要交通列表不採低對比周邊文字或強制開場。Spectrum入口存在，但本輪未點進完整測試。

### Adam Ho｜https://www.adamho.com/

白底、高密度多欄文字、不同色數字層與作品索引構成實驗性介面。HTML聲明refresh會重排內容，computed為Abcoracleplusvariable、AS Thermal，頁面有canvas。桌面文字/數字大幅疊置，手機縮成單欄但仍有數字覆蓋；實際捲動可讀後續內容。本輪未透過多次reload驗證隨機分布，不能把聲明當實驗結果。

可借「系統本身能生成不同編排」於非關鍵的探索分享/年度敘事；操作資訊不可隨機重排，避免失去位置記憶。A/B/C均不採高密度疊字顯示deadline。

### Awwwards｜https://www.awwwards.com/

作為策展平台，黑白大字、Inter Tight、超大站日標題、媒體預覽與多種內容區形成節奏。它是素材發現與分類的工具，不是「得獎」即可照搬的產品版型。桌面多區組織、手機長列呈現，實際scroll可通。

觀測有cookie overlay，手機有一個null.style JS error；未測會員/投票/提交，不把首頁200說成全站功能驗證。節點可學精選內容與其他索引的層級，無須複製獎項分數或塞大量未證實成果。

### Siteinspire｜https://www.siteinspire.com/

白底、紅色圓形識別、克制sans、縮圖與作品脈絡並列。computed為fontSctoGroteskA。桌面兩欄縮圖與多維分類，手機改單欄，分類列可橫向容納並提供menu。這裡規則grid有內容瀏覽用途，不是無意義Bento。

實際click Styles後內容更新為Big Type/Editorial/Illustrative等風格，URL未變；filter不是混在單一巨型選單。節點可用時間/運具/興趣/來源狀態等正交維度，但交通硬條件優先。沒有把其風格分類當自動品牌生成器。

### HOVERSTAT.ES｜https://www.hoverstat.es/

小型上方導覽、單件大預覽、短評、日期與credit串成長頁。computed為Fakt。桌面中央單件放大，手機仍單欄並將說明左對齊；原生scroll可用。畫面裡Soft Labor模糊字是其收錄作品，不是HOVERSTAT.ES自己可操作的文字；不能據影片預覽宣稱已操作Soft Labor原站。

實際click Archive進`/archive/`，觀察策展首頁與索引分離。可借「一個地方一件作品式展示，附作者/來源」於護照/文化檔案；不移植預覽內的作品原碼。

### Codrops｜https://www.codrops.com/ → https://tympanus.net/codrops/

頁面是教程、案例、Creative Hub與Webzibition的資訊入口。computed為InterVariable與AlphaLyrae。桌面中央文章列配兩側內容集合，手機文章重排為單欄，降低側欄競爭。

實際click Creative Hub到`/codrops/hub/`。學習價值是拆解製作思路與技術，再核對每個demo授權；不把首頁上WebGPU/3D題材當節點必用工具。本輪沒有逐一讀取/執行全部教程或下載demo。

## 結論與方向修訂

- A城市接線台：借世界可探索與字形有操作意義；用SVG先驗證地點選取，交通入口不依賴模型操控。
- B沿途放映室：借影像與站序的閱讀節奏；故事與交通警示分層，不採強制intro。
- C地方採集簿：借來源清楚的策展與多路徑索引；印章證據、日期與地方故事可獨立閱讀。

所有觀察均未取得他人品牌/圖片/字型的產品再利用權。正式字型與媒體必須另外選擇授權清楚的資源。手機真機、完整鍵盤、screen reader、觸覺回饋、各站Reduced Motion是否全面遵守及Bruno完整3D操作仍Not Run/Incomplete，不由此次截圖推論。
