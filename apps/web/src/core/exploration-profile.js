import {loadPlaceData} from '../repository.js';
import {verifiedVisits} from './growth.js';
import {node,action,field,sheetRow} from '../local/ui.js';
import {localDay,stations} from '../local/domain.js';
import {glyph,linkRow} from './place-ui.js';

export const explorationLevels={pass:'曾經過',alight:'曾下車',explore:'實際探索',deep:'深度探索',culture:'文化收藏',community:'自願公益參與'};
export function explorationProfile(data){
    const rows=[...data.explorationNotes];
    for(const visit of data.visits.filter(v=>v.origin!=='demo')){
        // Proximity check-in confirms a station stop, never depth or venue entry.
        const level=visit.origin==='device'&&visit.kind==='visit'?(visit.place?'explore':'alight'):visit.kind==='walk'||visit.kind==='district'?'explore':visit.kind==='exhibition'?'culture':null;
        if(level)rows.push({...visit,level,evidence:visit.origin==='device'?(visit.place?'景點附近裝置定位':'站點定位紀錄'):'手動探索紀錄'});
    }
    for(const entry of data.entries.filter(row=>row.place&&row.photo))rows.push({...entry,level:'culture',evidence:'具景點關聯的照片日誌'});
    return rows.sort((a,b)=>b.date.localeCompare(a.date));
}
export function explorationAtlas(parent,ctx){
    const rows=explorationProfile(ctx.data);
    const visits=verifiedVisits(ctx.data);
    const hero=node('section',null,parent,'atlas-hero');
    const heroText=node('div',null,hero,'atlas-hero-text');
    const corridor=node('h3','臺北－中壢',heroText);
    const score=node('p',null,heroText,'atlas-score');
    const bar=node('span',null,heroText,'atlas-bar');
    const fill=node('i',null,bar);
    const train=node('img',null,hero,'atlas-hero-art');train.src='assets/atlas/train.png';train.alt='';
    const head=node('div',null,parent,'atlas-head');
    node('h2','沿線站點',head);
    const legend=node('span',null,head,'atlas-legend');
    legend.innerHTML='<span><i></i>待探索</span><span><i class="is-on"></i>已探索</span>';
    const geo=action(head,'',()=>ctx.go('map'),'atlas-geo');geo.innerHTML=glyph('map')+'<span>地理地圖</span>';
    // Station order along the corridor, laid out as a winding line. A filled stop means the
    // user's own check-in or exploration record at that station, nothing more.
    const route=node('section',null,parent,'atlas-route');
    route.setAttribute('aria-label','沿線站點與個人紀錄');
    loadPlaceData().then(catalog=>{
        if(!route.isConnected)return;
        const W=360,top=44,gap=72,cols=[[98,164,230,296],[70,142,215,288],[62,139,213,286]];
        const rowY=r=>top+gap*r;
        const points=catalog.rail.map((station,index)=>{
            const r=Math.floor(index/4),c=index%4,row=cols[r%3];
            return {station,x:r%2?row[3-c]:row[c],y:rowY(r),r};
        });
        const rowsCount=points.at(-1).r+1,H=rowY(rowsCount-1)+44;
        let d='M'+points[0].x+' '+points[0].y;
        for(let i=1;i<points.length;i++){
            const a=points[i-1],b=points[i];
            if(a.r===b.r)d+=' L'+b.x+' '+b.y;
            else{const right=!(a.r%2),edge=right?W+2:-2,k=right?1:-1;
                d+=' L'+(a.x+k*16)+' '+a.y+' C'+edge+' '+a.y+' '+edge+' '+b.y+' '+(b.x+k*16)+' '+b.y+' L'+b.x+' '+b.y;}
        }
        route.style.aspectRatio=W+' / '+H;
        route.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true"><path d="'+d+'"/></svg>');
        let explored=0;
        for(const {station,x,y} of points){
            const done=visits.some(row=>row.station===station.id)||rows.some(row=>row.station===station.id&&row.level==='explore');
            if(done)explored++;
            const name=station.name.replace(/車站$/,'');
            const stop=action(route,'',()=>{ctx.ui.placeStation=station.id;ctx.go('core-local-places');},'atlas-stop'+(done?' is-on':''));
            stop.style.left=(x/W*100)+'%';stop.style.top=(y/H*100)+'%';
            stop.innerHTML='<i></i><span>'+name+'</span>';
            stop.setAttribute('aria-label',name+'・'+(done?'已探索':'待探索'));
        }
        const art1=node('img',null,route,'atlas-art is-start');art1.src='assets/atlas/taipei-station.png';art1.alt='';
        const art2=node('img',null,route,'atlas-art is-end');art2.src='assets/atlas/yingge-station.png';art2.alt='';
        const first=catalog.rail[0].name.replace(/車站$/,''),last=catalog.rail.at(-1).name.replace(/車站$/,'');
        corridor.textContent=first+'－'+last;
        score.innerHTML='<strong>'+explored+' / '+points.length+'</strong><span>已探索站點</span>';
        fill.style.width=(explored/points.length*100)+'%';
    }).catch(()=>node('p','目前無法載入沿線站點。',route,'node-note'));
    score.innerHTML='<strong>— / —</strong><span>已探索站點</span>';
    const count=level=>rows.filter(row=>row.level===level).length;
    const stats=node('div',null,parent,'atlas-stats');
    for(const [icon,label,value,tone] of [['train','曾下車',count('alight'),'lilac'],['steps','實際探索',count('explore'),'lime']]){
        const tile=node('div',null,stats,'atlas-stat is-'+tone);
        node('span',null,tile,'atlas-stat-icon').innerHTML=glyph(icon);
        const text=node('span',null,tile);node('small',label,text);node('strong',String(value),text);
    }
    const more=linkRow(parent,'查看探索紀錄','',()=>ctx.go('local-history'),'atlas-more');
    more.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('list')+'</span>');
}


