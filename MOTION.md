# Motion System 草案

狀態：Phase 0 提案，待審查；2026-11-28（Asia/Taipei）。維護：專案負責人與後續開發代理。

動畫是狀態的視覺說明，交通真相由 domain 決定。共同 primitives：Reveal / RouteConnect / PanelTransition / StampConfirm / AlertInterrupt；不為每頁建立動畫框架。

| primitive | 用途 | 時間提案 | 中斷及 reduced motion |
|---|---|---|---|
| PanelTransition | 展開地點或來源 | 160–220ms ease-out | 新操作取代舊狀態；reduced即切換 |
| RouteConnect | 表達選取路段關係 | 240–400ms | 頁面不可等待線畫完才操作；reduced靜態路線 |
| StoryReveal | 選站切換敘事 | 240–360ms | 可跳過、不綁wheel；reduced更換文字 |
| StampConfirm | 已驗證收藏回饋 | 180–260ms | 取消動畫不取消收藏；reduced顯確認文字 |
| AlertInterrupt | 重要風險 | 0ms出現 | 同步停止語音/背景動畫，aria-live依優先級，不閃爍 |

token：instant=0ms、fast=120ms、standard=200ms、narrative=360ms；cubic-bezier(.2,.7,.2,1) 作起點，未經真機測不定稿。禁止所有元素同時fade-up、無意義浮動、強制橫向捲動、scroll hijack或必看loader。

工程：在 React effect cleanup 中取消 requestAnimationFrame、observer、event listener、Audio、timeline；GSAP context.revert 若採用。3D geometry/material/texture/render target 分別定義所有權並釋放，不 dispose 仍共用的 cache。

prefers-reduced-motion及使用者內建設定皆可停動態；Page visibility hidden 停非必要繪圖，resume 不補播一長串動畫；Save-Data 與裝置評估只用來降級，不做高風險 browser fingerprint。

測試：切頁20次後無持續增加listener/GPU資源；告警與停止操作可在任何動畫階段生效；鍵盤focus不因轉場丟失。正式框架尚未建立，以上狀態 Not Run。原型只使用簡短CSS過渡並支援reduced motion。

## Design Direction Update v2｜繪本互動

以 CSS／原創 SVG 與按需 Canvas 完成本輪，不導入 GSAP、Lenis、Three.js。角色問候只在主動點擊後 360ms 一次、安靜模式不動；不做閒置漂浮、呼吸循環或必看開場。章的取得由狀態決定，動畫只是確認。交通異常 0ms 顯示、角色退場，不先播情緒動畫。Reduced Motion 直接更新文字。

原型把 state／操作集中 prototype.js，視圖在 views.js，原創繪圖在 art.js，分享渲染在 share.js；與未來交通 domain 隔離。沒有持續 render loop。分享 Blob URL 在使用後釋放，離頁移除非必要動態。生命週期與低效能真機仍需正式實作時驗證，不能以目前靜態 SVG 宣稱所有裝置效能通過。
