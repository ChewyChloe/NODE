import {createRepository,empty,validateData} from './store.js';

export const databaseName='node-workspace';
export const databaseVersion=1;
const groups={
    profile:['profile'], calendar:['events','routes'], journeys:['journeys'],
    collection:['stationBookmarks','favorites','lists','activityFavorites','badgeClaims'],
    exploration:['visits','demoVisits','explorationNotes','guideProgress'],
    journal:['entries','sources'], community:['announcementDrafts','groupRecords'],
    preferences:['recommendationFeedback','reminderHistory']
};
const stores=['meta','attachments',...Object.keys(groups)];
const request=req=>new Promise((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
});
const finished=tx=>new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error??new Error('本機交易已中止'));
});
function openDatabase(factory){
    return new Promise((resolve,reject)=>{
        const opening=factory.open(databaseName,databaseVersion);
        let blocked=false;
        opening.onupgradeneeded=()=>{
            for(const name of stores)if(!opening.result.objectStoreNames.contains(name))opening.result.createObjectStore(name);
        };
        opening.onblocked=()=>{blocked=true;reject(new Error('請先關閉其他節點分頁'));};
        opening.onerror=()=>reject(opening.error);
        opening.onsuccess=()=>{
            const db=opening.result;
            if(blocked){db.close();return;}
            db.onversionchange=()=>db.close();
            resolve(db);
        };
    });
}

function attachmentFields(data){
    return [
        [data.profile,'avatar','profile:avatar'],
        ...['entries','sources','announcementDrafts'].flatMap(group=>data[group].map(row=>[row,'photo',group+':'+row.id]))
    ];
}
function encode(data){
    const value=structuredClone(data);
    const attachments=new Map();
    for(const [row,key,id] of attachmentFields(value)){
        if(!row[key])continue;
        const [,type,base64]=/^data:([^;]+);base64,(.+)$/i.exec(row[key]);
        attachments.set(id,new Blob([Uint8Array.from(atob(base64),letter=>letter.charCodeAt(0))],{type}));
        row[key]={attachment:id};
    }
    return {value,attachments};
}
async function hydrate(value,attachments){
    const referenced=new Set();
    for(const [row,key,id] of attachmentFields(value)){
        if(!row[key])continue;
        const ref=row[key]?.attachment;
        const blob=attachments.get(ref);
        if(ref!==id||!(blob instanceof Blob)||!/^image\/(jpeg|png|webp)$/.test(blob.type)||blob.size>375000)
            throw new Error('本機附件無法讀取');
        referenced.add(ref);
        const bytes=new Uint8Array(await blob.arrayBuffer());
        let raw='';
        for(let start=0;start<bytes.length;start+=8192)raw+=String.fromCharCode(...bytes.subarray(start,start+8192));
        row[key]='data:'+blob.type+';base64,'+btoa(raw);
    }
    if(referenced.size!==attachments.size)throw new Error('本機附件關聯不一致');
    return validateData(value);
}
function counts(data){
    return Object.fromEntries(Object.values(groups).flat().filter(key=>Array.isArray(data[key])).map(key=>[key,data[key].length]));
}
async function read(db){
    const tx=db.transaction(stores);
    const wait=finished(tx);
    const reads=[
        request(tx.objectStore('meta').get('workspace')),
        request(tx.objectStore('attachments').getAllKeys()),
        request(tx.objectStore('attachments').getAll()),
        ...Object.keys(groups).map(name=>request(tx.objectStore(name).get('workspace')))
    ];
    const [[meta,keys,blobs,...sections]]=await Promise.all([Promise.all(reads),wait]);
    if(!meta){
        if(keys.length||sections.some(Boolean))throw new Error('找不到本機資料庫索引');
        return null;
    }
    if(meta.schema!==databaseVersion||!Number.isInteger(meta.revision)||!sections.every(Boolean))throw new Error('本機資料庫不完整');
    const data=await hydrate(Object.assign({version:meta.version},meta.extra,...sections),new Map(keys.map((key,i)=>[key,blobs[i]])));
    if(JSON.stringify(meta.counts)!==JSON.stringify(counts(data))||meta.attachments!==keys.length)
        throw new Error('本機紀錄筆數不一致');
    return {data,revision:meta.revision,pendingMigration:meta.pendingMigration===true};
}
async function write(db,data,expected,pendingMigration=false){
    const {value,attachments}=encode(data);
    const tx=db.transaction(stores,'readwrite');
    const wait=finished(tx);
    const meta=tx.objectStore('meta');
    let next;
    let failure;
    // Queue all writes in the success callback while the transaction is active.
    const lookup=meta.get('workspace');
    lookup.onsuccess=()=>{
        try{
            const current=lookup.result?.revision??0;
            if(expected!==null&&current!==expected)throw new Error('其他分頁已更新本機資料，請重新開啟再編輯');
            next=current+1;
            for(const [name,keys] of Object.entries(groups)){
                tx.objectStore(name).put(Object.fromEntries(keys.map(key=>[key,value[key]])),'workspace');
            }
            const files=tx.objectStore('attachments');
            files.clear();
            for(const [id,blob] of attachments)files.put(blob,id);
            const keys=new Set(['version',...Object.values(groups).flat()]);
            const extra=Object.fromEntries(Object.entries(value).filter(([key])=>!keys.has(key)));
            meta.put({schema:databaseVersion,version:value.version,revision:next,counts:counts(value),attachments:attachments.size,extra,pendingMigration},'workspace');
        }catch(error){failure=error;tx.abort();}
    };
    try{await wait;}catch(error){throw failure??error;}
    return next;
}
async function acknowledgeMigration(db,revision){
    const tx=db.transaction('meta','readwrite');
    const wait=finished(tx);
    const meta=tx.objectStore('meta');
    const row=meta.get('workspace');
    row.onsuccess=()=>{
        if(row.result?.revision!==revision){tx.abort();return;}
        if(row.result.pendingMigration)meta.put({...row.result,pendingMigration:false},'workspace');
    };
    await wait;
}
function canonical(value){
    if(Array.isArray(value))return value.map(canonical);
    if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
    return value;
}

