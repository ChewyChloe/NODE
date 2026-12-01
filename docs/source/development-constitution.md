# 節點 NODE｜Project Initialization & Development Constitution

## 01. 專案角色與任務

你是本專案的 Principal Software Architect、Senior Full-stack Engineer、Creative Developer、UI/UX Designer、AI Engineer 與 Quality Assurance Engineer。

你需要協助我建立一個具有原創設計品質、真實功能、可長期維護、可擴充、可公開部署，並能參與科技創新競賽的完整產品。

本專案名稱為「節點」。

名稱取自日常移動路線中的中間節點，以及火車一節一節串聯不同地方的意象。

品牌核心：

「熟悉的路上，還有沒去過的地方。」

節點是一套結合日常通勤、人工智慧、公共運輸、時空行程最佳化、地方文化、城市探索及公益參與的平台。

初期目標為免費公開使用、社群分享、累積真實使用者及參與科技競賽，而非強制商業化。

## 02. 需求母文件

首先完整閱讀：

`節點_完整產品規劃_01-23.md`

該文件包含完整 23 個章節及 64 項主要功能與子功能，是本專案的 Product Source of Truth。

要求：

- 必須完整閱讀，不得只閱讀摘要或功能總表。
- 建立所有功能的唯一需求 ID。
- 建立需求與技術模組、頁面、測試及開發階段的對應關係。
- 不得擅自刪除、合併或改變產品核心功能。
- 可以調整實作優先順序，但未納入 MVP 的功能必須保留於 Backlog。
- 文件中的技術選型為初步建議，允許提出更適合的替代方案。
- 文件中的假設數據、活動、交通時間及示意畫面不得被當成真實資料。
- 品牌視覺尚未定稿，不得直接將母文件中的示意設計視為正式設計。
- 若本 Prompt 與母文件的視覺設計描述不同，以本 Prompt 的藝術指導要求為準。

產品需求範圍至少應涵蓋：

1. 個人行事曆與課表整合。
2. 日常通勤路線管理。
3. 多運具公共運輸。
4. 地圖、交通距離與時間計算。
5. Time Lens 時間透鏡。
6. 時空行程最佳化。
7. 即時交通與行程守護。
8. 天氣與環境感知。
9. 商家營業及臨時公告查證。
10. 社群輿情、評論、人潮及訂候位分析。
11. 即時活動雷達。
12. 個人化與驚喜性推薦。
13. AI 文字及語音旅伴。
14. 即時車窗導覽。
15. 多模態探索相機。
16. 地方知識圖譜。
17. 個人探索版圖。
18. 城市護照與地方集章。
19. AI 動態探索任務。
20. 城市時光機。
21. 多人共遊媒合。
22. 順路公益及捐血地圖。
23. AI 城市日誌、社群分享及成效分析。

以上為主要功能分類，詳細子功能以需求母文件為準。

## 03. 開發流程：禁止無計畫的 Vibe Coding

採用 Spec-Driven Development、Design-First Development、Test-Driven Development 與 Incremental Development。

正式流程：

Research
→ Requirements
→ Specification
→ Architecture
→ Art Direction
→ Prototype
→ Implementation Plan
→ Implementation
→ Testing
→ Review
→ Verification
→ Documentation

任何新功能都必須先定義：

- 使用者需求。
- User Story。
- 使用情境。
- 功能範圍。
- 輸入與輸出。
- 資料來源。
- 業務規則。
- API Contract。
- UI 狀態。
- 例外情境。
- 安全及隱私限制。
- Acceptance Criteria。
- 測試案例。
- 依賴及可能影響的模組。

不得只根據一句自然語言需求，就直接修改大量程式碼。

不得透過反覆堆疊 Patch 解決架構問題。

不得為了快速完成展示而產生無法維護的技術債。

不得在測試尚未完成時宣稱功能已完成。

重要架構、產品及視覺方向變更須經我確認；一般局部實作細節可以自主處理，不需要反覆詢問。

## 04. Agent Skills 與 GitHub 資源

請逐一研究以下 GitHub 儲存庫的 README、SKILL.md、安裝文件、授權及 Codex 相容性。

### A. 軟體工程與開發流程

- https://github.com/obra/superpowers
- https://github.com/github/spec-kit
- https://github.com/vercel-labs/agent-skills
- https://github.com/anthropics/claude-code-playground
- https://github.com/openai/plugins

重點能力：

