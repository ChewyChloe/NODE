// Weekly hours from the Taoyuan City feed: weekly[0] is Monday, each day a list of [startMinute, endMinute].
// National holidays are always 「未確認」: the feed states them only in free text.
const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const clock=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');

/** {state:'open'|'later'|'closed'|'holiday'|'unknown', text} for a place at an instant. */
export function openingStatus(place,now=Date.now(),holiday=false){
    if(!place?.weekly)return {state:'unknown',text:place?.hours?'時間以原文為準':'開放時間未提供'};
    const p=Object.fromEntries(parts.formatToParts(now).map(item=>[item.type,item.value]));
    const slots=place.weekly[DAYS.indexOf(p.weekday)];
    if(holiday)return {state:'holiday',text:'國定假日開放情形未確認'};
    if(!slots.length)return {state:'closed',text:'今天休息'};
    if(slots[0][0]===0&&slots[0][1]===1440)return {state:'open',text:'全天開放'};
    const minute=Number(p.hour)*60+Number(p.minute);
    const current=slots.find(([start,end])=>minute>=start&&minute<end);
    if(current)return {state:'open',text:'例行開放到 '+clock(current[1])};
    const next=slots.find(([start])=>minute<start);
    return next?{state:'later',text:'今天 '+clock(next[0])+' 開放'}:{state:'closed',text:'今天已過開放時間'};
}
