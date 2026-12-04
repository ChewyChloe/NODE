import {loadPlaceData} from '../repository.js';
import {verifiedVisits} from './growth.js';
import {badgeProgress,badgeRules} from './badge-rules.js';
import {node,action,field,formFor,card} from '../local/ui.js';
import {localDay,newId,stations} from '../local/domain.js';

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
    const atlas=card(parent,'探索地圖','路廊站序與個人紀錄。實際位置與路線請查看地理地圖。','cream');
    atlas.classList.add('growth-atlas');
    action(atlas,'切換到地理地圖',()=>ctx.go('map'));
    loadPlaceData().then(catalog=>{
        if(!atlas.isConnected)return;
        const list=node('ol',null,atlas);
        const visits=verifiedVisits(ctx.data);
        for(const station of catalog.rail){
            const item=node('li',null,list);
            const atStation=visits.some(row=>row.station===station.id);
            const passed=rows.some(row=>row.station===station.id&&row.level==='pass');
            action(item,station.name+' · '+(atStation?'有打卡':passed?'曾經過':'待探索'),()=>{
                ctx.ui.placeStation=station.id;
                ctx.go('core-local-places');
            },'node-text');
            const places=catalog.places.filter(place=>place.station===station.id&&visits.some(row=>row.place===place.id));
            if(places.length)node('p',places.map(place=>place.name).join('、'),item,'node-note');
        }
    }).catch(()=>node('p','目前無法載入路廊清單。',atlas,'node-note'));
    for(const [key,label] of Object.entries(explorationLevels)){
        const selected=rows.filter(r=>r.level===key);
        const panel=card(parent,label,selected.length+' 筆','purple');
        for(const item of selected.slice(0,8))node('p',item.date+'・'+(stations.find(s=>s.id===item.station)?.name??'')+'・'+item.evidence,panel);
        for(const item of selected.filter(row=>ctx.data.explorationNotes.some(n=>n.id===row.id))){
            action(panel,'刪除 '+item.date+' 手動註記',()=>ctx.change(d=>{d.explorationNotes=d.explorationNotes.filter(r=>r.id!==item.id);},'註記已刪除'),'node-text');
        }
    }
    const {form,finish}=formFor(parent,'保存個人註記',values=>{
        ctx.change(d=>d.explorationNotes.push({id:newId(),date:values.get('date'),station:values.get('station'),
            level:values.get('level'),evidence:'自述，不作為徽章證據'}),'探索註記已儲存');
    });
    field(form,'站點','station',{options:stations.map(s=>[s.id,s.name]),value:stations[0].id});
    field(form,'日期','date',{type:'date',required:true,value:localDay()});
    field(form,'探索層級','level',{options:Object.entries(explorationLevels),value:'pass'});finish();
    const badges=node('details',null,parent,'node-card cream');
    node('summary','印章徽章試規則進度',badges);
    node('p','自述紀錄不會解鎖徽章。',badges,'node-note');
    for(const id of Object.keys(badgeRules)){
        const progress=badgeProgress(ctx.data,id,localDay());
        if(progress.status==='HIDDEN')continue;
        node('p',id+'・'+progress.rule.label+'・'+progress.count+'/'+progress.target,badges);
    }
    action(parent,'查看既有城市護照',()=>ctx.go('local-passport'),'node-text');
}
