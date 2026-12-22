import {withStateTimeout} from './core/state-panel.js';
import {validateCatalog} from './model.js';
import {nodeApi} from './core/api.js';

export async function loadCatalog() {
    return validateCatalog(await import('./fixtures.js'));
}

let request;
const sourceURL=url=>typeof url==='string'&&url.startsWith('https://');
const validPoint=row=>row&&typeof row.id==='string'&&typeof row.name==='string'&&
    Number.isFinite(row.lat)&&Number.isFinite(row.lon)&&row.lat>=-90&&row.lat<=90&&row.lon>=-180&&row.lon<=180&&sourceURL(row.source);
export function validatePlaceData(data){
    if(data?.version!==1||!['rail','bus','bikes','places'].every(key=>Array.isArray(data[key])&&data[key].every(validPoint))||
        !sourceURL(data.boundary?.source)||!Array.isArray(data.walks)||!Array.isArray(data.relations))throw new Error('地理資料格式無法確認');
    const ids=[...data.rail,...data.bus,...data.bikes,...data.places].map(row=>row.id);
    if(new Set(ids).size!==ids.length||data.places.some(row=>![...data.rail,...data.bus].some(s=>s.id===row.station))||
        data.walks.some(w=>w.mode!=='walk'||w.status!=='ok'||!sourceURL(w.source)||!ids.includes(w.from)||!ids.includes(w.to)||
            !Number.isFinite(w.meters)||w.meters<=0||!Array.isArray(w.geometry?.coordinates)||
            w.geometry.coordinates.length<2||!w.geometry.coordinates.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))))throw new Error('地理關聯或步行路線無法確認');
    return data;
}
export function loadPlaceData(){
    request??=withStateTimeout(async signal=>{
        const response=await fetch('assets/data/local-places.json',{signal});
        if(!response.ok)throw new Error('無法讀取地方資料');
        return validatePlaceData(await response.json());
    }).catch(error=>{request=null;throw error;});
    return request;
}

let activityRequest;
function checkFeed(feed){
    if(!sourceURL(feed?.sourceURL)||!Number.isFinite(Date.parse(feed.retrievedAt))||!Array.isArray(feed.items)||
        !feed.items.every(item=>item&&typeof item.id==='string'&&typeof item.title==='string'&&typeof item.end==='string'))
        throw new Error('活動資料格式錯誤');
    return feed;
}
async function fetchActivitySnapshot(file){
    const response=await withStateTimeout(signal=>fetch('assets/data/'+file,{signal}));
    if(!response.ok)throw new Error('活動資料無法取得');
    return checkFeed(await response.json());
}
// 桃園即時活動：worker 從 TDX 觀光資料抓取（需 TDX 金鑰）；失敗就只用 App 內的快照。
async function fetchTaoyuanLive(){
    if(!navigator.onLine)throw new Error('離線');
    const response=await withStateTimeout(signal=>nodeApi('/api/activities?city=Taoyuan',{signal,cache:'no-store'}));
    if(!response.ok)throw new Error('桃園活動資料無法取得');
    return checkFeed(await response.json());
}
// 桃園的活動排前面；桃園市政府的資料編號含 376430000A。其餘（新北等）保留在後面。
export const isTaoyuanActivity=item=>item.region==='taoyuan'||/376430000a/i.test(item.id)||/桃園|中壢|內壢|平鎮|楊梅|大溪/.test(item.sourceAddress??'');
export function mergeActivityFeeds(feeds){
    const latest=feeds.reduce((a,b)=>Date.parse(a.retrievedAt)>=Date.parse(b.retrievedAt)?a:b);
    const seen=new Set();
    const items=feeds.flatMap(feed=>feed.items.map(item=>({...item,retrievedAt:feed.retrievedAt,sourceURL:feed.sourceURL})))
        .filter(item=>{const key=item.title.replace(/\s/g,'')+'|'+item.start;if(seen.has(key))return false;seen.add(key);return true;});
    const local=items.filter(isTaoyuanActivity);
    return {...latest,sources:feeds.map(({source,sourceURL,retrievedAt,license})=>({source,sourceURL,retrievedAt,license})),
        items:[...local,...items.filter(item=>!isTaoyuanActivity(item))]};
}
export function loadActivities(){
    activityRequest??=Promise.allSettled([fetchTaoyuanLive(),...['activities.json','activities-tourism.json'].map(fetchActivitySnapshot)]).then(results=>{
        const feeds=results.filter(row=>row.status==='fulfilled').map(row=>row.value);
        if(!feeds.length)throw new Error('活動資料無法取得');
        // A failed live query is reported and retried on the next visit, not remembered as "no activities".
        const liveMissing=results[0].status==='rejected';
        if(liveMissing)activityRequest=null;
        return {...mergeActivityFeeds(feeds),liveMissing};
    }).catch(error=>{activityRequest=null;throw error;});
    return activityRequest;
}
export function eligibleActivities(feed,day) {
    const snapshot=Date.parse(feed.retrievedAt);
    if(!Number.isFinite(snapshot)||Date.parse(day+'T00:00:00+08:00')-snapshot>7*86400000)return [];
    return feed.items.filter(item=>{
        const checked=Date.parse(item.retrievedAt??feed.retrievedAt);
        if(!Number.isFinite(checked)||Date.parse(day+'T00:00:00+08:00')-checked>7*86400000)return false;
        const start=item.start?.replaceAll('/','-'),end=item.end?.replaceAll('/','-');
        return /^\d{4}-\d{2}-\d{2}$/.test(start)&&/^\d{4}-\d{2}-\d{2}$/.test(end)&&
            start<=end&&day<=end&&!['cancelled','canceled','取消'].includes(String(item.status).toLowerCase());
    });
}

let boundaryRequest;
export function loadCorridorBoundary(){
    boundaryRequest??=withStateTimeout(async signal=>{
        const response=await fetch('assets/data/corridor-boundary.json',{signal});
        if(!response.ok)throw new Error('區界無法載入');
        const features=await response.json();
        if(!Array.isArray(features)||features.some(row=>!['Polygon','MultiPolygon'].includes(row?.geometry?.type)||
            !Array.isArray(row.geometry.coordinates)))throw new Error('區界格式不正確');
        return features;
    }).catch(error=>{boundaryRequest=null;throw error;});
    return boundaryRequest;
}
