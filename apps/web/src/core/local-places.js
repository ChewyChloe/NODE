import {icon} from '../icons.js';
import {withStateTimeout,statePanel} from './state-panel.js';
import {placeMap} from './place-map.js';
import {node,action,field,card} from '../local/ui.js';

let request;
const sourceURL=url=>typeof url==='string'&&url.startsWith('https://');
const validPoint=row=>row&&typeof row.id==='string'&&typeof row.name==='string'&&
    Number.isFinite(row.lat)&&Number.isFinite(row.lon)&&row.lat>=-90&&row.lat<=90&&row.lon>=-180&&row.lon<=180&&sourceURL(row.source);
export function validatePlaceData(data){
    if(data?.version!==1||!['rail','bus','bikes','places'].every(key=>Array.isArray(data[key])&&data[key].every(validPoint))||
        !sourceURL(data.boundary?.source)||!Array.isArray(data.boundary.features)||!Array.isArray(data.walks)||!Array.isArray(data.relations))throw new Error('地理資料格式無法確認');
    const ids=[...data.rail,...data.bus,...data.bikes,...data.places].map(row=>row.id);
    if(new Set(ids).size!==ids.length||data.places.some(row=>!data.rail.some(s=>s.id===row.station))||
        data.walks.some(w=>w.mode!=='walk'||w.status!=='ok'||!sourceURL(w.source)||!ids.includes(w.from)||!ids.includes(w.to)||
            !Number.isFinite(w.meters)||w.meters<=0||!Array.isArray(w.geometry?.coordinates)||
            w.geometry.coordinates.length<2||!w.geometry.coordinates.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))))throw new Error('地理關聯或步行路線無法確認');
    return data;
}
export function loadPlaceData(){
    request??=withStateTimeout(async signal=>{
        const response=await fetch('assets/data/local-places.json',{signal});
        if(!response.ok)throw new Error('無法讀取地方資料');
        return validatePlaceData(await response.json());
    }).catch(error=>{request=null;throw error;});
    return request;
}
function link(host,label,url){
    const anchor=node('a',label,host,'node-text');
    anchor.href=url;anchor.target='_blank';anchor.rel='noopener noreferrer';return anchor;
}
export function surroundingPlaces(data,station,{kind='',walk=Infinity,free=false,confirmed=false}={}){
    return data.places.filter(row=>row.station===station&&(!kind||row.type===kind)&&(!free||row.price===0)&&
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

function placeFact(list,name,label,lines,cls=''){
    const fact=node('div',null,list,'corridor-fact '+cls);
    decorate(node('dt',label,fact),name);
    const value=node('dd',null,fact);
    for(const line of lines)node('span',line,value);
}

function corridorSheet(parent,buttons,id,title,symbol,label,style){
    const sheet=node('dialog',null,parent,'corridor-sheet');
    sheet.id=id;
    sheet.setAttribute('aria-labelledby',id+'-title');
    const top=node('div',null,sheet,'corridor-sheet-head');
    const heading=decorate(node('h3',title,top),symbol);
    heading.id=id+'-title';
    const close=action(top,'關閉',()=>sheet.close(),'node-text');
    close.autofocus=true;
    const trigger=decorate(action(buttons,label,()=>sheet.showModal(),style),symbol);
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-controls',id);
    sheet.addEventListener('close',()=>trigger.focus({preventScroll:true}));
    return sheet;
}

function renderPlaces(parent,ctx,data){
    const stops=[...data.rail,...data.bus];
    const preferences=ctx.ui.placeFilters??={};
    const banner=node('section',null,parent,'corridor-saved');
    decorate(node('div',null,banner,'corridor-symbol'),'save');
    const bannerCopy=node('div',null,banner);
    const savedTitle=node('h3','地方收藏',bannerCopy);
    const savedCount=node('p',null,bannerCopy);
    art(banner,'pottery-transparent','corridor-saved-art');

    const panel=node('section',null,parent,'corridor-filters');
    decorate(node('h3','探索篩選',panel),'filter');
    const filters=node('div',null,panel,'corridor-fields');
    const station=field(filters,'查看站點','station',{options:stops.map(s=>[s.id,s.id==='yingge'?'鶯歌車站':s.name]),value:ctx.ui.placeStation??'yingge'});
    const type=field(filters,'景點類型','type',{options:[['','不限'],...[...new Set(data.places.map(p=>p.type))].map(p=>[p,p])],value:preferences.kind??''});
    const walk=field(filters,'步行距離上限','walk',{options:[['','不限'],['500','500 公尺'],['1000','1 公里'],['2000','2 公里']],value:preferences.walk??''});
    const checks=node('div',null,panel,'corridor-checks');
    const free=field(checks,'只顯示確認免費','free',{type:'checkbox',value:preferences.free});
    const open=field(checks,'只顯示已確認開放','open',{type:'checkbox',value:preferences.open});
    const details=node('section',null,parent,'corridor-details');
    const routes=node('section',null,parent,'corridor-routes');
    decorate(node('h3','路廊路線圖',routes),'pin');
    node('p','靜態站序・可點選站點。即時班次與接駁待確認。',routes,'node-note');
    const track=node('div',null,routes,'corridor-track');
    let trackedStation;
    const stationButtons=data.rail.map(stop=>{
        const button=action(track,'',()=>selectStop(stop.id),'corridor-stop');
        node('span','站',button);
        node('small',stop.name,button);
        return [stop.id,button];
    });
    const routeActions=node('div',null,routes,'corridor-route-actions');
    const mapPanel=corridorSheet(parent,routeActions,'corridor-map','地理地圖','map','開啟地圖','node-text lime');
    placeMap(mapPanel,{points:[...stops,...data.places,...data.bikes],walks:data.walks.slice(0,1),boundary:data.boundary,onSelect(point){
        mapPanel.close();
        if(point.kind==='bike'){details.replaceChildren();const slot=card(details,point.name,'位置快照・'+point.district,'purple');link(slot,'臺北市政府資料來源',point.source);return;}
        selectStop(point.kind==='place'?point.station:point.id);
    }});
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
        draw();
    }
    function draw(){
        details.replaceChildren();
        const selected=stops.find(row=>row.id===station.value);
        if(!selected)return;
        ctx.ui.placeStation=selected.id;
        Object.assign(preferences,{kind:type.value,walk:walk.value,free:free.checked,open:open.checked});
        const matches=surroundingPlaces(data,selected.id,{kind:type.value,walk:walk.value?Number(walk.value):Infinity,free:free.checked,confirmed:open.checked});
        const bookmarks=ctx.data.placeBookmarks;
        savedTitle.textContent=bookmarks.length?'地方已收藏':'地方收藏';
        savedCount.textContent=bookmarks.length?'已收藏 '+bookmarks.length+' 個地方':'把下次想去的地方收藏起來';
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
        link(copy,'站點來源',selected.source).title='座標 '+selected.lat.toFixed(5)+'、'+selected.lon.toFixed(5);
        if(selected.kind==='bus')link(copy,'桃園公車官方查詢',data.references.bus);
        if(selected.id==='yingge')art(tile,'yingge-station','corridor-station-art');

        if(!matches.length)card(details,'目前沒有已核對的符合項目','資料不足時可以查看其他站點或取消篩選。');
        for(const point of matches){
            const box=node('article',null,details,'corridor-place');
            const saved=bookmarks.includes(point.id);
            const toggle=()=>ctx.change(d=>{
                d.placeBookmarks=saved?d.placeBookmarks.filter(id=>id!==point.id):[...d.placeBookmarks,point.id];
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
            const facts=node('dl',null,box,'corridor-facts');
            const hours=(point.hours??'待確認').split(/[；，](?=假日 |每月|辦事處|假日與)/u);
            placeFact(facts,'clock','開放時間',hours,'corridor-fact-hours');
            placeFact(facts,'bag','費用',[point.price===0?'免費':'未知','當日狀態待確認']);
            placeFact(facts,'walk','步行路線',point.walking
                ? [point.walking.meters+' 公尺','約 '+Math.ceil(point.walking.seconds/60)+' 分']
                : ['尚未驗證']);
            if(point.walking)placeFact(facts,'cal','核對日期',[point.walking.checkedOn]);

            if(point.id==='ceramics'){
                const duration=field(box,'想停留多久','stay',{options:[15,30,60,90].map(n=>[String(n),n+' 分鐘']),value:preferences.stay??'30'});
                duration.addEventListener('change',()=>{preferences.stay=duration.value;});
                const actions=node('div',null,box,'corridor-actions');
                decorate(action(actions,'檢查可行探索',()=>{
                    ctx.ui.lens={demo:false,depart:600,arrive:780,buffer:ctx.data.profile.buffer,
                        minimumStaySeconds:Number(duration.value)*60,preferredPlace:point.id};
                    ctx.go('core-lens');
                },'node-text lime'),'walk');
                decorate(action(actions,saved?'取消地方收藏':'收藏地方',toggle,'node-text'),'save');
            }else decorate(action(box,saved?'取消地方收藏':'收藏地方',toggle,'node-text'),'save');
            const links=node('div',null,box,'corridor-links');
            decorate(action(links,'在車窗模式閱讀',()=>{
                ctx.ui.guide={index:0,sim:false,reverse:false,selectedStation:selected};
                ctx.go('core-window');
            },'node-text'),'map');
            if(point.id==='ceramics')decorate(action(links,'閱讀地方故事',()=>ctx.go('local-culture'),'node-text'),'museum');
            const source=decorate(link(box,'地方資料來源',point.source),'task');
            source.classList.add('corridor-source');
            node('span','↗',source).setAttribute('aria-hidden','true');
        }
    }
    for(const control of [station,type,walk,free,open])control.addEventListener('change',draw);
    draw();
}
