import {eventTime,matchVenue,normalizeActivities} from './local-intelligence.js';
import {advisoryFor} from './place-intelligence.js';
import {localDay} from '../local/domain.js';

const rainCodes=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);

export function currentWeather(sample,{now,station,online=true}){
    if(!online||!station||sample?.station!==station||sample.status!=='ok')return null;
    const observedAt=Date.parse((sample.observationTime??'')+'+08:00');
    if(sample.timezone!=='Asia/Taipei'||!Number.isFinite(sample.retrievedAt)||
        sample.retrievedAt>now||now-sample.retrievedAt>=600000||
        !Number.isFinite(observedAt)||observedAt>now||now-observedAt>=2700000||
        !Number.isFinite(sample.precipitation)||sample.precipitation<0)return null;
    const rain=sample.precipitation>0||rainCodes.has(sample.weatherCode)?'rain'
        :[0,1,2,3].includes(sample.weatherCode)?'dry':'unknown';
    return {station,rain,observedAt,validUntil:Math.min(observedAt+2700000,sample.retrievedAt+600000),
        confidence:'model-observation',source:sample.source};
}

export function corridorActivities({feed,catalog,stationIds,interests,notices,now}){
    const capture=Date.parse(feed?.retrievedAt);
    if(!Number.isFinite(capture)||capture>now||now-capture>=7*86400000||!stationIds?.length||!Array.isArray(feed.items)||!/^https:\/\//.test(feed.sourceURL??''))return [];
    const day=localDay(now);
    return normalizeActivities(feed).flatMap(item=>{
        const checked=Date.parse(item.checkedAt);
        if(!Number.isFinite(checked)||checked>now||now-checked>=7*86400000)return [];
        const place=matchVenue(item,catalog);
        const time=eventTime(item,now);
        if(!place||!stationIds.includes(place.station)||!['open','unknown','upcoming'].includes(time.state)||
            item.start>day||item.end<day||advisoryFor(notices,{id:item.id,kind:'activity',day}).blocks||
            advisoryFor(notices,{id:place.id,day}).blocks)return [];
        if(!interests.some(interest=>[place.type,item.title].some(value=>value?.includes(interest))))return [];
        return [{id:item.id,title:item.title,placeId:place.id,station:place.station,checkedAt:checked,
            validUntil:checked+7*86400000,confidence:'catalog-only',source:item.source}];
    });
}

export function windowRide(journey,{now,online=true}){
    if(!online||journey?.status!=='commuting'||journey.source!=='live'||!(journey.validUntil>now))return null;
    const leg=journey.legs.find(item=>item.mode==='rail'&&item.confirmedOnBoard===true&&
        item.evidenceStatus==='VERIFIED'&&item.depart<=now&&item.arrive>now&&item.validUntil>now);
    return leg?{nextStation:leg.to,seconds:Math.max(0,Math.floor((leg.arrive-now)/1000)-60)}:null;
}
