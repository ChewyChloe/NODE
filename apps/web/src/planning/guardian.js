import {planTrip} from './engine.js';
import {eventFingerprint} from './journey.js';

const minute=60000;
const transit=leg=>['rail','bus','bike'].includes(leg.mode);
const key=leg=>[leg.mode,leg.id,leg.from,leg.to,leg.depart,leg.arrive].join(':');
const active=new Set(['waiting','commuting','exploring','paused','warning','replanning']);
const titles={offline:'目前離線',unknown:'即時交通待確認',replan:'需要重新規劃',late:'存在遲到風險',
    leave:'準備離開',buffer:'接近轉乘多留時間',ready:'目前時間充足',completed:'行程已完成',cancelled:'行程已取消'};

export function compareJourney(original, proposed) {
    const summarize=legs=>{
        const trips=legs.filter(transit);
        return {arrival:legs.at(-1)?.arrive??null,transfers:Math.max(0,trips.length-1),
            explorationSeconds:legs.filter(l=>l.mode==='visit').reduce((sum,l)=>sum+(l.arrive-l.depart)/1000,0),
            fare:trips.length&&trips.every(l=>Number.isFinite(l.fare)&&l.fare>=0)?trips.reduce((sum,l)=>sum+l.fare,0):null};
    };
    const before=summarize(original),after=summarize(proposed);
    return {before,after,delta:Object.fromEntries(Object.keys(before).map(name=>[name,
        before[name]===null||after[name]===null?null:after[name]-before[name]]))};
}

export function journeyDecision({journey,request,evidence,now,online=true,event=undefined,placeClosed=false,weatherHold=false,replay=false}) {
    const response=(status,reason,extra={})=>({status,title:titles[status],reason,journeyId:journey.id,...extra});
    if(['completed','cancelled'].includes(journey.status))return response(journey.status,null);
    if(!online)return response('offline','連線恢復前，抵達與接駁時間待確認。');
    if(journey.eventId&&event!==undefined&&eventFingerprint(event)!==journey.eventVersion)
        return response('replan','來源行事曆有異動，請重新確認抵達期限。');
    if(now>=journey.deadline)return response('late','原抵達期限已過，請確認目前位置與後續交通。');
    if(!evidence||evidence.asOf>now||evidence.validUntil<=now||(evidence.source==='fixture'||evidence.archive)&&!replay)
        return response('unknown','缺少有效交通證據，請重新核對。');
    if(!request)return response('unknown','請先核對目前所在站點或景點。');
    const leaveBy=journey.leaveBy;
    const atPlace=journey.placeId&&request.origin===journey.placeId;
    const exploring=['exploring','paused'].includes(journey.status);
    const returnNow=exploring&&Number.isFinite(leaveBy)&&now>=leaveBy;
    const visitOver=exploring&&journey.legs.some(leg=>leg.mode==='visit'&&leg.arrive<=now);
    const graph=placeClosed||weatherHold?{...evidence,places:evidence.places.filter(place=>place.id!==journey.placeId)}:evidence;
    const remaining=journey.legs.find(leg=>leg.mode==='visit'&&leg.arrive>now);
    const result=planTrip({...request,now,departAt:Math.max(request.departAt,now),arriveBy:journey.deadline,
        bufferSeconds:journey.buffer*60,preferredPlace:journey.placeId,allowAlternatives:true,
        ...(atPlace&&!returnNow&&!visitOver?{activePlace:journey.placeId,remainingVisitSeconds:remaining?Math.floor((remaining.arrive-now)/1000):0}:{})},graph);
    const exploration=result.recommendations;
    const planned=journey.legs.filter(leg=>leg.arrive>now&&transit(leg));
    const options=[...(returnNow||visitOver||placeClosed?[]:exploration),result.baseline,result.fallback].filter(Boolean).map(option=>{
        const same=planned.length>0&&planned.map(key).join('|')===option.legs.filter(transit).map(key).join('|');
        const action=option===result.fallback?'改用公車備案':option.legs.some(l=>l.mode==='bike')?'改用 YouBike 接駁':option.id?(option.id!==journey.placeId?'更換探索景點':option.action==='shorten'?'縮短探索時間':same?'維持原行程':'更換班次')
            :journey.placeId?'取消剩餘探索，直接前往':same?'維持原行程':'更換班次，直接前往';
        return {option,action,comparison:compareJourney(journey.legs.filter(leg=>leg.arrive>now),option.legs)};
    });
    const context={options,mode:result.mode,validUntil:result.validUntil,source:result.provider??result.source,
        remainingSeconds:exploring&&Number.isFinite(leaveBy)?Math.max(0,Math.floor((leaveBy-now)/1000)):null};
    if(!result.baseline)return response(result.status==='infeasible'?'late':'replan',result.reason,context);
    if(placeClosed||weatherHold||returnNow||visitOver||graph.guardianEvents?.some(event=>event.id?planned.some(leg=>leg.id===event.id):planned.some(leg=>leg.providerId===event.trainNo))||planned.some(leg=>!graph.edges.some(edge=>key(edge)===key(leg)&&edge.status!=='cancelled')))
        return response('replan',placeClosed?'景點有異動，已排除停留。':weatherHold?'景點所在站降雨，已排除原定戶外停留。':returnNow||visitOver?'停留時間已到，請核對返回與接駁。':'班次或接駁已有異動，請確認替代方案。',context);
    if(exploring&&context.remainingSeconds!==null&&context.remainingSeconds<=300)return response('leave','已接近最晚離開時間。',context);
    if(journey.deadline-result.baseline.arrival<=(journey.buffer*60+result.transportMarginSeconds)*1000+5*minute)
        return response('buffer','抵達期限前的餘裕縮小。',context);
    return response('ready',result.mode==='SCHEDULED'?'依現有班表有餘裕，即時狀態待核對。':'依目前有效證據計算。',context);
}

