import {dayAt,eventsInMonth,localDay,moveMonth,newId} from '../local/domain.js';

const minute=60000;
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const decode=value=>value.replace(/\\([nN,;\\])/g,(_,char)=>/n/i.test(char)?' ':char);
const dayMs=86400000;
const dateKey=parts=>parts[1]+'-'+parts[2]+'-'+parts[3];
const zoneOf=params=>/(?:^|;)TZID="?([^";]+)"?/.exec(params)?.[1];
const shift=(day,days)=>localDay(dayAt(day)+days*dayMs);
function instant(value,params=''){
    const parts=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(value);
    if(!parts)throw new Error('無效日期格式');
    const date=dateKey(parts),allDay=!parts[4];
    const [,year,month,day,hour='00',min='00',seconds='00',utc]=parts;
    const time=hour+':'+min;
    if(Number(hour)>23||Number(min)>59||Number(seconds)>59||localDay(dayAt(date))!==date)throw new Error('日期或時間無效');
    const zone=utc?'UTC':zoneOf(params)??'Asia/Taipei';
    const wall=Date.UTC(+year,+month-1,+day,+hour,+min,+seconds);
    if(allDay||zone==='Asia/Taipei')return dayAt(date,time)+Number(seconds)*1000;
    if(zone==='UTC'||zone==='Etc/UTC')return wall;
    const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    const wallAt=value=>{
        const p=Object.fromEntries(formatter.formatToParts(value).map(item=>[item.type,item.value]));
        return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
    };
    let at=wall;
    for(let i=0;i<3;i++)at+=wall-wallAt(at);
    // Detect DST gaps and ambiguous repeated clock times before importing.
    if(wallAt(at)!==wall||[30,60,120].some(delta=>wallAt(at-delta*minute)===wall||wallAt(at+delta*minute)===wall))throw new Error('時區切換使此時間無法唯一判定');
    return at;
}
function recurrence(raw,value,start){
    if(!raw)return [{offset:0,repeat:'none',until:''}];
    const rules=Object.fromEntries(raw.split(';').map(s=>s.split('=')));
    if(!['DAILY','WEEKLY'].includes(rules.FREQ)||Object.keys(rules).some(key=>!['FREQ','UNTIL','COUNT','INTERVAL','WKST','BYDAY'].includes(key))||(rules.BYDAY&&rules.FREQ!=='WEEKLY')||
        (rules.INTERVAL&&rules.INTERVAL!=='1')||(rules.COUNT&&rules.UNTIL))throw new Error('這組重複或例外規則須手動確認');
    if(zoneOf(value.params)&&!['Asia/Taipei','UTC','Etc/UTC'].includes(zoneOf(value.params)))throw new Error('跨時區重複與夏令時間須手動核對');
    const repeat=rules.FREQ==='DAILY'?'daily':'weekly';
    const count=rules.COUNT?Number(rules.COUNT):null;
    if(count!==null&&(!Number.isInteger(count)||count<1||count>1000))throw new Error('重複次數無效');
    const last=rules.UNTIL?localDay(instant(rules.UNTIL,rules.UNTIL.endsWith('Z')?'':value.params)):'';
    if(last&&last<localDay(start))throw new Error('重複截止早於第一筆行程');
    if(repeat==='daily')return [{offset:0,repeat,until:count===null?last:localDay(start+(count-1)*dayMs)}];
    // 每週一、三、五這類規則拆成每個星期各一筆，與 app 內的每週重複一致。
    const first=weekdayOf(localDay(start));
    const names=['SU','MO','TU','WE','TH','FR','SA'];
    const days=rules.BYDAY?rules.BYDAY.split(',').map(name=>names.indexOf(name)):[first];
    if(days.includes(-1)||new Set(days).size!==days.length||!days.includes(first))throw new Error('這組重複規則須手動確認');
    if(rules.BYDAY&&value.value.endsWith('Z')&&new Date(start).getUTCDay()!==first)throw new Error('跨日的時區重複須手動確認');
    const offsets=days.map(day=>(day-first+7)%7).sort((a,b)=>a-b);
    return offsets.flatMap((offset,index)=>{
        if(count===null)return last&&shift(localDay(start),offset)>last?[]:[{offset,repeat,until:last}];
        const times=Math.floor((count-index-1)/offsets.length)+1;
        return count>index?[{offset,repeat,until:shift(localDay(start),offset+(times-1)*7)}]:[];
    });
}
const weekdayOf=day=>new Date(day+'T12:00:00Z').getUTCDay();
function durationMs(value){
    const parts=/^P(?:(\d{1,3})W|(?:(\d{1,3})D)?(?:T(?:(\d{1,3})H)?(?:(\d{1,4})M)?(?:(\d{1,5})S)?)?)$/.exec(value);
    const [,w=0,d=0,h=0,m=0,sec=0]=parts??[];
    const total=((((+w*7+ +d)*24+ +h)*60+ +m)*60+ +sec)*1000;
    if(!parts||!total)throw new Error('行程長度格式無法判讀，請手動核對');
    return total;
}
export function parseICS(text){
    if(typeof text!=='string'||text.length>1_000_000||!/^BEGIN:VCALENDAR\s*$/m.test(text))throw new Error('請選擇 1 MB 內的有效 ICS');
    const events=[],warnings=[];
    const blocks=[...text.replace(/\r?\n[ \t]/g,'').matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)];
    if(blocks.length>200)throw new Error('每批最多 200 筆行程');
    const exceptions=new Map();
    const components=blocks.map(([,block])=>{
        const fields={};
        for(const line of block.split(/\r?\n/)){
            const match=/^([A-Z-]+)([^:]*):(.*)$/.exec(line);
            if(!match)continue;
            const row={params:match[2],value:match[3]};
            if(match[1]==='EXDATE')(fields.EXDATE??=[]).push(row);
            else fields[match[1]]=row;
        }
        return fields;
    });
    for(const p of components){
        const recurrenceId=p['RECURRENCE-ID'];
        if(!recurrenceId||!p.UID)continue;
        const uid=p.UID.value;
        if(!exceptions.has(uid))exceptions.set(uid,[]);
        exceptions.get(uid).push(recurrenceId);
    }
    components.forEach((p,index)=>{
        try {
            if(p.STATUS?.value==='CANCELLED'){warnings.push('第 '+(index+1)+' 筆已取消，未加入；既有紀錄不自動刪除');return;}
            if(p.RDATE||p['RECURRENCE-ID']?.params.includes('RANGE='))throw new Error('此種重複例外須手動核對');
            if(!p.DTSTART)throw new Error('沒有開始時間');
            const allDay=!p.DTSTART.value.includes('T');
            const start=instant(p.DTSTART.value,p.DTSTART.params);
            let end=p.DTEND?instant(p.DTEND.value,p.DTEND.params||p.DTSTART.params):null;
            if(!end&&p.DURATION)end=start+durationMs(p.DURATION.value);
            if(allDay&&!end)end=start+dayMs;
            if(end!==null&&end<=start)throw new Error('結束時間須晚於開始');
            const title=decode(p.SUMMARY?.value??'').trim();
            if(!title)throw new Error('缺少行程名稱');
            const baseKey=p.UID?.value??'';
            const repeats=recurrence(p.RRULE?.value,p.DTSTART,start);
            const skipped=[...(p.EXDATE??[]),...(p['RECURRENCE-ID']?[]:exceptions.get(baseKey)??[])].flatMap(row=>
                row.value.split(',').map(value=>localDay(instant(value,row.params||p.DTSTART.params))));
            const identity=p['RECURRENCE-ID']?baseKey+'@'+p['RECURRENCE-ID'].value:baseKey;
            const date=localDay(start);
            const endDate=end===null?null:localDay(end);
            for(const {offset,...repeat} of repeats){
                const on=shift(date,offset);
                const skips=[...new Set(skipped)].filter(day=>repeat.repeat!=='weekly'||weekdayOf(day)===weekdayOf(on));
                events.push({title:title.slice(0,200),date:on,time:clock.format(start),endTime:end===null?'':clock.format(end),
                    location:decode(p.LOCATION?.value??'').trim().slice(0,200),
                    importKey:identity.slice(0,290)+(identity&&offset?'#'+weekdayOf(on):''),...repeat,
                    ...(allDay?{allDay:true}:{}),...(endDate&&endDate!==date?{endDate:shift(endDate,offset)}:{}),
                    ...(skips.length?{excludeDates:skips}:{})});
            }
        }catch(e){warnings.push('第 '+(index+1)+' 筆：'+e.message);}
    });
    return {events,warnings};
}
const signature=event=>JSON.stringify([event.title,event.date,event.time,event.location??'',event.repeat]);
export function eventBounds(row,occurrence=row.occurrence??row.date){
    const start=dayAt(occurrence,row.time);
    const offset=row.endDate?Math.round((dayAt(row.endDate)-dayAt(row.date))/dayMs):0;
    const end=row.endTime?dayAt(shift(occurrence,offset),row.endTime):null;
    return {start,end};
}
const overlaps=(a,b)=>a.start===b.start||(a.start<b.start?a.end>b.start:b.end>a.start);
export function reviewImport(existing,incoming){
    const keys=new Set(existing.map(signature));
    const uids=new Set(existing.map(row=>row.importKey).filter(Boolean));
    const previous=[...existing];
    return incoming.map(event=>{
        const match=event.importKey&&existing.find(row=>row.importKey===event.importKey);
        const update=Boolean(match&&JSON.stringify([match.title,match.date,match.time,match.endTime,match.endDate,match.location,match.repeat,match.until,match.excludeDates])!==
            JSON.stringify([event.title,event.date,event.time,event.endTime,event.endDate,event.location,event.repeat,event.until,event.excludeDates]));
        const duplicate=keys.has(signature(event))||Boolean(event.importKey&&uids.has(event.importKey));
        const date=event.date;
        const end=shift(date,45);
        const month=date.slice(0,7);
        const months=[moveMonth(month,-1),month,moveMonth(month,1),end.slice(0,7)];
        const expanded=(rows)=>[...new Set(months)].flatMap(key=>eventsInMonth(rows,key))
            .filter(row=>row.occurrence<=end).map(row=>eventBounds(row));
        const checks=expanded([event]);
        const conflict=expanded(previous.filter(row=>row.id!==match?.id||!match)).some(row=>checks.some(item=>overlaps(row,item)));
        keys.add(signature(event));
        if(event.importKey)uids.add(event.importKey);
        if(!duplicate)previous.push(event);
        return {...event,duplicate,conflict,update,replaces:match?.id};
    });
}
export function addReviewedEvents(data,incoming,{allowConflict=false,applyUpdates=false}={}){
    const rows=reviewImport(data.events,incoming);
    const changes=rows.filter(row=>!row.duplicate||(applyUpdates&&row.update));
    if(!allowConflict&&changes.some(row=>row.conflict))throw new Error('請先確認行程衝突或取消勾選');
    for(const {duplicate,conflict,update,replaces,...row} of changes){
        if(replaces){
            const i=data.events.findIndex(existing=>existing.id===replaces);
            data.events[i]={...data.events[i],...row,endDate:row.endDate??'',allDay:row.allDay??false,
                excludeDates:row.excludeDates??[],id:replaces};
        }else data.events.push({...row,id:newId()});
    }
    return changes.length;
}
export function calendarWindow(data,now=Date.now()){
    const date=localDay(now),month=date.slice(0,7);
    const entries=[...eventsInMonth(data.events,moveMonth(month,-1)),...eventsInMonth(data.events,month),...eventsInMonth(data.events,moveMonth(month,1))];
    const next=data.events.flatMap(row=>{
        const first=dayAt(row.date,row.time);
        const interval=row.repeat==='weekly'?7*86400000:86400000;
        if(row.allDay)return [];
        let at=first>=now?first:row.repeat==='none'?null:first+Math.ceil((now-first)/interval)*interval;
        while(at!==null&&row.excludeDates?.includes(localDay(at)))at=row.repeat==='none'?null:at+interval;
        if(at===null)return [];
        const occurrence=localDay(at);
        return row.until&&occurrence>row.until?[]:[{...row,occurrence,at}];
    }).sort((a,b)=>a.at-b.at)[0];
    if(!next)return null;
    const deadline=next.at-(next.early??data.profile.early??0)*minute;
    const prior=entries.map(row=>({...eventBounds(row),occurrence:row.occurrence})).filter(row=>row.start<=now&&(row.occurrence===date||row.end>now));
    const priorUnknown=prior.some(row=>row.end===null)||deadline-now>32*dayMs;
    const beginsInside=entries.filter(row=>row.id!==next.id||row.occurrence!==next.occurrence)
        .map(row=>eventBounds(row)).filter(row=>row.start>now&&row.start<=deadline&&row.end>now);
    const freeFrom=Math.max(now,...beginsInside.map(row=>row.end),...prior.filter(row=>row.end!==null).map(row=>row.end));
    const weekday=new Date(next.occurrence+'T12:00:00Z').getUTCDay();
    const commute=next.location&&data.routes.find(row=>row.destination===next.location&&row.days.includes(weekday));
    return {next,deadline,freeFrom,freeMinutes:priorUnknown?null:Math.max(0,Math.floor((deadline-freeFrom)/minute)),commute:commute||null};
}

