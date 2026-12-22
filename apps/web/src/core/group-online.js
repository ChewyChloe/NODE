// Trips planned with friends across phones. The key for each trip stays on this device, outside backups and account sync.
import {nodeApi} from './api.js';
import {eventsInMonth} from '../local/domain.js';

const KEY='node.groups.v1',INVITE='node.group-invite';
const store=()=>{try{return globalThis.localStorage;}catch{return null;}};
const session=()=>{try{return globalThis.sessionStorage;}catch{return null;}};

export function myGroups(storage=store()){
    try{
        const rows=JSON.parse(storage?.getItem(KEY)??'[]');
        return Array.isArray(rows)?rows.filter(row=>typeof row?.id==='string'&&typeof row.key==='string'):[];
    }catch{return [];}
}
export function saveGroup(row,storage=store()){
    const rows=myGroups(storage),old=rows.find(item=>item.id===row.id);
    storage.setItem(KEY,JSON.stringify([...rows.filter(item=>item.id!==row.id),{...old,...row}]));
}
export const forgetGroup=(id,storage=store())=>storage.setItem(KEY,JSON.stringify(myGroups(storage).filter(row=>row.id!==id)));

/** The code sits after #, which browsers never send to a server. */
export const inviteLink=(id,invite,origin=location.origin)=>origin+'/#join-'+id+'.'+invite;
export function readInvite(hash){
    const match=/^#join-([\w-]{8,40})\.([\w-]{16,60})$/.exec(hash);
    return match&&{id:match[1],invite:match[2]};
}
/** Called before the page is chosen: keeps the code for this tab and shows the trip page instead. */
export function takeInvite(){
    const invite=readInvite(location.hash);
    if(!invite)return;
    session()?.setItem(INVITE,JSON.stringify(invite));
    history.replaceState(history.state,'',location.pathname+location.search+'#core-group');
}
export function pendingInvite(){try{return JSON.parse(session()?.getItem(INVITE)??'null');}catch{return null;}}
export const dropInvite=()=>session()?.removeItem(INVITE);

const messages={gone:'這個邀請已失效，或共遊已經結束。請朋友再傳一次新的連結。','not-member':'你已不在這個共遊裡。',full:'人數或候選地點已達上限。',
    busy:'操作太頻繁，請一分鐘後再試。',time:'結束時間須晚於開始時間。',date:'日期須在今天到 90 天內。',text:'請檢查暱稱和文字長度。'};
export async function groupRequest(path,{method='GET',body,key,fetcher=nodeApi}={}){
    let response;
    try{
        response=await fetcher('/api/groups'+path,{method,cache:'no-store',signal:AbortSignal.timeout(15000),
            headers:{...(key?{'X-Node-Member':key}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    }catch{throw new Error('連不上網路，請稍後再試。');}
    const answer=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(new Error(messages[answer.error]??'暫時無法連線到共遊服務。'),{status:response.status,reason:answer.error});
    return answer;
}

/** The time everyone shares, or null. */
export function sharedTime(members){
    if(members.length<2)return null;
    const start=members.map(row=>row.start).sort().at(-1),end=members.map(row=>row.end).sort()[0];
    const value=text=>Number(text.slice(0,2))*60+Number(text.slice(3));
    return start<end?{start,end,minutes:value(end)-value(start)}:null;
}
/** A starting suggestion only: the longest stretch between 09:00 and 21:00 without an event that has a known end. */
export function suggestedTime(events,date){
    const busy=eventsInMonth(events,date.slice(0,7)).filter(row=>row.occurrence===date&&!row.allDay&&row.time)
        .map(row=>[row.time,row.endTime&&row.endTime>row.time?row.endTime:row.endDate?'24:00':row.time]).sort();
    let at='09:00',best=['09:00','21:00'],most=-1;
    const minutes=text=>Number(text.slice(0,2))*60+Number(text.slice(3));
    for(const [start,end] of [...busy,['21:00','21:00']]){
        const stop=start>'21:00'?'21:00':start;
        if(minutes(stop)-minutes(at)>most){most=minutes(stop)-minutes(at);best=[at,stop];}
        if(end>at)at=end;
    }
    return most>0?{start:best[0],end:best[1],avoided:busy.length}:{start:'',end:'',avoided:busy.length};
}
