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
import {loadTaoyuanStories} from '../core/taoyuan.js';
import {missionProgress} from '../core/taoyuan-missions.js';
import {STATION_STAMPS,stations,places,types,localDay,roleNames,stationById,placeById,taskProgress,taskRules,earnedBadges,collection,newVisit,impossibleMove,checkPosition,distanceMeters,distanceText,newId} from './domain.js';
import {node,action,field,opts,formFor,card,photoData,sheetRow,moreFields,openSheet} from './ui.js';
import {newlyEarned,freshOf,playStamp,playFlip} from '../core/badge-seen.js';
import {pageTop,pills,glyph,linkRow,PlaceThumbnail,loadScenes,artworkResolver} from '../core/place-ui.js';

const stationOptions=stations.map(s=>[s.id,s.name]);
const placeOptions=[['','未指定'],...places.map(s=>[s.id,s.name])];
const labels={visit:'定位打卡',exhibition:'展覽',walk:'散步',district:'街區',goal:'個人目標'};
function picture(parent,src,title='') {
    const im=node('img',null,parent);
    im.src=src;im.alt=title;
    return im;
}

export function passportPanel(parent,ctx) {
    const collected=collection(ctx.data.visits);
    const badges=earnedBadges(ctx.data.visits);
    const placesEarned=new Map();
    for(const visit of verifiedVisits(ctx.data))if(visit.place&&!placesEarned.has(visit.place))placesEarned.set(visit.place,visit);
    const marks=(ctx.data.profile.activityMarks??[]).filter(mark=>ctx.data.visits.some(row=>row.id===mark.visitId&&row.origin==='device'&&row.kind==='visit'&&row.place===mark.place));
    const tab=['station','place','badge'].includes(ctx.ui.passportTab)?ctx.ui.passportTab:'station';
    pills(parent,'印章分類',[['station','站點章'],['place','景點章'],['badge','徽章']],tab,
        value=>{ctx.ui.passportTab=value;ctx.redraw();}).classList.add('is-segment','passport-tabs');
    const body=node('section',null,parent,'passport-tab');
    if(tab==='station'){
        node('h3','站點印章（'+collected.size+'/'+stations.length+'）',body);
        const grid=node('div',null,body,'node-stamps');
        const freshStamps=ctx.ui.demoWorkspace?new Set():freshOf('stamps',[...collected]);let stampOrder=0;
        for (const station of stations) {
            const got=collected.has(station.id);
            const btn=action(grid,'',()=>{ctx.ui.stamp=ctx.ui.stamp===station.id?null:station.id;ctx.redraw();},'node-stamp'+(got?'':' is-locked'));
            btn.setAttribute('aria-label',station.name+'印章：'+(got?'已解鎖':'未解鎖'));
            btn.setAttribute('aria-pressed',String(ctx.ui.stamp===station.id));
            const image=got&&STATION_STAMPS[station.id] ? picture(btn,(ctx.webRoot??'')+STATION_STAMPS[station.id]) : (()=>{const mark=node('strong',null,btn);mark.innerHTML=got?icon('check'):glyph('lock');return mark;})();
            image.className='node-stamp-art';
            if(got&&freshStamps.has(station.id))playStamp(btn,stampOrder++);
            node('span',station.name.replace(/車站$/,''),btn);
        }
        const selected=stationById(ctx.ui.stamp);
        if(selected){
            const found=ctx.data.visits.find(r=>r.station===selected.id&&r.origin==='device');
            const tile=card(body,selected.name+'印章',found?'首次取得 · '+found.date:'尚未解鎖 · 到站定位打卡','pink');
            if(!found)action(tile,'前往站點打卡',()=>{ctx.ui.checkStation=selected.id;ctx.go('local-checkin');});
            if(selected.id==='yingge')action(tile,'閱讀陶藝地方故事',()=>{ctx.ui.storyId='yingge';ctx.go('local-culture');},'node-text');
            if(['taoyuan','neili','zhongli'].includes(selected.id))action(tile,'閱讀這站的地方故事',()=>{ctx.ui.storyId=null;ctx.go('local-culture');},'node-text');
        }
    } else if(tab==='place'){
        node('h3','景點印章（'+placesEarned.size+'）',body);
        // Taoyuan phase one: every story has its own stamp; it unlocks only from a device check-in at that place.
        const local=node('section',null,body,'passport-local');
        node('h4','桃園地方印章',local);
        const localGrid=node('div',null,local,'node-stamps');
        const grid=node('div',null,body,'node-stamps');
        if(!placesEarned.size)node('p','還沒有景點章',body,'node-note');
        Promise.all([loadPlaceData(),loadTaoyuanStories()]).then(([catalog,taoyuan])=>{
            if(!grid.isConnected)return;
            const earnedTiles=[];
            for(const story of taoyuan.stories){
                // 內壢庄 has no single site: its stamp comes from the device check-in at 內壢車站.
                const visit=story.placeId?placesEarned.get(story.placeId):
                    ctx.data.visits.find(row=>row.origin==='device'&&row.kind==='visit'&&row.station===story.station&&!row.place);
                const tile=action(localGrid,'',()=>{ctx.ui.storyId=story.id;ctx.go('local-culture');},'node-stamp'+(visit?'':' is-locked'));
                tile.setAttribute('aria-label',story.name+'印章：'+(visit?'已解鎖 '+visit.date:story.status==='verified'?'未解鎖，到場打卡取得':'資料待補，暫不開放'));
                if(visit)picture(tile,story.stamp).className='node-stamp-art';
                else node('strong',null,tile,'node-stamp-art').innerHTML=glyph('lock');
                node('span',story.name,tile);
                node('small',visit?visit.date:story.status==='verified'?'未解鎖':'資料待補',tile);
                if(visit)earnedTiles.push(['story:'+story.id,tile]);
            }
            for(const [id,visit] of placesEarned){
                if(taoyuan.stories.some(story=>story.placeId===id))continue;
                const place=catalog.places.find(row=>row.id===id&&row.station===visit.station);
                if(!place)continue;
                const tile=node('article',null,grid,'node-stamp');
                node('strong',null,tile,'node-stamp-art').innerHTML=glyph('pin');
                node('span',place.name,tile);
                node('small',visit.date,tile);
                earnedTiles.push(['place:'+id,tile]);
            }
            stampNew('places',earnedTiles,ctx);
        }).catch(()=>node('p','景點暫時無法載入',body,'node-note'));
    } else {
        taoyuanMissions(body,ctx,true);
        node('h3','任務徽章（'+new Set(badges.map(b=>b.reward)).size+'/'+taskRules.length+'）',body);
        const list=node('div',null,body,'passport-marks');
        const taskRows=[];
        for(const rule of taskRules){
            const got=badges.filter(b=>b.reward===rule.reward);
            const row=mark(list,rule.reward,got.length?(rule.period==='monthly'?'已取得 '+got.length+' 次 · 最近 '+got.at(-1).earnedMonth:'已取得 · 一次限定'):'未取得 · '+rule.label+(rule.period==='monthly'?'（每月）':''),got.length>0);
            if(got.length)taskRows.push([rule.id+':'+got.length,row,got.at(-1).earnedMonth]);
        }
        // A monthly badge earned again counts as new: its id carries how many times it has been earned.
        if(!ctx.ui.demoWorkspace){
            const fresh=freshOf('tasks',taskRows.map(([id])=>id));
            let order=0;
            for(const [id,row,month] of taskRows)if(fresh.has(id))playFlip(row.querySelector('.passport-mark-icon'),month?Number(month.slice(5,7))+'月':'取得',order++);
        }
        ctx.badgeCollection?.(body,'passport');
    }
    // Memorial medals: only device-verified evidence; a locked card explains how to earn the next one.
    if(tab!=='badge'){
        node('h3','紀念章',body);
        const list=node('div',null,body,'memorial-list');
        const total=node('div',null,parent,'memorial-total');
        const count=n=>{total.innerHTML=glyph('check')+'<span>'+(n?'已取得 '+n+' 枚紀念章':'還沒有紀念章')+'</span>';};
        count(marks.length);
        Promise.all([loadPlaceData(),loadScenes().then(artworkResolver)]).then(([catalog,resolve])=>{
            if(!list.isConnected)return;
            let earned=0;
            const earnedRows=[];
            const corridor=corridorMark(ctx.data,catalog.rail.filter(row=>stationById(row.id)));
            if(corridor){earned++;earnedRows.push(['corridor',memorial(list,{art:{src:'assets/corridor-railway.png',kind:'illustration'},title:'路廊探索紀念章',date:corridor.date,text:corridor.count+' 站都有定位打卡'})]);}
            for(const [id,visit] of placesEarned){
                const place=catalog.places.find(row=>row.id===id&&row.station===visit.station);
                if(!place)continue;
                earned++;
                earnedRows.push(['place:'+id,memorial(list,{art:resolve(place),title:place.name,date:visit.date,text:place.summary})]);
            }
            for(const item of marks){earned++;earnedRows.push(['mark:'+item.title+':'+item.date,memorial(list,{art:null,title:item.title,date:item.date,text:'活動時段有場館定位紀錄',source:item.source})]);}
            stampNew('memorials',earnedRows,ctx);
            const locked=node('article',null,list,'memorial is-locked');
            node('span',null,locked,'memorial-art').innerHTML=glyph('lock');
            const copy=node('div',null,locked,'memorial-copy');
            node('strong','待解鎖',copy);
            node('p',corridor?'到景點打卡取得':'臺北、鶯歌、中壢都定位打卡，取得路廊紀念章',copy);
            count(earned);
        }).catch(()=>node('p','紀念章暫時無法載入',list,'node-note'));
    }
}
/** Plays the one-time stamp on the entries of a group that this device has not shown as earned before. */
function stampNew(group,entries,ctx){
    if(ctx.ui.demoWorkspace)return;
    const fresh=freshOf(group,entries.map(([id])=>id));
    let order=0;
    for(const [id,el] of entries)if(fresh.has(id))playStamp(el,order++);
}
function memorial(parent,{art,title,date,text,source}){
    const row=node('article',null,parent,'memorial');
    PlaceThumbnail(row,art,{cls:'memorial-art'});
    const copy=node('div',null,row,'memorial-copy');
    node('strong',title,copy);
    node('small',date+' 取得',copy);
    if(text)node('p',text,copy);
    if(/^https:\/\//.test(source??'')){const link=node('a','活動來源',copy,'node-text');link.href=source;link.target='_blank';link.rel='noopener noreferrer';}
    return row.querySelector('.memorial-art')??row;
}
function mark(parent,title,sub,got){
    const row=node('article',null,parent,'passport-mark'+(got?'':' is-locked'));
    node('span',null,row,'passport-mark-icon').innerHTML=got?glyph('star',true):glyph('shield');
    const text=node('div',null,row);
    node('strong',title,text);
    node('small',sub,text);
    return row;
}
export function checkin(parent,ctx) {
    // Station picture and name, as in the approved check-in mockup. Brand art for 鶯歌; other stations use the railway scene, tagged.
    const hero=node('section',null,parent,'checkin-hero');
    const picture=node('span',null,hero,'checkin-art');
    const name=node('h3',null,hero,'checkin-name');
    const controls=node('div',null,parent,'node-form checkin-controls');
    const choose=field(controls,'選擇站點','station',{options:stationOptions,value:ctx.ui.checkStation??'yingge'});
    const drawStation=()=>{
        const station=stationById(choose.value);
        name.innerHTML=glyph('pin');name.append(station?.name??'站點');
        picture.replaceChildren();
        const img=node('img',null,picture);img.alt='';
        if(choose.value==='yingge')img.src='assets/yingge-station.png';
        else{img.src='assets/scenes/assets/railway/station_exterior_v2.png';}
    };
    drawStation();
    const linked=ctx.data.journeys.find(row=>row.id===ctx.ui.checkinJourney);
    if(linked){
        action(controls,'改為獨立打卡',()=>{ctx.ui.checkinJourney=null;ctx.redraw();},'node-text');
    }
    const mode=ctx.ui.checkMode??='station';
    const segments=node('div',null,controls,'checkin-segments');segments.setAttribute('role','group');segments.setAttribute('aria-label','打卡類型');
    for(const [id,label] of [['station','站點（車站）'],['place','景點（景區）']]){
        const button=action(segments,label,()=>{ctx.ui.checkMode=id;if(id==='station')spot.value='';ctx.redraw();});
        button.setAttribute('aria-pressed',String(mode===id));
    }
    const spot=field(controls,'打卡景點','check-place',{options:[['','車站']],value:''});
    spot.closest('.node-field').hidden=mode==='station';
    let placesForCheckin=[];
    const spotsMatch=id=>placesForCheckin.some(row=>row.station===choose.value&&row.id===id);
    function updateSpots(){
        const here=placesForCheckin.filter(row=>row.station===choose.value);
        if(mode==='place'&&!here.length){spot.replaceChildren(new Option('這站還沒有可打卡的景點',''));spot.disabled=true;return;}
        spot.disabled=false;
        spot.replaceChildren(...(mode==='place'?[]:[new Option('車站','')]),...placesForCheckin.filter(row=>row.station===choose.value).map(row=>new Option(row.name,row.id)));
    }
    loadPlaceData().then(catalog=>{
        placesForCheckin=catalog.places.filter(row=>row.trust==='verified-static');
        updateSpots();
        if(spotsMatch(linked?.placeId))spot.value=linked.placeId;
        else if(mode==='place'&&spotsMatch(ctx.ui.checkPlace))spot.value=ctx.ui.checkPlace;
        if(mode==='place'&&ctx.ui.autoVerify&&ctx.current().profile.geo&&spot.value){ctx.ui.autoVerify=false;verify.click();}
    }).catch(()=>{});
    choose.addEventListener('change',()=>{ctx.ui.checkStation=choose.value;updateSpots();drawStation();});
    const geoAllowed=Boolean(ctx.data.profile.geo);
    const geo=node('section',null,controls,'checkin-geo');
    const geoHead=node('div',null,geo,'checkin-geo-head');
    const geoTitle=node('strong',null,geoHead);geoTitle.innerHTML=glyph('pin');geoTitle.append('定位狀態');
    node('span',geoAllowed?'已允許':'待定位',geoHead,'checkin-tag'+(geoAllowed?' is-on':''));
    node('p',geoAllowed?'需在站點 180 公尺內（景點 70 公尺）'
        :'需在站點 180 公尺內，定位只存這台裝置',geo);
    const saved=ctx.ui.checkMessage;
    const msg=node('p',saved?.text??(geoAllowed?'距離會計入定位誤差':null),controls,saved?.error?'node-error':'node-note');
    msg.setAttribute('role','status');
    function report(text,error=true){
        msg.textContent=text;msg.className=error?'node-error':'node-note';
        ctx.ui.checkMessage={text,error};
    }
    const verify=action(controls,geoAllowed?'定位並打卡':'允許定位並打卡',()=>{
        if(ctx.ui.checkMode==='place'&&!spot.value){report('請先選景點');return;}
        if(!ctx.current().profile.geo){
            // The tap itself is the consent: store it, then continue straight into the location request.
            ctx.ui.checkMessage=null;ctx.ui.autoVerify=true;
            ctx.change(data=>{data.profile.geo=true;},'已允許打卡時定位');
            return;
        }
        if(!window.nodeNative?.location&&!navigator.geolocation){report('此裝置無法定位');return;}
        const id=choose.value;
        const point=placesForCheckin.find(row=>row.id===spot.value&&row.station===id);
        if(linked&&(linked.stationId&&linked.stationId!==id||linked.placeId&&linked.placeId!==point?.id)){
            report('請選原行程景點，或改獨立打卡');return;
        }
        verify.disabled=true;
        report('正在取得位置…',false);
        readDevicePosition(position=>{
            verify.disabled=false;
            if(!msg.isConnected || !ctx.current().profile.geo)return;
            const target=point??stationById(id),radius=point?70:180;
            const status=checkPosition(position,target,Date.now(),radius);
            if(status!=='verified') {
                const far='你離'+(target?.name??'這裡')+distanceText(distanceMeters(position,target))+'，須在 '+radius+' 公尺內'+
                    (position.coords.accuracy>=20?'（定位誤差約 '+Math.round(position.coords.accuracy)+' 公尺）':'');
                report({accuracy:'定位誤差約 '+Math.round(position.coords.accuracy||0)+' 公尺，請到開闊處再試',distance:far,invalid:'讀不到位置，請再試一次'}[status]);return;
            }
            if(impossibleMove(ctx.current().visits,id)){
                report('離上次打卡太遠、時間對不上，這次不列入護照；可稍後再試或手動補記');return;
            }
            const entry={...newVisit(id),place:point?.id??'',role:ctx.current().profile.role};
            const duplicate=v=>v.station===id&&v.place===entry.place&&v.date===entry.date&&v.origin==='device';
            if(ctx.current().visits.some(duplicate)){report('今天已在此地點打卡');return;}
            ctx.ui.checkMessage={text:'打卡成功，護照已更新',error:false};
            const journeyId=ctx.ui.checkinJourney;
            ctx.change(data=>{
                if(data.visits.some(duplicate))throw new Error('今天已在此地點打卡');
                data.visits.push(entry);
                const journey=data.journeys.find(row=>row.id===journeyId);
                if(journeyId&&!linkJourneyVisit(journey,entry))throw new Error('行程或地點已變更，請重開打卡');
                const memory=createJourneyMemory(data,journey);
                if(memory)ctx.ui.checkMemory=memory.id;
                ctx.ui.checkinJourney=null;
            },'定位打卡成功','stamp');
        },error=>{
            verify.disabled=false;
            report(error.code===1?'定位被拒，請到設定允許':error.code===3?'定位逾時，請再試一次':'目前無法取得定位');
        },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    });
    verify.className='node-primary is-dark checkin-verify';verify.insertAdjacentHTML('afterbegin',glyph('pin'));
    if(ctx.ui.autoVerify&&geoAllowed&&mode!=='place'){ctx.ui.autoVerify=false;queueMicrotask(()=>verify.click());}
    const demo=node('section',null,parent,'checkin-practice');
    node('h3','練習模式（不計入紀錄）',demo);
    const practice=linkRow(demo,'進入練習模式','',()=>{
        ctx.ui.checkMessage=null;
        ctx.change(d=>d.demoVisits.push(newVisit(choose.value,'demo')),'模擬打卡已保存，不計入護照');
    },'checkin-practice-row');
    practice.insertAdjacentHTML('afterbegin','<span class="checkin-practice-icon">'+glyph('play')+'</span>');
    node('p','演練紀錄 '+ctx.data.demoVisits.length+' 筆・正式紀錄 '+ctx.data.visits.filter(v=>v.origin==='device').length+' 筆',demo,'node-note');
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
    node('p','站點資料 © OpenStreetMap contributors',parent,'node-note');
}
const historyKinds={all:['全部',()=>true],station:['車站',row=>row.kind==='visit'&&!row.place],place:['景點',row=>!!row.place],task:['任務',row=>row.kind!=='visit']};
export function history(parent,ctx) {
    plot(parent,ctx.data.visits);
    node('h3','紀錄篩選',parent,'history-head');
    // Filters apply as soon as they change; no separate 查詢 button.
    const kind=historyKinds[ctx.ui.historyKind]?ctx.ui.historyKind:'all';
    const kinds=pills(parent,'紀錄類型',Object.entries(historyKinds).map(([id,[label]])=>[id,label]),kind,
        value=>{ctx.ui.historyKind=value;ctx.ui.historyId=null;ctx.redraw();});
    kinds.classList.add('is-lime','history-kinds');
    kinds.firstElementChild?.insertAdjacentHTML('afterbegin',glyph('cal'));
    const filters=node('div',null,parent,'history-filters');
    const date=field(filters,'日期','date',{type:'date',value:ctx.ui.historyDate});
    date.addEventListener('change',()=>{ctx.ui.historyId=null;ctx.ui.historyDate=date.value;ctx.redraw();});
    const station=stationById(ctx.ui.historyStation);
    if(station||ctx.ui.historyId)action(parent,'顯示全部紀錄'+(station?'（目前只看'+station.name+'）':''),()=>{ctx.ui.historyId=null;ctx.ui.historyStation='';ctx.redraw();},'node-text');
    const rows=ctx.data.visits.filter(v=>(!ctx.ui.historyId||v.id===ctx.ui.historyId)&&(!ctx.ui.historyDate||v.date===ctx.ui.historyDate)&&(!ctx.ui.historyStation||v.station===ctx.ui.historyStation)&&historyKinds[kind][1](v));
    if(!rows.length){
        statePanel(parent,{type:'empty_history',actions:[{label:'去站點打卡',run:()=>ctx.go('local-checkin')},{label:'看探索建議',run:()=>ctx.go('explore')}]});
        return;
    }
    const timeline=node('ol',null,parent,'node-history');
    for(const row of [...rows].sort((a,b)=>b.at.localeCompare(a.at))) {
        const entry=node('li',null,timeline,'history-row'+(row.origin==='manual'?' is-manual':''));
        const place=row.place?placeById(row.place)?.name:null;
        node('span',null,entry,'history-icon').innerHTML=glyph(place?'pin':row.kind==='visit'?'train':'flag');
        const text=node('div',null,entry,'history-text');
        node('strong',place??stationById(row.station)?.name??'未知站點',text);
        node('small',row.date+' · '+(labels[row.kind]??row.kind)+' · '+(row.origin==='manual'?'手動記錄（非打卡）':row.origin==='demo'?'練習':'裝置定位'),text);
    }
}

function taoyuanMissions(parent,ctx,compact=false){
    // 12 桃園探索任務: badge art from the supplied set; unlocks only from evidence on this device.
    const section=node('section',null,parent,'ty-missions');
    const head=node('h3',null,section,'quest-heading');
    if(!compact){
        // One key for the step icons, so no card needs a sentence.
        const key=node('ul',null,section,'ty-legend');
        for(const [name,label] of [['pin','到場打卡'],['train','車站打卡'],['book','讀故事'],['bookmark','收藏'],['pencil','寫繪本'],['shield','行程守護']])node('li',label,key).insertAdjacentHTML('afterbegin',glyph(name));
    }
    const grid=node('div',null,section,'ty-badges');
    loadPlaceData().then(catalog=>{
        if(!grid.isConnected)return;
        const rows=missionProgress(ctx.data,catalog);
        // The stamp plays once per badge on this device; sample workspaces never mark anything as seen.
        const fresh=ctx.ui.demoWorkspace?{badges:new Set(),steps:new Set()}:newlyEarned(rows);
        let order=0;
        head.textContent='桃園探索徽章（'+rows.filter(row=>row.complete).length+' / '+rows.length+'）';
        for(const row of rows){
            const card=action(grid,'',()=>{if(row.story){ctx.ui.storyId=row.story;ctx.go('local-culture');}},'ty-badge'+(row.complete?' is-done':row.pending?' is-pending':''));
            card.setAttribute('aria-label',row.title+'：'+(row.complete?'已取得 '+row.date:row.pending?'資料待補':'未取得。'+row.steps.map(step=>step.label+(step.done?'（已完成）':'')).join('、')));
            const medal=node('span',null,card,'ty-medal');
            const img=node('img',null,medal);img.src=row.badge;img.alt='';img.loading='lazy';
            if(fresh.badges.has(row.id)){
                card.classList.add('is-stamping');card.style.setProperty('--stamp-delay',(order++*180)+'ms');
                const ghost=node('img',null,null,'ty-medal-ghost');ghost.src=row.badge;ghost.alt='';medal.prepend(ghost);
                node('i',null,medal,'ty-medal-ring');
                const burst=node('span',null,medal,'ty-medal-burst');
                for(let ray=0;ray<12;ray++)node('i',null,burst).style.setProperty('--a',ray*30+'deg');
            }
            node('strong',row.title,card);
            node('small',row.complete?(row.date?Number(row.date.slice(5,7))+'/'+Number(row.date.slice(8,10))+' 取得':'已取得'):row.pending?'資料待補':row.place,card);
            if(!compact&&!row.pending){
                const steps=node('span',null,card,'ty-badge-steps');
                for(const step of row.steps){
                    const dot=node('i',null,steps,step.done?'is-done':'');dot.innerHTML=glyph(step.icon);dot.title=step.label;
                    if(fresh.steps.has(row.id+':'+row.steps.indexOf(step)))dot.classList.add('is-new');
                }
            }
        }
    }).catch(()=>{head.textContent='桃園探索徽章';node('p','地點暫時無法載入',grid,'node-note');});
}
export function tasks(parent,ctx) {
    pageTop(parent,ctx,'探索任務',{fallback:'passport'});
    const period=localDay().slice(0,7);
    const rules=taskProgress(ctx.data.visits,period);
    const done=rules.filter(rule=>rule.complete);
    const badges=earnedBadges(ctx.data.visits);
    // Mockup 4-5: progress card, then 進行中 and 已完成 groups shown together.
    const summary=node('section',null,parent,'quest-summary');
    node('h3',null,summary,'quest-title').innerHTML=glyph('flag')+'<span>任務進度</span>';
    node('p','已完成：'+done.length+' / '+rules.length,summary,'quest-count');
    const bar=node('progress',null,summary,'quest-bar');bar.max=rules.length;bar.value=done.length;bar.setAttribute('aria-label','任務完成進度');
    node('p','每月任務 1 日重算',summary,'node-note');
    if(ctx.data.profile.goal)node('p','我的目標：'+ctx.data.profile.goal,summary,'quest-goal');
    taoyuanMissions(parent,ctx);
    const open=rules.filter(rule=>!rule.complete);
    node('h3','進行中（'+open.length+'）',parent,'quest-heading');
    const list=node('ul',null,parent,'quest-list');
    if(!open.length)node('li','目前沒有進行中的任務',list,'quest-empty');
    for(const rule of open){
        const item=node('li',null,list,'quest-item'+(!rule.unlocked?' is-locked':''));
        const mark=node('span',null,item,'quest-mark');
        mark.innerHTML=icon(!rule.unlocked?'passport':'star');
        const body=node('div',null,item,'quest-body');
        node('strong',rule.label,body);
        node('span',(rule.period==='monthly'?'每月重算':'一次限定')+'・'+rule.reward,body,'quest-sub');
        if(rule.unlocked){
            const progress=node('progress',null,body,'quest-bar');
            progress.value=rule.progress;progress.max=rule.target;progress.setAttribute('aria-label',rule.label+' '+rule.progress+'/'+rule.target);
        }else node('span','先收集 '+rule.requires+' 枚印章才會開放',body,'quest-sub');
        node('span',rule.unlocked?rule.progress+'/'+rule.target:'未開放',item,'quest-num');
    }
    node('h3','已完成（'+done.length+'）',parent,'quest-heading');
    const finished=node('ul',null,parent,'quest-list is-done-list');
    if(!done.length)node('li','還沒有完成的任務',finished,'quest-empty');
    for(const rule of done){
        const item=node('li',null,finished,'quest-item is-done');
        node('span',null,item,'quest-mark').innerHTML=icon('check');
        const body=node('div',null,item,'quest-body');
        node('strong',rule.label,body);
        const earned=badges.filter(b=>b.id===rule.id).at(-1);
        node('span',rule.period==='monthly'?'完成於 '+(earned?.earnedMonth??period)+'・'+rule.reward:'一次限定・已取得'+rule.reward,body,'quest-sub');
    }
    const now=Date.now(),windowInfo=calendarWindow(ctx.data,now);
    const handoff=!ctx.ui.demoWorkspace&&navigator.onLine?window.nodePlanningContext:null;
    if(windowInfo?.freeMinutes>0){
        const gap=node('section',null,parent,'quest-gap');
        node('strong','下一個行程前有 '+windowInfo.freeMinutes+' 分鐘空檔',gap);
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
                node('p','順路任務・探索 '+choice.title+'・可停 '+Math.floor(choice.visitSeconds/60)+' 分鐘',gap);
            if(result.recommendations.length)action(gap,'查看行程與班次',()=>ctx.go('core-lens'),'node-text lime');
            else node('p','沒有可核對的順路任務',gap,'node-note');
        }else action(gap,'先核對交通',()=>ctx.go('plan'),'node-text');
    }
    const growth=node('section',null,parent,'quest-themes');
    loadPlaceData().then(catalog=>{
        if(!growth.isConnected)return;
        node('h3','探索主題',growth,'quest-heading');
        const themes=node('ul',null,growth,'quest-list');
        for(const mission of growthTasks(ctx.data,catalog,localDay())){
            const item=node('li',null,themes,'quest-item is-theme'+(mission.complete?' is-done':''));
            const mark=node('span',null,item,'quest-mark');mark.innerHTML=icon(mission.complete?'check':'explore');
            const body=node('div',null,item,'quest-body');
            node('strong',mission.title,body);
            node('span',mission.period,body,'quest-sub');
            node('span',mission.complete?'完成':'待探索',item,'quest-tag');
        }
    }).catch(()=>{});
    ctx.badgeCollection?.(parent,'tasks');
    const {form,finish}=formFor(sheetRow(parent,'手動補記一筆探索',{subtitle:'展覽、散步或街區'}),'儲存探索紀錄',values=>{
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
    const months=[...new Set(ctx.data.visits.map(v=>v.date.slice(0,7)))].sort().reverse();
    if(months.length) {
        const chosen=months.includes(ctx.ui.taskMonth)?ctx.ui.taskMonth:months[0];
        const history=sheetRow(parent,'任務歷史',{subtitle:months.length+' 個月的完成紀錄',key:'task-history'});
        pills(history,'月份',months.map(month=>[month,month]),chosen,month=>{ctx.ui.taskMonth=month;ctx.redraw();});
        const completed=taskProgress(ctx.data.visits.filter(r=>r.date.slice(0,7)<=chosen),chosen).filter(t=>t.complete);
        const rows=node('ul',null,history,'quest-list');
        if(!completed.length)node('li','這個月沒有完成的任務',rows,'quest-empty');
        for(const rule of completed){
            const item=node('li',null,rows,'quest-item is-done');
            const mark=node('span',null,item,'quest-mark');mark.innerHTML=icon('check');
            const body=node('div',null,item,'quest-body');node('strong',rule.reward,body);node('span',rule.label,body,'quest-sub');
        }
    }
    const next=linkRow(parent,'下一步','探索更多地點',()=>{ctx.ui.placeStation='yingge';ctx.go('core-local-places');},'quest-next');
    next.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('flag')+'</span>');
}

export function journal(parent,ctx) {
    const old=ctx.data.entries.find(e=>e.id===ctx.ui.editEntry);
    const journeys=ctx.data.journeys.filter(row=>row.status==='completed'&&row.visitIds.length);
    const verified=verifiedVisits(ctx.data);
    let journalPlaces=places;
    const comparison=ctx.ui.historyPair;
    const included=(ctx.data.profile.bookPages??[]).map(id=>ctx.data.entries.find(row=>row.id===id)).filter(Boolean);
    // Mockup 4-7: the picture book standing on a shelf, then one primary action and two tools.
    const hero=node('section',null,parent,'journal-hero');
    const book=action(hero,'',()=>{ctx.ui.shelf=ctx.ui.shelf==='book'?'none':'book';ctx.redraw();},'journal-book');
    book.setAttribute('aria-label','我的旅遊繪本，'+included.length+' 頁');
    book.setAttribute('aria-pressed',String(ctx.ui.shelf==='book'));
    node('span','我的旅遊繪本',book,'journal-book-title');
    const cover=node('img',null,book,'journal-book-art');cover.src='assets/scenes/assets/railway/urban_rail_v2.png';cover.alt='';
    node('span',null,hero,'journal-shelf-board').setAttribute('aria-hidden','true');
    const status=node('div',null,parent,'journal-status');
    if(!ctx.data.entries.length){
        node('h3','還沒有日誌或繪本',status);
    }else{
        node('h3','繪本 '+included.length+' 頁・日誌 '+ctx.data.entries.length+' 篇',status);
    }
    let openCompose,openFilter;
    const write=action(parent,'',()=>openCompose?.(),'node-primary is-dark journal-write');
    write.innerHTML=glyph('pencil')+'<span>寫一篇日誌</span>';
    const tools=node('div',null,parent,'journal-tools');
    for(const [icon,title,text,run,tone] of [['photo','照片日誌','以照片記錄旅程片段',()=>ctx.go('core-camera'),'is-lime'],['filter','篩選紀錄','依地點、時間或主題查看',()=>openFilter?.(),'is-lavender']]){
        const tile=action(tools,'',run,'journal-tool '+tone);
        tile.innerHTML=glyph(icon)+'<strong></strong><small></small>';
        tile.querySelector('strong').textContent=title;tile.querySelector('small').textContent=text;
    }
    const pick=ctx.ui.shelf??'none';
    if(pick==='book'&&!included.length)card(parent,'繪本還是空的','','cream');
    if(pick==='book'&&included.length){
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
    const compose=sheetRow(parent,old?'編輯這篇日誌':'寫一篇日誌',{className:'journal-compose',subtitle:old?old.date:'',key:'journal-compose'});
    openCompose=()=>openSheet(compose);compose.row.hidden=true;
    if(old||comparison||ctx.ui.journalCompose){ctx.ui.journalCompose=false;openSheet(compose);}
    const {form,finish}=formFor(compose,old?'更新日誌':'儲存日誌',async values=>{
        const photo=await photoData(values.get('photo'));
        const value={id:old?.id??newId(),date:values.get('date'),station:values.get('station'),place:values.get('place'),
            type:values.get('type'),text:values.get('text').trim(),photo:photo??(values.has('deletePhoto')?'':old?.photo??'')};
        value.role=values.get('role');
        value.mood=values.get('mood').trim();
        value.theme=values.get('theme').trim();
        const journey=journeys.find(row=>row.id===values.get('journey'));
        if(journey){
            const linked=verified.some(v=>journey.visitIds.includes(v.id)&&v.station===value.station&&v.date===value.date&&(!value.place||v.place===value.place));
            if(!linked)throw new Error('日期、車站、景點須與行程打卡相符');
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
        compose.sheet.close();
        ctx.ui.focusEntry=value.id;
        ctx.change(d=>{
            d.entries=d.entries.filter(x=>x.id!==value.id).concat(value);
            const pages=(d.profile.bookPages??[]).filter(id=>id!==value.id||intoBook);
            d.profile.bookPages=intoBook&&!pages.includes(value.id)?[...pages,value.id]:pages;
            ctx.ui.editEntry=null;ctx.ui.historyPair=null;
        },intoBook?'日誌已儲存，也加入繪本':'日誌已儲存');

    });
    field(form,'旅程照片','photo',{type:'file'});
    field(form,'心得','text',{type:'textarea',value:old?.text??'',max:3000});
    const journalStation=field(form,'站點','station',{options:stationOptions,value:old?.station??comparison?.station??'yingge'});
    const journalPlace=field(form,'景點','place',{options:[['','未指定']],value:''});
    // Only places at the chosen station are offered, so the list stays short and never mismatches.
    const fillPlaces=keep=>{
        const value=keep??journalPlace.value;
        const rows=journalPlaces.filter(row=>row.station===journalStation.value);
        journalPlace.replaceChildren(new Option('未指定',''),...rows.map(row=>new Option(row.name,row.id)));
        journalPlace.value=rows.some(row=>row.id===value)?value:'';
    };
    fillPlaces(old?.place??comparison?.place??'');
    journalStation.addEventListener('change',()=>fillPlaces());
    loadPlaceData().then(catalog=>{
        journalPlaces=[...places,...catalog.places.filter(row=>!places.some(place=>place.id===row.id))];
        fillPlaces(journalPlace.value||old?.place||comparison?.place||'');
    }).catch(()=>{});
    field(form,'同時加入繪本','addToBook',{type:'checkbox',value:old?(ctx.data.profile.bookPages??[]).includes(old.id):true});
    const extra=moreFields(form,'更多細節（日期、心情、旅伴…）');
    field(extra,'探索日期','date',{type:'date',value:old?.date??localDay(),required:true});
    field(extra,'心情','mood',{max:40,value:old?.mood??''});
    field(extra,'主題','theme',{max:40,value:old?.theme??''});
    field(extra,'旅伴','role',{options:Object.entries(roleNames),value:old?.role??ctx.data.profile.role});
    field(extra,'景點類別','type',{options:opts(types),value:old?.type??'車站'});
    field(extra,'來源旅程','journey',{options:[['','未連結'],...journeys.map(row=>[row.id,verified.find(visit=>row.visitIds.includes(visit.id))?.date+' · '+(stationById(row.stationId)?.name??row.destination)])],value:old?.journeyId??''});
    if(old?.photo)field(extra,'移除既有照片','deletePhoto',{type:'checkbox',value:false});
    finish();
    const filterActive=Object.values(ctx.ui.journalFilter??{}).some(Boolean);
    const filterBox=sheetRow(parent,'篩選日誌',{className:'node-filter-box',subtitle:filterActive?'已套用篩選':''});
    filterBox.row.hidden=true;openFilter=()=>openSheet(filterBox);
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
    if(records.length)node('h3',filterActive?'符合篩選的日誌':'我的日誌',parent,'shelf-title');
    if(filterActive)action(parent,'清除篩選',()=>{ctx.ui.journalFilter={};ctx.redraw();},'node-text');
    if(!records.length&&ctx.data.entries.length)card(parent,'沒有符合的日誌');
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
    const wall=linkRow(parent,'地方留言牆','',()=>{ctx.ui.memoryPlace=null;ctx.go('local-memory');},'journal-memory-link');
    wall.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('chat')+'</span>');
}

export function memoryWall(parent,ctx){
    if(ctx.ui.demoWorkspace){
        card(parent,'目前沒有地方心得','請到正式工作區查看','cream');
        action(parent,'回到示意工作區',()=>ctx.go('core-demo'));
        return;
    }
    const placeId=ctx.ui.memoryPlace;
    // Topics come from fields the user actually filled in; nothing is inferred from free text.
    const topics={all:['全部話題',()=>true],story:['地方故事',e=>e.historySources?.length||e.type==='街區'],trip:['行程討論',e=>!!e.journeyId],
        env:['環境觀察',e=>!!e.memory?.conditions],culture:['文化活動',e=>e.type==='展覽']};
    const topic=topics[ctx.ui.memoryTopic]?ctx.ui.memoryTopic:'all';
    pills(parent,'話題',Object.entries(topics).map(([id,[label]])=>[id,label]),topic,id=>{ctx.ui.memoryTopic=id;ctx.redraw();}).classList.add('memory-topics');
    if(placeId)action(parent,'顯示全部地方',()=>{ctx.ui.memoryPlace=null;ctx.redraw();},'node-text');
    const wall=node('div',null,parent,'memory-wall');
    const shown=ctx.data.entries.filter(row=>row.place&&(!placeId||row.place===placeId)&&topics[topic][1](row));
    for(const entry of shown){
        const panel=card(wall,placeById(entry.place)?.name??stationById(entry.station)?.name,entry.date+' · '+(placeById(entry.place)?stationById(entry.station)?.name:''),'cream');
        panel.classList.add('memory-note');
        node('span',entry.memory?.status==='pending'?'待審草稿':'私人日誌',panel,'memory-tag'+(entry.memory?' is-draft':''));
        if(entry.photo){const photo=picture(panel,entry.photo,'日誌照片');photo.className='memory-photo';photo.loading='lazy';}
        if(entry.text)node('p',entry.text,panel,'memory-text');
        const draftRow=sheetRow(panel,entry.memory?'修改投稿草稿':'整理成投稿草稿',{subtitle:entry.memory?'已存本機待審':'',key:'memory-'+entry.id});
        const {form,finish}=formFor(draftRow,'檢查公開範圍',values=>{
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
            if(preview.photo)node('p','請確認照片沒有可辨識的臉孔或住址',dialog,'node-note');
            const consent=field(dialog,'我已確認內容與照片的公開範圍','confirmScope',{type:'checkbox'});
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
    if(!shown.length){
        const empty=node('section',null,wall,'memory-empty');
        empty.insertAdjacentHTML('beforeend','<svg class="memory-bubbles" viewBox="0 0 160 120" aria-hidden="true"><path d="M70 30h70a12 12 0 0 1 12 12v34a12 12 0 0 1-12 12h-8l4 14-18-14H70a12 12 0 0 1-12-12V42a12 12 0 0 1 12-12z" fill="#dcd2f7"/><path d="M14 14h86a14 14 0 0 1 14 14v38a14 14 0 0 1-14 14H44L24 96l4-16H14A14 14 0 0 1 0 66V28a14 14 0 0 1 14-14z" fill="#a993ea"/><circle cx="32" cy="47" r="7" fill="#fffaf4"/><circle cx="57" cy="47" r="7" fill="#fffaf4"/><circle cx="82" cy="47" r="7" fill="#fffaf4"/></svg>');
        node('h3',topic==='all'?'還沒有地方心得':'這個話題還沒有內容',empty);
    }
    const kinds=node('div',null,parent,'memory-kinds');
    for(const [icon,title,text] of [['lock','私人日誌','僅自己可見'],['shield','公開留言（需審核）','先存本機，審核前不公開']]){
        const box=node('article',null,kinds,'memory-kind');
        node('h3',null,box).innerHTML=glyph(icon)+'<span>'+title+'</span>';
        node('p',text,box);
    }
    const start=action(parent,'',()=>{ctx.ui.journalCompose=true;ctx.go('local-journal');},'node-primary is-dark memory-start');
    start.innerHTML=glyph('pencil')+'<span>開始私人日誌</span>';
}