export function routeRecords(parent,ctx){
    const {routes,journeys}=ctx.data;
    const completed=journeys.filter(journey=>journey.status==='completed');
    if(!routes.length&&!completed.length){
        // 唯讀：只顯示，不能點。
        const add=action(parent,'新增常用路線',()=>{},'node-text route-add-readonly');
        add.disabled=true;
        node('span','尚未開放',add,'row-soon');
        return;
    }
    const panel=node('div',null,parent,'passport-route-records');
    const choices=[['','所有已完成旅程'],...routes.map(route=>[route.id,route.origin+' → '+route.destination])];
    const picker=field(panel,'查看路線','route',{options:choices});
    if(choices.some(([id])=>id===ctx.ui.passportRoute))picker.value=ctx.ui.passportRoute;
    const content=node('div',null,panel);
    const modeNames={rail:'鐵路',bus:'公車',bike:'YouBike',walk:'步行',wait:'候車',visit:'探索'};
    const normalize=value=>value.trim().replaceAll('台','臺').replace(/（.*）$/,'').replace(/車站$/,'').replace(/^國立/,'');
    const routeName=id=>stations.find(station=>station.id===id)?.name??(id==='ncu'?'國立中央大學':id);
    const samePlace=(left,right)=>normalize(routeName(left))===normalize(routeName(right));
    const visits=verifiedVisits(ctx.data);
    function draw(){
        ctx.ui.passportRoute=picker.value;
        content.replaceChildren();
        const route=routes.find(item=>item.id===picker.value);
        const matches=completed.filter(item=>!route||samePlace(item.origin,route.origin)&&samePlace(item.destination,route.destination));
        if(!matches.length)node('p','這條路線還沒有已完成的旅程。',content);
        for(const journey of matches.slice().sort((a,b)=>b.depart-a.depart).slice(0,10)){
            const entry=sheetRow(content,routeName(journey.origin)+' → '+routeName(journey.destination),{subtitle:localDay(journey.depart),key:'journey-'+journey.id});
            if(!journey.legs.length)node('p','這趟沒有保存交通分段。',entry);
            else{
                const list=node('ol',null,entry);
                for(const leg of journey.legs)node('li',(modeNames[leg.mode]??'交通')+'・'+routeName(leg.from)+' → '+routeName(leg.to),list);
            }
            const verified=visits.filter(visit=>journey.visitIds.includes(visit.id));
            for(const visit of verified)node('p','已定位打卡・'+routeName(visit.station),entry);
            const interchange=journey.legs.filter(leg=>['rail','bus','bike'].includes(leg.mode));
            const stationsToBrowse=[...new Set(interchange.flatMap(leg=>[leg.from,leg.to]))]
                .filter(id=>stations.some(station=>station.id===id)&&!verified.some(visit=>visit.station===id));
            if(stationsToBrowse.length)node('p','沿線可瀏覽的站點',entry);
            for(const id of stationsToBrowse)action(entry,'探索 '+routeName(id)+' 附近',()=>{
                ctx.ui.placeStation=id;
                ctx.go('map');
            },'node-text');
        }
    }
    picker.addEventListener('change',draw);
    draw();
    action(panel,'管理常用路線',()=>ctx.go('local-commute'),'node-text');
}
