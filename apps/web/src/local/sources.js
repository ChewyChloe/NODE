import {calendarWindow} from '../core/calendar-import.js';
import {historicalPair} from '../core/history-source.js';
import {activeCommunity,communityFeed} from '../core/community-data.js';
export {eligibleActivities};
import {eligibleActivities,loadActivities} from '../repository.js';
import {loadPlaceData} from '../core/local-places.js';
import {activityFilters,announcementDrafts} from '../core/activity-radar.js';
import {heritage,heritageCard} from '../core/heritage.js';
import {node,action,field,formFor,card,photoData,capsuleField,sheetRow,showMore} from './ui.js';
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
function comparison(panel,photos){
        const scene=node('div',null,panel,'node-compare');
        for(const image of photos) {
            const img=node('img',null,scene);img.src=image.photo;img.alt=image.title;
        }
        const slider=field(panel,'照片比較位置','compare',{type:'range',value:50});
        slider.addEventListener('input',()=>scene.style.setProperty('--split',slider.value+'%'));
        node('p',photos[0].title+'（'+photos[0].date+'）／ '+photos[1].title+'（'+photos[1].date+'）',panel);
}
export function timeMachine(parent,ctx) {
    const timelineSection=node('section',null,parent);
    node('h3','有來源的沿線歷史',timelineSection);
    const loading=node('p','正在讀取地方資料…',timelineSection,'node-note');
    loadPlaceData().then(data=>{
        if(!timelineSection.isConnected)return;
        loading.remove();
        const location=capsuleField(timelineSection,'地方時間軸',[['','全線'],...data.places.filter(place=>
            data.knowledge.some(item=>item.place===place.id)||ctx.data.sources.some(item=>item.placeId===place.id))
            .map(place=>[place.id,place.name])],ctx.ui.historyPlace??'');
        location.addEventListener('change',()=>{ctx.ui.historyPlace=location.value;ctx.ui.knowledgeId=null;ctx.redraw();});
        const selected=data.places.find(place=>place.id===location.value);
        if(selected){
            action(timelineSection,(ctx.data.profile.historyFavorites??[]).includes(selected.id)?'取消收藏歷史地方':'收藏歷史地方',()=>
                ctx.change(d=>{
                    const ids=d.profile.historyFavorites??[];
                    d.profile.historyFavorites=ids.includes(selected.id)?ids.filter(id=>id!==selected.id):[...ids,selected.id];
                },'歷史地方收藏已更新'));
            const pair=historicalPair(ctx.data.sources,selected.id);
            if(pair){
                const panel=card(timelineSection,'今昔比較',selected.name,'cream');
                comparison(panel,pair);
                action(panel,'加入繪本',()=>{
                    ctx.ui.historyPair={place:selected.id,station:selected.station,sources:pair.map(row=>row.id),photo:pair[1].photo};
                    ctx.go('local-journal');
                });
            }else link(timelineSection,'前往國家文化記憶庫查詢影像','https://tcmb.culture.tw/');
        }
        if(ctx.ui.knowledgeId)action(timelineSection,'查看全部地方歷史',()=>{ctx.ui.knowledgeId=null;ctx.redraw();},'node-text');
        for(const item of [...data.knowledge].sort((a,b)=>(a.year??9999)-(b.year??9999))){
            if((ctx.ui.knowledgeId&&ctx.ui.knowledgeId!==item.id)||(location.value&&item.place!==location.value))continue;
            const tile=card(timelineSection,item.name,item.year?String(item.year):'地方產業','cream');
            node('p',item.summary,tile);link(tile,'來源與查核',item.source);
        }
        showMore(timelineSection,3);
    }).catch(()=>{loading.textContent='目前無法載入已核對的沿線歷史。';});
    const timeline=ctx.data.sources.filter(row=>!ctx.ui.historyPlace||row.placeId===ctx.ui.historyPlace).sort((a,b)=>a.date.localeCompare(b.date));
    if(!timeline.length)card(parent,'還沒有可展示的歷史照片','有來源及使用權的照片才能加入時間軸。','purple');
    heritageCard(parent,heritage.ceramics,ctx);
    action(parent,'回到車窗故事',()=>{ctx.ui.guide={index:1,sim:false,reverse:false};ctx.go('core-window');},'node-text');
    const groups=new Map();
    for(const entry of timeline.filter(x=>x.photo&&x.site&&!x.placeId)){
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
        comparison(panel,[photos[0],photos.at(-1)]);
    }
    for(const entry of timeline.filter(x=>!ctx.ui.historyYear||x.date.startsWith(ctx.ui.historyYear))) {
        const tile=card(parent,entry.title,entry.date+' · 本機登錄來源','purple');
        node('p',entry.summary,tile);
        node('p','權利說明：'+entry.rights,tile,'node-note');
        if(entry.checkedOn)node('p',[entry.collector,entry.checkedOn,'本機登錄者核對'].join(' · '),tile,'node-note');
        if(entry.link)link(tile,'開啟原始來源',entry.link);
        action(tile,'刪除來源',()=>ctx.remove(d=>{d.sources=d.sources.filter(r=>r.id!==entry.id);},'來源已刪除'),'node-text');
    }
    const contribute=sheetRow(parent,'提供一筆史料或今照',{subtitle:'需附來源與使用權'});
    const {form,finish}=formFor(contribute,'登錄歷史來源',async v=>{
        const photo=await photoData(v.get('photo'));
        if(v.get('kind')==='today'&&(!v.get('placeId')||!photo||v.get('date')!==localDay()))throw new Error('今日照片須選擇地方並附上今天拍攝的照片');
        if(v.get('placeId')&&!v.get('collector').trim())throw new Error('請填寫原始收藏單位或作者');
        ctx.change(d=>d.sources.push({id:newId(),date:v.get('date'),title:v.get('title').trim(),summary:v.get('summary').trim(),
            link:v.get('link').trim(),rights:v.get('rights').trim(),site:v.get('site').trim(),photo:photo??'',
            ...(v.get('placeId')?{placeId:v.get('placeId'),collector:v.get('collector').trim(),kind:v.get('kind'),
                checkedOn:localDay(),placeConfidence:'confirmed',dateConfidence:'confirmed'}:{})}),'來源已登錄');
    });
    field(form,'史料日期','date',{type:'date',value:localDay(),required:true});
    field(form,'資料標題','title',{required:true});
    const placeField=field(form,'沿線地方','placeId',{options:[['','未指定']]});
    loadPlaceData().then(data=>{
        for(const place of data.places)placeField.add(new Option(place.name,place.id));
        placeField.value=ctx.ui.historyPlace??'';
    }).catch(()=>{});
    field(form,'原始收藏單位或作者','collector',{max:160});
    const kind=field(form,'影像年代類型','kind',{options:[['historical','歷史史料'],['today','自己拍攝的今照']]});
    field(form,'照片地點識別（同地點請填相同名稱）','site',{max:160});
    const url=field(form,'來源網址（HTTPS）','link',{type:'url',required:true});
    field(form,'權利或授權說明','rights',{required:true});
    field(form,'地方故事或史料摘要','summary',{type:'textarea',max:3000});
    const input=field(form,'已獲使用權的照片','photo',{type:'file'});
    kind.addEventListener('change',()=>{
        url.required=kind.value==='historical';
        if(kind.value==='today')input.setAttribute('capture','environment');
        else input.removeAttribute('capture');
    });
    field(form,'我已核對來源與使用權','rightsChecked',{type:'checkbox',required:true});
    finish();
}
export function community(parent,ctx) {
    const enabled=ctx.data.profile.community;
    const events=activeCommunity(communityFeed,{optedIn:enabled,demo:Boolean(ctx.ui.demoWorkspace),
        stationIds:window.nodePlanningContext?.stationIds??[],window:calendarWindow(ctx.data)});
    const tile=card(parent,'順路公益地圖層',enabled?'圖層已開啟・'+events.length+' 筆已核實活動':'目前關閉','lime');
    const toggle=action(tile,enabled?'關閉公益推薦':'開啟公益推薦',()=>ctx.change(d=>{d.profile.community=!enabled;},'公益偏好已儲存'));
    toggle.setAttribute('aria-pressed',String(enabled));
    if(enabled){
        const pins=events.filter(row=>row.mapPosition);
        const map=node('div',pins.length?null:'目前沒有經核實的捐血活動標記',parent,'node-community-map');
        for(const event of pins){
            const {lat,lon}=event.mapPosition;
            link(map,event.title,'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:lat+','+lon}));
        }
        for(const event of events){
            const details=card(parent,event.title,[event.day,event.venue,event.conditions,event.protectedTimeGuidance].filter(Boolean).join(' · '),'cream');
            link(details,'核對官方場次',event.source);
        }
        map.setAttribute('role','status');
        action(parent,'公益活動詳情',()=>ctx.go('local-community-detail'),'node-text');
        link(parent,'官方捐血地點與巡迴查詢','https://www.blood.org.tw/xcevent');
    }
    link(parent,'台灣血液基金會官方活動資訊','https://www.blood.org.tw/xcevent');
    link(parent,'衛福部志願服務資訊網','https://vol.mohw.gov.tw/vol2/');
}
export function communityDetail(parent) {
    card(parent,'目前沒有已核實的捐血場次','請先查官方日期、地點及資格說明。規劃時保留排隊、現場健康評估、捐血和專業人員建議的休息時間。是否符合資格由專業人員判定。','purple');
    link(parent,'查看血液基金會官方資訊','https://www.blood.org.tw/xcevent');
}
export function activities(parent,ctx) {
    const status=node('p','正在讀取文化部活動快照…',parent,'node-note');
    status.setAttribute('role','status');
    loadActivities().then(feed=>{
        if(!status.isConnected)return;
        status.remove();
        const sources=sheetRow(parent,'資料來源與更新時間',{className:'activity-sources'});
        for(const source of feed.sources??[feed]){
            link(sources,source.source+'・來源與授權',source.sourceURL);
            node('p',[source.retrievedAt,source.license].filter(Boolean).join('・'),sources,'node-note');
        }
        const valid=eligibleActivities(feed,localDay());
        activityFilters(parent,ctx,valid,feed);
        parent.append(sources);
    }).catch(()=>{
        if(status.isConnected)status.textContent='目前無法載入活動快照，可從官方資料查看。';
    });
}