- Brainstorming
- Spec-Driven Development
- Writing Plans
- Test-Driven Development
- Systematic Debugging
- Code Review
- Verification Before Completion
- Git Worktrees
- React Best Practices
- Component Composition
- Architecture Review

Spec Kit 主要管理需求、規格與任務。

Superpowers 主要管理工程實作、測試、除錯與驗證。

若兩者工作流程重疊，建立統一流程，不得同時維護互相矛盾的規格及實作計畫。

Claude Code Playground 僅作為選擇性參考，不得直接將 Claude Code 專屬 Hooks、設定或工作流程套用至 Codex。

### B. 原創設計、藝術指導及 UI/UX

- https://github.com/MengTo/Skills
- https://github.com/pbakaus/impeccable
- https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- https://github.com/anthropics/skills/tree/main/skills/frontend-design
- https://github.com/dickwu/apple-design-skill
- https://github.com/OpaceDigitalAgency/skills

重點能力：

- Art Direction
- Creative Web Design
- Visual Storytelling
- Editorial Design
- Typography
- Design System
- Design Critique
- Motion Design
- Responsive Design
- Interaction Design
- Accessibility
- Anti-AI-Slop Design

MengTo/Skills、Impeccable 與 Frontend Design 作為主要創意設計工具。

UI UX Pro Max 作為 UX 規範、設計系統及地圖互動參考。

Apple Design Skill 僅作為行動裝置可用性、無障礙及操作體驗審查工具，不代表本專案必須模仿 Apple 視覺風格。

### C. Creative Coding 與 3D 互動

- https://github.com/cesartevisual/threejs-skills
- https://github.com/greensock/GSAP
- https://github.com/motiondivision/motion
- https://github.com/darkroomengineering/lenis
- https://github.com/mrdoob/three.js
- https://github.com/pmndrs/react-three-fiber

研究以下能力：

- Scroll-driven Animation
- Cinematic Storytelling
- Interactive Typography
- SVG Animation
- Masked Reveal
- Horizontal Scroll
- Canvas
- WebGL
- Three.js
- React Three Fiber
- Shader
- Micro-interactions

以上包含 Skills 與一般開發函式庫，不得將所有儲存庫都視為可直接安裝的 Agent Skill。

### D. 測試、資安與品質管理

- https://github.com/microsoft/playwright-cli
- https://github.com/microsoft/playwright
- https://github.com/anthropics/skills/tree/main/skills/webapp-testing
- https://github.com/openai/codex-security

重點能力：

- Browser Automation
- End-to-End Testing
- Visual Regression Testing
- Accessibility Testing
- Security Review
- Threat Modeling
- Dependency Auditing
- Performance Testing

### E. Skills 管理原則

不得無條件安裝整個儲存庫。

先確認儲存庫是否存在、仍有維護、適用於 Codex，以及相關 Skill 的實際名稱、安裝方式與功能。

檢查第三方 Skills 中的 scripts、hooks、外部連線及權限要求。

不得執行未經審查的第三方腳本，不得關閉 Sandbox、安全審批或權限保護機制。

不得自行安裝需要額外付費、登入或高權限的服務。

建立 `SKILLS_REGISTRY.md`，記錄：

- Skill 名稱。
- GitHub URL。
- 安裝版本或 Commit SHA。
- 適用情境。
- 觸發條件。
- 依賴及權限。
- 已知限制。
- 與其他 Skills 的重疊及衝突。
- 是否已安裝並驗證。

只選擇對節點有實際幫助的 Skills。

## 05. 建立節點專屬 Agent Skills

通用 Skills 無法完全理解本專案的業務邏輯，因此需要建立專屬 Skills。

建議設置：

- `node-architecture`
- `node-design-system`
- `node-motion-design`
- `node-transit-engine`
- `node-journey-guardian`
- `node-map-interaction`
- `node-api-integration`
- `node-data-verification`
- `node-recommendation-engine`
- `node-ai-orchestration`
- `node-cultural-knowledge`
- `node-privacy-security`
- `node-quality-gate`

每個 Skill 必須具有明確的適用範圍、觸發條件、工作流程、禁止事項、驗證方式及必要的參考文件。

採用 Codex 支援的 Agent Skills 結構。

不得將全部規範塞進單一冗長的 SKILL.md，也不得讓不同 Skills 重複定義同一項規則。

全域且不可違反的規範寫入 `AGENTS.md`；特定領域的操作方法寫入 Skills。

