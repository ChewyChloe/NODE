import {calendarWindow} from '../core/calendar-import.js';
import {calendarPlanFor} from '../core/calendar-view.js';
import {loadPlaceData} from '../repository.js';
import {surroundingPlaces} from '../core/local-places.js';
import {rankForProfile} from '../core/recommendation-view.js';
import {loadTaoyuanStories,storyForPlace,storyArt,TAOYUAN_STATIONS} from '../core/taoyuan.js';
import {localDay} from './domain.js';
import {node} from './ui.js';
import {placeTone} from '../core/place-ui.js';

const NAMES={taoyuan:'桃園',neili:'內壢',zhongli:'中壢'};
const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const weekday=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',weekday:'short'});

/** 行程地點對到三站之一。中央大學沒有車站，從中壢站轉乘，所以列中壢站附近並註明。 */
export function destinationStation(text=''){
    const hit=TAOYUAN_STATIONS.find(id=>text.includes(NAMES[id]));
    if(hit)return {station:hit,via:false};
    if(/中央大學|中大/.test(text))return {station:'zhongli',via:true};
    return null;
}
export function gapText(minutes){
    if(minutes===null)return null;
    const h=Math.floor(minutes/60),m=minutes%60;
    return (h?h+' 小時':'')+(h&&m?' ':'')+(m||!h?m+' 分':'');
}
/** 三站各自是否有裝置定位的車站打卡；只算真實打卡。 */
export function stationCheckins(visits){
    return new Set(visits.filter(row=>row.origin==='device'&&row.kind==='visit'&&TAOYUAN_STATIONS.includes(row.station)).map(row=>row.station));
}
/** 順路可去：目的地車站步行距離由近到遠；沒有目的地時三站各取一處有插畫的地點。 */
export function pickPlaces(catalog,dest,limit=3){
    if(dest){
        return surroundingPlaces(catalog,dest.station).filter(row=>row.walking&&row.openState!=='closed')
            .sort((a,b)=>a.walking.seconds-b.walking.seconds).slice(0,limit);
    }
    return TAOYUAN_STATIONS.map(station=>catalog.places.find(row=>row.station===station&&row.storyId)).filter(Boolean).slice(0,limit);
}

export function today(parent,ctx,recommendHome){
    const {data,ui,go}=ctx;
    const day=localDay();
    const upcoming=calendarWindow(data);
    const hero=parent.querySelector('.today-hero');
    const cta=hero.querySelector('[data-home=trip]');
    let dest=null;
    if(upcoming){
        const {next,freeMinutes}=upcoming;
        const date=next.occurrence===day?'今天':next.occurrence.slice(5).replace('-','/')+'（'+weekday.format(new Date(next.occurrence+'T12:00:00+08:00')).replace('週','')+'）';
        hero.querySelector('.today-when').textContent='下一個行程・'+date+' '+next.time;
        hero.querySelector('.today-title').textContent=next.title;
        const gap=hero.querySelector('.today-gap');
        const meta=node('span',next.location??'',hero,'today-meta');
        gap.after(meta);
        const pending=()=>{gap.textContent='交通時間計算中…';};
        const unknown=extra=>{gap.textContent='空檔待確認';meta.textContent=[next.location,extra].filter(Boolean).join('・');};
        cta.querySelector('span').textContent='看順路去哪';
        hero.querySelector('.today-art').src='assets/taoyuan/train.webp';
        hero.classList.add('has-trip');
        dest=destinationStation(next.location??'');
        cta.addEventListener('click',()=>{ui.calendarPlan=calendarPlanFor(upcoming,data.profile);go('plan');});
        if(freeMinutes===null)unknown('前一個行程沒有結束時間');
        else if(!recommendHome||ui.demoWorkspace||!navigator.onLine)unknown('交通時間待確認');
        else{
            pending();
            recommendHome(upcoming).then(current=>{
                if(!hero.isConnected)return;
                if(current?.reason==='origin'){
                    unknown('先設定出發地，才能扣掉交通時間');
                    const set=node('button','設定出發地',hero,'today-link');set.type='button';
                    set.addEventListener('click',()=>go('local-settings'));
                    meta.after(set);
                    return;
                }
                const result=current?.result;
                if(!result){unknown('交通時間待確認');return;}
                if(result.status==='infeasible'){gap.textContent='依班表已趕不上';meta.textContent=[next.location,result.reason].filter(Boolean).join('・');return;}
                if(!result.baseline||!Number.isFinite(result.latestDepart)){unknown('交通時間待確認');return;}
                const left=Math.max(0,Math.floor((result.latestDepart-Date.now())/60000));
                gap.textContent='';
                gap.append('扣掉交通，還有 ');node('b',gapText(left),gap);
                meta.textContent=[next.location,'最晚 '+clock.format(result.latestDepart)+' 出發'+(result.source==='scheduled'?'（依班表）':'')].filter(Boolean).join('・');
                const best=rankForProfile(result,data,{weather:current.weather}).ranked[0];
                if(best)node('p','可順路去 '+best.title+'・停 '+Math.floor(best.visitSeconds/60)+' 分，最晚 '+clock.format(best.leaveBy)+' 離開',hero,'today-suggest');
            }).catch(()=>unknown('交通時間待確認'));
        }
    }else cta.addEventListener('click',()=>go('local-calendar-import'));

    const picks=parent.querySelector('.today-picks');
    picks.querySelector('[data-home=map]').addEventListener('click',()=>{if(dest)ui.placeStation=dest.station;go('map');});
    Promise.all([loadPlaceData(),loadTaoyuanStories().catch(()=>null)]).then(([catalog,stories])=>{
        if(!picks.isConnected)return;
        const rows=pickPlaces(catalog,dest);
        if(!rows.length)return;
        picks.querySelector('h3').textContent=dest?(dest.via?'中壢站轉乘時可去':'順路可去'):'沿線精選';
        const grid=picks.querySelector('.today-pick-grid');
        for(const row of rows){
            const tile=node('button',null,grid,'today-pick is-'+row.station);
            tile.type='button';
            const art=stories&&(storyArt(storyForPlace(stories,row.id))??storyArt(stories.stories.find(s=>s.id===row.storyId)));
            if(art){tile.style.setProperty('--tone',placeTone(art.src));const img=node('img',null,tile);img.src=art.src;img.alt='';img.decoding='async';}
            else node('span',null,tile,'today-pick-blank');
            node('strong',row.name,tile);
            const meta=[row.walking?'步行 '+Math.max(1,Math.round(row.walking.seconds/60))+' 分':NAMES[row.station]+'站',row.price===0?'免費':null].filter(Boolean).join('・');
            node('small',meta,tile);
            tile.addEventListener('click',()=>{ui.placeStation=row.station;ui.focusPlace=row.id;go('map');});
        }
        picks.hidden=false;
    }).catch(()=>{});

    const done=stationCheckins(data.visits);
    for(const img of parent.querySelectorAll('[data-crew]'))img.classList.toggle('is-off',!done.has(img.dataset.crew));
    parent.querySelector('[data-stamp-count]').textContent=done.size?'已打卡 '+done.size+' / 3 站':'到三站定位打卡就能拿到';
}
