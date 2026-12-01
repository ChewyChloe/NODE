---
name: node-motion-design
description: 新增動畫、語音協調、scroll敘事或3D生命週期時使用。
---

# node-motion-design

## 適用範圍與觸發

新增動畫、語音協調、scroll敘事或3D生命週期時使用。 只處理這一領域，跨領域不可取代AGENTS.md。使用者最新要求優先。

## 參考與前置條件

從儲存庫根目錄讀 `MOTION.md`（此領域唯一規範來源），需要時讀 `DESIGN.md`。本Skill不重定義主文件中的業務數值或安全政策；若文件缺少必要規則，提出具體缺口而非自行假設。

## 工作流程

1. 記錄動畫purpose與對應domain state，先選既有primitive。
2. 定義時長、取消、搶占、cleanup、reduced motion及靜態fallback。
3. 比較CSS/SVG是否足夠，只有明確需求才提GSAP/3D；v2 陪伴採主動短回應、不做閒置循環，異常時角色讓位。

## 禁止事項

禁止讓動畫控制可行性或延後交通警示。 不自動安裝依賴、呼叫付費服務或授予外部工具權限。

## 驗證與交付

重複mount/unmount、切背景、動畫途中停止與低效能測試；記真機限制。 交付需求ID、變更摘要、證據、限制及待決事項；未實測必須標Not Run。本輪僅Phase0，正式實作須等相關核准。