export function journeyReminders(journey,decision,{now,observation,lead=5,online=true}) {
    if(!active.has(journey.status))return [];
    const alerts=[];
    const add=(type,title,triggersAt,expiresAt,priority,source,version)=>{
        if(!Number.isFinite(triggersAt)||triggersAt>now||now>=expiresAt)return;
        alerts.push({id:[journey.id,type,version].join(':'),journeyId:journey.id,type,title,triggersAt,expiresAt,
            createdAt:now,priority,source,read:false});
    };
    if(journey.status==='waiting')add('depart','準備出發',journey.depart-lead*minute,journey.depart+minute,2,'使用者確認的行程',journey.depart);
    if(decision.status==='replan'||decision.status==='late'){
        const from=journey.history?.at(-1)?.at??journey.depart;
        add('replan',decision.title,from,Math.max(journey.deadline,now+minute),4,decision.source??'行程守護',from+':'+decision.reason);
    }
    if(online&&['exploring','paused','warning'].includes(journey.status)&&decision.validUntil>now&&Number.isFinite(journey.leaveBy)){
        const time=journey.leaveBy;
        add('leave','接近最晚離開時間',time-lead*minute,Math.min(time+minute,decision.validUntil),3,decision.source,time);
    }
    if(online&&journey.status==='commuting'&&journey.source==='live'&&observation?.confidence==='VERIFIED'&&observation.confirmedOnBoard===true&&
        observation.observedAt<=now&&observation.validUntil>now&&observation.arrival>=now){
        const trip=journey.legs.find(leg=>transit(leg)&&leg.id===observation.tripId&&leg.to===observation.stopId&&leg.arrive>=now);
        if(trip)add(observation.transfer?'transfer':'alight',observation.transfer?'準備下車轉乘':'準備下車',
            observation.arrival-lead*minute,Math.min(observation.arrival+minute,observation.validUntil),4,observation.provider,trip.id+':'+trip.to);
    }
    return alerts.sort((a,b)=>b.priority-a.priority||a.triggersAt-b.triggersAt);
}
