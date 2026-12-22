import {activeCommunity,communityFeed} from './community-data.js';
import {crowdInformation,eventTime,matchVenue,normalizeActivities,placeStatus} from './local-intelligence.js';
import {advisoryCopy,advisoryFor} from './place-intelligence.js';
import {filterActivities} from './activity-radar.js';
import {noticeReport} from './notice-report.js';
import {localDay} from '../local/domain.js';
import {recordLookup} from './data-gaps.js';
import {openingStatus} from './opening-hours.js';
import {WEEKDAY_HOLIDAYS} from './holidays.js';
import {icon} from '../icons.js';
import {statePanel} from './state-panel.js';
import {eligibleActivities,loadActivities,loadPlaceData,validatePlaceData} from '../repository.js';
export {loadPlaceData,validatePlaceData};
import {placeMap} from './place-map.js';
import {corridorIllustration} from './corridor-art.js';
import {googleFactsSection} from './google-facts.js';

import {node,action,field,card,capsuleField,distanceField,sheetHandle,sheetRow} from '../local/ui.js';
import {PlaceCard,PlaceDetailSheet,Sheet,glyph,iconButton,loadScenes,artworkResolver,revealInRow} from './place-ui.js';
import {categoryPills,sourceName,sourceNotice} from './place-facts.js';

function link(host,label,url){
    const anchor=node('a',label,host,'node-text');
    anchor.href=url;anchor.target='_blank';anchor.rel='noopener noreferrer';return anchor;
}
export function surroundingPlaces(data,station,{kind='',walk=Infinity,free=false,confirmed=false,indoor=false,quiet=false}={}){
    return data.places.filter(row=>row.station===station&&(!indoor||row.setting==='室內')&&
        (!quiet||crowdInformation(row.crowdEvidence).records.some(report=>report.kind==='live'&&report.level==='quiet'))&&(!kind||row.type===kind)&&(!free||row.price===0)&&
        (!confirmed||row.openState==='confirmed')).map(row=>({...row,walking:data.walks.find(w=>w.from===station&&w.to===row.id)}))
        .filter(row=>walk===Infinity||row.walking?.meters<=walk);
}
export function localPlaces(parent,ctx){
    const loading=statePanel(parent,{type:'loading',title:'載入地方資料…'});
    Promise.all([loadPlaceData(),loadScenes()]).then(([data,manifest])=>{
        if(!loading.isConnected)return;
        loading.remove();
        renderPlaces(parent,ctx,data,artworkResolver(manifest));
    }).catch(()=>{
        if(loading.isConnected){loading.remove();statePanel(parent,{type:'error',title:'地方資料目前無法取得',actions:[{label:'重試',run:ctx.redraw}]});}
    });
}

function decorate(element,name){
    element.insertAdjacentHTML('afterbegin',icon(name));
    return element;
}

function art(host,src,cls){
    const image=node('img',null,host,cls);
    image.src='assets/'+src+'.png';
    image.alt='';
}

function corridorSheet(parent,buttons,id,title,symbol,label,style){
    const sheet=node('dialog',null,parent,'corridor-sheet');
    sheet.id=id;
    sheetHandle(sheet);
    sheet.setAttribute('aria-labelledby',id+'-title');
    const top=node('div',null,sheet,'corridor-sheet-head');
    const heading=decorate(node('h3',title,top),symbol);
    heading.id=id+'-title';
    const close=action(top,'關閉',()=>sheet.close(),'node-text');
    close.autofocus=true;
    const trigger=decorate(action(buttons,label,()=>{sheet.scrollTop=0;sheet.showModal();},style),symbol);
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-controls',id);
    sheet.addEventListener('close',()=>trigger.focus({preventScroll:true}));
    return sheet;
}

