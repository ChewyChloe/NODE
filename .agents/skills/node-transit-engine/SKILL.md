---
name: node-transit-engine
description: 交通路線、班次、跨午夜、候車或可達時間計算時使用。
---

# node-transit-engine

## 適用範圍與觸發

交通路線、班次、跨午夜、候車或可達時間計算時使用。 只處理這一領域，跨領域不可取代AGENTS.md。使用者最新要求優先。

## 參考與前置條件

從儲存庫根目錄讀 `specs/time-lens-guardian.md`（此領域唯一規範來源），需要時讀 `specs/transit.md`。本Skill不重定義主文件中的業務數值或安全政策；若文件缺少必要規則，提出具體缺口而非自行假設。

## 工作流程

1. 標定service_date/timezone、各段wait/transfer語義及來源有效期。
2. 先寫ALG cases與deadline不變量，再修改solver。
3. 驗證完整段落接續，不用總分鐘替代合法班次。

## 禁止事項

禁止LLM產生班次或以直線半徑宣稱可達。 不自動安裝依賴、呼叫付費服務或授予外部工具權限。

## 驗證與交付

執行純domain fixture/property tests，再以授權API contract核對；兩者分開記錄。 交付需求ID、變更摘要、證據、限制及待決事項；未實測必須標Not Run。本輪僅Phase0，正式實作須等相關核准。