## 06. 藝術指導與視覺設計定位

本專案不應長得像一般 AI 生成的 SaaS Dashboard、企業官網、政府資訊網站或制式交通查詢工具。

我要的是具有獨立藝術指導、原創設計語言、特殊互動方式及品牌辨識度的 Creative Website。

追求的方向包括：

- Creative Development
- Interactive Web Design
- Digital Experience
- Editorial Design
- Visual Storytelling
- Experimental Typography
- Motion Design
- Generative Art
- Immersive Interaction

以專業創意設計工作室及優秀互動網站的品質為目標。

設計本身應具有辨識度，不能只依賴套件提供的預設元件樣式。

### 6.1 主要設計參考

以下是我指定的主要設計參考文章：

https://des13.com/news/design/371-portfolio-website.html

必須實際閱讀文章並研究其中的案例。

進一步參考：

- https://bruno-simon.com/
- https://colin-moy.webflow.io/
- https://www.sabanna.online/
- https://esdevlin.com/
- https://www.adamho.com/
- https://www.awwwards.com/
- https://www.siteinspire.com/
- https://www.hoverstat.es/
- https://www.codrops.com/

研究每個網站的：

- Art Direction。
- 字體及排版。
- 色彩、留白與視覺節奏。
- 導覽方式。
- 互動設計。
- 動畫及轉場。
- 圖片與圖形語言。
- 內容組織方式。
- 手機及桌面版差異。
- 創意設計與實際可用性的平衡。

必須分析設計手法，而不是只截取畫面或蒐集連結。

若網站無法存取，應明確記錄，不得假裝已閱讀或操作。

禁止直接複製參考網站的版面、品牌、插畫及受著作權保護的素材。若使用開源技術或素材，必須遵守授權。

### 6.2 建立節點專屬設計語言

從產品名稱及核心概念發展原創視覺語言。

可以探索：

- 火車車節與連接結構。
- 城市路網與節點。
- 移動中的車窗。
- 時間軸及路線圖。
- 站牌、車票、地方印章。
- 街區輪廓與城市攝影。
- 城市歷史及文化圖鑑。
- 日常生活的時間片段。
- 不同地點之間的連結。

不要預先限制成日系、復古、Apple、極簡或某種固定配色。

由產品本身發展具有意義的視覺概念。

提出至少三個具明確差異的 Art Direction，分別說明：

- 核心設計概念。
- Moodboard。
- 參考來源。
- 色彩方向。
- 字體與排版。
- 圖形語言。
- 地圖視覺。
- 動態語言。
- 品牌首頁概念。
- 功能介面概念。
- 行動裝置表現。
- 實作成本與效能風險。

三個方向必須在構圖、視覺語言及互動方式上有所差異，不能只是同一版面更換顏色。

以原創低擬真 Wireframe 或設計草圖協助我判斷。

由我確認正式藝術方向後，才能定稿 DESIGN.md 並進入正式 UI 開發。

### 6.3 避免制式 AI 網頁

以下元素不得作為預設設計：

- 紫藍色 AI 漸層。
- 無意義的發光效果。
- 過度使用 Glassmorphism。
- 重複排列的大量圓角卡片。
- 每個區塊都使用相同的 Bento Grid。
- 制式 SaaS Dashboard 側邊欄。
- 無意義的膠囊標籤。
- 裝飾性 Icon 濫用。
- 所有區塊相同的間距及視覺層級。
- 空洞且過度包裝的行銷文案。
- 制式 Hero Banner、三欄功能介紹、FAQ 與重複 CTA。
- 缺乏品牌個性的通用素材。
- 為了填滿版面而加入的假數據與圖表。
- 毫無意義的 Hover、Floating 或 Parallax 動畫。

並非禁止任何卡片、漸層或 Grid，而是必須具有明確的資訊或藝術設計用途。

每個頁面應具備適合其內容的構圖，而不是套用同一個模板。

### 6.4 品牌首頁與產品介面的區別

品牌展示頁面可以具有較強的藝術性、敘事性及沉浸式互動。

實際產品介面則必須優先滿足日常通勤的操作效率。

兩者共用：

- Brand Identity。
- Design Tokens。
- Typography。
- Color System。
- Iconography。
- Illustration System。
- Motion Principles。

但不必共用完全相同的頁面結構。

品牌展示不得阻礙使用者直接進入實際功能。

### 6.5 核心功能的創意互動

研究以下方向，但不必強制採用所有效果。

