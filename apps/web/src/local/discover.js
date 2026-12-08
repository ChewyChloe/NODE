import {icon} from '../icons.js';
import {readDevicePosition} from '../core/device-position.js';
import {createJourneyMemory,linkJourneyVisit} from '../core/journey-memory.js';
import {calendarWindow} from '../core/calendar-import.js';
import {planTrip} from '../planning/engine.js';
import {corridorMark} from '../core/activity-mark.js';
import {localMemoryPreview} from '../core/history-source.js';
import {growthTasks,verifiedVisits} from '../core/growth.js';
import {loadPlaceData} from '../repository.js';
import {statePanel} from '../core/state-panel.js';
import {stations,places,types,localDay,roleNames,stationById,placeById,taskProgress,earnedBadges,collection,newVisit,checkPosition,newId} from './domain.js';
import {node,action,field,opts,formFor,card,photoData} from './ui.js';

const stationOptions=stations.map(s=>[s.id,s.name]);
const placeOptions=[['','未指定'],...places.map(s=>[s.id,s.name])];
const labels={visit:'定位打卡',exhibition:'展覽',walk:'散步',district:'街區',goal:'個人目標'};
const artByStation={taipei:'stamp-2',yingge:'stamp-0',zhongli:'stamp-1'};
function picture(parent,src,title='') {
    const im=node('img',null,parent);
    im.src=src;im.alt=title;
    return im;
}

