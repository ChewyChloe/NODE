import {activeCommunity,communityFeed} from './community-data.js';
import {crowdInformation,eventTime,matchVenue,normalizeActivities,placeStatus} from './local-intelligence.js';
import {advisoryCopy,advisoryFor} from './place-intelligence.js';
import {filterActivities} from './activity-radar.js';
import {localDay} from '../local/domain.js';
import {icon} from '../icons.js';
import {statePanel} from './state-panel.js';
import {eligibleActivities,loadActivities,loadPlaceData,validatePlaceData} from '../repository.js';
export {loadPlaceData,validatePlaceData};
import {placeMap} from './place-map.js';
import {nodeApi} from './api.js';
import {node,action,field,card,capsuleField,distanceField,sheetHandle,sheetRow} from '../local/ui.js';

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
    const loading=statePanel(parent,{type:'loading',title:'正在載入核對過的地方資料…'});
    loadPlaceData().then(data=>{
        if(!loading.isConnected)return;
        loading.remove();
        renderPlaces(parent,ctx,data);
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

/** Price level and per-person range as Google Maps shows it; nothing is shown as Google's unless Google sent it. */
function restaurantPrice(facts,id){
    const fact=node('div',null,facts,'corridor-fact corridor-fact-price');
    decorate(node('dt','價位',fact),'bag');
    const value=node('dd',null,fact);
    node('span','讀取中',value);
    nodeApi('/api/places/price?id='+encodeURIComponent(id),{signal:AbortSignal.timeout(6000)})
        .then(response=>response.ok?response.json():null).catch(()=>null).then(body=>{
            if(!value.isConnected)return;
            value.replaceChildren();
            if(!body?.available||!body.found||(body.level===null&&!body.range)){node('span','未確認',value);return;}
            if(body.level!==null)node('span',body.level===0?'免費':'$'.repeat(body.level),value,'price-level');
            if(body.range)node('span','每人 NT$'+body.range.from+(body.range.to?'–'+body.range.to:'+'),value);
            const credit=node('a','資料來自 Google 地圖',value,'node-text');
            credit.href=body.maps??'https://maps.google.com/';credit.target='_blank';credit.rel='noopener noreferrer';
        });
}
function placeFact(list,name,label,lines,cls=''){
    const fact=node('div',null,list,'corridor-fact '+cls);
    decorate(node('dt',label,fact),name);
    const value=node('dd',null,fact);
    for(const line of lines)node('span',line,value);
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

function taoyuanDirectory(parent,controls){
    const sheet=corridorSheet(parent,controls,'taoyuan-directory','全桃園景點','map','全桃園景點','node-text');
    let loaded=false;
    sheet.addEventListener('toggle',async()=>{
        if(!sheet.open||loaded)return;
        loaded=true;
        const status=node('p','正在載入景點…',sheet);
        try{
            const response=await fetch('assets/data/taoyuan-places.json');
            if(!response.ok)throw new Error('catalog');
            const catalog=await response.json();
            const districts=Object.keys(catalog.districts);
            status.textContent='依行政區瀏覽。開放時間與交通請另行確認。';
            const filter=field(sheet,'行政區','district',{options:districts.map(name=>[name,name]),value:districts[0]});
            const rows=node('ul',null,sheet,'taoyuan-place-list');
            const draw=()=>{
                rows.replaceChildren();
                for(const place of catalog.places.filter(item=>item.district===filter.value)){
                    const row=node('li',null,rows);
                    node('strong',place.name,row);
                    if(place.address)node('p',place.address,row);
                    const query=new URLSearchParams({api:'1',query:place.lat+','+place.lon});
                    link(row,'在地圖查看 '+place.name,'https://www.google.com/maps/search/?'+query);
                }
            };
            filter.addEventListener('change',draw);
            draw();
            link(sheet,'觀光署開放資料來源',catalog.sourceURL);
        }catch{
            status.textContent='景點資料暫時無法讀取。';
            loaded=false;
        }
    });
}

function renderPlaces(parent,ctx,data){
    const embedded=parent.classList.contains('map');
    const stops=[...data.rail,...data.bus];
    const preferences=ctx.ui.placeFilters??={};
    const toolbar=embedded?node('section',null,parent,'map-toolbar'):null;
    const searchRow=toolbar?node('div',null,toolbar,'map-search-row'):null;
    const transport=toolbar?node('div',null,toolbar,'map-transport'):null;
    const labels=toolbar?node('div',null,toolbar,'map-labels'):null;
    const banner=node('section',null,labels??parent,'corridor-saved');
    decorate(node('div',null,banner,'corridor-symbol'),'save');
    const bannerCopy=node('div',null,banner);
    const savedTitle=node('h3','地方收藏',bannerCopy);
    const savedCount=node('p',null,bannerCopy);
    if(!embedded)art(banner,'pottery-transparent','corridor-saved-art');

    const panel=embedded?corridorSheet(parent,searchRow,'map-filters','探索篩選','filter','篩選','map-filter-button'):
        node('section',null,parent,'corridor-filters');
    if(!embedded)decorate(node('h3','探索篩選',panel),'filter');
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
                details.querySelector(entry.station?'[data-place="'+CSS.escape(entry.id)+'"]':'.corridor-station')?.scrollIntoView({block:'nearest'});
                search.value='';results.replaceChildren();
            },'node-text');
        };
        search.addEventListener('input',display);
        category.addEventListener('change',display);
        loadActivities().then(feed=>{activityItems=filterActivities(eligibleActivities(feed,localDay()),{},localDay());if(search.isConnected)display();}).catch(()=>{});
        display();
    }
    const choice=(label,key,options,value)=>embedded?capsuleField(filters,label,options,value):field(filters,label,key,{options,value});
    const station=choice('查看站點','station',stops.map(s=>[s.id,s.name]),ctx.ui.placeStation??'yingge');
    const type=choice('景點類型','type',[['','不限'],...[...new Set(data.places.map(p=>p.type))].map(p=>[p,p])],preferences.kind??'');
    const limits=[['','不限'],['500','500 公尺'],['1000','1 公里'],['2000','2 公里']];
    const walk=embedded?distanceField(filters,'步行距離上限',limits,preferences.walk??''):
        field(filters,'步行距離上限','walk',{options:limits,value:preferences.walk??''});
    const checks=node('div',null,panel,'corridor-checks');
    const free=field(checks,'只顯示確認免費','free',{type:'checkbox',value:preferences.free});
    const open=field(checks,'只顯示已確認開放','open',{type:'checkbox',value:preferences.open});
    const comfort=sheetRow(panel,'探索舒適度',{className:'corridor-comfort'});
    const indoor=field(comfort,'室內優先（只顯示室內）','indoor',{type:'checkbox',value:preferences.indoor});
    const quiet=field(comfort,'只顯示有安靜證據的地點','quiet',{type:'checkbox',value:preferences.quiet});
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
    const details=node('section',null,detailSheet??parent,'corridor-details');
    const summary=labels?decorate(action(labels,'',()=>panel.showModal(),'map-summary'),'filter'):null;
    if(embedded)action(panel,'套用篩選',()=>{draw();const point=stops.find(row=>row.id===station.value);if(point)map.focus(point);panel.close();},'node-action');
    const routeSheet=embedded?corridorSheet(parent,labels,'map-corridor-route','沿線站序','train','沿線站序','map-summary'):null;
    taoyuanDirectory(parent,labels??parent);
    const routes=node('section',null,routeSheet??parent,'corridor-routes');
    if(!routeSheet)decorate(node('h3','路廊路線圖',routes),'pin');
    node('p','即時班次待確認',routes,'node-note');
    const track=node('div',null,routes,'corridor-track');
    let trackedStation;
    const stationButtons=data.rail.map(stop=>{
        const button=action(track,'',()=>{
            selectStop(stop.id);
            if(routeSheet){routeSheet.close();openMapDetails();}
        },'corridor-stop');
        node('span','站',button);
        node('small',stop.name,button);
        return [stop.id,button];
    });
    const routeActions=node('div',null,routes,'corridor-route-actions');
    const mapPanel=embedded?node('div',null,parent,'corridor-inline-map'):
        corridorSheet(parent,routeActions,'corridor-map','地理地圖','map','開啟地圖','node-text lime');
    if(embedded){
        parent.insertBefore(mapPanel,preview);
        action(routeActions,'探索版圖',()=>ctx.go('core-atlas'),'node-text lime');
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
    const evidence=corridorSheet(parent,routeActions,'corridor-evidence','路廊資料與交通費率','task','資料與費率','node-text');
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

    function selectStop(id){
        station.value=id;
        station.sync?.();
        draw();
        if(embedded&&station.value)map.focus(stops.find(row=>row.id===station.value));
    }
    function draw(){
        details.replaceChildren();
        const selected=stops.find(row=>row.id===station.value);
        if(!selected)return;
        ctx.ui.placeStation=selected.id;
        Object.assign(preferences,{kind:type.value,walk:walk.value,free:free.checked,open:open.checked,indoor:indoor.checked,quiet:quiet.checked});
        const matches=surroundingPlaces(data,selected.id,{kind:type.value,walk:walk.value?Number(walk.value):Infinity,free:free.checked,confirmed:open.checked,indoor:indoor.checked,quiet:quiet.checked});
        const bookmarks=ctx.data.favorites.map(item=>item.place);
        if(preview){
            savedTitle.hidden=true;
            summary.replaceChildren(document.createTextNode(selected.name+'・'+(type.value||'不限類型')));
            summary.insertAdjacentHTML('afterbegin',icon('filter'));
            preview.replaceChildren();
            const artName=selected.id==='yingge'?'station-pottery':'corridor-railway';
            art(preview,artName,'map-preview-art');
            const copy=node('div',null,preview);
            node('h3',selected.name,copy);
            node('p',selected.id==='yingge'?'陶瓷小鎮・地方故事':selected.district+'・站點情報',copy);
            node('p','步行與交通請核對',copy,'node-note');
            action(preview,'探索附近 ›',openMapDetails,'map-explore-cta');
        }
        savedTitle.textContent=bookmarks.length?'地方已收藏':'地方收藏';
        savedCount.textContent=embedded?'收藏 '+new Set([...bookmarks,...ctx.data.stationBookmarks]).size+' 處':bookmarks.length?'已收藏 '+bookmarks.length+' 個地方':'把下次想去的地方收藏起來';
        for(const [id,button] of stationButtons){
            button.setAttribute('aria-pressed',String(id===selected.id));
            if(id===selected.id&&id!==trackedStation){
                trackedStation=id;
                track.scrollLeft=button.offsetLeft-track.offsetLeft-(track.clientWidth-button.clientWidth)/2;
            }
        }

        const tile=node('article',null,details,'corridor-station');
        decorate(node('div',null,tile,'corridor-symbol'),selected.kind==='rail'?'train':'bus');
        const copy=node('div',null,tile,'corridor-station-copy');
        node('h3',selected.id==='yingge'?'鶯歌車站':selected.name,copy);
        node('p',selected.district+(selected.kind==='rail'?'・路廊第 '+selected.order+' 站':''),copy);
        node('p','出口：'+(selected.exits?.join('、')??'未核對')+'，票價：未知',copy);
        const stationSaved=ctx.data.stationBookmarks.includes(selected.id);
        action(copy,stationSaved?'取消收藏站點':'收藏站點',()=>ctx.change(d=>{
            d.stationBookmarks=stationSaved?d.stationBookmarks.filter(id=>id!==selected.id):[...d.stationBookmarks,selected.id];
        },'車站收藏已更新'),'node-text');
        link(copy,'站點來源',selected.source).title='座標 '+selected.lat.toFixed(5)+'、'+selected.lon.toFixed(5);
        if(selected.kind==='bus')link(copy,'桃園公車官方查詢',data.references.bus);
        if(selected.id==='yingge')art(tile,'yingge-station','corridor-station-art');

        if(!matches.length)card(details,'目前沒有已核對的符合項目','資料不足時可以查看其他站點或取消篩選。');
        for(const point of matches){
            const box=node('article',null,details,'corridor-place');
            box.dataset.place=point.id;
            const saved=bookmarks.includes(point.id);
            const toggle=()=>ctx.change(d=>{
                d.favorites=saved?d.favorites.filter(item=>item.place!==point.id):[...d.favorites,{id:point.id,place:point.id,status:'wish'}];
                if(saved)for(const list of d.lists)list.items=list.items.filter(id=>id!==point.id);
            },saved?'地方已取消收藏':'地方已收藏');
            const intro=node('div',null,box,'corridor-place-intro'+(point.id==='ceramics'?' has-picture':''));
            if(point.id==='ceramics')art(intro,'station-pottery','corridor-place-art');
            const info=node('div',null,intro,'corridor-place-info');
            const heading=node('div',null,info,'corridor-place-heading');
            node('h3',point.name,heading);
            const quick=decorate(action(heading,'',toggle,'corridor-bookmark'),'save');
            quick.setAttribute('aria-label',saved?'移除此收藏':'快速收藏此地方');
            quick.setAttribute('aria-pressed',String(saved));
            decorate(node('p',point.type+'・'+point.setting+'・'+point.district,info,'corridor-category'),'museum');
            node('p',point.summary,info);
            const advisory=advisoryFor(ctx.data.announcementDrafts,{id:point.id,day:localDay()});
            if(advisory.status!=='unknown')node('p',advisoryCopy[advisory.status],box,'core-warning');
            const verifiedStatus=placeStatus(point.intelligence,{id:point.id});
            if(verifiedStatus.blocks)node('p','地方資訊有異動或衝突，先暫停順訪。',box,'core-warning');
            const facts=node('dl',null,box,'corridor-facts');
            const crowd=crowdInformation(point.crowdEvidence);
            const hours=(point.hours??'待確認').split(/[；，](?=假日 |每月|辦事處|假日與)/u);
            placeFact(facts,'clock','開放時間',hours,'corridor-fact-hours');
            if(point.id.startsWith('tour-restaurant_'))restaurantPrice(facts,point.id);
            else placeFact(facts,'bag','門票',point.admission
                ?[point.admission.label,...(point.admission.note?[point.admission.note]:[]),'官網核對 '+point.admission.checked]
                :[point.price===0?'免費':'未確認']);
            placeFact(facts,'walk','步行路線',point.walking
                ? [point.walking.meters+' 公尺','約 '+Math.ceil(point.walking.seconds/60)+' 分']
                : ['尚未驗證']);
            if(point.walking)placeFact(facts,'cal','核對日期',[point.walking.checkedOn]);
            if(point.crowdEvidence?.length)placeFact(facts,'user','人潮',[crowd.message??'有來源資料可供核對']);

            if(point.id==='ceramics'){
                const duration=field(box,'想停留多久','stay',{options:[15,30,60,90].map(n=>[String(n),n+' 分鐘']),value:preferences.stay??'30'});
                duration.addEventListener('change',()=>{preferences.stay=duration.value;});
                const actions=node('div',null,box,'corridor-actions');
                const check=decorate(action(actions,'檢查可行探索',()=>{
                    ctx.ui.lens={demo:false,depart:600,arrive:780,buffer:ctx.data.profile.buffer,
                        minimumStaySeconds:Number(duration.value)*60,preferredPlace:point.id};
                    ctx.go('core-lens');
                },'node-text lime'),'walk');
                check.disabled=advisory.blocks;
                decorate(action(actions,saved?'取消地方收藏':'收藏地方',toggle,'node-text'),'save');
            }else decorate(action(box,saved?'取消地方收藏':'收藏地方',toggle,'node-text'),'save');
            const links=node('div',null,box,'corridor-links');
            decorate(action(links,'在車窗模式閱讀',()=>{
                ctx.ui.guide={index:0,sim:false,reverse:false,selectedStation:selected,selectedPlace:point.id};
                ctx.go('core-window');
            },'node-text'),'map');
            if(point.id==='ceramics')decorate(action(links,'閱讀地方故事',()=>ctx.go('local-culture'),'node-text'),'museum');
            action(links,'此地的歷史',()=>{ctx.ui.historyPlace=point.id;ctx.ui.knowledgeId=null;ctx.go('local-time');},'node-text');
            action(links,'此地的留言牆',()=>{ctx.ui.memoryPlace=point.id;ctx.go('local-memory');},'node-text');
            const source=decorate(link(box,'地方資料來源',point.source),'task');
            source.classList.add('corridor-source');
            node('span','↗',source).setAttribute('aria-hidden','true');
        }
    }
    for(const control of [station,type,walk,free,open,indoor,quiet])control.addEventListener('change',draw);
    draw();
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
