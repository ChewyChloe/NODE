import {eventTime,matchVenue} from './local-intelligence.js';
import {advisoryFor} from './place-intelligence.js';
import {localDay} from '../local/domain.js';

export function activityMark(item,catalog,data,now){
    const checked=Date.parse(item.checkedAt);
    if(!Number.isFinite(checked)||checked>now||now-checked>=7*86400000||
        !['confirmed','scheduled'].includes(item.status)||typeof item.source!=='string'||!item.source.startsWith('https://')||
        advisoryFor(data.announcementDrafts,{id:item.id,kind:'activity',day:localDay(now)}).blocks)return null;
    const place=matchVenue(item,catalog);
    if(place?.trust!=='verified-static')return null;
    const visit=data.visits.find(row=>{
        const at=Date.parse(row.at);
        return row.origin==='device'&&row.kind==='visit'&&row.station===place.station&&row.place===place.id&&at<=now&&
            eventTime(item,at).state==='open';
    });
    if(!visit)return null;
    return {id:item.id,title:item.title,place:place.id,visitId:visit.id,date:visit.date,source:item.source};
}

export function corridorMark(data,rail){
    if(!rail.length)return null;
    const evidence=rail.map(station=>data.visits.filter(row=>row.station===station.id&&row.origin==='device'&&row.kind==='visit')
        .sort((a,b)=>a.at.localeCompare(b.at))[0]);
    if(evidence.some(row=>!row))return null;
    return {date:evidence.map(row=>row.date).sort().at(-1),count:evidence.length};
}
