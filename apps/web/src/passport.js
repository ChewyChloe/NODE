import {icon} from './icons.js';
import {svg,skyline,cloud,image} from './art.js';

export const passportStops=['臺北','鶯歌','山佳','鳳鳴','中壢'];
const stationIds=['taipei','yingge','shanjia','fengming','zhongli'];
const stats=[['pin','已收集站點','lime'],['task','完成任務','rose'],['star','獲得徽章','yellow']];
const book = () => `<div class="passport-art">${image('passport-book')}</div>`;
function passport({passportState}) {
    const {collected,total,complete}=passportState;
    const values=[collected.size+'/'+total,complete.length,complete.length];
    return `<p class="passport-intro">走過的站點、收集的風景，都會變成這本旅途護照</p>
    <div class="twocol passport-top">${book()}<div class="stats">${stats.map(([key,label,color],i)=>
        `<button data-action="stat-${key}"><span class="stat-icon ${color}">${icon(key)}</span><span>${label}<strong data-design-object="passport-stat-${key}">${values[i]}</strong></span></button>`
    ).join('')}</div></div>
    <section class="passport-band records"><h2>沿線紀錄</h2>${svg(skyline+cloud(20,62,.7)+cloud(101,40,.7))}
    <div class="record-line">${passportStops.map((s,i)=>`<button data-record="${stationIds[i]}" class="${collected.has(stationIds[i])?'visited':''}"><i>${collected.has(stationIds[i])?'✓':''}</i>${s}</button>`).join('')}</div></section>
    <section class="passport-band stamps"><h2>站點印章</h2><div class="four">${[1,0,4,3].map((i,n)=>
        `<button data-record="${stationIds[i]}" aria-label="${passportStops[i]}印章" class="stamp ${collected.has(stationIds[i])?'':'locked'}">${collected.has(stationIds[i])?image('stamp-'+n)+'<b>'+passportStops[i]+'</b>':'?'}</button>`
    ).join('')}</div></section>
    <section class="passport-band badges"><h2>我的徽章</h2><div class="four">${[0,1,2,3].map(i=>
        `<button class="badge badge-${complete[i]?i%3:3}" data-badge="${i}">${complete[i]?image('badge-'+i%3):'+'}</button>`
    ).join('')}</div></section>`;
}
export { passport };
