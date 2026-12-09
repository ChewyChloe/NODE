// Google 地圖 facts for a place sheet: walking time from the station and a link for hours.
// Fetched from the planning server, which holds the key. Nothing shows when it is not running.
import {nodeApi} from './api.js';
import {node} from '../local/ui.js';

const taipeiParts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const taipeiTime=date=>{
    const part=Object.fromEntries(taipeiParts.formatToParts(date).map(row=>[row.type,row.value]));
    return part.month+'/'+part.day+' '+part.hour+':'+part.minute;
};

/** Lines to show for one /api/place-facts answer, or null when there is nothing trustworthy. */
export function googleFactLines(result,stationName){
    if(result?.status!=='ok'||result.source!=='google-maps')return null;
    const at=new Date(result.retrievedAt);
    if(Number.isNaN(at.getTime()))return null;
    const walk=result.walk;
    const valid=walk&&Number.isInteger(walk.meters)&&walk.meters>0&&Number.isFinite(walk.seconds)&&walk.seconds>0;
    return {
        walk:valid?'從'+stationName+'步行約 '+Math.max(1,Math.round(walk.seconds/60))+' 分・'+walk.meters+' 公尺':null,
        credit:'資料來自 Google 地圖・取得於 '+taipeiTime(at),
        url:typeof result.placeUrl==='string'&&result.placeUrl.startsWith('https://')?result.placeUrl:null,
    };
}

export function googleFactsSection(body,point,stationName){
    if(!document.body.hasAttribute('data-planning')||!navigator.onLine)return;
    const section=node('section',null,null,'place-sheet-section google-facts');
    section.setAttribute('aria-live','polite');
    nodeApi('/api/place-facts?'+new URLSearchParams({id:point.id}),{cache:'no-store'})
        .then(response=>response.ok?response.json():null)
        .then(result=>{
            const lines=googleFactLines(result,stationName);
            if(!lines||!body.isConnected)return;
            node('h4','Google 地圖',section);
            if(lines.walk)node('p',lines.walk,section);
            if(lines.url){
                const link=node('a','在 Google 地圖查看營業時間 ↗',section,'node-text');
                link.href=lines.url;link.target='_blank';link.rel='noopener noreferrer';
            }
            node('p',lines.credit,section,'node-note');
            const facts=body.querySelector('.place-detail-facts');if(facts)facts.after(section);else body.append(section);
        })
        .catch(()=>{});
}
