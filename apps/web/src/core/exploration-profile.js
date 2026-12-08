import {loadPlaceData} from '../repository.js';
import {verifiedVisits} from './growth.js';
import {badgeProgress,badgeRules} from './badge-rules.js';
import {node,action,field,formFor,card,sheetRow} from '../local/ui.js';
import {localDay,newId,stations} from '../local/domain.js';
import {StatusTiles,glyph,linkRow,pills} from './place-ui.js';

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
    const tags=node('div',null,parent,'atlas-tags');
    const tag=node('span',null,tags,'atlas-tag');tag.innerHTML=glyph('map');tag.append('探索紀錄・非導航');
    action(tags,'查看地理地圖',()=>ctx.go('map'),'atlas-map-link');
    // Station order along the corridor with the user's own records. A check means a device check-in, nothing more.
    const atlas=node('section',null,parent,'atlas-line');
    atlas.setAttribute('aria-label','路廊站序與個人紀錄');
    loadPlaceData().then(catalog=>{
        if(!atlas.isConnected)return;
        const list=node('ol',null,atlas);
        const visits=verifiedVisits(ctx.data);
        for(const station of catalog.rail){
            const explored=rows.some(row=>row.station===station.id&&row.level==='explore');
            const atStation=visits.some(row=>row.station===station.id);
            const passed=rows.some(row=>row.station===station.id&&row.level==='pass');
            const state=explored?'explored':atStation?'visited':passed?'passed':'todo';
            const item=node('li',null,list,'atlas-stop is-'+state);
            const mark=node('span',null,item,'atlas-mark');if(atStation||explored)mark.innerHTML=glyph('check');
            const name=station.name.replace(/車站$/,'');
            const button=action(item,'',()=>{ctx.ui.placeStation=station.id;ctx.go('core-local-places');},'atlas-name');
            node('strong',name,button);
            if(state!=='todo')node('small',{explored:'實際探索',visited:'有打卡',passed:'曾經過'}[state],button);
            button.setAttribute('aria-label',name+'・'+{explored:'實際探索',visited:'有打卡',passed:'曾經過',todo:'待探索'}[state]);
        }
        const art=node('img',null,atlas,'atlas-art');art.src='assets/corridor-railway.png';art.alt='';
    }).catch(()=>node('p','目前無法載入路廊清單。',atlas,'node-note'));
    const count=level=>rows.filter(row=>row.level===level).length;
    StatusTiles(parent,[
        {icon:'train',label:'曾下車',value:String(count('alight')),tone:'lilac'},
        {icon:'flag',label:'實際探索',value:String(count('explore'))}
    ]).classList.add('atlas-stats');
    const levels=Object.entries(explorationLevels).filter(([key])=>['explore','alight'].includes(key)||count(key));
    const tab=levels.some(([key])=>key===ctx.ui.atlasTab)?ctx.ui.atlasTab:'explore';
    pills(parent,'紀錄類型',levels.map(([key,label])=>[key,label+'（'+count(key)+'）']),tab,value=>{ctx.ui.atlasTab=value;ctx.redraw();});
    const records=node('section',null,parent,'atlas-records');
    const selected=rows.filter(row=>row.level===tab);
    if(!selected.length)node('p',tab==='explore'?'在景點附近完成定位打卡後，會出現在這裡。':'這類紀錄目前是 0 筆。',records,'node-note');
    for(const item of selected.slice(0,12)){
        const station=stations.find(s=>s.id===item.station);
        const manual=ctx.data.explorationNotes.some(n=>n.id===item.id);
        const row=linkRow(records,item.date,(station?.name??'')+'・'+item.evidence,()=>{ctx.ui.placeStation=item.station;ctx.go('core-local-places');},'atlas-record');
        if(manual)action(records,'刪除這筆手動註記',()=>ctx.remove(d=>{d.explorationNotes=d.explorationNotes.filter(r=>r.id!==item.id);},'註記已刪除'),'notice-chip is-danger');
        row.dataset.level=tab;
    }
    const {form,finish}=formFor(sheetRow(parent,'補記一筆探索',{subtitle:'自述紀錄，不算徽章'}),'保存個人註記',values=>{
        ctx.change(d=>d.explorationNotes.push({id:newId(),date:values.get('date'),station:values.get('station'),
            level:values.get('level'),evidence:'自述，不作為徽章證據'}),'探索註記已儲存');
    });
    field(form,'站點','station',{options:stations.map(s=>[s.id,s.name]),value:stations[0].id});
    field(form,'日期','date',{type:'date',required:true,value:localDay()});
    field(form,'探索層級','level',{options:Object.entries(explorationLevels),value:'pass'});finish();
    const badges=sheetRow(parent,'印章徽章進度',{});
    for(const id of Object.keys(badgeRules)){
        const progress=badgeProgress(ctx.data,id,localDay());
        if(progress.status==='HIDDEN')continue;
        node('p',id+'・'+progress.rule.label+'・'+progress.count+'/'+progress.target,badges);
    }
    const passport=action(parent,'',()=>ctx.go('passport'),'node-primary is-dark');passport.innerHTML=glyph('book')+'<span>查看護照</span>';
}


export function routeRecords(parent,ctx){
    const {routes,journeys}=ctx.data;
    const completed=journeys.filter(journey=>journey.status==='completed');
    if(!routes.length&&!completed.length){
        action(parent,'新增常用路線',()=>ctx.go('local-commute'),'node-text');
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
