export const journeyLabels={
    draft:'草稿',candidate:'候選方案',confirmed:'已確認',waiting:'等待出發',
    commuting:'通勤中',exploring:'探索中',paused:'探索暫停',replanning:'重新規劃',
    warning:'即將超時',completed:'已完成',cancelled:'已取消',stopped:'資料不足，已停止'
};
const paths={
    draft:['candidate','confirmed','cancelled'],
    candidate:['confirmed','replanning','cancelled','stopped'],
    confirmed:['waiting','commuting','replanning','cancelled','stopped'],
    waiting:['commuting','replanning','cancelled','stopped'],
    commuting:['exploring','completed','replanning','warning','cancelled','stopped'],
    exploring:['paused','completed','replanning','warning','cancelled','stopped'],
    paused:['exploring','commuting','completed','replanning','warning','cancelled','stopped'],
    warning:['commuting','completed','replanning','cancelled','stopped'],
    replanning:['candidate','confirmed','stopped','cancelled'],
    stopped:['replanning','cancelled'],completed:[],cancelled:[]
};
const text=(v,max=200)=>typeof v==='string'&&v.length<=max;
const validId=v=>text(v,80)&&!!v;
const instant=Number.isFinite;
const terminal=s=>s==='completed'||s==='cancelled';
const state=s=>Object.hasOwn(paths,s);
const modes=['rail','bus','bike','walk','wait','visit'];
const trafficSource=source=>source==='live'||source==='scheduled';
function validPlanInputs(inputs){
    if(inputs==null)return true;
    if(!inputs||!['taipei-ncu','thsr-ncu'].includes(inputs.corridor)||
        !['rail,bus','rail','bus','rail,bus,bike','bus,bike'].includes(inputs.mode))return false;
    return ['maxWalk','maxFare'].every(key=>inputs[key]==null||typeof inputs[key]==='string'&&/^(?:|\d{1,6})$/.test(inputs[key])) &&
        ['preference','preferredPlace'].every(key=>inputs[key]==null||text(inputs[key],80)) &&
        (inputs.stationIds==null||Array.isArray(inputs.stationIds)&&inputs.stationIds.length<=30&&inputs.stationIds.every(validId));
}

function validLeg(leg){
    return !!leg&&modes.includes(leg.mode)&&validId(leg.from)&&validId(leg.to)
        &&instant(leg.depart)&&instant(leg.arrive)&&leg.depart<=leg.arrive;
}
export const eventFingerprint=event=>event?JSON.stringify([
    event.date,event.time,event.location,event.repeat,event.until,event.endTime,event.endDate,event.early,event.excludeDates,event.allDay
]):null;
export function newJourney(fields,now=Date.now()){
    const result={...fields,status:'draft',source:'manual',legs:[],leaveBy:null,validUntil:null,review:false,
        history:[{state:'draft',at:now,reason:'儲存草稿'}],visitIds:[],reason:null};
    if(!validJourney(result))throw new Error('請確認起點、目的地與抵達期限');
    return result;
}
export function validJourney(row){
    if(!row||!validId(row.id)||!text(row.origin)||!row.origin.trim()||!text(row.destination)||!row.destination.trim()||
        row.origin===row.destination||!instant(row.depart)||!instant(row.deadline)||row.depart>=row.deadline||
        !Number.isInteger(row.buffer)||row.buffer<0||row.buffer>120||!state(row.status)||
        !['manual','live','scheduled'].includes(row.source)||typeof row.review!=='boolean')return false;
    return ['eventId','stationId','placeId'].every(key=>row[key]==null||validId(row[key]))&&
        (row.eventVersion==null||text(row.eventVersion,9000))&&validPlanInputs(row.planInputs)&&
        (row.leaveBy==null||instant(row.leaveBy)&&row.leaveBy<=row.deadline)&&
        (row.validUntil==null||instant(row.validUntil))&&
        (!trafficSource(row.source)||instant(row.validUntil)&&instant(row.asOf)&&row.asOf<=row.validUntil)&&
        Array.isArray(row.legs)&&row.legs.length<=100&&row.legs.every(validLeg)&&
        row.legs.every((leg,index)=>index===0||row.legs[index-1].arrive<=leg.depart)&&
        Array.isArray(row.visitIds)&&row.visitIds.length<=100&&row.visitIds.every(validId)&&
        new Set(row.visitIds).size===row.visitIds.length&&
        Array.isArray(row.history)&&row.history.length>0&&row.history.length<=100&&
        row.history.every((item,index)=>item&&state(item.state)&&instant(item.at)&&text(item.reason,240)&&
            (index===0||row.history[index-1].at<=item.at))&&row.history.at(-1).state===row.status&&
        (row.reason==null||text(row.reason,240));
}
function transition(row,to,now,reason){
    return {...row,status:to,reason,
        history:[...row.history.slice(-99),{state:to,at:Math.max(now,row.history.at(-1).at),reason}]};
}
export function refreshJourney(row,event,now=Date.now(),online=true){
    if(terminal(row.status))return row;
    if(row.eventId&&(eventFingerprint(event)!==row.eventVersion)&&!row.review){
        const flagged={...row,review:true,legs:[],source:'manual',validUntil:null};
        return transition(flagged,row.status==='draft'?'draft':'stopped',now,'來源行事曆有異動，請重新確認');
    }
    if(trafficSource(row.source)&&(row.validUntil<=now||!online)&&row.status!=='stopped'){
        return transition({...row,legs:[],source:'manual',validUntil:null,review:true},'stopped',now,online?'交通證據已過期，原預估已撤回':'網路已中斷，原預估已撤回');
    }
    if(['commuting','exploring','paused'].includes(row.status)&&now>=Math.min(row.leaveBy??row.deadline,row.deadline-row.buffer*60000)-300000){
        return transition(row,'warning',now,'接近最晚離開或轉乘多留時間');
    }
    return row;
}
export function availableJourneyStates(row,now=Date.now()){
    return paths[row.status].filter(to=>
        to!=='warning'&&
        (to!=='commuting'||row.status==='warning'||now>=row.depart)&&
        (!['commuting','exploring','confirmed','waiting','candidate'].includes(to)||(!row.review&&now<row.deadline&&(!trafficSource(row.source)||row.validUntil>now)))&&
        (to!=='candidate'||trafficSource(row.source)));
}
export function moveJourney(row,to,{now=Date.now(),reason=journeyLabels[to]}={}){
    if(!availableJourneyStates(row,now).includes(to)||!text(reason,240))throw new Error('目前條件無法進入這個行程狀態');
    return transition(row,to,now,reason);
}
export function reconfirmJourney(row,event,now=Date.now()){
    if(terminal(row.status))throw new Error('此行程已結束');
    if(row.deadline<=now)throw new Error('抵達期限已過，請建立新行程');
    return transition({...row,source:'manual',validUntil:null,legs:[],review:false,
        eventId:event?.id??null,eventVersion:eventFingerprint(event)},'draft',now,'已人工核對目前抵達期限');
}
