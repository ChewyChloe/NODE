// Station-by-station window guide: pure logic, no DOM. Positions come from the device or the
// person; nothing here estimates train times.

/** Stations from boarding to alighting, in travel order. */
export function rideRoute(rail,from,to){
    const ordered=[...rail].sort((a,b)=>a.order-b.order);
    const start=ordered.findIndex(s=>s.id===from),end=ordered.findIndex(s=>s.id===to);
    if(start<0||end<0||start===end)return [];
    return start<end?ordered.slice(start,end+1):ordered.slice(end,start+1).reverse();
}

export function distanceMeters(a,b){
    const rad=Math.PI/180,earth=6371000;
    const dLat=(b.lat-a.lat)*rad,dLon=(b.lon-a.lon)*rad;
    const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2;
    return 2*earth*Math.asin(Math.sqrt(h));
}

/**
 * The station the device is approaching, only ever moving forward along the route.
 * Returns null when the fix is too rough or no station ahead is close enough.
 */
export function approachingStation(route,index,position,{radius=1200,maxAccuracy=500}={}){
    if(!position||!(position.accuracy<=maxAccuracy))return null;
    let best=null;
    for(let i=index+1;i<route.length;i++){
        const meters=distanceMeters(position,route[i]);
        if(meters<=radius&&(!best||meters<best.meters))best={index:i,meters};
    }
    return best;
}

const qualityWords=/premium|enhanced|neural|natural|google|增強|高品質/i;
const taiwanese=voice=>/^(zh|cmn)[-_](TW|Hant(?:[-_]TW)?)$/i.test(voice.lang)||/^cmn[-_]Hant[-_]TW$/i.test(voice.lang);
/** Traditional Chinese voices, better-sounding ones first. Online voices are marked. */
export function rankVoices(voices){
    const seen=new Set();
    return voices.filter(taiwanese).map(voice=>({voice,online:!voice.localService,quality:qualityWords.test(voice.name)}))
        .sort((a,b)=>Number(b.quality)-Number(a.quality)||Number(a.online)-Number(b.online)||a.voice.name.localeCompare(b.voice.name))
        // Some devices list the same voice twice (e.g. two copies of 美佳); keep one per name.
        .filter(({voice})=>!seen.has(voice.name)&&seen.add(voice.name));
}

/** Story material for a station: a place with a summary, preferring the one asked for and verified knowledge. */
export function stationStory(data,stationId,preferredPlace){
    const places=data.places.filter(p=>p.station===stationId&&p.summary);
    const knowledge=id=>data.knowledge?.find(entry=>entry.place===id&&entry.trust==='verified-static');
    const place=places.find(p=>p.id===preferredPlace)??places.find(p=>knowledge(p.id))??places.find(p=>p.storyId)??places[0];
    if(!place)return null;
    const fact=knowledge(place.id);
    return {place:fact?{...place,summary:fact.summary}:place,source:fact?.source??place.source,others:places.length-1};
}

/** Reading speed used only to show a rough progress time for spoken text. */
export const secondsToRead=text=>Math.max(5,Math.round(String(text).replace(/\s/g,'').length/4));
