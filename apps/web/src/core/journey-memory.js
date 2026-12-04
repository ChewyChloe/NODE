import {stationById} from '../local/domain.js';

export function linkJourneyVisit(journey,visit){
    if(!journey||!['exploring','completed'].includes(journey.status)||visit.origin!=='device'||visit.kind!=='visit'||
        !(Date.parse(visit.at)>=journey.depart)||journey.visitIds.length>=100||
        journey.stationId&&journey.stationId!==visit.station||journey.placeId&&journey.placeId!==visit.place)return false;
    journey.stationId??=visit.station;
    if(!journey.visitIds.includes(visit.id))journey.visitIds.push(visit.id);
    return true;
}

export function createJourneyMemory(data,journey){
    if(journey?.status!=='completed'||data.entries.some(row=>row.journeyId===journey.id)||data.entries.length>=100)return null;
    const visit=data.visits.find(row=>journey.visitIds.includes(row.id)&&row.origin==='device'&&row.kind==='visit');
    if(!visit)return null;
    const station=stationById(visit.station);
    if(!station||data.entries.some(row=>row.id===visit.id))return null;
    const entry={id:visit.id,date:visit.date,station:visit.station,place:visit.place,type:visit.place?'其他':'車站',
        text:'在'+station.name+(visit.place?'周邊景點':'')+'留下定位打卡。',photo:'',journeyId:journey.id,theme:'旅行回憶'};
    if(visit.role)entry.role=visit.role;
    data.entries.push(entry);
    const pages=data.profile.bookPages??=[];
    if(pages.length<100)data.profile.bookPages=[...pages,entry.id];
    return entry;
}
