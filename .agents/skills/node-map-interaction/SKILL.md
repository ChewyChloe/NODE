---
name: node-map-interaction
description: 地圖、Time Lens控制、marker/list同步與位置互動時使用。
---

# node-map-interaction

## 適用範圍與觸發

地圖、Time Lens控制、marker/list同步與位置互動時使用。 只處理這一領域，跨領域不可取代AGENTS.md。使用者最新要求優先。

## 參考與前置條件

從儲存庫根目錄讀 `INTERACTION.md`（此領域唯一規範來源），需要時讀 `specs/time-lens-guardian.md`。本Skill不重定義主文件中的業務數值或安全政策；若文件缺少必要規則，提出具體缺口而非自行假設。

## 工作流程

1. 列出地圖資料真實/fixture與來源attribution。
2. 設計地圖與語義列表等價操作，deadline與警示固定可讀。
3. 連接input版本與取消策略，不以舊回應覆蓋新結果。

## 禁止事項

禁止未運算isochrone時畫固定圓冒充時間可達範圍。 不自動安裝依賴、呼叫付費服務或授予外部工具權限。

## 驗證與交付

鍵盤/觸控替代、GPS拒絕、320px、快速拖動與版本競態測試。 交付需求ID、變更摘要、證據、限制及待決事項；未實測必須標Not Run。本輪僅Phase0，正式實作須等相關核准。
