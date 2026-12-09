import {icon} from './icons.js';
import {svg,skyline,cloud,image} from './art.js';
import {stations} from './local/domain.js';

// One station list for the whole passport: the stations a device check-in can actually collect.
const stops=stations.map(row=>({id:row.id,name:row.name.replace(/車站$/,'')}));
const stampArt={yingge:'stamp-0',zhongli:'stamp-1',taipei:'stamp-2'};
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
    <div class="record-line" style="--progress:${total?collected.size/total:0}">${stops.map(s=>`<button data-record="${s.id}" aria-label="${s.name}：${collected.has(s.id)?'已打卡':'尚未打卡'}" class="${collected.has(s.id)?'visited':''}"><i>${collected.has(s.id)?icon('check'):''}</i>${s.name}</button>`).join('')}</div></section>
    <section class="passport-band stamps"><h2>站點印章（${collected.size}）</h2><div class="four">${stops.map(s=>
        `<button data-record="${s.id}" aria-label="${s.name}印章：${collected.has(s.id)?'已解鎖':'尚未解鎖'}" class="stamp ${collected.has(s.id)?'':'locked'}">${collected.has(s.id)?image(stampArt[s.id])+'<b>'+s.name+'</b>':'?'}</button>`
    ).join('')}</div></section>
    <section class="passport-band badges"><h2>我的徽章（${complete.length}）</h2><div class="four">${[0,1,2].map(i=>
        `<button data-badge="${i}" class="badge-slot ${complete[i]?'':'locked'}">${complete[i]?image('badge-'+i):'?'}</button>`
    ).join('')}</div><img class="badges-buddy" src="assets/characters/yellow_star_companion/happy.png" alt=""></section>`;
}
export { passport };
