// Which badges and badge steps this device has already shown as earned, so the stamp plays once.
// Display state only: it is not part of the user's records, backups or sync.
const KEY='node.badges.seen.v1';
const store=()=>{try{return globalThis.localStorage;}catch{return null;}};

function read(storage){
    try{
        const value=JSON.parse(storage?.getItem(KEY)??'null');
        return {badges:Array.isArray(value?.badges)?value.badges:[],steps:Array.isArray(value?.steps)?value.steps:[]};
    }catch{return {badges:[],steps:[]};}
}
// A page is often drawn twice in a row (launch, then data arriving). What was new a moment ago is still new for
// the second draw, otherwise the stamp would be cut off before anyone saw it.
const REPLAY=4000;
let recent={at:0,badges:[],steps:[]};

/** Returns what is newly earned since the last look, and remembers it. Without storage nothing is new, so nothing replays. */
export function newlyEarned(rows,storage=store(),now=Date.now()){
    if(!storage)return {badges:new Set(),steps:new Set()};
    const seen=read(storage);
    const done=rows.filter(row=>row.complete).map(row=>row.id);
    const steps=rows.flatMap(row=>row.steps.flatMap((step,index)=>step.done?[row.id+':'+index]:[]));
    const again=now-recent.at<REPLAY?recent:{badges:[],steps:[]};
    const fresh={badges:new Set([...done.filter(id=>!seen.badges.includes(id)),...again.badges.filter(id=>done.includes(id))]),
        steps:new Set([...steps.filter(id=>!seen.steps.includes(id)),...again.steps.filter(id=>steps.includes(id))])};
    if(fresh.badges.size||fresh.steps.size)recent={at:again===recent?recent.at:now,badges:[...fresh.badges],steps:[...fresh.steps]};
    if(seen.badges.join()!==done.join()||seen.steps.join()!==steps.join()){
        try{storage.setItem(KEY,JSON.stringify({badges:done,steps}));}catch{/* shown again next time */}
    }
    return fresh;
}