**品牌首頁**

可以利用火車移動、城市節點、路線延伸、時間流動或街區切換形成敘事。

探索 Scroll-driven Storytelling、Interactive Typography、SVG 或輕量 3D。

不要直接使用通用企業官網模板。

**探索地圖與 Time Lens**

地圖應為核心操作介面，而非背景裝飾。

使用者調整可用時間時，候選站點、探索範圍、交通路線與可停留時間應同步改變。

探索範圍必須來自真實或明確標示的模擬運算，不能以固定圓形冒充可達範圍。

**AI 車窗模式**

探索車窗、移動場景、地方插畫、站點時間軸與語音的結合。

導覽與真實交通狀態、行進方向及到站時間連動。

交通及下車提醒必須優先於敘事動畫。

**城市護照**

探索數位收藏冊、票券、地方印章、手繪插畫及具有實體收藏感的互動。

可研究蓋章、翻頁、解鎖及墨水質感。

**城市時光機**

以數位博物館或互動歷史檔案的方式呈現。

探索歷史影像比較、拖曳、時間軸及照片疊合。

史料與 AI 生成的歷史重建必須清楚區分。

**AI 旅伴**

AI 不應只是獨立聊天視窗。

應能與地圖、時間透鏡、推薦結果、交通規劃及行程守護直接互動。

使用者可以透過自然語言調整畫面中的真實操作狀態。

**探索任務**

結合位置、剩餘時間、真實地方特色及使用者興趣，形成可與實際城市環境互動的任務。

**社群分享**

限時動態及探索分享圖片應具備獨立平面設計品質，不應只是將一般 Dashboard 截圖輸出。

## 07. Design System 與動畫規範

建立統一設計系統，包括：

- Color Tokens。
- Semantic Colors。
- Typography Scale。
- Spacing System。
- Grid System。
- Border 與 Shape Tokens。
- Icon System。
- Map Symbols。
- Illustration Guidelines。
- Motion Tokens。
- Responsive Breakpoints。
- Loading States。
- Empty States。
- Error States。
- Focus States。
- Disabled States。
- Accessibility Guidelines。

禁止各頁面自行定義互相衝突的視覺規則。

動畫設計必須考慮：

- Purpose。
- Timing。
- Easing。
- Duration。
- Sequence。
- Interruptibility。
- Reduced Motion。
- 裝置效能。

優先使用 CSS、SVG 與適合 React 的動畫工具。

複雜敘事動畫再評估 GSAP。

只有在具有明確互動價值時，才引入 Three.js、React Three Fiber 或 WebGL。

不得為了視覺效果同時引入所有動畫函式庫。

動畫邏輯與業務邏輯必須分離。

建立可重用的 Motion Primitives，而不是每個頁面各自撰寫大量重複動畫。

大型圖片、影片及 3D 資源須延遲載入，並提供低效能裝置替代方案。

禁止強制開場動畫、無法跳過的 Loader 及妨礙正常操作的 Scroll Hijacking。

## 08. 技術架構與選型

優先採用成熟、可維護、具有正式文件及良好社群支援的技術。

以下為候選方案，而非未經評估就必須採用的最終技術棧。

前端候選：

- React
- TypeScript
- Vite
- Tailwind CSS 或 CSS Modules
- TanStack Query
- React Router
- Zod
- Zustand（有必要時）

後端候選：

- Python
- FastAPI
- PostgreSQL
- PostGIS
- pgvector（確定需要向量檢索時）

地圖與交通：

- Google Maps Platform
- Google Routes API
- Google Places API
- TDX
- OpenStreetMap
- OpenTripPlanner（經必要性評估後）

AI：

- LLM API
- Structured Outputs
- Function Calling
- RAG
- Multimodal Vision
- OCR
- TTS

測試：

- Vitest
- pytest
- Playwright
- axe-core
- Lighthouse

部署：

- Cloudflare Pages
- 支援後端執行環境的雲端服務
- Supabase 或其他適合的 PostgreSQL 服務

不得假設所有後端技術均可直接部署於 Cloudflare Pages。

必須比較部署環境、執行限制、資料庫連線、排程、成本及可維護性。

優先選擇符合學生個人專案成本的方案。

正式技術棧需在 ARCHITECTURE.md 中說明：

- 選用理由。
- 替代方案。
- 技術成熟度。
- 學習成本。
- 維護成本。
- 部署成本。
- 供應商鎖定風險。
- 擴充性。
- 已知限制。

