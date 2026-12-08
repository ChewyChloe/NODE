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
import {stations,places,types,localDay,roleNames,stationById,placeById,taskProgress,taskRules,earnedBadges,collection,newVisit,checkPosition,newId} from './domain.js';
import {node,action,field,opts,formFor,card,photoData,sheetRow,moreFields,openSheet} from './ui.js';
import {pageTop,pills,glyph,linkRow,EmptyState} from '../core/place-ui.js';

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
    const placesEarned=new Map();
    for(const visit of verifiedVisits(ctx.data))if(visit.place&&!placesEarned.has(visit.place))placesEarned.set(visit.place,visit);
    const marks=(ctx.data.profile.activityMarks??[]).filter(mark=>ctx.data.visits.some(row=>row.id===mark.visitId&&row.origin==='device'&&row.kind==='visit'&&row.place===mark.place));
    const tab=ctx.ui.passportTab??='station';
    pills(parent,'印章分類',[['station','站點章 '+collected.size],['place','景點章 '+placesEarned.size],['badge','徽章 '+badges.length]],tab,
        value=>{ctx.ui.passportTab=value;ctx.redraw();}).classList.add('is-lime','passport-tabs');
    const body=node('section',null,parent,'passport-tab');
    if(tab==='station'){
        const grid=node('div',null,body,'node-stamps');
        for (const station of stations) {
            const got=collected.has(station.id);
            const btn=action(grid,'',()=>{ctx.ui.stamp=station.id;ctx.redraw();},'node-stamp'+(got?'':' is-locked'));
            btn.setAttribute('aria-label',station.name+'印章：'+(got?'已解鎖':'未解鎖'));
            btn.setAttribute('aria-pressed',String(ctx.ui.stamp===station.id));
            const image=got&&artByStation[station.id] ? picture(btn,(ctx.webRoot??'')+'assets/'+artByStation[station.id]+'.png') : (()=>{const mark=node('strong',null,btn);mark.innerHTML=got?icon('check'):glyph('pin');return mark;})();
            image.className='node-stamp-art';
            node('span',station.name,btn);
        }
        const selected=stationById(ctx.ui.stamp);
        if(selected){
            const found=ctx.data.visits.find(r=>r.station===selected.id&&r.origin==='device');
            const tile=card(body,selected.name+'印章',found?'首次取得 · '+found.date:'尚未解鎖 · 在站點附近以裝置定位打卡','pink');
            if(selected.id==='yingge')action(tile,'閱讀陶藝地方故事',()=>ctx.go('local-culture'),'node-text');
        }
        node('h3','紀念章',body);
        const list=node('div',null,body,'passport-marks');
        loadPlaceData().then(catalog=>{
            if(!list.isConnected)return;
            const corridor=corridorMark(ctx.data,catalog.rail.filter(row=>stationById(row.id)));
            mark(list,'路廊探索紀念章',corridor?corridor.date+' · '+corridor.count+' 站有定位證據':'臺北、鶯歌、中壢都以裝置定位打卡後取得',!!corridor);
        }).catch(()=>node('p','紀念章資料暫時無法載入。',list,'node-note'));
        for(const item of marks){
            const row=mark(list,item.title,item.date+' · 活動時段有場館附近定位紀錄',true);
            if(/^https:\/\//.test(item.source??'')){const link=node('a','活動來源',row,'node-text');link.href=item.source;link.target='_blank';link.rel='noopener noreferrer';}
        }
    } else if(tab==='place'){
        const grid=node('div',null,body,'node-stamps');
        if(!placesEarned.size){
            node('p','還沒有景點章。在景點附近用裝置定位打卡，就會出現在這裡；手動補記不會產生印章。',body,'node-note');
        }
        loadPlaceData().then(catalog=>{
            if(!grid.isConnected)return;
            for(const [id,visit] of placesEarned){
                const place=catalog.places.find(row=>row.id===id&&row.station===visit.station);
                if(!place)continue;
                const tile=node('article',null,grid,'node-stamp');
                node('strong',null,tile,'node-stamp-art').innerHTML=glyph('pin');
                node('span',place.name,tile);
                node('small',visit.date,tile);
            }
        }).catch(()=>node('p','景點資料暫時無法載入。',body,'node-note'));
    } else {
        const list=node('div',null,body,'passport-marks');
        const earned=new Set(badges.map(b=>b.reward));
        for(const rule of taskRules){
            const got=badges.filter(b=>b.reward===rule.reward);
            mark(list,rule.reward,got.length?(rule.period==='monthly'?'已取得 '+got.length+' 次 · 最近 '+got.at(-1).earnedMonth:'已取得 · 一次限定'):'未取得 · '+rule.label+(rule.period==='monthly'?'（每月）':''),earned.has(rule.reward));
        }
        ctx.badgeCollection?.(body,'passport');
    }
    const total=collected.size+placesEarned.size+badges.length+marks.length;
    const bar=node('div',null,parent,'passport-total');
    bar.innerHTML=glyph('star',true);
    node('span',total?'已取得 '+total+' 枚印章與徽章':'還沒有印章，先到站點打卡吧',bar);
    const actions=node('div',null,parent,'node-bar node-wrap');
    const go=action(actions,'',()=>ctx.go('local-checkin'),'node-primary is-dark');go.innerHTML=glyph('pin')+'<span>站點打卡</span>';
    action(actions,'探索紀錄',()=>ctx.go('local-history'),'node-text');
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
        else{img.src='assets/scenes/assets/railway/station_exterior_v2.png';node('small','情境插畫',picture,'place-art-tag');}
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
    }).catch(()=>{});
    choose.addEventListener('change',()=>{ctx.ui.checkStation=choose.value;updateSpots();drawStation();});
    const geoAllowed=Boolean(ctx.data.profile.geo);
    const geo=node('section',null,controls,'checkin-geo');
    const geoHead=node('div',null,geo,'checkin-geo-head');
    const geoTitle=node('strong',null,geoHead);geoTitle.innerHTML=glyph('pin');geoTitle.append('定位狀態');
    node('span',geoAllowed?'已允許':'待定位',geoHead,'checkin-tag'+(geoAllowed?' is-on':''));
    node('p',geoAllowed?'按下打卡時會讀取一次位置，需在站點 180 公尺內（景點 70 公尺），並計入裝置回報的誤差。'
        :'需開啟定位權限，並在站點 180 公尺內才能完成打卡。定位只存在這台裝置，可隨時在個人設定關閉。',geo);
    const saved=ctx.ui.checkMessage;
    const msg=node('p',saved?.text??(geoAllowed?'定位需在站點 180 公尺內，並計入裝置回報的誤差。':null),controls,saved?.error?'node-error':'node-note');
    msg.setAttribute('role','status');
    function report(text,error=true){
        msg.textContent=text;msg.className=error?'node-error':'node-note';
        ctx.ui.checkMessage={text,error};
    }
    const verify=action(controls,geoAllowed?'定位並打卡':'允許定位並打卡',()=>{
        if(ctx.ui.checkMode==='place'&&!spot.value){report('請先選擇要打卡的景點。');return;}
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
    verify.className='node-primary is-dark checkin-verify';verify.insertAdjacentHTML('afterbegin',glyph('pin'));
    if(ctx.ui.autoVerify&&geoAllowed){ctx.ui.autoVerify=false;queueMicrotask(()=>verify.click());}
    const demo=node('section',null,parent,'checkin-practice');
    node('h3','練習模式（不計入紀錄）',demo);
    const practice=linkRow(demo,'進入練習模式','可模擬打卡流程，熟悉操作方式。',()=>{
        ctx.ui.checkMessage=null;
        ctx.change(d=>d.demoVisits.push(newVisit(choose.value,'demo')),'模擬打卡已保存，不計入護照');
    },'checkin-practice-row');
    practice.insertAdjacentHTML('afterbegin','<span class="checkin-practice-icon">'+glyph('play')+'</span>');
    node('p','演練紀錄 '+ctx.data.demoVisits.length+' 筆・正式紀錄 '+ctx.data.visits.filter(v=>v.origin==='device').length+' 筆',demo,'node-note');
    linkRow(parent,'查看護照','已取得的站點章與紀念章',()=>ctx.go('passport'),'checkin-passport');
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
    // Filters apply as soon as they change; no separate 查詢 button.
    const kind=historyKinds[ctx.ui.historyKind]?ctx.ui.historyKind:'all';
    pills(parent,'紀錄類型',Object.entries(historyKinds).map(([id,[label]])=>[id,label]),kind,
        value=>{ctx.ui.historyKind=value;ctx.ui.historyId=null;ctx.redraw();}).classList.add('is-lime','history-kinds');
    const filters=node('div',null,parent,'history-filters');
    const station=field(filters,'站點','station',{options:[['','全部站點'],...stationOptions],value:ctx.ui.historyStation});
    const date=field(filters,'日期（選填）','date',{type:'date',value:ctx.ui.historyDate});
    const apply=()=>{ctx.ui.historyId=null;ctx.ui.historyDate=date.value;ctx.ui.historyStation=station.value;ctx.redraw();};
    station.addEventListener('change',apply);date.addEventListener('change',apply);
    const rows=ctx.data.visits.filter(v=>(!ctx.ui.historyId||v.id===ctx.ui.historyId)&&(!ctx.ui.historyDate||v.date===ctx.ui.historyDate)&&(!ctx.ui.historyStation||v.station===ctx.ui.historyStation)&&historyKinds[kind][1](v));
    if(ctx.ui.historyId)action(parent,'顯示全部紀錄',()=>{ctx.ui.historyId=null;ctx.redraw();},'node-text');
    if(!rows.length){
        statePanel(parent,{type:'empty_history',actions:[{label:'去站點打卡',run:()=>ctx.go('local-checkin')},{label:'看探索建議',run:()=>ctx.go('explore')}]});
        return;
    }
    const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});
    const timeline=node('ol',null,parent,'node-history');
    for(const row of [...rows].sort((a,b)=>b.at.localeCompare(a.at))) {
        const entry=node('li',null,timeline,'history-row'+(row.origin==='manual'?' is-manual':''));
        const when=node('div',null,entry,'history-when');
        node('strong',row.date.slice(5).replace('-','/'),when);
        const at=Date.parse(row.at);
        node('small',Number.isFinite(at)?clock.format(at):'時間未記錄',when);
        const text=node('div',null,entry,'history-text');
        const place=row.place?placeById(row.place)?.name:null;
        node('strong',place??stationById(row.station)?.name??'未知站點',text);
        node('small',(place?stationById(row.station)?.name+' · ':'')+(labels[row.kind]??row.kind),text);
        node('span',row.origin==='manual'?'手動記錄':row.origin==='demo'?'練習':'裝置定位',entry,'history-tag');
    }
}
export function tasks(parent,ctx) {
    pageTop(parent,ctx,'探索任務',{fallback:'passport'});
    const period=localDay().slice(0,7);
    const rules=taskProgress(ctx.data.visits,period);
    const done=rules.filter(rule=>rule.complete);
    // Summary first, like a quest app: how far this month is, then the list.
    const summary=node('section',null,parent,'quest-summary');
    const count=node('div',null,summary,'quest-count');
    node('strong',String(done.length),count);node('span','／'+rules.length+' 完成',count);
    const bar=node('progress',null,summary,'quest-bar');bar.max=rules.length;bar.value=done.length;bar.setAttribute('aria-label','任務完成進度');
    node('p','每月任務在每月 1 日重算，一次限定的任務完成後保留。',summary,'node-note');
    if(ctx.data.profile.goal)node('p','我的目標：'+ctx.data.profile.goal,summary,'quest-goal');
    const ui=ctx.ui.questTab??='open';
    const open=rules.filter(rule=>!rule.complete);
    pills(parent,'任務狀態',[['open','進行中 '+open.length],['done','已完成 '+done.length]],ui,id=>{ctx.ui.questTab=id;ctx.redraw();});
    const list=node('ul',null,parent,'quest-list');
    const shown=ui==='done'?done:open;
    if(!shown.length)node('li',ui==='done'?'還沒有完成的任務，先從一次打卡開始。':'這個月的任務都完成了。',list,'quest-empty');
    for(const rule of shown){
        const item=node('li',null,list,'quest-item'+(rule.complete?' is-done':!rule.unlocked?' is-locked':''));
        const mark=node('span',null,item,'quest-mark');
        mark.innerHTML=icon(rule.complete?'check':!rule.unlocked?'passport':'star');
        const body=node('div',null,item,'quest-body');
        node('strong',rule.label,body);
        node('span',(rule.period==='monthly'?'每月重算':'一次限定')+'・'+rule.reward,body,'quest-sub');
        if(rule.unlocked){
            const progress=node('progress',null,body,'quest-bar');
            progress.value=rule.progress;progress.max=rule.target;progress.setAttribute('aria-label',rule.label+' '+rule.progress+'/'+rule.target);
        }else node('span','先收集 '+rule.requires+' 枚印章才會開放',body,'quest-sub');
        node('span',rule.unlocked?rule.progress+'/'+rule.target:'未開放',item,'quest-num');
    }
    const now=Date.now(),windowInfo=calendarWindow(ctx.data,now);
    const handoff=!ctx.ui.demoWorkspace&&navigator.onLine?window.nodePlanningContext:null;
    if(windowInfo?.freeMinutes>0){
        const gap=node('section',null,parent,'quest-gap');
        node('strong','下一個行程前有 '+windowInfo.freeMinutes+' 分鐘空檔',gap);
        node('p','順路任務會保留既定行程的期限。',gap,'node-note');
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
            else node('p','目前沒有可核對的順路任務。',gap,'node-note');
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
        if(!completed.length)node('li','這個月沒有完成的任務。',rows,'quest-empty');
        for(const rule of completed){
            const item=node('li',null,rows,'quest-item is-done');
            const mark=node('span',null,item,'quest-mark');mark.innerHTML=icon('check');
            const body=node('div',null,item,'quest-body');node('strong',rule.reward,body);node('span',rule.label,body,'quest-sub');
        }
    }
}
export function journal(parent,ctx) {
    action(parent,'拍照或編輯照片',()=>ctx.go('core-camera'),'node-text');
    const old=ctx.data.entries.find(e=>e.id===ctx.ui.editEntry);
    const journeys=ctx.data.journeys.filter(row=>row.status==='completed'&&row.visitIds.length);
    const verified=verifiedVisits(ctx.data);
    let journalPlaces=places;
    const comparison=ctx.ui.historyPair;
    const included=(ctx.data.profile.bookPages??[]).map(id=>ctx.data.entries.find(row=>row.id===id)).filter(Boolean);
    // Bookshelf: the private picture book first, then one volume per month of journal entries.
    node('h3','我的書架',parent,'shelf-title');
    const shelf=node('div',null,parent,'journal-shelf');
    shelf.setAttribute('role','group');shelf.setAttribute('aria-label','我的書架');
    const months=[...new Set(ctx.data.entries.map(e=>e.date.slice(0,7)))].sort().reverse();
    const pick=ctx.ui.shelf??'book';
    let openCompose;
    const book=(key,title,sub,tone)=>{
        const spine=action(shelf,'',()=>{ctx.ui.shelf=pick===key?'none':key;ctx.redraw();},'shelf-book is-'+tone);
        spine.setAttribute('aria-pressed',String(pick===key));
        node('strong',title,spine);node('small',sub,spine);
    };
    book('book','私人繪本',included.length+' 頁','pink');
    months.forEach((month,i)=>book('m:'+month,month.replace('-',' 年 ')+' 月',ctx.data.entries.filter(e=>e.date.startsWith(month)).length+' 篇日誌',['lime','lavender','yellow'][i%3]));
    const blank=action(shelf,'',()=>openCompose?.(),'shelf-book is-blank');
    node('strong','＋',blank);node('small','寫一篇',blank);
    blank.setAttribute('aria-label','寫一篇日誌');
    node('div',null,parent,'shelf-plank').setAttribute('aria-hidden','true');
    const shelfMonth=pick.startsWith('m:')?pick.slice(2):'';
    if(pick==='book'&&!included.length)card(parent,'繪本還是空的','按書架上的「寫一篇」寫下第一頁，預設會放進繪本。','cream');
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
    const compose=sheetRow(parent,old?'編輯這篇日誌':'寫一篇日誌',{className:'journal-compose',subtitle:old?old.date:'放一張照片、寫幾句，選個站就好',key:'journal-compose'});
    openCompose=()=>openSheet(compose);
    if(old||comparison)openSheet(compose);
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
    const filterBox=sheetRow(parent,'篩選日誌',{className:'node-filter-box',subtitle:filterActive?'已套用篩選':'依日期、站點、類別或旅伴查詢'});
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
    const records=ctx.data.entries.filter(e=>(!shelfMonth||e.date.startsWith(shelfMonth))&&Object.keys(filter).every(key=>!filter[key]||e[key]===filter[key]));
    if(shelfMonth)node('h3',shelfMonth.replace('-',' 年 ')+' 月的日誌',parent,'shelf-title');
    if(!records.length&&ctx.data.entries.length)card(parent,'還沒有符合的日誌','換個篩選條件看看。');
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
    node('p','地方心得來自你有標記景點的日誌。投稿草稿只存在這台裝置待審，不會自動公開。',parent,'node-note memory-intro');
    if(placeId)action(parent,'顯示全部地方',()=>{ctx.ui.memoryPlace=null;ctx.redraw();},'node-text');
    const wall=node('div',null,parent,'memory-wall');
    for(const entry of ctx.data.entries.filter(row=>row.place&&(!placeId||row.place===placeId))){
        const panel=card(wall,placeById(entry.place)?.name??stationById(entry.station)?.name,entry.date+' · '+(placeById(entry.place)?stationById(entry.station)?.name:''),'cream');
        panel.classList.add('memory-note');
        node('span',entry.memory?.status==='pending'?'待審草稿':'私人日誌',panel,'memory-tag'+(entry.memory?' is-draft':''));
        if(entry.photo){const photo=picture(panel,entry.photo,'日誌照片');photo.className='memory-photo';photo.loading='lazy';}
        if(entry.text)node('p',entry.text,panel,'memory-text');
        const draftRow=sheetRow(panel,entry.memory?'修改投稿草稿':'整理成投稿草稿',{subtitle:entry.memory?'已存本機待審，可再調整':'加上參觀建議、環境狀況與推薦理由',key:'memory-'+entry.id});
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
    if(!ctx.data.entries.some(row=>row.place&&(!placeId||row.place===placeId)))EmptyState(wall,{icon:'pencil',title:'還沒有地方心得',
        text:'寫日誌時選一個景點，就會出現在這裡。',actions:[['寫一篇日誌',()=>ctx.go('local-journal')],['去站點打卡',()=>ctx.go('local-checkin')]]});
    else action(parent,'回到日誌與繪本',()=>ctx.go('local-journal'),'node-text');
}
