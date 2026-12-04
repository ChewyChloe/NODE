import {advisoryFor} from './place-intelligence.js';
import {localDay} from '../local/domain.js';
import {planTrip} from '../planning/engine.js';

const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const cancelled=new Set(['cancelled','canceled','取消','postponed','延期']);
const normalize=value=>String(value??'').normalize('NFKC').replace(/[\s（()]/g,'');
const instant=value=>typeof value==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):NaN;
const dateText=value=>typeof value==='string'?value.replaceAll('/','-'):'';
const exactDate=day=>dayPattern.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;

export function normalizeActivities(feed){
    if(!Array.isArray(feed?.items))return [];
    const byId=new Map();
    for(const row of feed.items){
        const start=dateText(row?.start),end=dateText(row?.end);
        if(!row?.id||typeof row.title!=='string'||!row.title.trim()||!exactDate(start)||!exactDate(end)||start>end)continue;
        const item={...row,start,end,source:row.sourceURL??feed.sourceURL,checkedAt:row.retrievedAt??feed.retrievedAt};
        const prior=byId.get(row.id);
        if(!prior){byId.set(row.id,item);continue;}
        if(['title','start','end','venue','address','placeId','status','reservation','price','admission','attendance','startTime','endTime','dailyHoursVerified']
            .some(field=>prior[field]!==item[field])||JSON.stringify(prior.sessions??[])!==JSON.stringify(item.sessions??[]))
            byId.set(row.id,{...prior,conflict:true});
    }
    const merged=new Map();
    for(const item of byId.values()){
        const venue=normalize(item.venue);
        const key=venue?[normalize(item.title),venue,normalize(item.address),item.start,item.end].join('|'):item.id;
        const previous=merged.get(key);
        if(!previous){merged.set(key,item);continue;}
        const conflict=['status','reservation','price','admission','startTime','endTime','placeId'].some(field=>
            previous[field]!=null&&item[field]!=null&&previous[field]!==item[field]);
        const explicitTimes=previous.sessions?.length&&item.sessions?.length&&JSON.stringify(previous.sessions)!==JSON.stringify(item.sessions);
        // Retain the newest source at equal identity and block unresolved contradictions.
        const picked=instant(previous.checkedAt)>=instant(item.checkedAt)?previous:item;
        merged.set(key,{...picked,conflict:Boolean(previous.conflict||item.conflict||conflict||explicitTimes)});
    }
    return [...merged.values()];
}

export function eventTime(item,now){
    if(item.conflict)return {state:'conflict'};
    if(cancelled.has(String(item.status).toLowerCase()))return {state:'cancelled'};
    const day=localDay(now);
    const intervals=Array.isArray(item.sessions)?item.sessions.flatMap(session=>{
        const startsAt=instant(session?.startsAt),endsAt=instant(session?.endsAt);
        return startsAt<endsAt&&localDay(startsAt)>=item.start&&localDay(endsAt-1)<=item.end?
            [{startsAt,endsAt}]:[];
    }):[];
    const validClock=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    if(!intervals.length&&!item.sessions?.length&&(item.start===item.end||item.dailyHoursVerified===true)&&
        validClock(item.startTime)&&validClock(item.endTime)&&item.startTime<item.endTime&&day>=item.start&&day<=item.end){
        intervals.push({startsAt:instant(day+'T'+item.startTime+':00+08:00'),endsAt:instant(day+'T'+item.endTime+':00+08:00')});
    }
    const available=intervals.find(span=>span.startsAt<=now&&span.endsAt>now);
    if(available)return {state:'open',...available};
    const next=intervals.filter(span=>span.startsAt>now).sort((a,b)=>a.startsAt-b.startsAt)[0];
    if(next)return {state:'upcoming',...next};
    if(day<item.start)return {state:'upcoming'};
    if(day>item.end||intervals.length)return {state:'ended'};
    return {state:'unknown'};
}

export function matchVenue(item,catalog){
    const venue=normalize(item.venue),address=normalize(item.address);
    const candidates=catalog.places.filter(place=>{
        if(item.placeId&&place.id!==item.placeId)return false;
        if(address&&normalize(place.address)!==address)return false;
        return (venue&&[place.name,...place.venueAliases??[]].some(value=>normalize(value)===venue))||
            Boolean(address&&normalize(place.address)===address);
    });
    return candidates.length===1?candidates[0]:null;
}