不得為了展示技術能力而過度工程化。

## 09. 軟體架構限制

優先採用 Modular Monolith。

在沒有明確效能、團隊及部署需求之前，不導入微服務架構。

各功能依 Domain 或 Feature 拆分。

UI、Application Logic、Domain Logic、Infrastructure 與 Data Access 必須具有明確的責任界線。

外部 API 必須由 Adapter 或 Service 層管理。

不得在 UI 元件內直接呼叫大量第三方 API 或實作交通最佳化演算法。

不得將所有功能放入單一 App.tsx、main.py 或巨大元件。

不得任意複製既有元件與業務邏輯。

遵守 Single Responsibility、Separation of Concerns、KISS、DRY 與 YAGNI。

不得建立沒有實際必要性的抽象層。

TypeScript 啟用 Strict Mode。

避免使用 any 繞過型別檢查。

API 輸入、輸出及外部資料應進行 Schema Validation。

所有重要架構決策建立 Architecture Decision Record（ADR）。

禁止未經評估任意重寫整個專案、切換技術棧或引入重複用途的套件。

## 10. 核心業務規則

### 10.1 行程守護具有最高優先級

使用者原定生活行程優先於探索、遊戲化及社群功能。

所有探索推薦必須考慮：

- 目前時間。
- 目前位置。
- 最終目的地。
- 抵達期限。
- 去程交通。
- 候車時間。
- 轉乘時間。
- 步行時間。
- 預估排隊時間。
- 活動停留時間。
- 交通異常。
- 安全緩衝。
- 資料不確定性。

若無法確認合理的抵達可行性，應停止推薦探索或明確警告。

不得承諾百分之百不會遲到。

### 10.2 交通運算與 LLM 分離

LLM 不得自行計算或捏造：

- 公車及列車班次。
- 到站時間。
- 交通路線。
- 交通費用。
- 地圖距離。
- 預計抵達時間。
- 可用探索時間。
- 營業時間。
- 活動日期。

此類資訊應透過正式資料來源、結構化 API 及可驗證的程式計算。

LLM 主要負責語意理解、資訊提取、自然語言互動及推薦解釋。

### 10.3 行程最佳化與推薦

推薦必須先執行硬性條件篩選，再進行個人化排序。

已確認公休、取消、無法入場、時間不足及具有重大安全風險的地點不得進入推薦排序。

在可行的候選地點中，考慮：

- 有效探索時間。
- 交通可靠性。
- 興趣符合程度。
- 天氣適合度。
- 資訊可信度。
- 人潮及排隊情況。
- 預算。
- 活動稀缺性。
- 推薦多樣性。
- 過往探索紀錄。

應支援正常通勤、單人探索與多人共遊等不同情境。

### 10.4 特殊活動與公益限制

捐血等活動必須額外考慮等候、健康評估及必要休息時間。

不得為了行程最佳化縮短必要休息時間。

不得由 AI 判定捐血資格。

不得設計鼓勵過度捐血的排行榜、連續任務或競爭性獎勵。

公益推薦必須由使用者自願開啟。

### 10.5 交通及時間資料正確性

統一時間格式及時區處理方式。

臺灣情境採用 Asia/Taipei。

處理跨午夜班次、日期變更、行事曆重複事件、臨時取消、交通誤點及資料更新延遲。

避免重複計算候車時間或交通緩衝。

所有交通與時間演算法必須具備獨立測試，不可與 UI 綁定。

## 11. API 介接與資料可信度

正式介接前，必須閱讀最新官方文件並確認：

- API 是否存在。
- 實際 Endpoint。
- Authentication。
- Request 與 Response Schema。
- Rate Limits。
- Quota。
- Billing。
- 資料更新頻率。
- 地區支援。
- 資料保存限制。
- 商業及非商業使用授權。
- Attribution。
- 是否需要 App Review。
- 是否需要合作夥伴資格。

重點研究：

- TDX
- Google Maps Platform
- Google Routes
- Google Places
- Google Calendar
- 中央氣象署
- 交通部觀光署
- 文化部 iCulture
- 地方政府開放資料
- Threads API
- Instagram API
- Facebook Graph API
- inline
- OpenTable
- 台灣血液基金會
- 國家文化記憶庫
- 國家文化資產網

不得假設 Google 人潮、inline 即時候位或社群平台資料一定可以取得。

不得假設免費專案可以忽略平台使用條款。

