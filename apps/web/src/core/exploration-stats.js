import {loadPlaceData} from '../repository.js';
import {earnedBadges,localDay,stations} from '../local/domain.js';
import {node} from '../local/ui.js';
import {glyph,linkRow} from './place-ui.js';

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
    const today=localDay();
    // One period picker like the mockup: months that have records, the current month, and whole years.
    const months=[...new Set([today.slice(0,7),...ctx.data.visits.map(row=>row.date?.slice(0,7)).filter(Boolean)])].sort().reverse();
    const years=[...new Set(months.map(month=>month.slice(0,4)))];
    const pickerWrap=node('label',null,parent,'stats-picker');
    pickerWrap.innerHTML=glyph('cal');
    node('span','回顧期間',pickerWrap,'visually-hidden');
    const picker=node('select',null,pickerWrap);
    for(const month of months)picker.append(new Option(month.slice(0,4)+'年'+Number(month.slice(5))+'月',month));
    for(const year of years)picker.append(new Option(year+' 全年',year));
    picker.value=months.includes(ctx.ui.statsPeriod)||years.includes(ctx.ui.statsPeriod)?ctx.ui.statsPeriod:months[0];
    const content=node('div',null,parent);
    let catalog;
    function draw(){
        content.replaceChildren();
        const prefix=picker.value;
        ctx.ui.statsPeriod=prefix;
        const stats=explorationStats(ctx.data,prefix,catalog);
        const tiles=node('div',null,content,'stats-tiles');
        for(const [icon,label,value,tone] of [['pin','探索站點',stats.stations,'pink'],['flag','地方探索',stats.places,'lavender'],['check','完成任務',stats.tasks,'lime'],['photo','日誌照片',stats.photoEntries,'lavender']]){
            const tile=node('article',null,tiles,'stats-tile is-'+tone);
            node('span',null,tile,'stats-icon').innerHTML=glyph(icon);
            node('strong',String(value),tile);node('span',label,tile,'stats-label');
        }
        const kinds=node('section',null,content,'stats-kinds');
        node('h3','探索分類',kinds);
        const local=stats.eventsByKind.visit??0;
        const tasks=Object.entries(stats.eventsByKind).filter(([key])=>key!=='visit').reduce((sum,[,count])=>sum+count,0);
        const parts=[['地方探索',local,'lime'],['任務挑戰',tasks,'lavender'],['旅程紀錄',stats.journeys,'pink']];
        const sum=parts.reduce((total,[,count])=>total+count,0);
        const bar=node('div',null,kinds,'stats-stack');
        bar.setAttribute('role','img');
        bar.setAttribute('aria-label',sum?parts.map(([label,count])=>label+' '+count+' 筆').join('、'):'這段期間沒有探索紀錄');
        if(sum)for(const [,count,tone] of parts)if(count)node('i',null,bar,'is-'+tone).style.flexGrow=String(count);
        const legend=node('ul',null,kinds,'stats-legend');
        for(const [label,count,tone] of parts){const item=node('li',null,legend,'is-'+tone);node('span',label,item);node('b',' '+count,item);}
        if(!sum)node('p','這段期間還沒有探索紀錄，可以先到站點打卡。',kinds,'node-note');
        const more=node('details',null,content,'stats-more');
        node('summary','更多明細',more);
        const details=node('dl',null,more,'stats-details');
        for(const [label,value] of [
            ['探索行政區',stats.districts.join('、')||'無可核對紀錄'],['連結打卡的旅程',stats.journeys+' 趟'],['散步路線紀錄',stats.routes+' 筆'],['展覽紀錄（自行記錄）',stats.culture+' 筆'],
            ['公益參與（自述）',stats.community+' 筆'],['探索時長','待確認'],
            ['只經過的自述站點',stats.passOnly.map(id=>stations.find(s=>s.id===id)?.name??id).join('、')||'沒有']
        ]){node('dt',label,details);node('dd',value,details);}
        node('p','僅本機個人紀錄，手動補記不計入探索站點。',more,'node-note');
        const share=linkRow(content,'分享紀念卡','把探索紀錄製作成紀念卡',()=>{ctx.ui.shareTheme='month';ctx.go('local-share');},'stats-share');
        share.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('photo')+'</span>');
    }
    picker.addEventListener('change',draw);
    draw();
    loadPlaceData().then(data=>{catalog=data;if(content.isConnected)draw();}).catch(()=>{});
}
