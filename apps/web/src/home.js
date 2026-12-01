import {icon} from './icons.js';
import {svg,cloud,blob,starArt} from './art.js';
import {pill,poster} from './components.js';
const home = ({catalog:{snapshot}}) => `<section class="greeting"><div class="art home-companion" data-companion><button type="button" data-companion-tap><img alt="" data-companion-image></button><span class="companion-sr" aria-live="polite" data-companion-copy></span></div><h2>嗨！今天想<br>探索哪個節點？</h2><p>${snapshot.date}</p></section><div class="conditions"><span class="pill weather">${svg(cloud(1,0,1), '0 0 62 30','cloud-icon')}${snapshot.weather}</span>${pill('train',snapshot.journey.transit,'lime')}</div>${poster(true)}<div class="twocol home-cards"><button data-action="schedule"><b>下一個行程</b><span class="bubble">${icon('cal')}</span><strong>${snapshot.journey.time}</strong><p>${snapshot.journey.title}</p>${blob()}</button><button data-action="passport"><b>本月探索</b><span class="bubble lime">${icon('flag')}</span><strong>${snapshot.progress.current}/${snapshot.progress.total}</strong><progress value="${snapshot.progress.current}" max="${snapshot.progress.total}" aria-label="本月探索"></progress>${starArt}</button></div>`;

export { home };