// Places whose hours and walking legs the planning service holds (corridors.json venues).
export const PLANNABLE=new Set(['ceramics','tour-attraction_376430000a_001423','tour-attraction_376430000a_000997']);
let stationTraffic;
const people=count=>count>=10000?(count/10000).toFixed(1).replace('.0','')+' 萬人次':(Math.round(count/100)*100).toLocaleString('zh-TW')+' 人次';
function taoyuanDirectory(parent,controls,style='node-text'){
    const sheet=corridorSheet(parent,controls,'taoyuan-directory','全桃園景點、公園與餐廳','map','全桃園景點',style);
    let loaded=false;
    sheet.addEventListener('toggle',async()=>{
        if(!sheet.open||loaded)return;
        loaded=true;
        const status=node('p','正在載入景點…',sheet);
        try{
            const response=await fetch('assets/data/taoyuan-places.json');
            if(!response.ok)throw new Error('catalog');
            const catalog=await response.json();
            const listings=await fetch('assets/data/taoyuan-listings.json').then(row=>row.ok?row.json():null).catch(()=>null);
            const districts=Object.keys(catalog.districts);
            const attractionNote=catalog.places.length+' 個景點・開放時間為例行時間';
            const kind=listings?field(sheet,'種類','listingKind',{options:[['','景點'],['food','客家餐廳'],['parks','埤塘公園'],['playgrounds','特色遊戲場']],value:''}):null;
            status.textContent=attractionNote;
            const filter=field(sheet,'行政區','district',{options:districts.map(name=>[name,name]),value:districts[0]});
            const chips=node('div',null,sheet,'taoyuan-place-filters');chips.setAttribute('role','group');chips.setAttribute('aria-label','篩選條件');
            const active=new Set();
            const holiday=WEEKDAY_HOLIDAYS.has(localDay());
            const tests={open:place=>['open','later'].includes(openingStatus(place,Date.now(),holiday).state),free:place=>place.free,accessible:place=>place.accessible};
            const count=node('p',null,sheet,'node-note');count.setAttribute('aria-live','polite');
            const rows=node('ul',null,sheet,'taoyuan-place-list');
            const listing=node('p',null,sheet,'node-note');
            const drawListing=list=>{
                const near=list.items.filter(item=>item.district===filter.value);
                status.textContent=kind.value==='food'?'市府認證名單，未提供營業時間':'市府工務局的'+(kind.value==='parks'?'埤塘公園':'特色遊戲場')+'；開放時間未提供';
                count.textContent=near.length?'這一區有 '+near.length+' 個':'這一區沒有收錄，可換'+[...new Set(list.items.map(item=>item.district))].join('、');
                for(const item of near){
                    const row=node('li',null,rows),text=node('div',null,row,'taoyuan-place-text');
                    node('strong',item.name,text);
                    if(item.address)node('span',item.address,text);
                    if(item.note)node('p',item.note,text);
                    if(item.parking||item.toilet){
                        const facts=node('p',null,text,'taoyuan-place-facts');
                        if(item.parking)node('span','有停車場',facts);
                        if(item.toilet)node('span','有廁所',facts);
                    }
                    const map=link(row,'地圖 ↗',item.map??'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:item.name+' '+item.address}));
                    map.className='taoyuan-place-map';
                    map.setAttribute('aria-label','在 Google 地圖查看'+item.name+'（另開視窗）');
                }
                listing.replaceChildren('來源：');
                link(listing,list.source,list.sourceURL);
                listing.append('・資料更新 '+list.updated.replaceAll('-','/')+'・'+list.coverage);
            };
            const draw=()=>{
                rows.replaceChildren();
                chips.hidden=Boolean(kind?.value);listing.hidden=!kind?.value;
                if(kind?.value){drawListing(listings[kind.value]);return;}
                status.textContent=attractionNote;
                const shown=catalog.places.filter(item=>item.district===filter.value&&[...active].every(key=>tests[key](item)));
                count.textContent=shown.length?'符合 '+shown.length+' 個':'這一區沒有可確認符合的景點';
                for(const place of shown){
                    const row=node('li',null,rows);
                    const text=node('div',null,row,'taoyuan-place-text');
                    node('strong',place.name,text);
                    if(place.address)node('span',place.address,text);
                    const state=openingStatus(place,Date.now(),holiday);
                    const facts=node('p',null,text,'taoyuan-place-facts');
                    node('span',state.text,facts,'is-'+state.state);
                    node('span',place.free?'免費':place.ticket?'費用見說明':'費用未提供',facts);
                    if(place.accessible)node('span','有無障礙空間',facts);
                    if(place.hours||place.ticket||place.parking||place.phone){
                        const more=node('details',null,text,'taoyuan-place-more');
                        node('summary','開放時間與費用',more);
                        more.addEventListener('toggle',()=>{if(more.open&&!placesCtx?.ui.demoWorkspace)recordLookup(place.id);});
                        for(const [label,value] of [['開放時間',place.hours],['費用',place.ticket],['停車',place.parking],['電話',place.phone],
                            ['無障礙',place.accessible?'市府標示有無障礙空間':'未提供'],['資料日期',place.cityUpdated]])
                            if(value)node('p',label+'：'+value,more);
                        if(place.cityUrl)link(more,'桃園觀光導覽網',place.cityUrl);
                    }
                    const query=new URLSearchParams({api:'1',query:place.lat+','+place.lon});
                    const map=link(row,'地圖 ↗','https://www.google.com/maps/search/?'+query);
                    map.className='taoyuan-place-map';
                    map.setAttribute('aria-label','在 Google 地圖查看'+place.name+'（另開視窗）');
                }
            };
            for(const [key,label] of [['open','今天有開'],['free','免費'],['accessible','無障礙空間']]){
                const chip=action(chips,label,()=>{if(!active.delete(key))active.add(key);chip.setAttribute('aria-pressed',String(active.has(key)));draw();},'place-pill');
                chip.setAttribute('aria-pressed','false');
            }
            filter.addEventListener('change',draw);
            kind?.addEventListener('change',draw);
            draw();
            link(sheet,'桃園市政府觀光旅遊局開放資料',catalog.cityFeed.url);
            link(sheet,'觀光署開放資料來源',catalog.sourceURL);
        }catch{
            status.textContent='景點資料暫時讀不到';
            loaded=false;
        }
    });
}

let placesCtx=null;
// A detail sheet belongs to the page it was opened on; leaving the page closes it for good.
globalThis.addEventListener?.('hashchange',()=>{if(placesCtx)placesCtx.ui.placeSheet=null;});
function renderPlaces(parent,ctx,data,artworkFor=()=>null){
    placesCtx=ctx;
    const embedded=parent.classList.contains('map');
    const stops=[...data.rail,...data.bus];
    const preferences=ctx.ui.placeFilters??={};
    const toolbar=embedded?node('section',null,parent,'map-toolbar'):null;
    const searchRow=toolbar?node('div',null,toolbar,'map-search-row'):null;
    const transport=toolbar?node('div',null,toolbar,'map-transport'):null;
    const labels=toolbar?node('div',null,toolbar,'map-labels'):null;
    // The map keeps its saved-count chip; the list page has no banner.
    const banner=embedded?node('section',null,labels,'corridor-saved'):null;
    let savedTitle=null,savedCount=null;
    if(banner){
        decorate(node('div',null,banner,'corridor-symbol'),'save');
        const bannerCopy=node('div',null,banner);
        savedTitle=node('h3','地方收藏',bannerCopy);
        savedCount=node('p',null,bannerCopy);
    }

    // 附近探索 header: back, title and the filter entry.
    const top=embedded?null:node('header',null,parent,'place-top');
    if(top){
        document.title='附近探索・節點';
        iconButton(top,'back','返回',()=>{if(window.history.state?.nodeFrom)window.history.back();else ctx.go('explore');},'place-round');
        node('h2','附近探索',top);
    }
    const panel=embedded?corridorSheet(parent,searchRow,'map-filters','探索篩選','filter','篩選','map-filter-button'):
        corridorSheet(parent,top,'place-filters','篩選','filter','篩選','place-round place-filter-button');
    const filterButton=embedded?null:top.querySelector('.place-filter-button');
    if(filterButton){filterButton.innerHTML=glyph('sliders');filterButton.setAttribute('aria-label','篩選');}
    const filters=node('div',null,panel,'corridor-fields');
    if(embedded){
        const search=field(searchRow,'搜尋節點','place-search');
        search.placeholder='搜尋站點、景點或活動';
        search.type='search';
        const category=capsuleField(panel,'搜尋分類',
            [['','全部'],['stop','站點'],['place','景點'],['story','地方故事'],['activity','活動'],['favorite','我的收藏'],['visit','探索紀錄'],['journal','日誌']]);
        const results=node('div',null,toolbar,'corridor-search-results');
        results.setAttribute('aria-live','polite');
        const recent=ctx.ui.recentSearches??=[];
        let activityItems=[];
        const display=()=>{
            results.replaceChildren();
            const term=search.value.trim();
            if(!term){
                for(const item of recent)action(results,item,()=>{search.value=item;display();},'node-text');
                if(recent.length)action(results,'清除搜尋紀錄',()=>{recent.length=0;display();},'node-text');
                return;
            }
            const matches=text=>normalizeSearch(text).includes(normalizeSearch(term));
            const placeEntries=searchPlaces(data,term).map(entry=>({...entry,category:entry.station?'place':'stop'}));
            const stationName=id=>stops.find(row=>row.id===id)?.name??id;
            const collected=new Set(ctx.data.favorites.map(row=>row.place));
            const entries=[
                ...placeEntries,
                ...placeEntries.filter(row=>collected.has(row.id)||ctx.data.stationBookmarks.includes(row.id)).map(row=>({...row,category:'favorite'})),
                ...(data.knowledge??[]).filter(row=>matches(row.name+' '+row.summary)).map(row=>({...row,category:'story'})),
                ...activityItems.filter(row=>matches(row.title+' '+(row.venue??''))).map(row=>({id:row.id,name:row.title,category:'activity'})),
                ...ctx.data.visits.filter(row=>row.origin!=='demo'&&matches(stationName(row.station)+' '+row.date))
                    .map(row=>({id:row.id,name:stationName(row.station)+'・'+row.date,category:'visit'})),
                ...ctx.data.entries.filter(row=>matches(row.text+' '+stationName(row.station)+' '+row.date))
                    .map(row=>({id:row.id,name:'日誌・'+row.date+'・'+stationName(row.station),category:'journal'}))
            ].filter(item=>!category.value||item.category===category.value).slice(0,14);
            if(!entries.length)node('p','找不到符合的地方或本機紀錄',results,'node-note');
            for(const entry of entries)action(results,entry.name,()=>{
                recent.splice(0,recent.length,...[term,...recent.filter(item=>item!==term)].slice(0,5));
                if(entry.category==='story'){ctx.ui.knowledgeId=entry.id;ctx.go('local-time');return;}
                if(entry.category==='activity'){ctx.ui.activityId=entry.id;ctx.go('local-activities');return;}
                if(entry.category==='visit'){ctx.ui.historyId=entry.id;ctx.ui.historyDate='';ctx.ui.historyStation='';ctx.go('local-history');return;}
                if(entry.category==='journal'){ctx.ui.editEntry=entry.id;ctx.ui.journalFilter={};ctx.go('local-journal');return;}
                type.value='';walk.value='';free.checked=false;open.checked=false;
                selectStop(entry.station??entry.id);
                openMapDetails();
                details.querySelector(entry.station?'.place-card[data-place="'+CSS.escape(entry.id)+'"]':'.place-station')?.scrollIntoView({block:'nearest'});
                search.value='';results.replaceChildren();
            },'node-text');
        };
        search.addEventListener('input',display);
        category.addEventListener('change',display);
        loadActivities().then(feed=>{activityItems=filterActivities(eligibleActivities(feed,localDay()),{},localDay());if(search.isConnected)display();}).catch(()=>{});
        display();
    }
    const choice=(label,key,options,value)=>embedded?capsuleField(filters,label,options,value):field(filters,label,key,{options,value});
    const station=choice('查看站點','station',stops.map(s=>[s.id,s.name]),ctx.ui.placeStation??'taoyuan');
    // On the list page the type is chosen with the category pills; the map keeps it in its filter sheet.
    const typeOptions=[['','不限'],...[...new Set(data.places.map(p=>p.type))].map(p=>[p,p])];
    let type;
    if(embedded)type=choice('景點類型','type',typeOptions,preferences.kind??'');
    else{type=node('input',null,panel);type.type='hidden';type.name='type';type.value=preferences.kind??'';}
    const limits=[['','不限'],['500','500 公尺'],['1000','1 公里'],['2000','2 公里']];
    const walk=embedded?distanceField(filters,'步行距離上限',limits,preferences.walk??''):
        field(filters,'步行距離上限','walk',{options:limits,value:preferences.walk??''});
    const checks=node('div',null,panel,'corridor-checks');
    const free=field(checks,'只顯示確認免費','free',{type:'checkbox',value:preferences.free});
    const open=field(checks,'只顯示已確認開放','open',{type:'checkbox',value:preferences.open});
    const comfort=sheetRow(panel,'探索舒適度',{className:'corridor-comfort'});
    const indoor=field(comfort,'室內優先（只顯示室內）','indoor',{type:'checkbox',value:preferences.indoor});
    const quiet=field(comfort,'只顯示有安靜證據的地點','quiet',{type:'checkbox',value:preferences.quiet});
    if(!embedded)action(panel,'清除篩選',()=>{
        walk.value='';walk.sync?.();free.checked=false;open.checked=false;indoor.checked=false;quiet.checked=false;draw();
    },'node-text place-filter-reset');
    const preview=embedded?node('section',null,parent,'map-preview'):null;
    const detailSheet=embedded?node('dialog',null,parent,'corridor-sheet map-station-sheet'):null;
    if(detailSheet){
        detailSheet.id='map-station-details';
        sheetHandle(detailSheet);
        detailSheet.setAttribute('aria-label','站點與附近地方');
        const header=node('div',null,detailSheet,'corridor-sheet-head map-station-heading');
        node('h3','站點與附近地方',header);
        action(header,'關閉',()=>detailSheet.close(),'node-text').autofocus=true;
        detailSheet.addEventListener('close',()=>{ctx.ui.mapDetailsOpen=false;});
    }
    function openMapDetails(){
        if(detailSheet&&!detailSheet.open){
            ctx.ui.mapDetailsOpen=true;
            detailSheet.showModal();
        }
    }
    const listHead=node('div',null,detailSheet??parent,'place-list-head');
    const details=node('section',null,detailSheet??parent,'corridor-details place-list');
    details.setAttribute('aria-live','polite');
    const notice=node('div',null,detailSheet??parent,'place-notice');
    const moreLinks=embedded?null:node('div',null,parent,'place-more-links');
    const summary=labels?decorate(action(labels,'',()=>panel.showModal(),'map-summary is-filter-summary'),'filter'):null;
    if(embedded)action(panel,'套用篩選',()=>{draw();const point=stops.find(row=>row.id===station.value);if(point)map.focus(point);panel.close();},'node-action');
    const routeSheet=corridorSheet(parent,labels??moreLinks,'map-corridor-route','沿線站序','train','沿線站序',embedded?'map-summary':'place-link');
    taoyuanDirectory(parent,labels??moreLinks,embedded?'node-text':'place-link');
    const routes=node('section',null,routeSheet,'corridor-routes');
    node('p','即時班次待確認',routes,'node-note');
    const track=node('div',null,routes,'corridor-track');
    let trackedStation;
    const stationButtons=data.rail.map(stop=>{
        const button=action(track,'',()=>{
            selectStop(stop.id);
            routeSheet.close();
            if(embedded)openMapDetails();
        },'corridor-stop');
        node('span','站',button);
        node('small',stop.name,button);
        return [stop.id,button];
    });
    const routeActions=embedded?node('div',null,routes,'corridor-route-actions'):moreLinks;
    const mapPanel=embedded?node('div',null,parent,'corridor-inline-map'):
        corridorSheet(parent,routeActions,'corridor-map','地理地圖','map','開啟地圖','place-link');
    if(embedded){
        parent.insertBefore(mapPanel,preview);
        action(routeActions,'探索版圖',()=>ctx.go('local-history'),'node-text lime');
    }
    const savedIds=new Set(ctx.data.favorites.map(row=>row.place));
    const visitedIds=new Set(ctx.data.visits.filter(row=>row.origin==='device'&&row.kind==='visit').map(row=>row.place));
    const basePoints=[...stops,...data.places.map(point=>({...point,layers:[
        ...(point.setting==='室內'?['indoor']:[]),...(savedIds.has(point.id)?['favorite']:[]),
        ...(visitedIds.has(point.id)?['visited']:[])]})),...data.bikes];
    const map=placeMap(mapPanel,{toolbar:transport,initialPoint:embedded?stops.find(row=>row.id===station.value):null,points:basePoints,walks:data.walks,boundary:data.boundary,
        extraLayers:[['event','今日活動'],['free-event','免費活動'],['indoor','室內場所'],['community','公益活動'],['favorite','收藏'],['visited','已探索']],onSelect(point){
        if(!embedded)mapPanel.close();
        if(point.kind==='event'){ctx.ui.activityId=point.id;ctx.go('local-activities');return;}
        if(point.kind==='community'){ctx.go('local-community');return;}
        if(point.kind==='bike'){openMapDetails();details.replaceChildren();const slot=card(details,point.name,'位置快照・'+point.district,'purple');link(slot,'臺北市政府資料來源',point.source);return;}
        selectStop(point.kind==='place'?point.station:point.id);
        openMapDetails();
    }});
    // The map opens on the illustrated corridor; the geographic tiles are one tap away.
    const illustration=embedded?corridorIllustration(parent,{rail:data.rail,places:data.places,
        onStation:id=>selectStop(id),
        onPlace:point=>{selectStop(point.station);openDetail(point,stops.find(row=>row.id===point.station));}}):null;
    if(illustration){
        const stage=node('div',null,parent,'map-stage');
        parent.insertBefore(stage,mapPanel);
        stage.append(illustration.element,mapPanel);
        const toggle=action(stage,'',()=>setView(!ctx.ui.mapGeo),'map-view-toggle');
        const setView=geo=>{
            ctx.ui.mapGeo=geo;
            parent.classList.toggle('is-geo',geo);
            illustration.element.hidden=geo;mapPanel.hidden=!geo;
            toggle.innerHTML=glyph(geo?'train':'map')+'<span>'+(geo?'沿線圖':'地理地圖')+'</span>';
            toggle.setAttribute('aria-label',geo?'切換為沿線插畫地圖':'切換為地理地圖');
            const point=stops.find(row=>row.id===station.value);
            if(geo&&point)requestAnimationFrame(()=>map.focus(point));
            else if(!geo)illustration.select(station.value);
        };
        // Bus, walking and YouBike only exist on the geographic map, so those chips open it.
        transport.addEventListener('click',event=>{
            const chip=event.target.closest('button');
            if(!chip||ctx.ui.mapGeo)return;
            event.stopImmediatePropagation();
            const rail=chip===transport.querySelector('button');
            if(rail)return;
            setView(true);
            if(chip.getAttribute('aria-pressed')!=='true')chip.click();
        },true);
        transport.querySelector('button')?.classList.add('is-rail');
        setView(Boolean(ctx.ui.mapGeo));
        preview.after(labels);
    }
    if(navigator.onLine&&!ctx.ui.demoWorkspace)loadActivities().then(feed=>{
        if(!mapPanel.isConnected||!navigator.onLine)return;
        const now=Date.now();
        const today=localDay(now);
        const events=normalizeActivities(feed).flatMap(item=>{
            const checked=Date.parse(item.checkedAt);
            const time=eventTime(item,now);
            const place=matchVenue(item,data);
            if(!place||!Number.isFinite(checked)||checked>now||now-checked>=7*86400000||today<item.start||today>item.end||
                !['open','upcoming','unknown'].includes(time.state)||
                advisoryFor(ctx.data.announcementDrafts,{id:item.id,kind:'activity',day:today}).blocks||
                advisoryFor(ctx.data.announcementDrafts,{id:place.id,day:today}).blocks)return [];
            return [{id:item.id,name:item.title,kind:'event',lat:place.lat,lon:place.lon,
                layers:item.price==='免費'?['free-event']:[]}];
        });
        const charities=activeCommunity(communityFeed,{now,optedIn:ctx.data.profile.community,stationIds:stops.map(stop=>stop.id)})
            .filter(row=>row.mapPosition).map(row=>({...row.mapPosition,kind:'community',id:row.id,name:row.title}));
        map.setPoints([...basePoints,...events,...charities]);
    }).catch(()=>{});
    const evidence=corridorSheet(parent,routeActions,'corridor-evidence','資料與查核說明','task','資料與查核',embedded?'node-text':'place-link');
    const placeSources=node('section',null,evidence,'corridor-fare-status');
    node('h4','地點資料',placeSources);
    node('p','名稱、座標與營業時間來自'+[...new Set(data.places.map(point=>sourceName(point.sourceKind)))].join('、')+'，摘要為 NODE 自撰',placeSources);
    node('p','步行路線經 OpenStreetMap 核對；未核對者標示「步行尚未驗證」',placeSources);
    node('p','無官方資料的營業時間與價位標示待確認，不推估開放狀態、評分或距離',placeSources);
    node('p','地點圖片為插畫，非現場照片',placeSources);
    const snapshot=node('section',null,evidence,'corridor-fare-status');
    node('h4','資料查核日期',snapshot);
    const checked=node('time',data.checkedOn,snapshot);
    checked.dateTime=data.checkedOn;
    node('p','即時班次與接駁站序待確認',snapshot);
    node('p','實際票價請查官方試算',snapshot);
    if(data.fareRules){
        const {minimumKilometers,ntdPerKilometer,note,source}=data.fareRules;
        node('h4','臺鐵首段費率',evidence,'corridor-fare-title');
        const rates=node('dl',null,evidence,'corridor-fare-rates');
        for(const [name,rate] of Object.entries(ntdPerKilometer)){
            const row=node('div',null,rates);
            node('dt',name,row);
            const amount=node('dd',null,row);
            node('strong',rate.toFixed(2),amount);
            node('span','元／公里',amount);
        }
        const fareNote=node('div',null,evidence,'corridor-fare-note');
        node('p','起算里程 '+minimumKilometers+' 公里',fareNote,'node-note');
        for(const line of note.split('；'))node('p',line,fareNote,'node-note');
        link(evidence,'官方票價試算 ↗',source).classList.add('corridor-fare-cta');
    }

    // Coming back from a place page, or after a save, returns to the same spot in the list.
    const remember=()=>{if(!embedded)ctx.ui.placesScroll={station:station.value,y:window.scrollY};};
    let detail=null;
    function openDetail(point,selected){
        detail?.dialog.remove();
        detail=PlaceDetailSheet(parent,ctx,point,{art:artworkFor(point),before:remember,
            warnings:placeWarnings(point),sections:body=>detailSections(body,point,selected)});
        detail.dialog.addEventListener('close',()=>{
            const card=details.querySelector('.place-card[data-place="'+CSS.escape(point.id)+'"] .place-card-more');
            detail?.dialog.remove();detail=null;
            card?.focus({preventScroll:true});
        });
        detail.open();
    }
    function placeWarnings(point){
        const advisory=advisoryFor(ctx.data.announcementDrafts,{id:point.id,day:localDay()});
        const list=advisory.status!=='unknown'?[advisoryCopy[advisory.status]]:[];
        if(placeStatus(point.intelligence,{id:point.id}).blocks)list.push('地方資訊有異動或衝突，暫停順訪');
        return list;
    }
    function detailSections(body,point,selected){
        const advisory=advisoryFor(ctx.data.announcementDrafts,{id:point.id,day:localDay()});
        const home=data.rail.find(row=>row.id===point.station);
        if(home&&data.places.some(row=>row.id===point.id))googleFactsSection(body,point,home.name);
        if(point.crowdEvidence?.length){
            const crowd=crowdInformation(point.crowdEvidence);
            node('p','人潮：'+(crowd.message??'有來源資料可供核對'),body,'node-note');
        }
        // Sections without content are left out instead of each saying it is empty.
        if(PLANNABLE.has(point.id)){
            const stay=node('section',null,body,'place-sheet-section');
            node('h4','探索停留規劃',stay);
            const duration=field(stay,'想停留多久','stay',{options:[15,30,60,90].map(n=>[String(n),n+' 分鐘']),value:preferences.stay??'30'});
            duration.addEventListener('change',()=>{preferences.stay=duration.value;});
            node('p','官方未公布建議停留時間',stay,'node-note');
            const check=decorate(action(stay,'檢查可行探索',()=>{
                remember();
                ctx.ui.placeSheet=null;
                ctx.ui.lens={demo:false,depart:600,arrive:780,buffer:ctx.data.profile.buffer,
                    minimumStaySeconds:Number(duration.value)*60,preferredPlace:point.id};
                ctx.go('core-lens');
            },'node-text lime'),'walk');
            check.disabled=advisory.blocks;
            if(advisory.blocks)node('p','今天有公告異動，暫停檢查',stay,'node-note');
        }
        const stories=(data.knowledge??[]).filter(row=>row.place===point.id);
        const history=stories.length?node('section',null,body,'place-sheet-section'):null;
        if(history)node('h4','歷史與故事',history);
        for(const story of stories){
            const row=node('div',null,history,'place-story');
            node('strong',(story.year?story.year+'・':'')+story.name,row);
            node('p',story.summary,row);
        }
        noticeReport(body,ctx,{id:point.id,name:point.name,kind:'place'});
        const go=(route,setup)=>()=>{remember();ctx.ui.placeSheet=null;setup?.();ctx.go(route);};
        const rows=node('div',null,body,'place-sheet-links');
        const row=(label,sub,run)=>{
            const button=action(rows,'',run,'node-row');
            button.innerHTML='<span class="node-row-text"><span class="node-row-title"></span><span class="node-row-sub"></span></span>'+glyph('chevron');
            button.querySelector('.node-row-title').textContent=label;
            button.querySelector('.node-row-sub').textContent=sub;
        };
        row('留言牆','大家留下的話',go('local-memory',()=>{ctx.ui.memoryPlace=point.id;}));
        row('城市時光機','從前的樣子與史料',go('local-time',()=>{ctx.ui.historyPlace=point.id;ctx.ui.knowledgeId=null;}));
        row('車窗模式','聽這一站的故事',go('core-window',()=>{
            ctx.ui.guide={index:0,sim:false,reverse:false,selectedStation:selected,selectedPlace:point.id};
        }));
        if(point.id==='ceramics')row('地方故事','鶯歌陶瓷的故事',go('local-culture',()=>{ctx.ui.storyId='yingge';}));
        if(point.storyId)row('地方故事',point.name+'的故事與官方資料',go('local-culture',()=>{ctx.ui.storyId=point.storyId;}));
    }

    function selectStop(id){
        station.value=id;
        station.sync?.();
        draw();
        if(embedded&&station.value)map.focus(stops.find(row=>row.id===station.value));
    }
    function draw(){
        details.replaceChildren();
        listHead.replaceChildren();
        notice.replaceChildren();
        const selected=stops.find(row=>row.id===station.value);
        if(!selected)return;
        ctx.ui.placeStation=selected.id;
        const atStation=data.places.filter(point=>point.station===selected.id);
        if(type.value&&!atStation.some(point=>point.type===type.value)&&!embedded)type.value='';
        Object.assign(preferences,{kind:type.value,walk:walk.value,free:free.checked,open:open.checked,indoor:indoor.checked,quiet:quiet.checked});
        const matches=surroundingPlaces(data,selected.id,{kind:type.value,walk:walk.value?Number(walk.value):Infinity,free:free.checked,confirmed:open.checked,indoor:indoor.checked,quiet:quiet.checked});
        const bookmarks=ctx.data.favorites.map(item=>item.place);
        const filtered=[walk.value,free.checked,open.checked,indoor.checked,quiet.checked].filter(Boolean).length;
        if(filterButton){
            filterButton.classList.toggle('is-active',filtered>0);
            filterButton.setAttribute('aria-label',filtered?'篩選（已套用 '+filtered+' 項）':'篩選');
        }
        if(illustration&&!ctx.ui.mapGeo)illustration.select(selected.id);
        if(preview){
            savedTitle.hidden=true;
            summary.replaceChildren(document.createTextNode(selected.name+'・'+(type.value||'不限類型')));
            summary.insertAdjacentHTML('afterbegin',icon('filter'));
            preview.replaceChildren();
            preview.setAttribute('aria-label','站點：'+selected.name);
            node('span',null,preview,'map-drawer-grip').setAttribute('aria-hidden','true');
            const top=node('div',null,preview,'map-drawer-top');
            const artBox=node('div',null,top,'map-preview-frame');
            art(artBox,selected.id==='yingge'?'station-pottery':'corridor-railway','map-preview-art');
            const copy=node('div',null,top,'map-drawer-copy');
            node('h3',selected.name.replace(/車站$/,''),copy);
            const kinds=[...new Set(atStation.map(point=>point.type))].slice(0,3);
            node('p',kinds.length?kinds.join('・'):(selected.kind==='rail'?'臺鐵沿線車站':'公車站牌')+'・'+selected.district,copy,'map-drawer-meta');
            const chips=node('div',null,preview,'map-drawer-chips');
            if(selected.kind==='rail')node('span','沿線第 '+selected.order+' 站',chips);
            node('span',atStation.length?'附近 '+atStation.length+' 處':'附近待整理',chips,'is-lime');
            node('span','班次待確認',chips);
            const pinned=ctx.data.stationBookmarks.includes(selected.id);
            const mark=action(top,'',()=>{remember();ctx.undoable(d=>{
                d.stationBookmarks=pinned?d.stationBookmarks.filter(id=>id!==selected.id):[...d.stationBookmarks,selected.id];
            },pinned?'已取消收藏站點':'已收藏站點');},'map-drawer-save'+(pinned?' is-on':''));
            mark.innerHTML=glyph('bookmark');
            mark.setAttribute('aria-label',pinned?'取消收藏 '+selected.name:'收藏 '+selected.name);
            mark.setAttribute('aria-pressed',String(pinned));
            const go=action(preview,'',openMapDetails,'map-drawer-go');
            go.innerHTML='<span>去探索</span>'+glyph('chevron');
            go.setAttribute('aria-label','探索 '+selected.name+' 附近');
            const buttons=node('div',null,preview,'map-drawer-actions');
            const plan=action(buttons,'',()=>{remember();ctx.ui.journeyDestination=selected.name;ctx.ui.journeyId=null;ctx.ui.journeyTab='draft';ctx.go('core-journeys');},'map-drawer-btn');
            plan.innerHTML=glyph('plus')+'<span>加入行程</span>';
            const more=action(buttons,'',()=>{remember();infoSheet.open();},'map-drawer-btn');
            more.innerHTML=glyph('info')+'<span>站點資訊</span>';
            const infoSheet=Sheet(preview,ctx,{key:'station-'+selected.id,title:selected.name});
            const facts=node('dl',null,infoSheet.body,'map-station-facts');
            const fact=(term,value)=>{node('dt',term,facts);node('dd',value,facts);};
            fact('類型',selected.kind==='rail'?'臺鐵沿線車站':'公車站牌');
            fact('行政區',selected.district??'未核對');
            if(selected.kind==='rail')fact('路廊站序','第 '+selected.order+' 站');
            fact('出口',selected.exits?.join('、')??'未核對');
            fact('附近地方',atStation.length?atStation.length+' 處（含待核對資料）':'尚無資料');
            node('p','即時班次與步行時間待確認',infoSheet.body,'node-note');
            if(/^https:\/\//.test(selected.source??'')){
                const src=node('a','站點資料來源',infoSheet.body,'node-text map-station-source');
                src.href=selected.source;src.target='_blank';src.rel='noopener noreferrer';
            }
        }
        if(savedCount){
            savedTitle.textContent=bookmarks.length?'地方已收藏':'地方收藏';
            savedCount.textContent='收藏 '+new Set([...bookmarks,...ctx.data.stationBookmarks]).size+' 處';
        }
        for(const [id,button] of stationButtons){
            button.setAttribute('aria-pressed',String(id===selected.id));
            if(id===selected.id&&id!==trackedStation&&track.isConnected){
                trackedStation=id;
                track.scrollLeft=button.offsetLeft-track.offsetLeft-(track.clientWidth-button.clientWidth)/2;
            }
        }

        // Area and station: the district is the page context, the station line holds exits and its own bookmark.
        const area=action(listHead,'',()=>{panel.scrollTop=0;panel.showModal();},'place-area');
        area.innerHTML=glyph('pin')+'<span class="place-area-name"></span><span class="place-area-station"></span>';
        area.querySelector('.place-area-name').textContent=selected.district;
        area.querySelector('.place-area-station').textContent=(selected.id==='yingge'?'鶯歌車站':selected.name)+' ▾';
        area.setAttribute('aria-label','目前區域 '+selected.district+'，'+selected.name+'，切換站點');
        const stationLine=node('div',null,listHead,'place-station');
        if(selected.exits?.length)node('span','出口 '+selected.exits.join('、'),stationLine);
        // Monthly gate counts describe a usual day; they are never shown as live crowding.
        if(selected.kind==='rail'){
            const usual=node('ul',null,listHead,'trip-stats station-traffic');
            usual.hidden=true;
            stationTraffic??=fetch('assets/data/station-traffic.json').then(row=>row.ok?row.json():null).catch(()=>null);
            stationTraffic.then(data=>{
                const row=data?.stations[selected.id];
                if(!row||!usual.isConnected)return;
                const period=data.from.slice(0,7).replace('-','/')+'–'+data.until.slice(5,7)+' 日均，非即時';
                for(const [value,caption] of [[people(row.weekday),'平日進出'],[people(row.weekend),'假日進出']]){
                    const item=node('li',null,usual);item.innerHTML=glyph('users');node('b',value,item);node('small',caption,item);
                }
                usual.setAttribute('aria-label','臺鐵統計 '+period);usual.title=period;
                node('li',period,usual,'trip-stats-note');
                usual.hidden=false;
            });
        }
        const stationSaved=ctx.data.stationBookmarks.includes(selected.id);
        const saveStation=action(stationLine,stationSaved?'已收藏站點':'收藏站點',()=>{remember();ctx.undoable(d=>{
            d.stationBookmarks=stationSaved?d.stationBookmarks.filter(id=>id!==selected.id):[...d.stationBookmarks,selected.id];
        },stationSaved?'已取消收藏站點':'已收藏站點');},'node-text');
        saveStation.setAttribute('aria-pressed',String(stationSaved));
        link(stationLine,'站點來源',selected.source).title='座標 '+selected.lat.toFixed(5)+'、'+selected.lon.toFixed(5);
        if(selected.kind==='bus')link(stationLine,'桃園公車官方查詢',data.references.bus);

        // Category pills scroll sideways; choosing one filters the list straight away.
        if(!embedded){
            const pills=node('div',null,listHead,'place-pills');
            pills.setAttribute('role','group');pills.setAttribute('aria-label','地點類型');
            for(const [id,label] of categoryPills(atStation,type.value)){
                const pill=action(pills,label,()=>{type.value=id;draw();},'place-pill');
                pill.setAttribute('aria-pressed',String(type.value===id));
            }
            queueMicrotask(()=>revealInRow(pills,pills.querySelector('[aria-pressed=true]')));
        }

        if(!matches.length){
            const empty=node('div',null,details,'place-empty');
            node('strong',atStation.length?'沒有符合篩選的地方':'這一站還沒有核對過的地方',empty);
            if(atStation.length)action(empty,'顯示全部',()=>{type.value='';walk.value='';walk.sync?.();free.checked=false;open.checked=false;indoor.checked=false;quiet.checked=false;draw();},'place-pill');
        }
        for(const point of matches)PlaceCard(details,ctx,point,{art:artworkFor(point),before:remember,open:()=>openDetail(point,selected)});

        const sourceLine=sourceNotice(matches.length?matches:atStation);
        if(sourceLine){
            node('p',sourceLine,notice);
        }
        const reopen=ctx.ui.placeSheet&&matches.find(point=>point.id===ctx.ui.placeSheet);
        // The list goes back up first, so the place the person was reading stays on top of it.
        if(reopen&&ctx.ui.mapDetailsOpen)openMapDetails();
        if(reopen&&!detail)openDetail(reopen,selected);
    }
    for(const control of [station,type,walk,free,open,indoor,quiet])control.addEventListener('change',draw);
    if(ctx.ui.focusPlace){type.value='';type.sync?.();walk.value='';free.checked=false;open.checked=false;
        for(const extra of [indoor,quiet])if(extra&&'checked' in extra)extra.checked=false;
        // Arriving from 我的收藏 or a recommendation opens that place's detail.
        if(data.places.some(point=>point.id===ctx.ui.focusPlace&&point.station===station.value))ctx.ui.placeSheet=ctx.ui.focusPlace;}
    draw();
    if(ctx.ui.focusPlace){
        const focus=ctx.ui.focusPlace;ctx.ui.focusPlace=null;
        requestAnimationFrame(()=>details.querySelector('[data-place="'+CSS.escape(focus)+'"]')?.scrollIntoView({block:'center'}));
    }
    const back=ctx.ui.placesScroll;
    if(back&&!embedded){
        ctx.ui.placesScroll=null;
        if(back.station===station.value)requestAnimationFrame(()=>window.scrollTo(0,back.y));
    }
    if(ctx.ui.mapDetailsOpen)openMapDetails();
}

const normalizeSearch=text=>String(text??'').normalize('NFKC').toLowerCase().replaceAll('台','臺').replace(/\s+/g,'');
export function searchPlaces(data,query){
    const term=normalizeSearch(query);
    if(!term)return [];
    return [...data.rail,...data.bus,...data.places].filter(row=>
        normalizeSearch([row.name,row.district,row.type,row.summary,...(row.aliases??[])].join(' ')).includes(term)
    ).slice(0,12);
}
