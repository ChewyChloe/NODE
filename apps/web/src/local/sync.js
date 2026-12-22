import {empty,validateData} from './store.js';

const KEY='node.sync.v1';
const photoLists=['entries','sources','announcementDrafts'];

/** The copy that may leave the device: no photos, no demo visits and nothing read from Google Calendar. */
export function outgoing(data){
    const copy=structuredClone(data);
    copy.demoVisits=[];
    copy.events=copy.events.filter(row=>!row.importKey?.startsWith('google:'));
    copy.profile.avatar='';
    for(const name of photoLists)for(const row of copy[name]){
        if(row.photo)row.photo='';
        delete row.photoSource;delete row.photoTime;
    }
    return copy;
}
/** Puts this device's own photos, demo visits and Google Calendar rows back on a copy that came from the account. */
export function withDevicePhotos(data,local){
    const copy=structuredClone(data);
    copy.demoVisits=structuredClone(local.demoVisits);
    copy.profile.avatar=local.profile.avatar;
    copy.events.push(...structuredClone(local.events.filter(row=>row.importKey?.startsWith('google:'))));
    for(const name of photoLists){
        const own=new Map(local[name].map(row=>[row.id,row]));
        for(const row of copy[name]){
            const source=own.get(row.id);
            if(!source?.photo)continue;
            for(const key of ['photo','photoSource','photoTime'])if(source[key]!==undefined)row[key]=source[key];
        }
    }
    return copy;
}
/** Keeps every record from both sides; where both have the same one, this device's version stays. */
export function merge(local,cloud){
    const joined=structuredClone(local);
    for(const [name,rows] of Object.entries(cloud)){
        if(!Array.isArray(rows))continue;
        const key=row=>row?.id??row;
        const seen=new Set((joined[name]??[]).map(key));
        joined[name]=[...(joined[name]??[]),...structuredClone(rows.filter(row=>!seen.has(key(row))))];
    }
    const places=new Set();
    joined.favorites=joined.favorites.filter(row=>!places.has(row.place)&&places.add(row.place));
    joined.profile={...structuredClone(cloud.profile),...joined.profile};
    return joined;
}
function canonical(value){
    if(Array.isArray(value))return value.map(canonical);
    if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
    return value;
}
export async function digest(data){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(outgoing(data)))));
    return [...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
/** What to do, given the last synced state of this device and what the account holds now. */
export function decide({state,user,local,cloud,blank}){
    if(state?.user!==user){
        if(!cloud.revision)return 'push';
        return cloud.digest===local?'same':blank?'pull':'ask';
    }
    if(!cloud.revision)return 'stopped';
    if(cloud.digest===local)return 'same';
    if(cloud.revision===state.revision)return 'push';
    return state.digest===local?'pull':'ask';
}

export async function accountRequest(route,{method='GET',body,fetcher=fetch}={}){
    const response=await fetcher('/api/account/'+route,{method,cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(15000),
        ...(method==='GET'?{}:{headers:{'Content-Type':'application/json','X-Node-Account':'1'},body:JSON.stringify(body??{})})});
    if(!response.ok){
        const message={401:'登入已過期，請重新登入。',409:'帳號裡的紀錄已被其他裝置更新。',413:'紀錄太多，超過同步上限。',503:'登入服務尚未設定。'};
        throw Object.assign(new Error(message[response.status]??'暫時無法連線至帳號服務。'),{status:response.status});
    }
    return response.json();
}

/**
 * Syncs only after the person turns it on. Silent when one side changed; when both did, `status` becomes
 * 'ask' and nothing is overwritten until the person chooses.
 */
export function createSync({storage,current,blocked,replace,request=accountRequest,delay=4000}){
    let status='idle',error='',timer,running=null;
    const listeners=new Set();
    const read=()=>{try{return JSON.parse(storage?.getItem(KEY)??'null');}catch{return null;}};
    const remember=value=>value?storage.setItem(KEY,JSON.stringify(value)):storage?.removeItem(KEY);
    const tell=(next,message='')=>{status=next;error=message;for(const listener of listeners)listener();};
    async function push(user,base){
        const data=outgoing(current());
        const mark=await digest(data);
        const {revision,updatedAt}=await request('workspace',{method:'PUT',body:{base,data}});
        remember({user,revision,digest:mark,at:updatedAt});
    }
    async function adopt(user,cloud,data){
        await replace(validateData(withDevicePhotos(data,current())));
        remember({user,revision:cloud.revision,digest:cloud.digest,at:cloud.updatedAt});
    }
    async function load(){
        const cloud=await request('workspace');
        if(cloud.data)cloud.data=validateData(cloud.data);
        return {...cloud,digest:cloud.data?await digest(cloud.data):null};
    }
    /** choice: undefined (automatic), 'local', 'cloud' or 'both'. */
    async function once(user,choice){
        if(blocked())return;
        tell('busy');
        const cloud=await load();
        const local=await digest(current());
        const step=choice??decide({state:read(),user,local,cloud,blank:local===await digest(empty())});
        if(step==='stopped'){remember(null);tell('idle','帳號裡的紀錄已刪除，這台裝置已停止同步。');return;}
        if(step==='ask'){tell('ask');return;}
        if(step==='same')remember({user,revision:cloud.revision,digest:local,at:cloud.updatedAt});
        else if(step==='pull'||step==='cloud')await adopt(user,cloud,cloud.data);
        else{
            if(step==='both')await adopt(user,cloud,merge(outgoing(current()),cloud.data));
            await push(user,cloud.revision);
        }
        tell('done');
    }
    function run(user,choice){
        running=(running??Promise.resolve()).then(()=>once(user,choice)).catch(failure=>tell(failure.status===409?'ask':'failed',failure.message));
        return running;
    }
    const enabled=()=>Boolean(read());
    const online=()=>globalThis.navigator?.onLine!==false;
    return {
        get status(){return status;},get error(){return error;},get state(){return read();},enabled,run,
        watch(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
        /** Called after each saved change; several quick edits become one upload. */
        schedule(){
            if(!enabled()||status==='ask')return;
            clearTimeout(timer);
            timer=setTimeout(()=>{const state=read();if(state&&online())run(state.user);},delay);
        },
        /** At launch: only devices that turned sync on contact the account service. */
        async start(){
            if(!enabled()||!online())return;
            try{
                const {user}=await request('session');
                if(!user){tell('failed','登入已過期，請重新登入。');return;}
                if(user.id===read()?.user)await run(user.id);
            }catch(failure){tell('failed',failure.message);}
        },
        forget(){clearTimeout(timer);remember(null);tell('idle');},
        async removeCloud(){await request('workspace',{method:'DELETE'});this.forget();}
    };
}
