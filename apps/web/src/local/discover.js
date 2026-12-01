import {statePanel} from '../core/state-panel.js';
import {stations,places,types,localDay,stationById,placeById,taskProgress,earnedBadges,collection,newVisit,checkPosition,newId} from './domain.js';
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
        const image=got ? picture(btn,(ctx.webRoot??'')+'assets/'+artByStation[station.id]+'.png') : node('strong','？',btn);
        image.className='node-stamp-art';
        node('span',station.name,btn);
    }
    const selected = stationById(ctx.ui.stamp);
    if(selected) {
        const found=ctx.data.visits.find(r=>r.station===selected.id&&r.origin==='device');
        const tile=card(parent,selected.name+'印章',found?'首次取得 · '+found.date:'尚未解鎖 · 在站點附近以裝置定位打卡','pink');
        if(selected.id==='yingge')action(tile,'閱讀陶藝地方故事',()=>ctx.go('local-culture'));
    }
    if(badges.length) {
        node('h3','已取得徽章',parent);
        for(const badge of badges)card(parent,badge.reward,badge.earnedMonth??'一次限定任務','lime');
    }
    ctx.badgeCollection?.(parent,'passport');
    const actions=node('div',null,parent,'node-bar node-wrap');
    action(actions,'站點打卡',()=>ctx.go('local-checkin'));
    action(actions,'探索地圖與紀錄',()=>ctx.go('local-history'),'node-text');
}
export function checkin(parent,ctx) {
    const controls=node('div',null,parent,'node-form');
    const choose=field(controls,'選擇站點','station',{options:stationOptions,value:ctx.ui.checkStation??'yingge'});
    choose.addEventListener('change',()=>{ctx.ui.checkStation=choose.value;});
    if(!ctx.data.profile.geo)statePanel(controls,{type:'location_permission',actions:[
        {label:'前往定位設定',run:()=>ctx.go('local-settings')},{label:'手動選擇站點',run:()=>choose.focus()}]});
    const msg=node('p',ctx.ui.checkMessage??'定位需在站點 180 公尺內，並計入裝置回報的誤差。',controls,'node-note');
    msg.setAttribute('role','status');
    function report(text){msg.textContent=text;ctx.ui.checkMessage=text;}
    const verify=action(controls,'定位並打卡',()=>{
        if(!ctx.data.profile.geo){report('請先在我的設定允許主動定位。');return;}
        if(!navigator.geolocation){report('此裝置或頁面無法提供定位。');return;}
        const id=choose.value;
        verify.disabled=true;
        report('正在取得位置…');
        navigator.geolocation.getCurrentPosition(position=>{
            verify.disabled=false;
            if(!msg.isConnected || !ctx.current().profile.geo)return;
            const status=checkPosition(position,stationById(id));
            if(status!=='verified') {
                report({accuracy:'定位精確度不足，請移到開闊處再試。',distance:'位置超出站點範圍。',invalid:'定位資料無效或逾時。'}[status]);return;
            }
            const entry=newVisit(id);
            if(ctx.current().visits.some(v=>v.station===id&&v.date===entry.date&&v.origin==='device')){report('今天已在此站打卡。');return;}
            ctx.ui.checkMessage='定位打卡成功，已更新正式護照。';
            ctx.change(data=>data.visits.push(entry),'定位打卡成功','stamp');
        },error=>{
            verify.disabled=false;
            report(error.code===1?'定位權限遭拒，請在瀏覽器設定允許。':error.code===3?'定位逾時，請再試一次。':'目前無法取得定位。');
        },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    });
    const demo=card(parent,'模擬打卡練習','演練資料獨立保存。','purple');
    action(demo,'執行模擬打卡',()=>{
        ctx.change(d=>d.demoVisits.push(newVisit(choose.value,'demo')),'模擬打卡已保存');
    });
    node('p','演練紀錄 '+ctx.data.demoVisits.length+' 筆 · 正式紀錄 '+ctx.data.visits.filter(v=>v.origin==='device').length+' 筆',demo);
    action(parent,'查看護照',()=>ctx.go('local-passport'),'node-text');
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
        ctx.ui.historyDate=values.get('date');ctx.ui.historyStation=values.get('station');ctx.redraw();
    });
    field(form,'日期','date',{type:'date',value:ctx.ui.historyDate});
    field(form,'站點','station',{options:[['','全部'],...stationOptions],value:ctx.ui.historyStation});
    finish();
    const rows=ctx.data.visits.filter(v=>(!ctx.ui.historyDate||v.date===ctx.ui.historyDate)&&(!ctx.ui.historyStation||v.station===ctx.ui.historyStation));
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
export function favorites(parent,ctx) {
    if(!ctx.data.favorites.length)statePanel(parent,{type:'empty_favorites',actions:[{label:'瀏覽探索地點',run:()=>ctx.go('explore')}]});
    for(const p of places){
        const item=ctx.data.favorites.find(v=>v.place===p.id);
        const tile=card(parent,p.name,p.type+' · '+(item?(item.status==='wish'?'想去':'已去過（手動）'):'未收藏'),'purple');
        for(const [status,caption] of [['wish','想去'],['visited','標記已去過']]) action(tile,caption,()=>ctx.change(d=>{
            d.favorites=d.favorites.filter(f=>f.place!==p.id).concat({id:p.id,place:p.id,status});
        },'收藏已更新'));
        if(item)action(tile,'取消收藏',()=>ctx.change(d=>{d.favorites=d.favorites.filter(f=>f.place!==p.id);d.lists.forEach(l=>{l.items=l.items.filter(id=>id!==p.id);});},'已取消收藏'),'node-text');
    }
    const {form,finish}=formFor(parent,'新增收藏清單',v=>ctx.change(d=>{
        d.lists.push({id:newId(),name:v.get('list').trim(),items:v.getAll('place')});
    },'清單已建立'));
    field(form,'清單名稱','list',{required:true,max:60});
    for(const saved of ctx.data.favorites) {
        const choose=field(form,placeById(saved.place).name,'place',{type:'checkbox',value:true});
        choose.value=saved.place;
    }
    finish();
    for(const list of ctx.data.lists){
        const tile=card(parent,list.name,list.items.map(id=>placeById(id).name).join('、')||'尚無收錄景點','lime');
        for(const saved of ctx.data.favorites) {
            const includes=list.items.includes(saved.place);
            action(tile,(includes?'移除 ':'加入 ')+placeById(saved.place).name,()=>ctx.change(d=>{
                const target=d.lists.find(l=>l.id===list.id);
                target.items=includes?target.items.filter(id=>id!==saved.place):[...target.items,saved.place];
            },'清單已更新'),'node-text');
        }
        action(tile,'刪除清單',()=>ctx.change(d=>{d.lists=d.lists.filter(x=>x.id!==list.id);},'清單已刪除'),'node-text');
    }
}
export function journal(parent,ctx) {
    action(parent,'拍照或編輯照片',()=>ctx.go('core-camera'),'node-text');
    const old=ctx.data.entries.find(e=>e.id===ctx.ui.editEntry);
    const {form,finish}=formFor(parent,old?'更新日誌':'新增日誌',async values=>{
        const photo=await photoData(values.get('photo'));
        const value={id:old?.id??newId(),date:values.get('date'),station:values.get('station'),place:values.get('place'),
            type:values.get('type'),text:values.get('text').trim(),photo:photo??(values.has('deletePhoto')?'':old?.photo??'')};
        if(value.photo){
            const source=photo?{photoSource:'upload',photoTime:new Date().toISOString()}:{photoSource:old?.photoSource,photoTime:old?.photoTime};
            Object.assign(value,source);
        }
        if(!value.text&&!value.photo)throw new Error('請輸入心得或加入照片');
        if(value.place && placeById(value.place).station!==value.station)throw new Error('景點與站點不一致');
        ctx.change(d=>{d.entries=d.entries.filter(x=>x.id!==value.id).concat(value);ctx.ui.editEntry=null;},'日誌已儲存');
    });
    field(form,'探索日期','date',{type:'date',value:old?.date??localDay(),required:true});
    field(form,'站點','station',{options:stationOptions,value:old?.station??'yingge'});
    field(form,'景點','place',{options:placeOptions,value:old?.place??''});
    field(form,'景點類別','type',{options:opts(types),value:old?.type??'車站'});
    field(form,'心得','text',{type:'textarea',value:old?.text??'',max:3000});
    field(form,'旅程照片','photo',{type:'file'});
    if(old?.photo)field(form,'移除既有照片','deletePhoto',{type:'checkbox',value:false});
    finish();
    const {form:filters,finish:apply}=formFor(parent,'查詢日誌',values=>{
        ctx.ui.journalFilter=Object.fromEntries(values);ctx.redraw();
    });
    const filter=ctx.ui.journalFilter??{};
    field(filters,'查詢日期','date',{type:'date',value:filter.date});
    field(filters,'查詢站點','station',{options:[['','全部'],...stationOptions],value:filter.station});
    field(filters,'查詢類別','type',{options:[['','全部'],...opts(types)],value:filter.type});
    apply();
    const records=ctx.data.entries.filter(e=>Object.keys(filter).every(key=>!filter[key]||e[key]===filter[key]));
    if(!records.length)card(parent,'還沒有符合的日誌','把旅途中的小發現留在這裡。');
    for(const entry of [...records].sort((a,b)=>b.date.localeCompare(a.date))){
        const tile=card(parent,`${entry.date} · ${stationById(entry.station).name}`,entry.type+(entry.place?' · '+placeById(entry.place).name:''),'purple');
        if(entry.photo)picture(tile,entry.photo,'旅程日誌照片').className='node-journal-photo';
        if(entry.photoSource)node('p',(entry.photoSource==='camera'?'相機':'上傳')+' · '+new Date(entry.photoTime).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),tile,'node-note');
        if(entry.text)node('p',entry.text,tile,'node-journal-copy');
        if(entry.photo)action(tile,'製作私人照片卡',()=>{ctx.ui.shareTheme='journal';ctx.ui.shareEntry=entry.id;ctx.go('local-share');},'node-text');
        action(tile,'編輯日誌',()=>{ctx.ui.editEntry=entry.id;ctx.redraw();});
        action(tile,'刪除日誌',()=>ctx.change(d=>{d.entries=d.entries.filter(e=>e.id!==entry.id);},'日誌已刪除'),'node-text');
    }
}
