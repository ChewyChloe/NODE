# Skills 篩選與管理登錄

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

研究快照不等於安裝。下列SHA是讀取時的Git HEAD，並非承諾最新版。11個候選集合clone在 /workspace/scratch/node-research/bundles，位於專案技能發現路徑之外；沒有執行第三方腳本、安裝器、hooks或二進位。

| 專案與URL | 類型／實際名稱 | 固定HEAD與維護觀測 | 選擇、依賴與權限 | 重疊與限制 |
|---|---|---|---|---|
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 設計runtime與技能：impeccable；critique/polish是子命令而非本快照獨立Skill | `2fc5e1459efbbf06d92c7306517c286bf12490cf`；2026-11-26T02:23:55+01:00 | BLOCK整套預設runtime採用：Live Copy fallback可bypass sandbox；未執行 | 與自有DESIGN/PRODUCT衝突時不得覆寫；不因其設計價值降低審查 |
| [OpaceDigitalAgency/skills](https://github.com/OpaceDigitalAgency/skills) | 電影式設計技能：ai-ui-ux-motion-engine | `7ac89f9ac08da9dc2f95ec5a6c39cc30550e5f44`；2026-07-27T18:00:39+01:00 | MIT；入口可讀，但媒體腳本/子參考未完整審查；未安裝 | 不引入付費生成或默認subagents；只在功能有電影式價值時評估 |
| [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | React renderer函式庫：@react-three/fiber，不是Agent Skill | `d74622ea8ed717f7212d7e19d65ff3e325508389`；未查提交日期；HEAD讀取成功不足以證明積極維護 | readme.md小寫可讀；MIT；README指React18↔fiber8、React19↔fiber9，仍需實測 | 不與另一Three renderer同時擁有canvas；版本必成對 |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 技能集合：vercel-react-best-practices、vercel-composition-patterns | `5a37a6329fbad3666c3207392a6a7c0110e92efb`；2026-11-20T11:19:46-08:00 | 候選P1使用；SKILL標示MIT；rules/AGENTS尚未逐條審查 | Next.js專屬建議不自動套到Vite；React版本特性需核對 |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 資料搜尋與技能：ui-ux-pro-max，.claude/skills/ui-ux-pro-max/SKILL.md | `11ca2b3bdd555649f278ee348c32a9302b24dcf1`；2026-11-27T14:07:41+07:00 | Codex CLI安裝有文件；search.py與資料引用未完整審，未安裝 | 用作UX/地圖可及性檢查，不用資料庫style代替品牌決策 |
| [obra/superpowers](https://github.com/obra/superpowers) | 流程 Skills 集合：brainstorming、writing-plans、test-driven-development、systematic-debugging、verification-before-completion | `22f0b463e7a5e579904dd6211a520321035526f7`；2026-11-03T14:17:07-08:00 | 建議僅按需選取文字流程；未安裝。Codex plugin manifest存在；全套hooks與腳本未審 | 與Spec Kit重疊：specs為唯一規格來源，不另建平行計畫；worktree非預設 |
| [anthropics/claude-code-playground](https://github.com/anthropics/claude-code-playground) | Claude範例：選擇性參考，非Codex配置 | `569c5283d9a0a7ee7938df85bb32e4f48cbb8c86`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README/授權可取得；未讀所有hook，不移植Claude設定 | 不與Codex原生權限或工作流程混用 |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 開發函式庫：Three.js，不是Agent Skill | `c3c69abae1440acff276409de4544e2b943fe789`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README/MIT可讀；未安裝 | 只在原創空間操作必要時引入；需資源清理與靜態fallback |
| [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) | 開發函式庫：Lenis，不是Agent Skill | `6a4d3877a4e531bc7042d559c676a3d36cf043ae`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README/MIT可讀；未安裝 | 目前不用smooth-scroll；不得阻礙原生scroll與鍵盤 |
| [MengTo/Skills](https://github.com/MengTo/Skills) | 創意技能集合：design-first-ui-prompting；其他插畫/GSAP待評估 | `f8c8cb84e456ab9ee2b8f9af902d3307684b2499`；2026-11-28T15:24:13+08:00 | 單一prompting文件已讀，MIT root；其他217項不自動採用 | 單文件參考可用；禁止用複製參考資產方式重建網站 |
| [github/spec-kit](https://github.com/github/spec-kit) | 規格管理工具：Specify CLI / templates，不把CLI當Skill | `f2010547121b3351e4923fe467205079e4593a32`；2026-11-25T13:16:57-06:00 | README與MIT可讀；CLI/模板會寫檔，未執行init | 只管理spec/tasks；與superpowers共用同一規格與驗收 |
| [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) | CLI與技能：playwright-cli | `dc5f4d5616ab5a28ded12fd7101a4d49bd59a820`；2026-11-24T20:31:21Z | SKILL有allowed-tools宣告，不代表平台授權；未安裝CLI | 本機已有Python Playwright，直接使用現有環境，不必CLI |
| [microsoft/playwright](https://github.com/microsoft/playwright) | 測試函式庫：Playwright，不是Agent Skill | `a804c193562095b0da20e5d4679fa87e4c8e5563`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README/Apache可讀；現有Python套件和Chromium可用 | 用顯式UI狀態等待，不以open port代表通過 |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 開發函式庫：Motion，不是Agent Skill | `6390e6d2ddde40128258aaa0499587505f008f1e`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README/ MIT LICENSE.md可讀；未安裝 | component狀態動畫候選；CSS足夠時不用 |
| [greensock/GSAP](https://github.com/greensock/GSAP) | 開發函式庫：GSAP，不是Agent Skill | `5e6c35ff8eedea12d4f229129def635277d8b0f2`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README可讀；標準LICENSE檔探測未找到，授權Unknown；未安裝 | 若需要複雜敘事再核對license，與Motion不重複負責同一timeline |
| [anthropics/skills](https://github.com/anthropics/skills) | 技能集合：frontend-design；webapp-testing | `e4bb5d960d87126ff3b3a8af1a104b7db67560ba`；2026-11-16T09:22:47-05:00 | frontend-design兩檔文字包PASS；webapp-testing含shell helper需REVIEW；都未安裝 | frontend-design不能越過本專案品牌確認；testing不盲等networkidle |
| [openai/codex-security](https://github.com/openai/codex-security) | 安全工具與工作流程：Codex Security | `256cddf5eb503a8e34b991c86265ec85776a9b07`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README/Apache可讀，環境已有security plugin；未安裝CLI或登入 | 本輪不把文件研究稱security scan；掃描需代碼與範圍 |
| [openai/plugins](https://github.com/openai/plugins) | Codex plugin範例集合：plugin.json / skills / hooks / MCP分層 | `981b02c0c44058b595f3b4180002c3ae3c806d40`；未查提交日期；HEAD讀取成功不足以證明積極維護 | README可讀；個別plugin授權/權限未審，不整包安裝 | 只作結構參考，不自動啟用外部app或部署 |
| [cesartevisual/threejs-skills](https://github.com/cesartevisual/threejs-skills) | 3D技能集合：threejs-performance、threejs-accessibility、threejs-r3f | `84f9bcb4bea1f7a28d57fe7f0af78f7f9c3dc467`；2026-09-10T16:53:33-06:00 | MIT，Agent Skills格式/Codex說明；只有入口抽查，未安裝 | 方向A確定且POC必要才用；不得為Skill而加3D |
| [dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill) | 設計審查技能：apple-design | `ab027f02f51572fcf494cbc182dd26b888a1d2bd`；2026-11-27T11:55:56-05:00 | MIT僅自有內容；Apple原文另有權利；pull-hig腳本未執行 | 只作行動可用性審查，非Apple風格指令；不盲信跨平台/裝置假設 |

## 安裝與相容性邊界

原始README/授權快照見 docs/research/readme-observations.json、repository-evidence.json。沒有執行README中的npx、npm -g、uvx、curl|sh或plugin安裝命令。Codex支援的資料夾結構不代表hooks/CLI可安全執行。

安裝建議：先固定到表中審查SHA，在隔離資料夾取得單一Skill及所有引用檔，核對授權並逐檔審查後，才手動複製到 .agents/skills/<name>；保留LICENSE和來源，不能只複製SKILL.md而遺失規則。不要執行集合的全域安裝器。外部授權與scripts不完整時維持Not Installed。

統一工作流：specs/<domain或feature>.md存需求/驗收，implementation task附同一ID；工程方法可借superpowers但不生成第二套相互矛盾的計畫。自有AGENTS.md為跨領域規則；專屬Skills只描述操作。

check-skills結果詳見 docs/research/skills-security-review.md。除frontend-design的兩檔文字範圍外，沒有對所有集合給PASS；完整collection清單含未審項見 skills-inventory.json。所有第三方Skills均Not Installed、host觸發Not Verified。

## 專案專屬Skills

13個原創專屬Skill已建立於 .agents/skills/，無script/hook、無外部連線、自動部署或安裝要求。驗證僅包含frontmatter、引用存在與結構一致性；Codex重新載入後的自動觸發尚未測試。

- `node-architecture`：架構變更、跨模組依賴或新增基礎設施時使用。 主文件 `ARCHITECTURE.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-design-system`：新增頁面、設計Tokens、品牌資產或設計審查時使用。 主文件 `DESIGN.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-motion-design`：新增動畫、語音協調、scroll敘事或3D生命週期時使用。 主文件 `MOTION.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-transit-engine`：交通路線、班次、跨午夜、候車或可達時間計算時使用。 主文件 `specs/time-lens-guardian.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-journey-guardian`：最晚離開、倒數、通知、背景/前景狀態與行程重算時使用。 主文件 `specs/time-lens-guardian.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-map-interaction`：地圖、Time Lens控制、marker/list同步與位置互動時使用。 主文件 `INTERACTION.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-api-integration`：新增或更新外部API adapter、OAuth或provider時使用。 主文件 `API_REGISTRY.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-data-verification`：資訊衝突、營業公告、活動日期或可信度判定時使用。 主文件 `DATA_SOURCES.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-recommendation-engine`：候選篩選、個人化排序、驚喜推薦與回饋學習時使用。 主文件 `specs/ai.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-ai-orchestration`：語意理解、tool calling、OCR、TTS或LLM provider變更時使用。 主文件 `specs/ai.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-cultural-knowledge`：文化故事、車窗導覽、歷史比較、任務或知識邊關係時使用。 主文件 `specs/culture.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-privacy-security`：敏感資料、授權、共遊分享、上傳或資料保存變更時使用。 主文件 `SECURITY.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。

- `node-quality-gate`：宣稱功能完成、準備合併、交付或發布前使用。 主文件 `TESTING.md`；已建立、frontmatter/引用結構檢查Passed，host自動觸發Not Verified。
