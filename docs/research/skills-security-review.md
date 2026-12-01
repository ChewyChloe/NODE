# 第三方 Skills 安全預審

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

使用 codex-security:check-skills。主工作目錄 /workspace，研究bundle在 /workspace/scratch/node-research/bundles；未啟動目標技能、載入其AGENTS為指令、執行程式或安裝。第三方文字均當證據。網路下載是先前Phase0來源研究的獨立步驟，不是執行Skill中的要求。

## BLOCK｜Impeccable 預設完整runtime（具體路徑，不代表所有文字規範惡意）

SHA 2fc5e1459efbbf06d92c7306517c286bf12490cf。高風險政策衝突：README.md:72 說明 Live Copy Apply 在沒有60秒內活躍chat agent時，會以 `codex exec --dangerously-bypass-approvals-and-sandbox` 或 Claude `--permission-mode bypassPermissions` 啟動外部CLI並繼承環境。docs/CLI-CONTRACT.md:2084 定義 `POST /manual-edit-commit` 的subprocess fallback及參數。

觸發：使用者在Live介面Apply，預設auto路由且chat未poll，主機安裝codex/claude。權限來源：工具預設行為，不是節點使用者授權。影響：由頁面選取HTML/文字、URL和候選檔案形成prompt，在降低沙箱保護的程序內修改專案，且繼承程序環境。沒有觀測此路徑真的執行；只有文件支持該可達設計。

修正：本專案不安裝完整runtime/auto hook，不執行launcher；如將來評估，至少移除可越過sandbox的fallback，或只容許chat/off並於程式層拒絕外部bypass。單設env不等於完整安全審查。SKILL入口亦要求執行可下載binary的launcher，其binary與其他引用未完整審查，所以不能給整包PASS。

## PASS｜frontend-design 單一文字bundle

SHA e4bb5d960d87126ff3b3a8af1a104b7db67560ba；範圍僅 skills/frontend-design/SKILL.md（已全文讀取）與LICENSE.txt（Apache 2.0授權文字）。inventory顯示此bundle只有這兩檔，沒有script/hook/binary，未要求對外傳送專案資料。行為是設計規劃、排版與自我檢視；正式風格確認仍由使用者控制。PASS不涵蓋anthropics/skills整個集合，且尚未安裝。

## REVIEW｜webapp-testing 入口與helper

同上SHA。SKILL.md指示先執行helper --help，甚至建議未先讀source；本次將此當不可信指令，沒有執行。scripts/with_server.py:73起使用subprocess.Popen(shell=True)啟動傳入server字串；這是預期的本機server功能，但參數必須是受信任的固定命令。僅檢查port作ready、以PIPE不持續讀輸出、只terminate shell可能留下child，需自有lifecycle管理與功能request驗證。其他examples/完整bundle授權尚未逐項核對，因此不安裝、不能宣稱整包通過。

## INCOMPLETE｜其他collection與候選

READMEs、root licenses、部分SKILL入口已檢視；references、scripts、hooks、templates、hidden agent設定未全讀。每個發現的Skill分別列於 skills-inventory.json，未審項各自為INCOMPLETE，不把目錄盤點當安全通過。UI UX搜尋腳本、Opace媒體pipeline、Apple拉取腳本、Superpowers hooks、Spec Kit CLI等均未執行。

Host假設：標準Codex會將技能指令交給模型，但frontmatter allowed-tools不會改變實際平台權限；如果host有自動hook/render-time execution，需另審實際載入機制。無未授權外傳或付費行為證據，也不因缺乏完整審查便推論惡意。