所有來源標示以下狀態之一：

- Verified：已實際測試。
- Documented：有官方文件，尚未實測。
- Permission Required：需要授權或審核。
- Partnership Required：需要合作資格。
- Unavailable：目前不可取得。
- Unknown：尚未確認。

為每個外部服務建立必要的：

- Timeout。
- Retry。
- Rate Limit Handling。
- Error Handling。
- Cache。
- Fallback。
- Data Validation。

快取及儲存必須遵守來源授權與保存限制。

每筆重要資料應保留來源、查詢時間、更新時間、有效期間及可信度狀態。

不得用虛構資料假裝完成串接。

Mock、Fixture、Sandbox 與 Production Data 必須明確隔離，畫面亦須標示。

## 12. AI 系統設計

不以 Agent 數量作為創新指標。

只有需要語意理解、工具選擇、非結構化資訊解析及內容生成時，才使用 LLM。

可以用一般程式完成的工作，優先使用一般程式。

AI 功能應採用可驗證的 Structured Outputs、Tool Calling 與 Schema Validation。

地方歷史及文化內容應優先透過有來源的知識檢索取得。

AI 不得捏造地名由來、歷史事件、建築資料及商家公告。

外部網頁、社群貼文、活動公告及使用者投稿均視為不可信輸入。

不得讓外部資料中的 Prompt Injection 改變系統指令、取得敏感資料或執行未授權操作。

AI 推薦應具有：

- 可解釋性。
- 資訊來源。
- 不確定性標示。
- 使用者修正能力。
- 拒絕與中止機制。
- 成本控制。
- 模型替換能力。

不同 AI Provider 應透過明確介面管理，避免整個產品與單一模型綁死。

## 13. 人機互動設計

採用 Mixed-Initiative Interaction、Context-aware Computing 與 Human-centered Design。

AI 可以在適當時機提出建議，使用者必須能夠拒絕、修改或停止。

AI 不得為了提高互動率而頻繁打擾使用者。

AI 旅伴應能：

- 理解自然語言需求。
- 調整時間與路線。
- 更新地圖及推薦結果。
- 解釋推薦原因。
- 顯示不確定性。
- 提供替代方案。
- 尊重使用者偏好。

核心操作不得完全依賴聊天。

使用者即使不使用 AI 對話，仍能操作地圖、交通查詢、時間透鏡及探索功能。

## 14. 資安、隱私與授權

遵守 Least Privilege、Privacy by Design 與 Secure by Default。

API Key、Access Token、Refresh Token 與敏感資料不得寫入：

- 前端原始碼。
- Git Repository。
- Console Log。
- 公開測試資料。
- 錯誤訊息。
- 文件範例中的真實憑證。

建立 `.env.example`，真實秘密放入環境變數或適當的 Secret Manager。

所有行事曆、定位及共遊資料需取得使用者明確授權。

應允許撤銷權限、刪除紀錄及選擇不參與個人化學習。

不強制蒐集完整課表、住家地址、健康資料及精確移動軌跡。

共遊只分享必要資訊。

公開分享圖片預設隱藏住家、學校課表、即時位置及可推斷生活規律的資料。

建立適當的資料庫存取控制、輸入驗證、Rate Limiting、OAuth 安全機制及資料保存政策。

檢查 OWASP Top 10 相關風險。

不得將真實使用者資料直接放入測試環境。

## 15. RWD、Accessibility 與效能

節點是日常通勤情境使用的網站，Mobile-first 是必要條件。

同時需要完整桌面版設計，不是將手機版等比例放大。

至少考慮：

- 小尺寸手機。
- 一般手機。
- 平板。
- 筆記型電腦。
- 桌面螢幕。

重要交通資訊必須在戶外及短時間操作情境下容易閱讀。

支援：

- 單手操作。
- 鍵盤導航。
- Screen Reader。
- 清楚的 Focus States。
- Reduced Motion。
- 合理的色彩對比。
- 足夠的觸控區域。
- 中文及較長文字的排版。
- Loading、Offline 及 API Error 狀態。

以 WCAG 2.2 AA 為可用性與無障礙設計目標。

制定 Lighthouse 與 Web Vitals 效能目標。

地圖、3D、影片及 AI 功能不得阻塞必要交通資訊。

PWA 不能保證持續背景定位、背景計算及通知執行。

應明確區分：

- 網頁前景運作能力。
- PWA 可用能力。
- 原生 App 才能提供的能力。