export function passportPanel(parent,ctx) {
    const collected=collection(ctx.data.visits);
    const month=localDay().slice(0,7);
    const badges=earnedBadges(ctx.data.visits);
    const metrics=node('div',null,parent,'node-metrics');
    for (const [label,value] of [['站點印章',collected.size+'/'+stations.length],['本月探索',ctx.data.visits.filter(r=>r.date.startsWith(month)).length],['任務徽章',badges.length]]) {
        const tile=node('article',null,metrics);
        node('strong',value,tile);
        node('span',label,tile);
    }
    node('h3','站點印章',parent);
    const grid=node('div',null,parent,'node-stamps');
    for (const station of stations) {
        const got=collected.has(station.id);
        const btn=action(grid,'',()=>{ctx.ui.stamp=station.id;ctx.redraw();},'node-stamp');
        btn.setAttribute('aria-label',station.name+'印章：'+(got?'已解鎖':'未解鎖'));
        const image=got&&artByStation[station.id] ? picture(btn,(ctx.webRoot??'')+'assets/'+artByStation[station.id]+'.png') : (()=>{const mark=node('strong',got?null:'？',btn);if(got)mark.innerHTML=icon('check');return mark;})();
        image.className='node-stamp-art';
        node('span',station.name,btn);
    }
    const selected = stationById(ctx.ui.stamp);
    if(selected) {
        const found=ctx.data.visits.find(r=>r.station===selected.id&&r.origin==='device');
        const tile=card(parent,selected.name+'印章',found?'首次取得 · '+found.date:'尚未解鎖 · 在站點附近以裝置定位打卡','pink');
        if(selected.id==='yingge')action(tile,'閱讀陶藝地方故事',()=>ctx.go('local-culture'));
    }
    const placesEarned=new Map();
    for(const visit of verifiedVisits(ctx.data))if(visit.place&&!placesEarned.has(visit.place))placesEarned.set(visit.place,visit);
    loadPlaceData().then(catalog=>{
        if(!grid.isConnected)return;
        const section=node('section');
        grid.after(section);
        const corridor=corridorMark(ctx.data,catalog.rail.filter(row=>stationById(row.id)));
        card(section,'路廊探索紀念章',corridor?corridor.date+' · '+corridor.count+' 站有定位證據':'臺北、鶯歌、中壢均完成定位打卡後取得','lime');
        if(placesEarned.size)node('h3','景點印章',section);
        for(const [id,visit] of placesEarned){
            const place=catalog.places.find(row=>row.id===id&&row.station===visit.station);
            if(place)card(section,place.name,visit.date+' · 景點附近裝置定位','lime');
        }
    }).catch(()=>{});
    if(ctx.data.profile.activityMarks?.length){
        node('h3','活動紀念章',parent);
        for(const mark of ctx.data.profile.activityMarks){
            if(!ctx.data.visits.some(row=>row.id===mark.visitId&&row.origin==='device'&&row.kind==='visit'&&row.place===mark.place))continue;
            const tile=card(parent,mark.title,mark.date+' · 活動時段有場館附近定位紀錄','cream');
            const link=node('a','查閱活動來源',tile,'node-text');link.href=mark.source;
        }
    }
    if(badges.length) {
        node('h3','已取得徽章',parent);
        for(const badge of badges)card(parent,badge.reward,badge.earnedMonth??'一次限定任務','lime');
    }
    ctx.badgeCollection?.(parent,'passport');
    const actions=node('div',null,parent,'node-bar node-wrap');
    action(actions,'站點打卡',()=>ctx.go('local-checkin'));
    action(actions,'探索紀錄',()=>ctx.go('local-history'),'node-text');
}
export function checkin(parent,ctx) {
    const controls=node('div',null,parent,'node-form');
    const choose=field(controls,'選擇站點','station',{options:stationOptions,value:ctx.ui.checkStation??'yingge'});
    const linked=ctx.data.journeys.find(row=>row.id===ctx.ui.checkinJourney);
    if(linked){
        node('p','打卡將連結至這趟旅程。',controls,'node-note');
        action(controls,'改為獨立打卡',()=>{ctx.ui.checkinJourney=null;ctx.redraw();},'node-text');
    }
    const spot=field(controls,'打卡地點','check-place',{options:[['','車站']],value:''});
    let placesForCheckin=[];
    const spotsMatch=id=>placesForCheckin.some(row=>row.station===choose.value&&row.id===id);
    function updateSpots(){
        spot.replaceChildren(new Option('車站',''),...placesForCheckin.filter(row=>row.station===choose.value).map(row=>new Option(row.name,row.id)));
    }
    loadPlaceData().then(catalog=>{
        placesForCheckin=catalog.places.filter(row=>row.trust==='verified-static');
        updateSpots();
        if(spotsMatch(linked?.placeId))spot.value=linked.placeId;
    }).catch(()=>{});
    choose.addEventListener('change',()=>{ctx.ui.checkStation=choose.value;updateSpots();});
    const geoAllowed=Boolean(ctx.data.profile.geo);
    if(!geoAllowed)statePanel(controls,{type:'location_permission',title:'打卡需要一次定位',
        description:'先選好站點，再按「允許定位並打卡」。定位只用來確認你在站點 180 公尺內，只存在這台裝置，可隨時在個人設定關閉。'});
    const saved=ctx.ui.checkMessage;
    const msg=node('p',saved?.text??(geoAllowed?'定位需在站點 180 公尺內，並計入裝置回報的誤差。':null),controls,saved?.error?'node-error':'node-note');
    msg.setAttribute('role','status');
    function report(text,error=true){
        msg.textContent=text;msg.className=error?'node-error':'node-note';
        ctx.ui.checkMessage={text,error};
    }
    const verify=action(controls,geoAllowed?'定位並打卡':'允許定位並打卡',()=>{
        if(!ctx.current().profile.geo){
            // The tap itself is the consent: store it, then continue straight into the location request.
            ctx.ui.checkMessage=null;ctx.ui.autoVerify=true;
            ctx.change(data=>{data.profile.geo=true;},'已允許打卡時定位');
            return;
        }
        if(!window.nodeNative?.location&&!navigator.geolocation){report('此裝置或頁面無法提供定位。');return;}
        const id=choose.value;
        const point=placesForCheckin.find(row=>row.id===spot.value&&row.station===id);
        if(linked&&(linked.stationId&&linked.stationId!==id||linked.placeId&&linked.placeId!==point?.id)){
            report('請選擇原行程景點，或改為獨立打卡。');return;
        }
        verify.disabled=true;
        report('正在取得位置…',false);
        readDevicePosition(position=>{
            verify.disabled=false;
            if(!msg.isConnected || !ctx.current().profile.geo)return;
            const status=checkPosition(position,point??stationById(id),Date.now(),point?70:180);
            if(status!=='verified') {
                report({accuracy:'定位精確度不足，請移到開闊處再試。',distance:'位置超出選定地點範圍。',invalid:'定位資料無效或逾時。'}[status]);return;
            }
            const entry={...newVisit(id),place:point?.id??'',role:ctx.current().profile.role};
            const duplicate=v=>v.station===id&&v.place===entry.place&&v.date===entry.date&&v.origin==='device';
            if(ctx.current().visits.some(duplicate)){report('今天已在此地點打卡。');return;}
            ctx.ui.checkMessage={text:'定位打卡成功，已更新正式護照。',error:false};
            const journeyId=ctx.ui.checkinJourney;
            ctx.change(data=>{
                if(data.visits.some(duplicate))throw new Error('今天已在此地點打卡');
                data.visits.push(entry);
                const journey=data.journeys.find(row=>row.id===journeyId);
                if(journeyId&&!linkJourneyVisit(journey,entry))throw new Error('行程狀態或地點已變更，請重新開啟打卡。');
                const memory=createJourneyMemory(data,journey);
                if(memory)ctx.ui.checkMemory=memory.id;
                ctx.ui.checkinJourney=null;
            },'定位打卡成功','stamp');
        },error=>{
            verify.disabled=false;
            report(error.code===1?'定位權限遭拒，請在瀏覽器設定允許。':error.code===3?'定位逾時，請再試一次。':'目前無法取得定位。');
        },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    });
    if(ctx.ui.autoVerify&&geoAllowed){ctx.ui.autoVerify=false;queueMicrotask(()=>verify.click());}
    const demo=card(parent,'模擬打卡練習','演練資料獨立保存。','purple');
    action(demo,'執行模擬打卡',()=>{
        ctx.ui.checkMessage=null;
        ctx.change(d=>d.demoVisits.push(newVisit(choose.value,'demo')),'模擬打卡已保存');
    });
    node('p','演練紀錄 '+ctx.data.demoVisits.length+' 筆 · 正式紀錄 '+ctx.data.visits.filter(v=>v.origin==='device').length+' 筆',demo);
    action(parent,'查看護照',()=>ctx.go('passport'),'node-text');
    if(ctx.data.entries.some(row=>row.id===ctx.ui.checkMemory)){
        action(parent,'查看旅行回憶',()=>ctx.go('local-journal'));
        action(parent,'分享這段回憶',()=>{ctx.ui.shareTheme='journal';ctx.ui.shareEntry=ctx.ui.checkMemory;ctx.go('local-share');},'node-text');
    }
}
function plot(parent,records) {
    const visited=collection(records);
    const map=node('div',null,parent,'node-geo');
    map.setAttribute('aria-label','個人探索地圖，依站點經緯度示意');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 420 205');
    map.append(svg);
    const x=s=>62+(s.lon-121.22)*1010;
    const y=s=>148-(s.lat-24.95)*970;
    const line=document.createElementNS(svg.namespaceURI,'polyline');
    line.setAttribute('points',[...stations].reverse().map(s=>x(s)+','+y(s)).join(' '));
    line.setAttribute('fill','none');line.setAttribute('stroke','#8585ca');line.setAttribute('stroke-width','5');
    svg.append(line);
    for(const station of stations){
        const pin=document.createElementNS(svg.namespaceURI,'circle');
        pin.setAttribute('cx',x(station));pin.setAttribute('cy',y(station));pin.setAttribute('r','10');
        pin.setAttribute('fill',visited.has(station.id)?'#f350a7':'#fffaf4');
        pin.setAttribute('stroke','#171935');pin.setAttribute('stroke-width','3');
        const title=document.createElementNS(svg.namespaceURI,'text');
        title.textContent=station.name;
        title.setAttribute('x',x(station));title.setAttribute('y',y(station)+29);
        title.setAttribute('text-anchor','middle');title.setAttribute('font-size','15');
        svg.append(pin,title);
    }
    node('p','站點資料 © OpenStreetMap contributors。粉色表示已定位打卡。',parent,'node-note');
}
export function history(parent,ctx) {
    plot(parent,ctx.data.visits);
    const {form,finish}=formFor(parent,'查詢紀錄',values=>{
        ctx.ui.historyId=null;ctx.ui.historyDate=values.get('date');ctx.ui.historyStation=values.get('station');ctx.redraw();
    });
    field(form,'日期','date',{type:'date',value:ctx.ui.historyDate});
    field(form,'站點','station',{options:[['','全部'],...stationOptions],value:ctx.ui.historyStation});
    finish();
    const rows=ctx.data.visits.filter(v=>(!ctx.ui.historyId||v.id===ctx.ui.historyId)&&(!ctx.ui.historyDate||v.date===ctx.ui.historyDate)&&(!ctx.ui.historyStation||v.station===ctx.ui.historyStation));
    if(!rows.length)statePanel(parent,{type:'empty_history',actions:[{label:'開始探索',run:()=>ctx.go('explore')}]});
    const timeline=node('ol',null,parent,'node-history');
    for(const row of [...rows].sort((a,b)=>b.at.localeCompare(a.at))) {
        const entry=node('li',null,timeline);
        card(entry,stationById(row.station).name,row.date+' · '+labels[row.kind]+(row.origin==='manual'?' · 手動記錄':' · 裝置定位'));
    }
}
export function tasks(parent,ctx) {
    const period=localDay().slice(0,7);
    const rules=taskProgress(ctx.data.visits,period);
    if(ctx.data.profile.goal)card(parent,'你的探索目標',ctx.data.profile.goal,'pink');
    node('p','有空再完成就好。行程或交通不確定時，先照顧原定計畫。',parent,'node-note');
    for(const rule of rules){
        const item=card(parent,rule.label,`${rule.period==='monthly'?'每月重算':'一次限定'} · ${rule.reward}`,rule.complete?'lime':'purple');
        const progress=node('progress',null,item);
        progress.value=rule.progress;progress.max=rule.target;progress.setAttribute('aria-label',rule.label);
        node('p',rule.unlocked?(rule.complete?'已完成 · ':'')+rule.progress+'/'+rule.target:'待解鎖 · 先收集 '+rule.requires+' 枚印章',item);
    }
    const now=Date.now(),windowInfo=calendarWindow(ctx.data,now);
    const handoff=!ctx.ui.demoWorkspace&&navigator.onLine?window.nodePlanningContext:null;
    if(windowInfo?.freeMinutes>0){
        const gap=card(parent,'下一個行程前的空檔',windowInfo.freeMinutes+' 分鐘 · 保留既定行程期限','cream');
        const trip=handoff?.request;
        const destination=windowInfo.next.location?.trim();
        const station=stations.find(row=>row.id===trip?.destination);
        const destinationMatches=destination&&[trip?.destination,station?.name,trip?.destination==='ncu'?'國立中央大學':null,
            trip?.destination==='ncu'?'中央大學':null].includes(destination);
        const departAt=Math.max(windowInfo.freeFrom,trip?.departAt??Infinity);
        const arriveBy=Math.min(windowInfo.deadline,trip?.arriveBy??-Infinity);
        if(destinationMatches&&departAt<arriveBy&&['scheduled','live'].includes(handoff.evidence?.source)&&!handoff.evidence.archive){
            const result=planTrip({...trip,now,departAt,arriveBy,bufferSeconds:Math.max(trip.bufferSeconds,ctx.data.profile.buffer*60),
                preference:ctx.data.profile.interests[0]},handoff.evidence);
            for(const choice of result.recommendations.slice(0,3))
                node('p','順路任務 · 探索 '+choice.title+' · 可停 '+Math.floor(choice.visitSeconds/60)+' 分鐘',gap);
            if(result.recommendations.length)action(gap,'查看行程與班次',()=>ctx.go('core-lens'));
            else node('p','目前沒有可核對的順路任務。',gap,'node-note');
        }else action(gap,'先核對交通',()=>ctx.go('plan'),'node-text');
    }
    const growth=node('section',null,parent);
    loadPlaceData().then(catalog=>{
        if(!growth.isConnected)return;
        node('h3','探索主題',growth);
        const list=node('ul',null,growth,'growth-task-list');
        for(const mission of growthTasks(ctx.data,catalog,localDay())){
            const item=node('li',null,list);
            node('strong',mission.title,item);
            node('span',mission.period+' · '+(mission.complete?'完成':'待探索'),item);
        }
    }).catch(()=>{});
    ctx.badgeCollection?.(parent,'tasks');
    const {form,finish}=formFor(parent,'儲存探索紀錄',values=>{
        const kind=values.get('kind'),station=values.get('station');
        const place=values.get('place');
        if(kind==='walk'&&(place!=='yingge-walk'||station!=='yingge'))throw new Error('請選擇鶯歌站與指定散步路線');
        if(kind==='exhibition'&&(place!=='ceramics'||station!=='yingge'))throw new Error('請選擇鶯歌站與陶瓷博物館');
        ctx.change(d=>d.visits.push({id:newId(),station,place,kind,at:new Date().toISOString(),date:localDay(),origin:'manual'}),'已儲存手動紀錄','task');
    });
    field(form,'手動記錄類型','kind',{options:[['exhibition','參觀展覽'],['walk','完成散步'],['district','街區探索'],['goal','個人目標']],value:'district'});
    field(form,'探索站點','station',{options:stationOptions,value:'yingge'});
    field(form,'對應景點或路線','place',{options:placeOptions,value:''});
    finish();
    node('p','每月任務依紀錄日期重算，歷史紀錄仍可查閱。',parent,'node-note');
    const months=[...new Set(ctx.data.visits.map(v=>v.date.slice(0,7)))].reverse();
    if(months.length) {
        const {form,finish}=formFor(parent,'查詢任務歷史',values=>{ctx.ui.taskMonth=values.get('month');ctx.redraw();});
        field(form,'任務月份','month',{options:opts(months),value:ctx.ui.taskMonth??months[0]});finish();
        if(ctx.ui.taskMonth) {
            const completed=taskProgress(ctx.data.visits.filter(r=>r.date.slice(0,7)<=ctx.ui.taskMonth),ctx.ui.taskMonth).filter(r=>r.complete);
            card(parent,ctx.ui.taskMonth+' · 完成紀錄',completed.map(t=>t.reward).join('、')||'本月尚無已完成任務。');
        }
    }
}
export function favorites(parent,ctx){
    const mount=node('section',null,parent);
    const loading=node('p','正在讀取地方名稱…',mount,'node-note');
    const render=catalog=>{
        if(!mount.isConnected)return;
        loading.remove();
        renderFavorites(mount,ctx,catalog);
    };
    loadPlaceData().then(data=>render(data.places)).catch(()=>render([]));
}
function renderFavorites(parent,ctx,catalog) {
    const known=[...places,...catalog.filter(row=>!places.some(place=>place.id===row.id))];
    const placeName=id=>known.find(place=>place.id===id)?.name??id;
    const rows=[...known,...ctx.data.favorites.filter(item=>!known.some(p=>p.id===item.place))
        .map(item=>({id:item.place,name:item.place,type:'地方'}))];
    if(!ctx.data.favorites.length)statePanel(parent,{type:'empty_favorites',actions:[{label:'瀏覽探索地點',run:()=>ctx.go('explore')}]});
    const savedSection=node('section',null,parent,'favorites-saved');
    const more=node('details',null,parent,'favorites-discover');
    node('summary','瀏覽其他地方',more);
    for(const p of rows){
        const item=ctx.data.favorites.find(v=>v.place===p.id);
        const tile=card(item?savedSection:more,p.name,p.type+' · '+(item?(item.status==='wish'?'想去':'已去過（手動）'):'未收藏'),'purple');
        for(const [status,caption] of [['wish','想去'],['visited','標記已去過']]) action(tile,caption,()=>ctx.change(d=>{
            d.favorites=d.favorites.filter(f=>f.place!==p.id).concat({id:p.id,place:p.id,status});
        },'收藏已更新'));
        if(item)action(tile,'取消收藏',()=>ctx.change(d=>{d.favorites=d.favorites.filter(f=>f.place!==p.id);d.lists.forEach(l=>{l.items=l.items.filter(id=>id!==p.id);});},'已取消收藏'),'node-text');
    }
    const {form,finish}=formFor(parent,'新增收藏清單',v=>ctx.change(d=>{
        d.lists.push({id:newId(),name:v.get('list').trim(),items:v.getAll('place')});
    },'清單已建立'));
    parent.append(more);
    field(form,'清單名稱','list',{required:true,max:60});
    for(const saved of ctx.data.favorites) {
        const choose=field(form,placeName(saved.place),'place',{type:'checkbox',value:true});
        choose.value=saved.place;
    }
    finish();
    for(const list of ctx.data.lists){
        const tile=card(parent,list.name,list.items.map(placeName).join('、')||'尚無收錄景點','lime');
        for(const saved of ctx.data.favorites) {
            const includes=list.items.includes(saved.place);
            action(tile,(includes?'移除 ':'加入 ')+placeName(saved.place),()=>ctx.change(d=>{
                const target=d.lists.find(l=>l.id===list.id);
                target.items=includes?target.items.filter(id=>id!==saved.place):[...target.items,saved.place];
            },'清單已更新'),'node-text');
        }
        action(tile,'刪除清單',()=>ctx.remove(d=>{d.lists=d.lists.filter(x=>x.id!==list.id);},'清單已刪除'),'node-text');
    }
}
export function journal(parent,ctx) {
    action(parent,'拍照或編輯照片',()=>ctx.go('core-camera'),'node-text');
    const old=ctx.data.entries.find(e=>e.id===ctx.ui.editEntry);
    const journeys=ctx.data.journeys.filter(row=>row.status==='completed'&&row.visitIds.length);
    const verified=verifiedVisits(ctx.data);
    let journalPlaces=places;
    node('h3','我的繪本',parent);
    const comparison=ctx.ui.historyPair;
    if(comparison)node('p','將已核對的今昔來源加入新頁。',parent,'node-note');
    const included=(ctx.data.profile.bookPages??[]).map(id=>ctx.data.entries.find(row=>row.id===id)).filter(Boolean);
    if(!included.length)card(parent,'繪本還是空的','繪本由日誌頁組成。在下方寫第一篇日誌，保留「同時加入繪本」的勾選，就會出現在這裡。','cream');
    if(included.length){
        const preview=card(parent,'繪本預覽',included.length+' 頁','cream');
        const index=Math.min(ctx.ui.bookIndex??0,included.length-1),entry=included[index];
        node('h4','第 '+(index+1)+' 頁 · '+entry.date+' · '+stationById(entry.station).name,preview);
        if(entry.photo)picture(preview,entry.photo,'旅程照片').className='node-journal-photo';
        for(const source of (entry.historySources??[]).map(id=>ctx.data.sources.find(row=>row.id===id)).filter(row=>row?.photo)){
            picture(preview,source.photo,source.title).className='node-journal-photo';
            node('p',source.date+' · '+source.collector+' · '+source.rights,preview,'node-note');
        }
        node('p',entry.text,preview,'node-journal-copy');
        for(const [delta,label] of [[-1,'上一頁'],[1,'下一頁']])if(included[index+delta]){
            action(preview,label,()=>{ctx.ui.bookIndex=index+delta;ctx.redraw();});
            action(preview,delta<0?'往前移':'往後移',()=>ctx.change(draft=>{
                const list=draft.profile.bookPages;
                const at=list.indexOf(entry.id);
                [list[at],list[at+delta]]=[list[at+delta],list[at]];
                ctx.ui.bookIndex=at+delta;
            },'已調整繪本順序'),'node-text');
        }
    }
    const {form,finish}=formFor(parent,old?'更新日誌':'新增日誌',async values=>{
        const photo=await photoData(values.get('photo'));
        const value={id:old?.id??newId(),date:values.get('date'),station:values.get('station'),place:values.get('place'),
            type:values.get('type'),text:values.get('text').trim(),photo:photo??(values.has('deletePhoto')?'':old?.photo??'')};
        value.role=values.get('role');
        value.mood=values.get('mood').trim();
        value.theme=values.get('theme').trim();
        const journey=journeys.find(row=>row.id===values.get('journey'));
        if(journey){
            const linked=verified.some(v=>journey.visitIds.includes(v.id)&&v.station===value.station&&v.date===value.date&&(!value.place||v.place===value.place));
            if(!linked)throw new Error('請選擇與行程定位打卡相符的日期、車站與景點');
            value.journeyId=journey.id;
        }
        if(value.photo){
            const source=photo?{photoSource:'upload',photoTime:new Date().toISOString()}:{photoSource:old?.photoSource,photoTime:old?.photoTime};
            Object.assign(value,source);
        }
        const historySources=comparison?.place===value.place?comparison.sources:old?.place===value.place?old.historySources:undefined;
        if(historySources)value.historySources=historySources;
        if(!value.text&&!value.photo&&!historySources)throw new Error('請輸入心得或加入照片');
        if(value.place && journalPlaces.find(row=>row.id===value.place)?.station!==value.station)throw new Error('景點與站點不一致');
        const intoBook=values.has('addToBook')||Boolean(comparison&&historySources);
        ctx.ui.focusEntry=value.id;
        ctx.change(d=>{
            d.entries=d.entries.filter(x=>x.id!==value.id).concat(value);
            const pages=(d.profile.bookPages??[]).filter(id=>id!==value.id||intoBook);
            d.profile.bookPages=intoBook&&!pages.includes(value.id)?[...pages,value.id]:pages;
            ctx.ui.editEntry=null;ctx.ui.historyPair=null;
        },intoBook?'日誌已儲存，也加入繪本':'日誌已儲存');

    });
    field(form,'探索日期','date',{type:'date',value:old?.date??localDay(),required:true});
    field(form,'站點','station',{options:stationOptions,value:old?.station??comparison?.station??'yingge'});
    const journalPlace=field(form,'景點','place',{options:placeOptions,value:old?.place??''});
    loadPlaceData().then(catalog=>{
        journalPlaces=[...places,...catalog.places.filter(row=>!places.some(place=>place.id===row.id))];
        const value=journalPlace.value||old?.place||comparison?.place||'';
        journalPlace.replaceChildren(new Option('未指定',''),...journalPlaces.map(row=>new Option(row.name,row.id)));
        journalPlace.value=value;
    }).catch(()=>{});
    field(form,'來源旅程','journey',{options:[['','未連結'],...journeys.map(row=>[row.id,verified.find(visit=>row.visitIds.includes(visit.id))?.date+' · '+(stationById(row.stationId)?.name??row.destination)])],value:old?.journeyId??''});
    field(form,'旅伴','role',{options:Object.entries(roleNames),value:old?.role??ctx.data.profile.role});
    field(form,'心情','mood',{max:40,value:old?.mood??''});
    field(form,'主題','theme',{max:40,value:old?.theme??''});
    field(form,'景點類別','type',{options:opts(types),value:old?.type??'車站'});
    field(form,'心得','text',{type:'textarea',value:old?.text??'',max:3000});
    field(form,'旅程照片','photo',{type:'file'});
    if(old?.photo)field(form,'移除既有照片','deletePhoto',{type:'checkbox',value:false});
    field(form,'同時加入繪本','addToBook',{type:'checkbox',value:old?(ctx.data.profile.bookPages??[]).includes(old.id):true});
    finish();
    const filterBox=node('details',null,parent,'node-filter-box');
    const filterActive=Object.values(ctx.ui.journalFilter??{}).some(Boolean);
    filterBox.open=filterActive;
    node('summary',filterActive?'篩選日誌（已套用）':'篩選日誌',filterBox);
    const {form:filters,finish:apply}=formFor(filterBox,'套用篩選',values=>{
        ctx.ui.journalFilter=Object.fromEntries(values);ctx.redraw();
    });
    const filter=ctx.ui.journalFilter??{};
    field(filters,'查詢日期','date',{type:'date',value:filter.date});
    field(filters,'查詢站點','station',{options:[['','全部'],...stationOptions],value:filter.station});
    field(filters,'查詢類別','type',{options:[['','全部'],...opts(types)],value:filter.type});
    field(filters,'查詢旅伴','role',{options:[['','全部'],...Object.entries(roleNames)],value:filter.role});
    field(filters,'查詢主題','theme',{max:40,value:filter.theme});
    apply();
    const records=ctx.data.entries.filter(e=>Object.keys(filter).every(key=>!filter[key]||e[key]===filter[key]));
    if(!records.length)card(parent,'還沒有符合的日誌','把旅途中的小發現留在這裡');
    for(const entry of [...records].sort((a,b)=>b.date.localeCompare(a.date))){
        const tile=card(parent,`${entry.date} · ${stationById(entry.station).name}`,entry.type+(entry.place?' · '+(placeById(entry.place)?.name??entry.place):''),'purple');
        if(ctx.ui.focusEntry===entry.id){
            ctx.ui.focusEntry=null;tile.tabIndex=-1;
            requestAnimationFrame(()=>{tile.scrollIntoView({block:'center'});tile.focus({preventScroll:true});});
        }
        if(entry.photo){const photo=picture(tile,entry.photo,'旅程日誌照片');photo.className='node-journal-photo';photo.loading='lazy';}
        if(entry.role||entry.mood||entry.theme)node('p',[roleNames[entry.role],entry.mood,entry.theme].filter(Boolean).join(' · '),tile,'node-note');
        if(entry.journeyId)action(tile,'查看來源旅程',()=>{ctx.ui.journeyId=entry.journeyId;ctx.go('core-journeys');},'node-text');
        if(entry.photoSource)node('p',(entry.photoSource==='camera'?'相機':'上傳')+' · '+new Date(entry.photoTime).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),tile,'node-note');
        if(entry.text)node('p',entry.text,tile,'node-journal-copy');
        if(entry.photo||entry.journeyId)action(tile,entry.photo?'製作私人照片卡':'分享旅行回憶',()=>{ctx.ui.shareTheme='journal';ctx.ui.shareEntry=entry.id;ctx.go('local-share');},'node-text');
        const inBook=included.some(row=>row.id===entry.id);
        action(tile,inBook?'從繪本移除':'加入繪本',()=>ctx.change(draft=>{
            const pages=draft.profile.bookPages??[];
            draft.profile.bookPages=inBook?pages.filter(id=>id!==entry.id):[...pages,entry.id];
        },'已更新繪本'),'node-text');
        if(entry.place)action(tile,'查看此地留言牆',()=>{ctx.ui.memoryPlace=entry.place;ctx.go('local-memory');},'node-text');
        action(tile,'編輯日誌',()=>{ctx.ui.editEntry=entry.id;ctx.redraw();});
        action(tile,'刪除日誌',()=>ctx.remove(d=>{d.entries=d.entries.filter(e=>e.id!==entry.id);d.profile.bookPages=d.profile.bookPages?.filter(id=>id!==entry.id);},'日誌已刪除，也已從繪本移除'),'node-text');
    }
    action(parent,'地方留言牆',()=>{ctx.ui.memoryPlace=null;ctx.go('local-memory');},'node-text');
}

