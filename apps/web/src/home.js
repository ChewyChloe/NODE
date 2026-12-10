import {icon} from './icons.js';
import {svg,cloud,skyline} from './art.js';
import {glyph} from './core/place-ui.js';
// 今天：依 1-1 參考圖排版。數值由 local/today.js 依本機資料填入，這裡沒有示例數字。
const quick=[['places','pin','探索地點'],['camera','camera','探索相機'],['group','users','和朋友一起'],['favorites','bookmark','我的收藏']];
const home = () => `<section class="greeting home-hero"><div class="home-hero-bg" aria-hidden="true">${svg(skyline,'0 0 340 200','home-skyline')}${svg(cloud(4,4,1.1),'0 0 70 40','home-cloud')}</div><div class="art home-companion" data-companion><button type="button" data-companion-tap><img alt="" data-companion-image></button><span class="companion-sr" aria-live="polite" data-companion-copy></span></div><h2>嗨！今天想<br>探索哪個節點？</h2><p></p></section>`
+`<div class="conditions"><button type="button" class="pill weather" data-action="conditions" aria-haspopup="dialog">${svg(cloud(1,0,1), '0 0 62 30','cloud-icon')}<span><small>天氣</small><b data-condition="weather">待確認</b></span></button><button type="button" class="pill lime" data-action="conditions" aria-haspopup="dialog">${icon('train')}<span><small>交通狀態</small><b data-condition="rail">待確認</b></span></button></div>`
+`<section class="poster wide home-feature"><img class="art" src="assets/taoyuan/prints/05-neili-village.webp" alt="" decoding="async"><div class="poster-copy"><b>沿線地方精選</b><h2>內壢</h2><p>內壢庄・文化公園</p><button type="button" class="dark" data-home="neili">看更多 →</button></div></section>`
+`<div class="home-tiles"><section class="home-next"><div class="home-next-head"><b>下一個行程</b><span class="home-next-icon">${glyph('cal')}</span></div><strong data-design-object="next-calendar-event">尚無行程</strong><p class="home-next-sub">設定出發行程吧～</p><button type="button" class="home-next-cta" data-home="trip">${glyph('plus')}<span>設定行程</span></button></section>`
+`<section class="home-month"><button type="button" class="home-month-count" data-action="passport"><span class="home-next-head"><b>本月探索</b><img class="home-month-art" src="assets/characters/yellow_star_companion/happy.png" alt=""></span><strong><span data-design-object="monthly-station-number">0</span><small> / <span data-design-object="monthly-station-total">3</span> 站</small></strong></button><div class="home-month-stations" role="group" aria-label="本月各站打卡"></div><p class="home-month-empty">記得到站打卡～</p></section></div>`
+`<section class="home-quick"><h3>快速開始</h3><div class="home-quick-grid">${quick.map(([id,g,label])=>`<button type="button" data-home="${id}"><span>${glyph(g)}</span>${label}</button>`).join('')}</div></section>`;

export { home };
