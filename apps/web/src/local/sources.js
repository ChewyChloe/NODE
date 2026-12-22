import {DONATION_SITES,DONATION_SOURCE,donationFit,loadDonationSites,officialSessions} from '../core/donation-sites.js';
import {WEEKDAY_HOLIDAYS} from '../core/holidays.js';
import {calendarWindow} from '../core/calendar-import.js';
import {historicalPair} from '../core/history-source.js';
import {activeCommunity,communityFeed} from '../core/community-data.js';
export {eligibleActivities};
import {eligibleActivities,loadActivities} from '../repository.js';
import {loadPlaceData} from '../core/local-places.js';
import {loadTaoyuanStories} from '../core/taoyuan.js';
import {activityFilters} from '../core/activity-radar.js';
import {heritage} from '../core/heritage.js';
import {dropHedges} from '../core/place-facts.js';
import {node,action,field,formFor,card,photoData,sheetRow} from './ui.js';
import {pageTop,Sheet,glyph,linkRow,pills,BookmarkButton,placeTone} from '../core/place-ui.js';
import {newId,localDay} from './domain.js';

const operator='https://www.ceramics.ntpc.gov.tw/xmdoc/cont?xsmsid=0L196418676818644838&sid=0L196422589861814951';
function link(parent,label,url) {
    const a=node('a',label,parent,'node-text');a.href=url;
    return a;
}
export function culture(parent,ctx) {
    // Taoyuan first (phase one: 桃園、內壢、中壢). Illustrations are separate images; all text is live text with its source.
    const id=ctx.ui.storyId??'rail-vision';
    if(id==='yingge'){yinggeStory(parent,ctx);storyLinks(parent,ctx);return;}
    const host=node('div',null,parent,'story-host');
    const loading=node('p','正在讀取桃園地方故事…',host,'node-note');
    Promise.all([loadTaoyuanStories(),loadPlaceData()]).then(([data,places])=>{
        if(!host.isConnected)return;
        loading.remove();
        const story=data.stories.find(row=>row.id===id)??data.stories[0];
        const region=data.regions.find(row=>row.station===story.station);
        pills(host,'桃園探索區',data.regions.map(row=>[row.station,row.name]),story.station,station=>{
            ctx.ui.storyId=data.stories.find(row=>row.station===station)?.id;ctx.redraw();
        });
        const article=node('article',null,host,'story-article');
        node('span',(region?region.name+'・':'')+story.district+'｜地方故事',article,'story-tag');
        const head=node('div',null,article,'story-head');
        node('h3',story.name,head);
        if(story.placeId)BookmarkButton(head,ctx,{id:story.placeId,name:story.name});
        node('p',story.theme,article,'story-lead');
        const art=node('figure',null,article,'story-art');
        art.style.setProperty('--tone',placeTone(story.art));
        const img=node('img',null,art);img.src=story.art;img.alt='';img.decoding='async';
        if(story.status!=='verified'){
            node('p','資料待補',article,'story-pending');
            {const status=dropHedges(story.statusNote);if(status)node('p',status,article,'story-body');}
        }else{
            node('p',story.story,article,'story-body');
            const place=places.places.find(row=>row.id===story.placeId);
            const walk=place&&places.walks.find(row=>row.from===story.station&&row.to===place.id);
            const figures=node('ul',null,article,'trip-stats');
            const figure=(name,value,caption)=>{const item=node('li',null,figures);item.innerHTML=glyph(name);node('b',value,item);node('small',caption,item);};
            if(story.placeId){
                figure('walk',walk?.meters?Math.ceil(walk.seconds/60)+' 分':'待確認','從'+(region?.stationName??'車站')+'步行');
                if(walk?.meters)figure('pin',walk.meters+' m','路徑估算');
            }else figure('pin',region?.stationName??'車站','定位打卡');
            if(story.ticket&&[...story.ticket].length<=6)figure('star',story.ticket,'票價');
            const facts=node('dl',null,article,'story-facts');
            for(const [label,value] of [['開放',story.hours],['票價',story.ticket&&[...story.ticket].length>6?story.ticket:null],['地址',story.address?story.district+story.address:null]]){
                if(!value)continue;
                node('dt',label,facts);node('dd',value,facts);
            }
            if(!facts.childElementCount)facts.remove();
            if(story.notice?.length){
                const more=node('details',null,article,'story-notice');
                node('summary','參觀提醒 '+story.notice.length+' 則',more);
                const list=node('ul',null,more);
                for(const line of story.notice)node('li',line,list);
            }
            {const status=dropHedges(story.statusNote);if(status)node('p',status,article,'node-note');}
            if(story.source.urlNote)node('p',story.source.urlNote,article,'node-note');
            const done=(ctx.data.profile.storyReads??[]).includes(story.id);
            const read=action(article,done?'已讀完這篇故事':'讀完了',()=>ctx.change(d=>{
                d.profile.storyReads=[...new Set([...(d.profile.storyReads??[]),story.id])];
            },'已記下：讀完'+story.name+'的故事'),'story-read'+(done?' is-done':''));
            read.disabled=done;
            const source=node('a',null,article,'story-source');
            source.href=story.source.url;source.target='_blank';source.rel='noopener noreferrer';
            source.innerHTML='<span><small>資料來源・查核 '+story.checkedOn+'</small><strong></strong></span>'+glyph('external');
            source.querySelector('strong').textContent=story.source.provider+(story.source.modified?'（更新 '+story.source.modified.slice(0,10)+'）':'');
        }
        const others=node('section',null,host,'story-others');
        node('h4',(region?.name??'')+'的其他故事',others);
        for(const row of data.stories.filter(item=>item.station===story.station&&item.id!==story.id))
            linkRow(others,row.name,row.status==='verified'?row.theme:'資料待補',()=>{ctx.ui.storyId=row.id;ctx.redraw();});
        storyLinks(parent,ctx);
    }).catch(()=>{loading.textContent='桃園地方故事暫時讀不到';});
}
function storyLinks(parent,ctx){
    const next=node('div',null,parent,'story-next');
    const time=action(next,'',()=>ctx.go('local-time'),'story-next-lime');time.innerHTML=glyph('clock')+'<span>時光機</span>';
    const ride=action(next,'',()=>{ctx.ui.guide={index:1,sim:false,reverse:false};ctx.go('core-window');},'story-next-dark');ride.innerHTML=glyph('window')+'<span>車窗導覽</span>';
    if(ctx.ui.storyId!=='yingge')linkRow(parent,'沿線其他故事','鶯歌陶瓷（新北市鶯歌區）',()=>{ctx.ui.storyId='yingge';ctx.redraw();});
    else linkRow(parent,'回到桃園故事','桃園・內壢・中壢',()=>{ctx.ui.storyId=null;ctx.redraw();});
}
function yinggeStory(parent,ctx) {
    // 3-4 mockup: a reading page. Only text from the museum's own notice and our checked summary; no invented history.
    const entry=heritage.ceramics;
    const article=node('article',null,parent,'story-article');
    node('span','地方故事',article,'story-tag');
    const head=node('div',null,article,'story-head');
    node('h3','鶯歌・陶器的街區',head);
    BookmarkButton(head,ctx,{id:entry.place,name:entry.building});
    node('p','從鶯歌車站步行到新北市立鶯歌陶瓷博物館，閱讀館方策展與參觀資訊。',article,'story-lead');
    const art=node('figure',null,article,'story-art');
    const img=node('img',null,art);img.src='assets/pottery-poster-480.webp';img.srcset='assets/pottery-poster-480.webp 1x, assets/pottery-poster-720.webp 2x';img.alt='';
    node('p',entry.story,article,'story-body');
    node('p','館方公告一般平日 09:30–17:00，假日 09:30–18:00。',article,'story-body');
    const source=node('a',null,article,'story-source');
    source.href=operator;source.target='_blank';source.rel='noopener noreferrer';
    source.innerHTML='<span><small>資料來源</small><strong>'+entry.building+'（官方參觀資訊）</strong></span>'+glyph('external');
    node('p',entry.rights,article,'node-note');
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
    pageTop(parent,ctx,'城市時光機');
    const timelineSection=node('section',null,parent,'time-section');
    const loading=node('p','正在讀取地方資料…',timelineSection,'node-note');
    Promise.all([loadPlaceData(),loadTaoyuanStories().catch(()=>({stories:[]}))]).then(([catalog,taoyuan])=>{
        if(!timelineSection.isConnected)return;
        loading.remove();
        // Taoyuan milestones come only from the dated lines of the official descriptions.
        const milestones=taoyuan.stories.flatMap(story=>(story.timeline??[]).map(entry=>({id:'ty-'+story.id+'-'+entry.year,
            name:story.name+'・'+entry.event,year:entry.year,summary:story.theme,place:story.placeId,source:story.source.url})));
        const fresh=milestones.filter(row=>!catalog.knowledge.some(item=>item.place===row.place&&item.year===row.year));
        const data={...catalog,knowledge:[...fresh,...catalog.knowledge]};
        const choices=data.places.filter(place=>data.knowledge.some(item=>item.place===place.id)||ctx.data.sources.some(item=>item.placeId===place.id))
            .sort((a,b)=>Number(!a.storyId)-Number(!b.storyId));
        const current=choices.some(place=>place.id===ctx.ui.historyPlace)?ctx.ui.historyPlace:'';
        pills(timelineSection,'地方時間軸',[['','全線'],...choices.map(place=>[place.id,place.name])],current,id=>{
            ctx.ui.historyPlace=id;ctx.ui.knowledgeId=null;ctx.redraw();
        });
        const selected=data.places.find(place=>place.id===current);
        if(selected){
            const head=node('div',null,timelineSection,'time-place');
            const copy=node('div',null,head);
            node('strong',selected.name,copy);
            node('span',[selected.type,selected.district].filter(Boolean).join('・'),copy);
            const saved=(ctx.data.profile.historyFavorites??[]).includes(selected.id);
            const keep=action(head,'',()=>ctx.undoable(d=>{
                const ids=d.profile.historyFavorites??[];
                d.profile.historyFavorites=saved?ids.filter(id=>id!==selected.id):[...ids,selected.id];
            },saved?'已取消收藏歷史地方':'已收藏歷史地方'),'place-bookmark');
            keep.innerHTML=glyph('bookmark',saved);keep.setAttribute('aria-pressed',String(saved));
            keep.setAttribute('aria-label',(saved?'取消收藏歷史地方 ':'收藏歷史地方 ')+selected.name);
            const pair=historicalPair(ctx.data.sources,selected.id);
            if(pair){
                const panel=node('section',null,timelineSection,'time-compare');
                node('h4','今昔比較',panel);
                comparison(panel,pair);
                action(panel,'加入繪本',()=>{
                    ctx.ui.historyPair={place:selected.id,station:selected.station,sources:pair.map(row=>row.id),photo:pair[1].photo};
                    ctx.go('local-journal');
                },'node-text lime');
            }else{
                const row=linkRow(timelineSection,'找這裡的老照片','國家文化記憶庫（新分頁）',()=>window.open('https://tcmb.culture.tw/','_blank','noopener'));
                row.classList.add('time-external');
            }
        }
        if(ctx.ui.knowledgeId)action(timelineSection,'查看全部地方歷史',()=>{ctx.ui.knowledgeId=null;ctx.redraw();},'place-pill');
        // A vertical timeline instead of stacked cards: year, name, short story and its source.
        const list=node('ol',null,timelineSection,'time-line');
        const items=[...data.knowledge].sort((a,b)=>(a.year??9999)-(b.year??9999))
            .filter(item=>!(ctx.ui.knowledgeId&&ctx.ui.knowledgeId!==item.id)&&!(current&&item.place!==current));
        for(const item of items){
            const row=node('li',null,list,'time-item');
            node('span',item.year?String(item.year):'產業',row,'time-year');
            const body=node('div',null,row,'time-body');
            node('strong',item.name,body);
            // The full line is shown once a place is chosen; the corridor view stays a list of years and names.
            if(current&&item.summary)node('p',item.summary,body);
            const place=data.places.find(point=>point.id===item.place);
            const meta=node('div',null,body,'time-meta');
            if(place&&!current)action(meta,place.name,()=>{ctx.ui.historyPlace=place.id;ctx.redraw();},'time-chip');
            const source=node('a','來源 ↗',meta,'time-source');source.href=item.source;source.target='_blank';source.rel='noopener noreferrer';
        }
        if(!items.length)node('p','這裡還沒有收錄歷史資料',timelineSection,'node-note');
    }).catch(()=>{loading.textContent='沿線歷史暫時讀不到';});

    // Sources the user registered on this device.
    const mine=node('section',null,parent,'time-section');
    node('h3','我登錄的史料',mine,'time-heading');
    const timeline=ctx.data.sources.filter(row=>!ctx.ui.historyPlace||row.placeId===ctx.ui.historyPlace).sort((a,b)=>a.date.localeCompare(b.date));
    if(!timeline.length)node('p','還沒有歷史照片（須附來源與使用權）',mine,'node-note');
    const groups=new Map();
    for(const entry of timeline.filter(x=>x.photo&&x.site&&!x.placeId)){
        const group=groups.get(entry.site)??[];
        group.push(entry);groups.set(entry.site,group);
    }
    const comparable=[...groups].filter(([,entries])=>new Set(entries.map(x=>x.date)).size>1);
    const compareSite=ctx.ui.compareSite??comparable[0]?.[0];
    const photos=groups.get(compareSite)??[];
    const years=[...new Set(timeline.map(x=>x.date.slice(0,4)))];
    if(years.length>1)pills(mine,'瀏覽年代',[['','全部年代'],...years.map(y=>[y,y+' 年'])],ctx.ui.historyYear??'',id=>{ctx.ui.historyYear=id;ctx.redraw();});
    if(comparable.length>1)pills(mine,'比較地點',comparable.map(([site])=>[site,site]),compareSite,id=>{ctx.ui.compareSite=id;ctx.redraw();});
    if(new Set(photos.map(x=>x.date)).size>1){
        const panel=node('section',null,mine,'time-compare');
        node('h4','歷史照片比較',panel);
        comparison(panel,[photos[0],photos.at(-1)]);
    }
    const ownList=node('ol',null,mine,'time-line');
    for(const entry of timeline.filter(x=>!ctx.ui.historyYear||x.date.startsWith(ctx.ui.historyYear))) {
        const row=node('li',null,ownList,'time-item');
        node('span',entry.date.slice(0,4),row,'time-year');
        const body=node('div',null,row,'time-body');
        node('strong',entry.title,body);
        if(entry.summary)node('p',entry.summary,body);
        node('p','本機登錄・'+entry.date+'・權利說明：'+entry.rights,body,'node-note');
        if(entry.checkedOn)node('p',[entry.collector,entry.checkedOn,'本機登錄者核對'].filter(Boolean).join('・'),body,'node-note');
        const meta=node('div',null,body,'time-meta');
        if(entry.link){const a=node('a','原始來源 ↗',meta,'time-source');a.href=entry.link;a.target='_blank';a.rel='noopener noreferrer';}
        action(meta,'刪除',()=>ctx.remove(d=>{d.sources=d.sources.filter(r=>r.id!==entry.id);},'來源已刪除'),'time-chip is-danger');
    }
    const contribute=sheetRow(mine,'提供一筆史料或今照',{subtitle:'需附來源與使用權'});
    const {form,finish}=formFor(contribute,'登錄歷史來源',async v=>{
        const photo=await photoData(v.get('photo'));
        if(v.get('kind')==='today'&&(!v.get('placeId')||!photo||v.get('date')!==localDay()))throw new Error('今照須選地方並附今天拍的照片');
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
    field(form,'照片地點（同地點填相同名稱）','site',{max:160});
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
    const more=node('section',null,parent,'time-section time-links');
    linkRow(more,'地方故事','桃園軌道願景館、中平路故事館等',()=>{ctx.ui.storyId=null;ctx.go('local-culture');});
    linkRow(more,'車窗導覽','沿途聽故事',()=>{ctx.ui.guide={index:1,sim:false,reverse:false};ctx.go('core-window');});
}
export function community(parent,ctx) {
    const enabled=ctx.data.profile.community;
    const events=activeCommunity(communityFeed,{optedIn:enabled,demo:Boolean(ctx.ui.demoWorkspace),
        stationIds:window.nodePlanningContext?.stationIds??[],window:calendarWindow(ctx.data)});
    const tile=node('div',null,parent,'node-card switch-row');
    node('strong','顯示捐血資訊',tile);
    const toggle=action(tile,enabled?'已開啟':'開啟',()=>ctx.change(d=>{d.profile.community=!enabled;},'公益偏好已儲存'));
    toggle.setAttribute('aria-pressed',String(enabled));
    if(enabled){
        const pins=events.filter(row=>row.mapPosition);
        const map=node('div',pins.length?null:'目前沒有已核實的捐血活動',parent,'node-community-map');
        for(const event of pins){
            const {lat,lon}=event.mapPosition;
            link(map,event.title,'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:lat+','+lon}));
        }
        for(const event of events){
            const details=card(parent,event.title,[event.day,event.venue,event.conditions,event.protectedTimeGuidance].filter(Boolean).join(' · '),'cream');
            link(details,'核對官方場次',event.source);
        }
        map.setAttribute('role','status');
        map.hidden=!pins.length;
        const cars=card(parent,'捐血車場次','開啟後選「桃園市」','cream');
        const days=node('div',null,cars,'gap-tools');
        for(const [label,ahead] of [['今天',0],['明天',1]])link(days,label,officialSessions(localDay(Date.now()+ahead*86400000)));
        fixedDonationSites(parent,ctx);
    }
    link(node('div',null,parent,'trip-more'),'衛福部志願服務資訊網','https://vol.mohw.gov.tw/vol2/').className='trip-small';
}
/** Voluntary: shown only after opting in, compares time only and never judges eligibility. */
function fixedDonationSites(parent,ctx){
    const section=node('section',null,parent,'donation-sites');
    node('h3','固定捐血點',section);
    node('p','能否捐血由現場評估，這裡只比對時間',section,'node-note');
    const upcoming=calendarWindow(ctx.data);
    const now=Date.now(),holiday=WEEKDAY_HOLIDAYS.has(localDay(now));
    const today=upcoming&&localDay(upcoming.deadline)===localDay(now)?upcoming:null;
    const reserve=ctx.ui.donationReserve??='90';
    const pick=field(section,'預留時間','reserve',{options:['60','90','120'].map(value=>[value,value+' 分鐘']),value:reserve});
    const list=node('div',null,section,'node-card trip-list');
    let sites=DONATION_SITES;
    const draw=()=>{
        list.replaceChildren();
        for(const site of sites){
            const fit=donationFit(site,today,Number(pick.value),holiday);
            const item=node('div',null,list,'trip-row'+(fit.fits?' is-top':''));
            const text=node('span',null,item,'trip-row-text');
            node('strong',site.name,text);
            node('small',site.district+'・'+site.hours,text);
            if(!fit.needsPlan)node('small',fit.text,text,'donation-fit');
            link(item,'電話','tel:'+site.phone.replaceAll('-','')).setAttribute('aria-label','撥電話給'+site.name+' '+site.phone);
            link(item,'地圖','https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:site.address})).setAttribute('aria-label',site.name+'的地圖');
        }
    };
    pick.addEventListener('change',()=>{ctx.ui.donationReserve=pick.value;draw();});
    draw();
    const fresh=link(node('div',null,section,'trip-more'),'桃園市政府開放資料',DONATION_SOURCE.url);fresh.className='trip-small';
    loadDonationSites().then(live=>{
        if(!fresh.isConnected)return;
        if(live){sites=live.sites;draw();}
        fresh.textContent='桃園市政府開放資料・'+(live?new Date(live.retrievedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' 讀取':DONATION_SOURCE.checkedOn+' 查核');
    });

}
export function communityDetail(parent) {
    card(parent,'目前沒有已核實的捐血場次','請先查官方日期、地點及資格說明。規劃時保留排隊、現場健康評估、捐血和專業人員建議的休息時間。是否符合資格由專業人員判定。','purple');
    link(parent,'查看血液基金會官方資訊','https://www.blood.org.tw/xcevent');
}
export function activities(parent,ctx) {
    const {button}=pageTop(parent,ctx,'沿線活動',{action:{icon:'sliders',label:'篩選活動',run:()=>{}}});
    const status=node('p','讀取文化部活動資料…',parent,'node-note');
    status.setAttribute('role','status');
    loadActivities().then(feed=>{
        if(!status.isConnected)return;
        status.remove();
        const valid=eligibleActivities(feed,localDay());
        activityFilters(parent,ctx,valid,feed,{filterButton:button});
        // One shared source line under the list; each activity keeps its own source in its detail.
        const sources=Sheet(parent,ctx,{key:'activity-sources',title:'資料來源與更新時間'});
        for(const source of feed.sources??[feed]){
            const row=node('div',null,sources.body,'place-story');
            node('strong',source.source,row);
            node('p',[source.retrievedAt?.slice(0,10),source.license].filter(Boolean).join('・'),row);
            link(row,'來源與授權 ↗',source.sourceURL);
        }
        const notice=node('div',null,parent,'place-notice');
        node('p',(feed.sources??[feed]).map(row=>row.source).filter(Boolean).join('、')+'公開資料',notice);
        const explain=action(notice,'',sources.open,'place-notice-link');
        explain.innerHTML='<span>資料與查核說明</span>'+glyph('chevron');
    }).catch(()=>{
        if(status.isConnected)status.textContent='活動資料暫時讀不到，請看官方資料';
    });
}
