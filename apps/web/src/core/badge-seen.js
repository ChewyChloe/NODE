// Which badges and badge steps this device has already shown as earned, so the stamp plays once.
// Display state only: it is not part of the user's records, backups or sync.
const KEY='node.badges.seen.v1';
const store=()=>{try{return globalThis.localStorage;}catch{return null;}};

const GROUPS=['badges','steps','stamps','medals','places','memorials','tasks'];
function read(storage){
    let value=null;
    try{value=JSON.parse(storage?.getItem(KEY)??'null');}catch{/* treated as nothing seen */}
    return Object.fromEntries(GROUPS.map(group=>[group,Array.isArray(value?.[group])?value[group]:[]]));
}
// A page is often drawn twice in a row (launch, then data arriving). What was new a moment ago is still new for
// the second draw, otherwise the stamp would be cut off before anyone saw it.
const REPLAY=4000;
const recent=Object.fromEntries(GROUPS.map(group=>[group,{at:0,ids:[]}]));

/** The ids in one group that are earned now and were not shown before; remembers the current list. */
export function freshOf(group,ids,storage=store(),now=Date.now()){
    if(!storage)return new Set();
    const seen=read(storage);
    const again=now-recent[group].at<REPLAY?recent[group]:{at:now,ids:[]};
    const fresh=new Set([...ids.filter(id=>!seen[group].includes(id)),...again.ids.filter(id=>ids.includes(id))]);
    if(fresh.size)recent[group]={at:again.at,ids:[...fresh]};
    if(seen[group].join()!==ids.join()){
        try{storage.setItem(KEY,JSON.stringify({...seen,[group]:ids}));}catch{/* shown again next time */}
    }
    return fresh;
}
/** Mission badges and their steps that are newly earned since the last look. Without storage nothing is new. */
export function newlyEarned(rows,storage=store(),now=Date.now()){
    return {badges:freshOf('badges',rows.filter(row=>row.complete).map(row=>row.id),storage,now),
        steps:freshOf('steps',rows.flatMap(row=>row.steps.flatMap((step,index)=>step.done?[row.id+':'+index]:[])),storage,now)};
}

/** Adds the one-time stamp to an element that holds a badge or stamp picture. */
export function playStamp(target,order=0){
    target.classList.add('is-stamping-in');
    target.style.setProperty('--stamp-delay',order*180+'ms');
    const ring=document.createElement('i');ring.className='ty-medal-ring';ring.setAttribute('aria-hidden','true');
    const burst=document.createElement('span');burst.className='ty-medal-burst';burst.setAttribute('aria-hidden','true');
    for(let ray=0;ray<12;ray++){const line=document.createElement('i');line.style.setProperty('--a',ray*30+'deg');burst.append(line);}
    target.append(ring,burst);
}

/** Task badges have no picture of their own, so a newly earned one flips: grey, the month it was earned, then the star. */
export function playFlip(icon,label,order=0){
    icon.classList.add('is-flipping');
    icon.dataset.flip=label;
    icon.style.setProperty('--stamp-delay',order*180+'ms');
}
