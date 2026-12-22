import {accountRequest} from '../local/sync.js';
import {dayAt,eventsInMonth,localDay,newId} from '../local/domain.js';

const KEY='node.gcal.v1';
const EVERY=300000;
export const GOOGLE_KEY='google:';
export const isGoogleEvent=row=>Boolean(row.importKey?.startsWith(GOOGLE_KEY));
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

/** Google's answer in the shape of NODE's own calendar rows. */
export function googleRows(events){
    return events.map(item=>{
        const at=value=>item.allDay?dayAt(value,'00:00'):value;
        const [start,end]=[at(item.start),at(item.end)];
        const date=localDay(start),endDate=localDay(end);
        return {title:item.title||'未命名行程',date,time:clock.format(start),endTime:end>start?clock.format(end):'',location:item.location??'',
            importKey:GOOGLE_KEY+item.id,repeat:'none',until:'',...(item.allDay?{allDay:true}:{}),...(end>start&&endDate!==date?{endDate}:{})};
    });
}
/** Replaces the Google rows. A row the person already has (typed or imported from ICS) is not added twice. */
export function withGoogleRows(existing,incoming){
    const own=existing.filter(row=>!isGoogleEvent(row));
    const before=new Map(existing.filter(isGoogleEvent).map(row=>[row.importKey,row]));
    const months=new Map();
    const key=(title,day,time)=>JSON.stringify([title.trim(),day,time]);
    const known=month=>{
        if(!months.has(month))months.set(month,new Set(eventsInMonth(own,month).map(row=>key(row.title,row.occurrence,row.time))));
        return months.get(month);
    };
    const added=incoming.filter(row=>!known(row.date.slice(0,7)).has(key(row.title,row.date,row.time)))
        .map(row=>{const old=before.get(row.importKey);return {...row,id:old?.id??newId(),...(old?.early===undefined?{}:{early:old.early})};});
    return [...own,...added];
}

/** Reads the connected calendar on devices where the person turned it on. */
export function createGoogleCalendar({storage,current,blocked,change,request=accountRequest,now=Date.now}){
    let status='idle',error='',running=null,tried=0;
    const read=()=>{try{return JSON.parse(storage?.getItem(KEY)??'null');}catch{return null;}};
    const save=value=>value?storage.setItem(KEY,JSON.stringify(value)):storage?.removeItem(KEY);
    const apply=async rows=>{
        const next=withGoogleRows(current().events,rows);
        if(JSON.stringify(next)===JSON.stringify(current().events))return true;
        return change(data=>{data.events=withGoogleRows(data.events,rows);});
    };
    async function once(){
        if(blocked())return;
        tried=now();status='busy';error='';
        try{
            const body=await request('calendar');
            if(!body.connected){
                save({...read(),lost:true});status='lost';
                return;
            }
            if(!await apply(googleRows(body.events)))throw new Error('行程沒有存進這台裝置，請稍後再試。');
            save({on:true,at:now(),count:body.events.length,complete:body.complete});status='done';
        }catch(failure){status='failed';error=failure.status===401?'登入已過期，請重新登入。':failure.message;}
    }
    return {
        get status(){return status;},get error(){return error;},get state(){return read();},
        refresh(){return running??=once().finally(()=>{running=null;});},
        /** Launch, coming online and returning to the app; at most every five minutes. */
        auto(){
            const state=read();
            if(state?.on&&!state.lost&&globalThis.navigator?.onLine!==false&&now()-Math.max(tried,state.at??0)>EVERY)return this.refresh();
        },
        /** Stops on this device and takes its Google rows away. */
        async leave(){save(null);status='idle';error='';await apply([]);},
        async disconnect(){await request('calendar',{method:'DELETE'});await this.leave();}
    };
}
