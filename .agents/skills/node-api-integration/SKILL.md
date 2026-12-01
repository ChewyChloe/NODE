---
name: node-api-integration
description: 新增或更新外部API adapter、OAuth或provider時使用。
---

# node-api-integration

## 適用範圍與觸發

新增或更新外部API adapter、OAuth或provider時使用。 只處理這一領域，跨領域不可取代AGENTS.md。使用者最新要求優先。

## 參考與前置條件

從儲存庫根目錄讀 `API_REGISTRY.md`（此領域唯一規範來源），需要時讀 `specs/api-contracts.md`。本Skill不重定義主文件中的業務數值或安全政策；若文件缺少必要規則，提出具體缺口而非自行假設。

## 工作流程

1. 實際閱讀官方文件並記URL/日期/版本，區分文件支持與實測。
2. 確認auth/quota/billing/授權/保存與端點schema；先查已有binding名稱。
3. 寫normalize、timeout、retry與fallback契約；先固定fixture再小量live smoke。

## 禁止事項

禁止用假資料標Verified，或把key寫入前端/文件。 不自動安裝依賴、呼叫付費服務或授予外部工具權限。

## 驗證與交付

記request摘要、schema結果、as_of與費用邊界，401/403/429/timeout各有case。 交付需求ID、變更摘要、證據、限制及待決事項；未實測必須標Not Run。本輪僅Phase0，正式實作須等相關核准。