// Conservative extraction for a single explicit date/time line, presented as
// an unselected draft. Weekly grids require human transcription.
export function suggestScheduleText(text){
    const dates=[...text.matchAll(/\b(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})\b|\b(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)];
    const hours=[...text.matchAll(/\b([01]?\d|2[0-3])[:：]([0-5]\d)\b/g)].map(match=>match[1].padStart(2,'0')+':'+match[2]);
    if(dates.length!==1||hours.length<1||hours.length>2)return null;
    const item=dates[0];
    const [year,month,day]=item[1]?item.slice(1,4):item.slice(4,7);
    const date=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
    try{if(localDay(dayAt(date))!==date)return null;}catch{return null;}
    if(hours[1]&&hours[1]<=hours[0])return null;
    const location=/^\s*(?:地點|教室|場地)\s*[:：]\s*([^\n\r]+)/m.exec(text)?.[1]?.trim().slice(0,200)??'';
    const title=/^\s*(?:活動|課程|主題)\s*[:：]\s*([^\n\r]+)/m.exec(text)?.[1]?.trim().slice(0,200)??'';
    return {title,date,time:hours[0],endTime:hours[1]??'',location,repeat:'none',until:'',selected:false};
}

// 節次對照取自國立中央大學選課系統課表顯示的時段（2026-12-09 核對）。
// 第 8 節之後的時段尚未核對，不提供換算。
export const SCHOOL_PERIODS={
    ncu:{name:'國立中央大學',order:['1','2','3','4','Z','5','6','7','8'],
        times:{1:['08:00','08:50'],2:['09:00','09:50'],3:['10:00','10:50'],4:['11:00','11:50'],Z:['12:00','12:50'],
            5:['13:00','13:50'],6:['14:00','14:50'],7:['15:00','15:50'],8:['16:00','16:50']}}
};
function periodBlocks(spec,school){
    const order=school.order,picked=new Set();
    for(const part of spec.toUpperCase().split(/[,，、\s]+/).filter(Boolean)){
        const [from,to=from]=part.split(/[-–—~～]/);
        const a=order.indexOf(from),b=order.indexOf(to);
        if(a<0||b<0||b<a)return null;
        for(let i=a;i<=b;i++)picked.add(i);
    }
    const sorted=[...picked].sort((x,y)=>x-y),blocks=[];
    for(const index of sorted){
        const last=blocks.at(-1);
        if(last&&last.at(-1)===index-1)last.push(index);else blocks.push([index]);
    }
    return blocks.map(block=>[school.times[order[block[0]]][0],school.times[order[block.at(-1)]][1]]);
}
// 每列一門課：「週三 3-4 課名｜教室」或「週三 09:00–11:00 課名｜教室」。
// 第一次上課取 anchor 當天或之後的那個星期幾；until 為學期最後一天。
export function timetableDrafts(text,anchor,{school:schoolId,until=''}={}){
    if(!/^\d{4}-\d\d-\d\d$/.test(anchor)||!Number.isFinite(dayAt(anchor))||localDay(dayAt(anchor))!==anchor)return [];
    if(until&&(!/^\d{4}-\d\d-\d\d$/.test(until)||until<anchor))return [];
    const school=SCHOOL_PERIODS[schoolId];
    const weekdays='日一二三四五六',startDay=new Date(anchor+'T12:00Z').getUTCDay();
    return text.split(/\r?\n/).flatMap(line=>{
        const match=/^\s*(?:週|星期|禮拜)?\s*([一二三四五六日天])\s+(\d\d:\d\d\s*[–—~～-]\s*\d\d:\d\d|[0-9A-Za-z]+(?:\s*[-–—~～,，、]\s*[0-9A-Za-z]+)*)\s+([^|｜]{1,200}?)\s*(?:[|｜]\s*(.{1,200}))?$/.exec(line);
        if(!match)return [];
        const [,dayChar,slot,title,room='']=match;
        const day=weekdays.indexOf(dayChar==='天'?'日':dayChar);
        let ranges;
        const clock=/^(\d\d:\d\d)\s*[–—~～-]\s*(\d\d:\d\d)$/.exec(slot);
        if(clock)ranges=[[clock[1],clock[2]]];
        else if(school)ranges=periodBlocks(slot,school);
        if(!ranges)return [];
        const date=shift(anchor,(day-startDay+7)%7);
        if(until&&date>until)return [];
        const location=school?(school.name+' '+room.trim()).trim():room.trim();
        return ranges.filter(([time,endTime])=>[time,endTime].every(t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))&&time<endTime)
            .map(([time,endTime])=>({title:title.trim(),location,date,time,endTime,repeat:'weekly',until,selected:true}));
    });
}
