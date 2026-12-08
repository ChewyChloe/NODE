import {icon} from './icons.js';
import {svg,cloud} from './art.js';
import {poster} from './components.js';
import {glyph} from './core/place-ui.js';
// Layout follows the approved 1-1 今天 mockup. Values are filled from local data in session.enhance; nothing here is a sample number.
const quick=[['places','pin','探索地點'],['camera','camera','探索相機'],['group','users','和朋友一起'],['favorites','bookmark','我的收藏']];
const home = () => `<section class="greeting"><div class="art home-companion" data-companion><button type="button" data-companion-tap><img alt="" data-companion-image></button><span class="companion-sr" aria-live="polite" data-companion-copy></span></div><h2>嗨！今天<br>要去哪裡探索？</h2><p></p></section>`
+`<section class="home-next"><div class="home-next-head"><span class="home-next-icon">${glyph('cal')}</span><b>下一趟行程</b></div><strong data-design-object="next-calendar-event">尚無行程</strong><p class="home-next-sub">設定出發與到達，開始探索吧！</p><button type="button" class="home-next-cta" data-home="trip">${glyph('plus')}<span>設定行程</span></button></section>`
+`<div class="conditions"><button type="button" class="pill weather" data-action="conditions" aria-haspopup="dialog">${svg(cloud(1,0,1), '0 0 62 30','cloud-icon')}<span><small>天氣</small>待確認</span></button><button type="button" class="pill lime" data-action="conditions" aria-haspopup="dialog">${icon('train')}<span><small>交通狀態</small>待確認</span></button></div>`
+`${poster(true)}`
+`<section class="home-month"><button type="button" class="home-month-count" data-action="passport"><span class="home-month-icon">${glyph('pin')}</span><span><small>本月探索</small><strong><span data-design-object="monthly-station-number">0</span> 站</strong></span></button><div class="home-month-stations"></div></section>`
+`<section class="home-quick"><h3>快速開始</h3><div class="home-quick-grid">${quick.map(([id,g,label])=>`<button type="button" data-home="${id}"><span>${glyph(g)}</span>${label}</button>`).join('')}</div></section>`;

export { home };