export function createWorkspaceRepository(storage,factory=globalThis.indexedDB){
    const legacy=createRepository(storage);
    let db, revision=0, scope='legacy';
    return {
        get scope(){return scope;},
        async load(){
            if(!factory)return {...legacy.load(),info:'此瀏覽器使用相容儲存模式'};
            try{db=await openDatabase(factory);}catch{
                scope='legacy';return {...legacy.load(),info:'IndexedDB 無法開啟，使用相容儲存模式'};
            }
            scope='database';
            let original;
            try{
                let existing=await read(db);
                if(!existing||existing.pendingMigration)original=legacy.load();
                if(!existing){
                    if(original.error?.includes('無法讀取'))return original;
                    try{await write(db,original.data,0,true);}catch(error){
                        // Another tab may have completed an otherwise identical migration.
                        existing=await read(db);
                        if(!existing)throw error;
                    }
                    existing??=await read(db);
                }
                if(existing?.pendingMigration){
                    if(original.error?.includes('無法讀取')||
                        JSON.stringify(canonical(existing.data))!==JSON.stringify(canonical(original.data)))
                        throw new Error('移轉核對失敗');
                    await acknowledgeMigration(db,existing.revision);
                }
                if(!existing)throw new Error('本機資料庫索引無法取得');
                revision=existing.revision;
                return {data:existing.data,error:null};
            }catch{
                return {data:(original??legacy.load()).data,error:'本機資料無法讀取或移轉，舊資料已保留。請先匯出，再由備份還原。'};
            }
        },
        async save(data,{replace=false}={}){
            const value=validateData(data);
            if(scope==='legacy')return legacy.save(value);
            revision=await write(db,value,replace?null:revision);
            return value;
        },
        preview:legacy.preview,export:legacy.export,
        async estimate(){
            if(!globalThis.navigator?.storage?.estimate)return null;
            try{return await navigator.storage.estimate();}catch{return null;}
        },
        async clear(){
            const result=await this.save(empty(),{replace:true});
            // Explicit user-authorized clearing also removes the pre-migration archive.
            if(scope==='database'){
                storage?.removeItem?.('node.local.v2');
                storage?.removeItem?.('node.web.bookmarks.v1');
            }
            return result;
        }
    };
}