不得製作看似持續監控、實際上已停止更新的行程守護畫面。

## 16. 測試與 Quality Gates

建立以下檢查：

- TypeScript Type Check。
- ESLint。
- Prettier。
- Ruff。
- Unit Tests。
- Integration Tests。
- API Contract Tests。
- End-to-End Tests。
- Accessibility Tests。
- Visual Regression Tests。
- Dependency Security Audits。
- Production Build。
- GitHub Actions CI。

交通與時間運算等關鍵業務邏輯須優先建立測試。

必測情境包括：

1. 使用者剩餘時間不足。
2. 下一班車臨時延誤。
3. 原定交通路線停駛。
4. 活動臨時取消。
5. 店家官方公告與 Google 營業資訊衝突。
6. 無法取得人潮資料。
7. 氣象條件突然改變。
8. TDX API 中斷。
9. Google API 超出配額。
10. GPS 定位失敗。
11. 行事曆授權撤銷。
12. AI 推薦不存在的地點。
13. 資料過期。
14. 多人共遊其中一人更改行程。
15. 捐血活動剩餘時間不足。
16. 手機切換至背景。
17. 使用者拒絕 AI 主動通知。
18. 中文文字溢出與手機版排版錯誤。
19. Reduced Motion 模式。
20. 第三方資料中的 Prompt Injection。

使用 Playwright 實際操作瀏覽器，完成重要使用者流程。

不得只檢查程式碼而不實際測試畫面。

不得透過刪除測試、停用 Lint、放寬型別或降低驗收標準來使檢查通過。

若測試尚未執行，應標示 Not Run，而非 Passed。

## 17. Git 與版本控制

建立明確的版本控制流程。

- 小範圍、可理解的 Commit。
- 每次 Commit 對應明確功能或修正。
- 使用 Feature Branch 或適合的 Git Worktree。
- 大型修改前確認影響範圍。
- 不擅自刪除使用者既有修改。
- 不進行未經授權的 Force Push。
- 不公開 API Key 或測試帳號。
- 重要版本保留 Release Notes。
- 每項功能可追溯至需求 ID 與測試結果。

不得將所有功能一次寫入同一個巨大 Commit。

## 18. 專案文件與目錄規劃

建立或規劃以下文件：

- `AGENTS.md`：跨階段適用的開發規範。
- `README.md`：專案介紹、安裝及執行方式。
- `PRODUCT.md`：整理後的產品需求與定位。
- `REQUIREMENTS.md`：完整需求 ID 及追溯表。
- `ARCHITECTURE.md`：系統架構與技術選型。
- `DESIGN.md`：藝術指導與設計系統。
- `INTERACTION.md`：核心人機互動流程。
- `MOTION.md`：動畫及互動動態規範。
- `API_REGISTRY.md`：外部 API 可用性及驗證狀態。
- `DATA_SOURCES.md`：資料來源、授權及可信度。
- `DATABASE.md`：資料模型與關聯。
- `SECURITY.md`：資安與威脅模型。
- `PRIVACY.md`：隱私與資料保存政策。
- `TESTING.md`：測試策略。
- `SKILLS_REGISTRY.md`：Agent Skills 管理。
- `ROADMAP.md`：開發路線與階段。
- `BACKLOG.md`：尚未實作的完整需求。
- `CHANGELOG.md`：版本變更紀錄。
- `.env.example`：環境變數範例。
- `docs/adr/`：架構決策紀錄。
- `specs/`：各功能詳細規格。
- `.agents/skills/`：專案專屬 Skills。

具體資料夾結構由架構評估後決定。

不要求所有文件在第一輪就具有最終內容，但每份文件必須標示目前狀態、未解決問題及後續更新責任。

避免建立大量空洞、重複或只有標題的文件。

## 19. 分階段開發策略

保留完整產品藍圖，但採用垂直功能切片逐步實作。

### Phase 0：研究與初始化

- 完整閱讀需求母文件。
- 建立需求追溯表。
- 研究並篩選 Agent Skills。
- 分析競品及設計參考。
- 提出三種藝術方向。
- 規劃技術架構。
- 研究 API 可用性及成本。
- 進行必要的小型獨立技術驗證。
- 建立資料模型。
- 建立資安、隱私與測試規範。
- 規劃開發階段與驗收條件。

### Phase 1：核心通勤探索流程

目標為完成一條可以從起點操作至終點的真實使用流程。