export function localEncounters({feed,catalog,handoff,now=Date.now(),online=true,notices=[],interests=[],stationIds=[]}){
    const stamp=instant(feed?.retrievedAt);
    if(!Number.isFinite(stamp)||stamp>now||now-stamp>=7*86400000)return [];
    const day=localDay(now);
    const evidence=handoff?.evidence;
    const input=handoff?.request;
    const allowedStations=new Set(handoff?.stationIds??stationIds);
    const records=[];
    for(const event of normalizeActivities(feed)){
        const checked=instant(event.checkedAt);
        if(!Number.isFinite(checked)||checked>now||now-checked>=7*86400000)continue;
        const time=eventTime(event,now);
        if(!['open','upcoming','unknown'].includes(time.state)||day<event.start||day>event.end)continue;
        const place=matchVenue(event,catalog);
        if(!place||!allowedStations.has(place.station))continue;
        if(placeStatus(place.intelligence,{now,id:place.id}).blocks||advisoryFor(notices,{id:place.id,day}).blocks||advisoryFor(notices,{id:event.id,kind:'activity',day}).blocks)continue;
        const interest=interests.some(term=>[event.category,event.title,place.type].some(value=>value?.includes(term)));
        const row={event,place,time,interest,state:'browse',reason:'活動時段、入場或交通待核對。'};
        const canPlan=online&&evidence?.complete&&!evidence.archive&&['live','scheduled'].includes(evidence.source)&&
            evidence.asOf<=now&&evidence.validUntil>now&&input?.arriveBy>now&&
            time.state==='open'&&['confirmed','scheduled'].includes(event.status)&&Number.isFinite(place.lat)&&Number.isFinite(place.lon)&&
            event.reservation==='不需要'&&event.admission==='free'&&event.price==='免費'&&event.attendance==='自由進出'&&
            Number.isInteger(event.minimumSeconds)&&event.minimumSeconds>0&&['室內','戶外'].includes(place.setting);
        if(canPlan){
            const paths=[...catalog.walks.filter(edge=>edge.status==='ok'&&edge.seconds>0&&edge.meters>0&&typeof edge.source==='string'&&
                edge.geometry?.coordinates?.length>=2&&typeof edge.checkedOn==='string'&&
                edge.checkedOn<=day&&Date.parse(day)-Date.parse(edge.checkedOn)<=7*86400000&&
                (edge.from===place.station&&edge.to===place.id||edge.from===place.id&&edge.to===place.station))];
            if(paths.length===2&&paths.some(path=>path.from===place.station)&&paths.some(path=>path.to===place.station)){
                const id='event:'+event.id;
                const graph={...evidence,edges:[...evidence.edges,...paths.map(edge=>({...edge,
                    from:edge.from===place.id?id:edge.from,to:edge.to===place.id?id:edge.to}))],
                    places:[{id,station:place.station,title:event.title,openState:'confirmed',open:time.startsAt,close:time.endsAt,
                        outdoor:place.setting==='戶外',minimumSeconds:event.minimumSeconds,desiredSeconds:event.minimumSeconds,
                        tags:[event.category??place.type],setting:place.setting}]};
                try{
                    const model=planTrip({...input,now,preferredPlace:id,activePlace:undefined,remainingVisitSeconds:undefined},graph);
                    const candidate=model.recommendations[0];
                    if(candidate){row.state=model.mode==='SCHEDULED'?'scheduled':'live';row.plan=candidate;row.reason=null;}
                    else row.reason='目前的往返、停留與抵達期限無法確認。';
                }catch{row.reason='需要重新核對目前行程。';}
            }else row.reason='缺少核對過的雙向步行路線。';
        }
        records.push(row);
    }
    return records.sort((a,b)=>Number(Boolean(b.plan))-Number(Boolean(a.plan))||Number(b.interest)-Number(a.interest));
}

export function crowdInformation(records=[],now=Date.now()){
    const valid=(Array.isArray(records)?records:[]).filter(row=>['live','historical','report','reservation'].includes(row.kind)&&
        typeof row.source==='string'&&row.source.startsWith('https://')&&instant(row.observedAt)<=now&&instant(row.validUntil)>now);
    return valid.length?{state:'available',records:valid}:{state:'unknown',message:'目前無人潮資訊',records:[]};
}

export function placeStatus(records=[],{now=Date.now(),id}={}){
    const types=new Set(['regular','special','official-notice','temporary-closure','user-report','cancelled','reservation','unknown']);
    const rows=(Array.isArray(records)?records:[]).filter(row=>row.placeId===id&&types.has(row.type)&&row.reviewed===true&&row.source?.startsWith('https://')&&
        instant(row.checkedAt)<=now&&instant(row.validUntil)>now&&instant(row.startsAt)<=now&&instant(row.endsAt)>now);
    const applicable=rows.filter(row=>!rows.some(next=>next!==row&&row.source===next.source&&row.startsAt===next.startsAt&&
        row.endsAt===next.endsAt&&instant(next.publishedAt)>instant(row.publishedAt)&&['open','closed','restricted'].includes(next.status)));
    const statuses=new Set(applicable.map(row=>row.status));
    if(statuses.has('open')&&(statuses.has('closed')||statuses.has('restricted')))return {state:'conflict',blocks:true,records:applicable};
    if(statuses.has('closed')||statuses.has('restricted'))return {state:statuses.has('closed')?'closed':'restricted',blocks:true,records:applicable};
    const verified=applicable.some(row=>row.status==='open'&&['special','official-notice'].includes(row.type)&&row.authority==='official');
    return {state:verified?'open':'unknown',blocks:false,records:applicable};
}
