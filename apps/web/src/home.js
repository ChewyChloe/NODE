import {icon} from './icons.js';
import {svg,cloud,blob,starArt} from './art.js';
import {pill,poster} from './components.js';
const home = () => `<section class="greeting"><div class="art home-companion" data-companion><button type="button" data-companion-tap><img alt="" data-companion-image></button><span class="companion-sr" aria-live="polite" data-companion-copy></span></div><h2>嗨！今天想<br>探索哪個節點？</h2><p></p></section><div class="conditions"><span class="pill weather">${svg(cloud(1,0,1), '0 0 62 30','cloud-icon')}天氣待確認</span>${pill('train','交通狀態待確認','lime')}</div>${poster(true)}<div class="twocol home-cards"><button data-action="schedule"><b>下一個行程</b><span class="bubble">${icon('cal')}</span><strong data-design-object="next-calendar-event">尚無行程</strong><p>設定或匯入行事曆</p>${blob()}</button><button data-action="passport"><b>本月探索</b><span class="bubble lime">${icon('flag')}</span><strong data-design-object="monthly-station-count"><span data-design-object="monthly-station-number">0</span> 站</strong><progress value="0" max="1" aria-label="本月探索"></progress>${starArt}</button></div>`;

export { home };
