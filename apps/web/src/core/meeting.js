import {planTrip} from '../planning/engine.js';
import {dayAt} from '../local/domain.js';

const minute=60000;
const allowedModes=['rail','bus','bike'];
export function meetingOptions(members,evidence,{now=Date.now(),demo=false,stayMinutes=20}={}){
    const people=members.filter(row=>row.consent==='accepted');
    if(people.length<2||people.length!==members.length||new Set(people.map(row=>row.id)).size!==people.length||
        !Number.isFinite(stayMinutes)||stayMinutes<1||!evidence?.complete||evidence.archive||
        (demo?evidence.source!=='fixture':!['live','scheduled'].includes(evidence.source)))return [];
    const stay=stayMinutes*minute;
    const requests=people.map(person=>({origin:person.origin,destination:person.destination,
        departAt:dayAt(person.date,person.start),arriveBy:dayAt(person.date,person.end),now,
        bufferSeconds:Math.max(5,person.buffer??5)*60,modes:(person.modes??[]).filter(mode=>allowedModes.includes(mode)),
        maxFare:person.maxFare??undefined,maxWalkMeters:person.maxWalkMeters??undefined}));
    if(requests.some(row=>!Number.isFinite(row.departAt)||!Number.isFinite(row.arriveBy)||row.departAt>=row.arriveBy||
        !row.origin||!row.destination||row.origin===row.destination))return [];
    const plans=requests.map(request=>planTrip(request,evidence));
    if(plans.some(plan=>!plan.baseline))return [];
    const results=[];
    for(const option of plans[0].recommendations){
        const options=plans.map(plan=>plan.recommendations.find(row=>row.id===option.id));
        if(options.some(row=>!row))continue;
        const start=Math.max(...options.map(row=>row.visitStarts)),end=start+stay;
        if(end>Math.min(...options.map(row=>row.leaveBy)))continue;
        const place=evidence.places.find(row=>row.id===option.id);
        const frozen={...evidence,places:[{...place,open:start,close:end,minimumSeconds:stay/1000,desiredSeconds:stay/1000}]};
        const trips=requests.map((request,index)=>{
            const verified=planTrip({...request,preferredPlace:option.id},frozen);
            const route=verified.recommendations[0];
            if(route?.visitStarts!==start||route.leave!==end)return null;
            const detour=Math.max(0,(route.arrival-plans[index].baseline.arrival-stay)/minute);
            if(detour>(people[index].detour??Infinity))return null;
            const moving=route.legs.filter(leg=>!['visit','wait'].includes(leg.mode));
            return {memberId:people[index].id,departure:moving[0]?.depart??start,arrival:route.arrival,
                leaveBy:options[index].leaveBy,detour, fare:route.metrics.fare,walkMeters:route.metrics.walkMeters};
        });
        if(trips.some(row=>!row))continue;
        results.push({id:option.id,title:option.title,station:option.station,start,end,trips,validUntil:evidence.validUntil,
            source:evidence.source,interest:people.filter(row=>row.interest&&(option.tags??[]).includes(row.interest)).length});
    }
    return results.sort((a,b)=>b.interest-a.interest||Math.max(...a.trips.map(row=>row.detour))-Math.max(...b.trips.map(row=>row.detour)));
}

export function setMeetingConsent(state,id,consent){
    const member=state.participants.find(row=>row.id===id);
    if(!member||!['accepted','withdrawn','blocked','left'].includes(consent)||
        (consent==='accepted'&&member.consent!=='invited'))return false;
    member.consent=consent;
    state.votes={};
    if(consent!=='accepted'){
        state.participants=state.participants.map(row=>row.id===id?{id,name:row.name,consent}:row);
        for(const candidate of state.candidates??[])delete candidate.minutes?.[id];
        for(const task of state.tasks??[])task.participantIds=task.participantIds.filter(value=>value!==id);
    }
    return true;
}

export function sharedMeeting(option){
    return {station:option.station,startsAt:option.start,endsAt:option.end};
}
