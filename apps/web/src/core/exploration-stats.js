import {loadPlaceData} from '../repository.js';
import {earnedBadges,localDay,stations} from '../local/domain.js';
import {node,field} from '../local/ui.js';

export function explorationStats(data,period,catalog={}){
    const shown=row=>typeof row.date==='string'&&row.date.startsWith(period);
    const visits=data.visits.filter(row=>row.origin!=='demo'&&shown(row));
    const verified=visits.filter(row=>row.origin==='device'&&row.kind==='visit');
    const explicitPlaces=new Set(verified.map(row=>row.place).filter(Boolean));
    const verifiedStations=new Set(verified.map(row=>row.station));
    const allExplored=new Set(data.visits.filter(row=>row.origin==='manual'&&['walk','district','exhibition'].includes(row.kind)).map(row=>row.station));
    const eventsByKind=Object.fromEntries([...new Set(visits.map(row=>row.kind))].map(kind=>[kind,visits.filter(row=>row.kind===kind).length]));
    for(const row of data.visits)if(row.origin==='device'&&row.kind==='visit')allExplored.add(row.station);
    const byId=new Map([...(catalog.rail??[]),...(catalog.bus??[]),...(catalog.places??[])].map(row=>[row.id,row]));
    const districts=[...new Set(verified.map(row=>byId.get(row.place||row.station)?.district).filter(Boolean))];
    const verifiedIds=new Set(verified.map(row=>row.id));
    const journeys=data.journeys.filter(row=>row.status==='completed'&&row.visitIds.some(id=>verifiedIds.has(id))).length;
    const passOnly=[...new Set(data.explorationNotes.filter(row=>row.level==='pass'&&shown(row)&&!allExplored.has(row.station)).map(row=>row.station))];
    const notes=data.explorationNotes.filter(row=>shown(row));
    const allUntil=data.visits.filter(row=>row.origin!=='demo'&&row.date.slice(0,period.length)<=period);
    const prior=allUntil.filter(row=>!shown(row));
    const recurring=earnedBadges(allUntil).filter(row=>row.earnedMonth?.startsWith(period));
    const onceBefore=new Set(earnedBadges(prior).filter(row=>!row.earnedMonth).map(row=>row.id));
    const onceNew=earnedBadges(allUntil).filter(row=>!row.earnedMonth&&!onceBefore.has(row.id));
    return {
        visits:verified.length,stations:verifiedStations.size,places:explicitPlaces.size,
        routes:visits.filter(row=>row.kind==='walk'&&row.place==='yingge-walk').length,
        photoEntries:data.entries.filter(row=>shown(row)&&row.photo).length,
        culture:visits.filter(row=>row.kind==='exhibition').length,
        community:notes.filter(row=>row.level==='community').length,
        tasks:recurring.length+onceNew.length,districts,journeys,passOnly,eventsByKind,durationMinutes:null
    };
}
export function statsPage(parent,ctx){
    const controls=node('div',null,parent,'node-form');
    const today=localDay();
    const period=field(controls,'回顧範圍','range',{options:[['month','每月'],['year','年度']],value:'month'});
    const month=field(controls,'月份','month',{type:'month',value:today.slice(0,7)});
    const year=field(controls,'年度','year',{type:'number',value:today.slice(0,4)});
    const content=node('div',null,parent);
    let catalog;
    function draw(){
        content.replaceChildren();
        const prefix=period.value==='year'?year.value:month.value;
        if(!/^\d{4}(?:-\d\d)?$/.test(prefix))return;
        const stats=explorationStats(ctx.data,prefix,catalog);
        const head=node('div',null,content,'stats-head');
        node('h3',(period.value==='year'?prefix+' 年':prefix.replace('-',' 年 ')+' 月')+'探索回顧',head);
        node('span','僅本機個人紀錄',head,'stats-tag');
        const tiles=node('div',null,content,'stats-tiles');
        for(const [label,value] of [['定位造訪站點',stats.stations],['景點定位證據',stats.places],['完成任務',stats.tasks],['連結打卡的旅程',stats.journeys]]){
            const tile=node('article',null,tiles,'stats-tile');
            node('strong',String(value),tile);node('span',label,tile);
        }
        const details=node('dl',null,content,'stats-details');
        for(const [label,value] of [
            ['探索行政區',stats.districts.join('、')||'無可核對紀錄'],['散步路線紀錄',stats.routes+' 筆'],['展覽紀錄（自行記錄）',stats.culture+' 筆'],
            ['公益參與（自述）',stats.community+' 筆'],['含照片日誌',stats.photoEntries+' 篇'],['探索時長','待確認']
        ]){node('dt',label,details);node('dd',value,details);}
        const types=node('section',null,content,'stats-kinds');
        node('h3','探索類型分布',types);
        const entries=Object.entries(stats.eventsByKind);
        if(!entries.length)node('p','這段期間尚無探索紀錄。可以先到站點打卡，或在日誌補記。',types,'node-note');
        const most=Math.max(1,...entries.map(([,count])=>count));
        const labels={visit:'定位造訪',exhibition:'展覽',walk:'散步',district:'街區',goal:'個人目標'};
        for(const [key,count] of entries){
            const row=node('div',null,types,'stats-bar');
            node('span',labels[key]??key,row);
            const track=node('span',null,row,'stats-track');
            node('i',null,track).style.width=Math.round(count/most*100)+'%';
            node('b',count+' 筆',row);
        }
        node('p','只經過的自述站點：'+(stats.passOnly.map(id=>stations.find(s=>s.id===id)?.name??id).join('、')||'沒有符合紀錄'),content,'node-note');
    }
    function sync(){
        month.closest('.node-field')?.toggleAttribute('hidden',period.value==='year');
        year.closest('.node-field')?.toggleAttribute('hidden',period.value!=='year');
    }
    for(const input of [period,month,year])input.addEventListener('input',()=>{sync();draw();});
    sync();
    draw();
    loadPlaceData().then(data=>{catalog=data;if(content.isConnected)draw();}).catch(()=>{});
}