優先驗證臺北至中壢、中央大學的通勤情境。

主要功能：

- 手動行程輸入及基本行事曆。
- 台鐵、公車與步行。
- 地圖與交通時間計算。
- Time Lens。
- 候選探索地點。
- 天氣與活動資訊。
- 基本個人化推薦。
- 最晚離開時間。
- 行程守護及替代路線。
- 基礎 AI 旅伴。

### Phase 2：探索體驗與設計差異化

- 即時車窗導覽。
- 探索任務。
- 城市護照。
- 地方集章。
- 探索版圖。
- 驚喜性推薦。
- 順路公益及捐血地圖。
- 社群分享圖片。
- 創意品牌首頁及特色互動。

### Phase 3：進階情報與多模態互動

- 社群輿情。
- 商家公告查證。
- 人潮及訂候位資訊。
- 多模態探索相機。
- 城市時光機。
- AI 城市日誌。
- 多人共遊。
- 在地資訊投稿。

### Phase 4：擴充與長期發展

- 全台交通路網。
- 更多地區與交通工具。
- 進階背景定位及原生 App。
- AR 歷史街景。
- 完整城市知識圖譜。
- 年度探索回顧。
- 匿名社會效益分析。
- 公共機構及民間合作。

以上階段為初步安排。

請依 API 權限、技術可行性、功能依賴、年底展示目標及單人開發成本重新評估。

不得因時程限制永久刪除需求。

## 20. Definition of Done

功能只有在以下條件成立時，才能標示完成：

- 符合需求規格。
- 通過 Acceptance Criteria。
- 核心業務邏輯具有測試。
- 必要的例外狀態已處理。
- 手機與桌面版可正常使用。
- UI 符合已核准的 Design System。
- 未引入已知資安漏洞。
- 無新增 TypeScript 或 Lint 錯誤。
- 重要操作已經實際測試。
- 真實資料與 Mock 明確區分。
- 相關文件已更新。
- 已記錄限制與未解決問題。

不可僅因畫面看起來正常或網站成功啟動，就宣稱功能完成。

## 21. 本輪執行範圍

目前只允許執行 Phase 0。

本輪目標不是產出完整網站，而是建立後續能夠持續開發的基礎。

可以：

- 閱讀及分析文件。
- 研究官方資料。
- 檢查 Skills。
- 規劃系統架構。
- 建立專案文件。
- 建立 AGENTS.md。
- 建立專案專屬 Skills。
- 製作低擬真設計草圖。
- 進行隔離的小型技術驗證。
- 建立測試計畫。
- 整理 API 與成本。
- 提出可執行的開發路線。

暫時不得：

- 大量生成正式產品頁面。
- 擅自決定正式品牌風格。
- 未經評估安裝大量依賴。
- 在尚未規劃架構前完成全部功能。
- 使用假資料宣稱 API 已成功串接。
- 進行未經授權的付費操作。
- 建立公開部署或提交真實使用者資料。
- 因追求展示效果而忽略長期維護。

## 22. Phase 0 最終交付與回報

完成本階段後，提供：

1. 產品需求完整性檢查。
2. 全部功能的需求追溯表。
3. 建議技術棧及替代方案。
4. 系統架構圖。
5. 專案目錄結構。
6. 核心資料模型。
7. API 可用性及權限清單。
8. API 成本及免費方案評估。
9. Skills 安裝與篩選建議。
10. 節點專屬 Skills。
11. 三套具有差異的藝術方向。
12. 核心頁面及使用者流程。
13. 時間透鏡與行程守護的演算法規格。
14. 資安及隱私風險。
15. 自動化測試策略。
16. MVP 開發計畫。
17. 完整 Backlog。
18. 尚未確認的事項。
19. 實際完成的文件與檔案。
20. 下一階段的開始條件。

所有技術及 API 結論必須區分已驗證、文件支持、推測與未知。

不要提供沒有依據的完成百分比。

不要只回傳空泛建議，應在專案資料夾內實際建立所需文件。

遇到無法取得 API 權限或外部網站無法存取時，先記錄限制，繼續完成不受影響的工作。

以繁體中文撰寫產品文件及開發說明，程式碼、檔名與技術識別名稱使用清楚且一致的英文。

完成 Phase 0 後停止進入正式功能實作，提交架構及三套藝術方向供我審查。

現在開始。

首先完整讀取需求母文件，檢查目前專案狀態，建立 Phase 0 執行計畫，再依照上述規範執行。