export function memoryWall(parent,ctx){
    if(ctx.ui.demoWorkspace){
        card(parent,'目前沒有地方心得','可在正式工作區查看自己的私人日誌與投稿草稿。','cream');
        action(parent,'回到示意工作區',()=>ctx.go('core-demo'));
        return;
    }
    const placeId=ctx.ui.memoryPlace;
    node('p','地方心得預設私人。這裡可以預覽投稿，所有操作都留在本機。',parent,'node-note');
    for(const entry of ctx.data.entries.filter(row=>row.place&&(!placeId||row.place===placeId))){
        const panel=card(parent,placeById(entry.place)?.name??stationById(entry.station)?.name,entry.date+' · '+(entry.memory?.status==='pending'?'待審草稿':'私人日誌'),'cream');
        node('p',entry.text,panel);
        const {form,finish}=formFor(panel,'檢查公開範圍',values=>{
            const minutes=values.get('minutes')===''?null:Number(values.get('minutes'));
            if(minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1440))throw new Error('請輸入 0 到 1440 分鐘');
            const details={tips:values.get('tips').trim(),conditions:values.get('conditions').trim(),
                reason:values.get('reason').trim(),minutes,sharePhoto:values.has('sharePhoto'),status:'pending',confirmed:true};
            const dialog=node('dialog',null,panel,'corridor-sheet');
            dialog.setAttribute('aria-label','確認投稿範圍');
            node('h3','確認投稿範圍',dialog);
            const preview=localMemoryPreview({...entry,memory:details});
            node('p',[preview.date,preview.text,preview.tips,preview.conditions,preview.reason].filter(Boolean).join(' · '),dialog);
            if(preview.minutes!==null)node('p','停留 '+preview.minutes+' 分鐘',dialog);
            if(preview.photo)picture(dialog,preview.photo,'選擇附上的地方照片').className='node-journal-photo';
            if(preview.photo)node('p','請檢查照片是否含有可識別的臉孔或住址。',dialog,'node-note');
            const consent=field(dialog,'我已確認上述內容與照片的公開範圍','confirmScope',{type:'checkbox'});
            const save=action(dialog,'只存本機待審草稿',()=>{
                dialog.close();
                ctx.change(draft=>{const row=draft.entries.find(item=>item.id===entry.id);if(row)row.memory=details;},'已保存本機投稿草稿');
            });
            save.disabled=true;
            consent.addEventListener('change',()=>{save.disabled=!consent.checked;});
            action(dialog,'返回修改',()=>dialog.close(),'node-text');
            dialog.addEventListener('close',()=>dialog.remove(),{once:true});
            dialog.showModal();
        });
        field(form,'參觀建議','tips',{max:180,value:entry.memory?.tips??''});
        field(form,'環境狀況','conditions',{max:180,value:entry.memory?.conditions??''});
        field(form,'推薦理由','reason',{max:180,value:entry.memory?.reason??''});
        field(form,'停留分鐘（選填）','minutes',{type:'number',value:entry.memory?.minutes??''});
        if(entry.photo)field(form,'在投稿中附上照片','sharePhoto',{type:'checkbox',value:entry.memory?.sharePhoto??false});
        finish();
        if(entry.memory)action(panel,'撤回投稿',()=>ctx.change(draft=>{
            const row=draft.entries.find(item=>item.id===entry.id);if(row)delete row.memory;
        },'已撤回，私人日誌仍可編輯'),'node-text');
    }
    if(!ctx.data.entries.some(row=>row.place&&(!placeId||row.place===placeId)))card(parent,'還沒有地方心得','可在繪本新增有地點的探索日誌。','pink');
    action(parent,'回到私人繪本',()=>ctx.go('local-journal'));
}
