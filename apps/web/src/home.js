import {icon} from './icons.js';
// 今天：只有三件事——下一個行程與空檔、順路可去、三站紀念章。內容由 local/today.js 依本機資料填入；這裡沒有示例數字。
const arrow=`<span class="today-arrow">${icon('arrow')}</span>`;
const home=()=>`<section class="today-card today-hero" aria-labelledby="today-title">`
+`<p class="today-when">下一個行程</p><h2 id="today-title" class="today-title">還沒有行程</h2><p class="today-gap"></p>`
+`<button type="button" class="today-cta" data-home="trip"><span>匯入課表或行事曆</span>${arrow}</button>`
+`<img class="today-art" src="assets/empty/trip.webp" alt="" decoding="async"></section>`
+`<section class="today-picks" aria-labelledby="today-picks-title" hidden><div class="today-label"><h3 id="today-picks-title">順路可去</h3><button type="button" class="today-all" data-home="map">全部${arrow}</button></div><div class="today-pick-grid"></div></section>`
+`<button type="button" class="today-card today-stamp" data-action="passport"><span class="today-crew" aria-hidden="true">`
+['taoyuan','neili','zhongli'].map(id=>`<img data-crew="${id}" src="assets/taoyuan/mascots/${id}.webp" alt="">`).join('')
+`</span><span class="today-stamp-text"><b>桃園三站<br>紀念章</b><small data-stamp-count>還沒有打卡</small></span><span class="today-round">${icon('arrow')}</span></button>`;
export {home};
