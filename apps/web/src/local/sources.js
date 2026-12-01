import {loadPlaceData} from '../core/local-places.js';
import {activityFilters,announcementDrafts} from '../core/activity-radar.js';
import {withStateTimeout} from '../core/state-panel.js';
import {heritage,heritageCard} from '../core/heritage.js';
import {node,action,field,formFor,card,photoData} from './ui.js';
import {newId,localDay} from './domain.js';

const operator='https://www.ceramics.ntpc.gov.tw/xmdoc/cont?xsmsid=0L196418676818644838&sid=0L196422589861814951';
function link(parent,label,url) {
    const a=node('a',label,parent,'node-text');a.href=url;
}
export function culture(parent,ctx) {
    const story=card(parent,'鶯歌 · 陶器的街區','從鶯歌車站步行到新北市立鶯歌陶瓷博物館，閱讀館方策展與參觀資訊。','pink');
    const art=node('img',null,story,'node-story-art');
    art.alt='陶器插畫';art.src='assets/station-pottery.png';
    node('p','館方公告一般平日 09:30–17:00，假日 09:30–18:00。首週一及公告例外請以館方為準。',story);
    link(story,'官方參觀與開放時間',operator);
    heritageCard(parent,heritage.ceramics,ctx);
    action(parent,'開啟車窗導覽',()=>{ctx.ui.guide={index:1,sim:false,reverse:false};ctx.go('core-window');},'node-text');
    action(parent,'打開城市時光機',()=>ctx.go('local-time'));
}
export function timeMachine(parent,ctx) {
    const timelineSection=node('section',null,parent);
    node('h3','有來源的沿線歷史',timelineSection);
    const loading=node('p','正在讀取地方資料…',timelineSection,'node-note');
    loadPlaceData().then(data=>{
        if(!timelineSection.isConnected)return;
        loading.remove();
        for(const item of [...data.knowledge].sort((a,b)=>(a.year??9999)-(b.year??9999))){
            const tile=card(timelineSection,item.name,item.year?String(item.year):'地方產業','cream');
            node('p',item.summary,tile);link(tile,'來源與查核',item.source);
        }
    }).catch(()=>{loading.textContent='目前無法載入已核對的沿線歷史。';});
    const timeline=[...ctx.data.sources].sort((a,b)=>a.date.localeCompare(b.date));
    if(!timeline.length)card(parent,'還沒有可展示的歷史照片','有來源及使用權的照片才能加入時間軸。','purple');
    heritageCard(parent,heritage.ceramics,ctx);
    action(parent,'回到車窗故事',()=>{ctx.ui.guide={index:1,sim:false,reverse:false};ctx.go('core-window');},'node-text');
    const groups=new Map();
    for(const entry of timeline.filter(x=>x.photo&&x.site)){
        const group=groups.get(entry.site)??[];
        group.push(entry);groups.set(entry.site,group);
    }
    const comparable=[...groups].filter(([,entries])=>new Set(entries.map(x=>x.date)).size>1);
    const compareSite=ctx.ui.compareSite??comparable[0]?.[0];
    const photos=groups.get(compareSite)??[];
    const years=[...new Set(timeline.map(x=>x.date.slice(0,4)))];
    if(years.length){
        const year=field(parent,'瀏覽年代','year',{options:[['','全部'],...years.map(y=>[y,y+' 年'])],value:ctx.ui.historyYear??''});
        year.addEventListener('change',()=>{ctx.ui.historyYear=year.value;ctx.redraw();});
    }
    if(comparable.length){
        const site=field(parent,'比較地點','siteCompare',{options:comparable.map(([site])=>[site,site]),value:compareSite});
        site.addEventListener('change',()=>{ctx.ui.compareSite=site.value;ctx.redraw();});
    }
    if(new Set(photos.map(x=>x.date)).size>1) {
        const panel=card(parent,'歷史照片比較','拖動比較同一地點不同日期的本機來源。','purple');
        const scene=node('div',null,panel,'node-compare');
        for(const image of [photos[0],photos.at(-1)]) {
            const img=node('img',null,scene);img.src=image.photo;img.alt=image.title;
        }
        const slider=field(panel,'照片比較位置','compare',{type:'range',value:50});
        slider.addEventListener('input',()=>scene.style.setProperty('--split',slider.value+'%'));
        node('p',photos[0].title+'（'+photos[0].date+'）／ '+photos.at(-1).title+'（'+photos.at(-1).date+'）',panel);
    }
    for(const entry of timeline.filter(x=>!ctx.ui.historyYear||x.date.startsWith(ctx.ui.historyYear))) {
        const tile=card(parent,entry.title,entry.date+' · 本機登錄來源','purple');
        node('p',entry.summary,tile);
        node('p','權利說明：'+entry.rights,tile,'node-note');
        link(tile,'開啟原始來源',entry.link);
        action(tile,'刪除來源',()=>ctx.change(d=>{d.sources=d.sources.filter(r=>r.id!==entry.id);},'來源已刪除'),'node-text');
    }
    const {form,finish}=formFor(parent,'登錄歷史來源',async v=>{
        const photo=await photoData(v.get('photo'));
        ctx.change(d=>d.sources.push({id:newId(),date:v.get('date'),title:v.get('title').trim(),summary:v.get('summary').trim(),
            link:v.get('link').trim(),rights:v.get('rights').trim(),site:v.get('site').trim(),photo:photo??''}),'來源已登錄');
    });
    field(form,'史料日期','date',{type:'date',value:localDay(),required:true});
    field(form,'資料標題','title',{required:true});
    field(form,'照片地點識別（同地點請填相同名稱）','site',{max:160});
    field(form,'來源網址（HTTPS）','link',{type:'url',required:true});
    field(form,'權利或授權說明','rights',{required:true});
    field(form,'地方故事或史料摘要','summary',{type:'textarea',max:3000});
    field(form,'已獲使用權的照片','photo',{type:'file'});
    field(form,'我已核對來源與使用權','rightsChecked',{type:'checkbox',required:true});
    finish();
}
export function community(parent,ctx) {
    const enabled=ctx.data.profile.community;
    const tile=card(parent,'順路公益地圖層',enabled?'圖層已開啟 · 暫無已核實活動':'目前關閉','lime');
    const toggle=action(tile,enabled?'關閉公益推薦':'開啟公益推薦',()=>ctx.change(d=>{d.profile.community=!enabled;},'公益偏好已儲存'));
    toggle.setAttribute('aria-pressed',String(enabled));
    if(enabled){
        const map=node('div','目前沒有經核實的捐血活動標記',parent,'node-community-map');
        map.setAttribute('role','status');
        action(parent,'公益活動詳情',()=>ctx.go('local-community-detail'),'node-text');
        link(parent,'官方捐血地點與巡迴查詢','https://www.blood.org.tw/xcevent');
    }
    link(parent,'台灣血液基金會官方活動資訊','https://www.blood.org.tw/xcevent');
}
export function communityDetail(parent) {
    card(parent,'目前沒有已核實的捐血場次','請先查官方日期、地點及資格說明。規劃時保留排隊、現場健康評估、捐血和專業人員建議的休息時間。是否符合資格由專業人員判定。','purple');
    link(parent,'查看血液基金會官方資訊','https://www.blood.org.tw/xcevent');
}
export function eligibleActivities(feed,day) {
    const snapshot=Date.parse(feed.retrievedAt);
    if(!Number.isFinite(snapshot)||Date.parse(day+'T00:00:00+08:00')-snapshot>7*86400000)return [];
    return feed.items.filter(item=>{
        const start=item.start?.replaceAll('/','-'),end=item.end?.replaceAll('/','-');
        return /^\d{4}-\d{2}-\d{2}$/.test(start)&&/^\d{4}-\d{2}-\d{2}$/.test(end)&&
            start<=end&&day<=end&&!['cancelled','canceled','取消'].includes(String(item.status).toLowerCase());
    });
}
let activityRequest;
export function activities(parent,ctx) {
    action(parent,'編輯本機公告草稿',()=>ctx.go('local-announcement'),'node-text');
    const status=node('p','正在讀取文化部活動快照…',parent,'node-note');
    status.setAttribute('role','status');
    activityRequest ??= withStateTimeout(signal=>fetch('assets/data/activities.json',{signal})).then(async response=>{
        if(!response.ok)throw new Error('活動資料無法取得');
        const feed=await response.json();
        if(!Array.isArray(feed.items)||!feed.items.every(x=>typeof x.title==='string'&&typeof x.end==='string'))throw new Error('活動資料格式錯誤');
        return feed;
    }).catch(error=>{activityRequest=null;throw error;});
    activityRequest.then(feed=>{
        if(!status.isConnected)return;
        status.textContent='文化部開放資料快照 · '+feed.retrievedAt+' · 活動變更以主辦方為準';
        link(parent,'原始資料及政府開放授權','https://data.gov.tw/dataset/6478');
        const valid=eligibleActivities(feed,localDay());
        activityFilters(parent,ctx,valid,feed);
    }).catch(()=>{
        if(status.isConnected)status.textContent='目前無法載入活動快照，可從官方資料查看。';
    });
}
