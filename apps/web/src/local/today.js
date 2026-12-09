import {calendarWindow} from '../core/calendar-import.js';
import {calendarPlanFor} from '../core/calendar-view.js';
import {TAOYUAN_STATIONS} from '../core/taoyuan.js';
import {localDay} from './domain.js';
import {node} from './ui.js';

const NAMES={taoyuan:'桃園',neili:'內壢',zhongli:'中壢'};
const weekday=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',weekday:'short'});

export function gapText(minutes){
    if(minutes===null)return null;
    const h=Math.floor(minutes/60),m=minutes%60;
    return (h?h+' 小時':'')+(h&&m?' ':'')+(m||!h?m+' 分':'');
}
/** 三站各自是否有裝置定位的車站打卡；只算真實打卡。 */
export function stationCheckins(visits){
    return new Set(visits.filter(row=>row.origin==='device'&&row.kind==='visit'&&TAOYUAN_STATIONS.includes(row.station)).map(row=>row.station));
}
export function today(parent,ctx,recommendHome){
    const {data,ui,go}=ctx;
    const day=localDay();
    parent.querySelector('.greeting p').textContent=day+'（'+weekday.format(new Date())+'）';
    const upcoming=calendarWindow(data);
    const tile=parent.querySelector('.home-next');
    const cta=tile.querySelector('[data-home=trip]');
    cta.addEventListener('click',()=>{
        if(upcoming){ui.calendarPlan=calendarPlanFor(upcoming,data.profile);go('plan');return;}
        go(!data.profile.welcomeSeen&&!data.events.length&&!data.profile.origin?'core-welcome':'plan');
    });
    const quickRoutes={places:'core-local-places',camera:'core-camera',group:'core-group',favorites:'local-favorites'};
    for(const button of parent.querySelectorAll('.home-quick [data-home]'))button.addEventListener('click',()=>go(quickRoutes[button.dataset.home]));
    parent.querySelector('[data-home=neili]').addEventListener('click',()=>{ui.placeStation='neili';go('map');});
    if(upcoming){
        const {next,freeMinutes}=upcoming;
        tile.querySelector('[data-design-object=next-calendar-event]').textContent=next.time+'　'+next.title;
        cta.querySelector('span').textContent='規劃這趟';
        const sub=tile.querySelector('.home-next-sub');
        sub.textContent='';
        const meta=node('span',null,sub,'p3-schedule-meta');
        node('span',[next.occurrence===day?'今天':next.occurrence.slice(5).replace('-','/'),next.location].filter(Boolean).join('・'),meta);
        const gap=node('span',freeMinutes===null?'空檔待確認':'計算空檔中…',meta);
        if(freeMinutes!==null){
            if(!recommendHome||ui.demoWorkspace||!navigator.onLine)gap.textContent='空檔待確認';
            else recommendHome(upcoming).then(current=>{
                const result=current?.result;
                if(!gap.isConnected)return;
                if(!result||!result.baseline||!Number.isFinite(result.latestDepart)){gap.textContent=result?.status==='infeasible'?'依班表已趕不上':'空檔待確認';return;}
                gap.textContent='扣掉交通，還有 '+gapText(Math.max(0,Math.floor((result.latestDepart-Date.now())/60000)));
            }).catch(()=>{gap.textContent='空檔待確認';});
        }
    }
    const month=day.slice(0,7);
    const done=[...stationCheckins(data.visits.filter(row=>row.date?.startsWith(month)))];
    parent.querySelector('[data-design-object=monthly-station-number]').textContent=String(done.length);
    parent.querySelector('.home-month-bar i').style.width=Math.min(100,done.length/3*100)+'%';
    const chips=parent.querySelector('.home-month-stations');
    if(!done.length)node('span','記得到站打卡～',chips,'home-month-empty');
    for(const id of done){
        const chip=node('button',NAMES[id],chips,'home-month-chip');chip.type='button';
        chip.addEventListener('click',()=>{ui.placeStation=id;go('map');});
    }
}
