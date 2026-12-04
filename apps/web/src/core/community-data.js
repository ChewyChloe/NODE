const kinds=new Set(['blood-drive','mobile-blood-drive','donation-center','volunteer','cleanup','charity-market','community-event']);
const taiwanDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short'});

export function activeCommunity(feed,{now=Date.now(),optedIn=false,demo=false,stationIds=[],window=null}={}){
    if(!optedIn||demo||!Array.isArray(feed?.items))return [];
    const ids=new Set();
    return feed.items.filter(row=>{
        if(!row||!kinds.has(row.kind)||typeof row.id!=='string'||ids.has(row.id)||typeof row.title!=='string')return false;
        ids.add(row.id);
        const start=Date.parse(row.startsAt),end=Date.parse(row.endsAt),checked=Date.parse(row.checkedAt),expiry=Date.parse(row.validUntil);
        if(![checked,expiry,start,end].every(Number.isFinite)||checked>now||expiry<=now||start>=end||end<=now||
            row.status!=='confirmed'||!row.rights||!stationIds.includes(row.stationId)||
            typeof row.source!=='string'||!/^https:\/\/[^\s/]+\//.test(row.source))return false;
        if(window&&Number.isFinite(window.freeFrom)&&Number.isFinite(window.deadline)&&
            (start>=window.deadline||end<=window.freeFrom))return false;
        if(['blood-drive','mobile-blood-drive','donation-center'].includes(row.kind)&&
            (!/^https:\/\/(?:[a-z0-9-]+\.)*blood\.org\.tw\//i.test(row.source)||!row.protectedTimeGuidance))return false;
        return true;
    }).map(row=>({...row,day:taiwanDay.format(Date.parse(row.startsAt)),
        mapPosition:Number.isFinite(row.lat)&&Number.isFinite(row.lon)&&row.lat>=22&&row.lat<=26&&row.lon>=119&&row.lon<=123
            ?{lat:row.lat,lon:row.lon}:null}));
}

// Official browsing remains available while the corridor has no verified time-window records.
export const communityFeed={items:[]};
