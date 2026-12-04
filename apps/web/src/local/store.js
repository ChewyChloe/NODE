import {cityObjectIds} from '../core/growth.js';
import {validJourney} from '../planning/journey.js';
import {preferenceOptions} from '../core/recommendation.js';
import {roleId} from './companion.js';
import {interests,roleNames,types,eventTypes,stations,dayAt} from './domain.js';
const legacyStations=['wanhua','yingge','shanjia','fengming','zhongli'];
const stationIds=values=>Array.isArray(values)?[...new Set(values.map(value=>Number.isInteger(value)?legacyStations[value]??value:value))]:values;
export const backupLimit=64*1024*1024;
export const storageKey = 'node.local.v2';
export const empty = () => ({
    version:2, profile:{name:'',avatar:'',role:'green_explorer',interests:[],origin:'',destination:'',goal:'',buffer:5,notices:true,geo:false,community:false},
    routes:[], events:[], journeys:[], stationBookmarks:[], favorites:[], lists:[], entries:[], visits:[], demoVisits:[], sources:[], badgeClaims:[],recommendationFeedback:[],reminderHistory:[],activityFavorites:[],placeBookmarks:[],guideProgress:[],groupRecords:[],announcementDrafts:[],explorationNotes:[]
});
const string = (x,n=200) => typeof x==='string' && x.length<=n;
const date = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(dayAt(d)) && new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
const time = x=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const id = x=>string(x,80)&&!!x;
const image = x=>x==='' || typeof x==='string' && x.length<=500000 && /^data:image\/(jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i.test(x);
const list = (x,fn,max=500)=>Array.isArray(x)&&x.length<=max&&x.every(fn);
const rows = (x,fn,max)=>list(x,row=>row&&id(row.id)&&fn(row),max)&&new Set(x.map(row=>row.id)).size===x.length;
const station = x=>stations.some(s=>s.id===x);
const place = x=>x==='' || id(x);
const route = r=>string(r.origin)&&!!r.origin.trim()&&string(r.destination)&&!!r.destination.trim()&&time(r.time)&&list(r.days,d=>Number.isInteger(d)&&d>=0&&d<=6,7)&&!!r.days.length;
const event = e=>string(e.title)&&!!e.title.trim()&&date(e.date)&&time(e.time)&&['none','daily','weekly'].includes(e.repeat)&&
    (e.until===''||date(e.until)&&e.until>=e.date)&&
    (e.endDate===undefined||e.endDate===''||date(e.endDate)&&e.endDate>=e.date)&&
    (e.endTime===undefined||e.endTime===''||time(e.endTime)&&((e.endDate&&e.endDate>e.date)||e.endTime>e.time))&&
    (e.allDay===undefined||typeof e.allDay==='boolean')&&(e.excludeDates===undefined||list(e.excludeDates,date,200))&&
    (e.location===undefined||string(e.location))&&(e.importKey===undefined||string(e.importKey,300))&&
    (e.early===undefined||Number.isInteger(e.early)&&e.early>=0&&e.early<=120);
const memory = row=>row===undefined||row&&row.status==='pending'&&row.confirmed===true&&typeof row.sharePhoto==='boolean'&&
    [row.tips,row.conditions,row.reason].every(value=>string(value,180))&&(row.minutes===null||Number.isInteger(row.minutes)&&row.minutes>=0&&row.minutes<=1440);
const journal = e=>memory(e.memory)&&(e.historySources===undefined||list(e.historySources,id,2))&&(e.role===undefined||Object.hasOwn(roleNames,e.role))&&(e.mood===undefined||string(e.mood,40))&&(e.theme===undefined||string(e.theme,40))&&(e.journeyId===undefined||id(e.journeyId))&&date(e.date)&&station(e.station)&&place(e.place)&&types.includes(e.type)&&string(e.text,3000)&&image(e.photo)&&
    (e.photoSource===undefined&&e.photoTime===undefined || !!e.photo&&['camera','upload'].includes(e.photoSource)&&string(e.photoTime)&&Number.isFinite(Date.parse(e.photoTime)));
const visit = (r,origins)=>(r.role===undefined||Object.hasOwn(roleNames,r.role))&&station(r.station)&&place(r.place)&&eventTypes.includes(r.kind)&&date(r.date)&&string(r.at)&&Number.isFinite(Date.parse(r.at))&&origins.includes(r.origin)&&
    (r.origin==='manual'?r.kind!=='visit':r.kind==='visit');
const optionalLimit=n=>n===null||(Number.isInteger(n)&&n>=0&&n<=100000);
const recommendation=r=>r===undefined||r&&list(r.category,value=>preferenceOptions.category.includes(value),7)&&
    ['food','transport','setting','crowd'].every(key=>preferenceOptions[key].includes(r[key]))&&typeof r.learning==='boolean'&&
    optionalLimit(r.budget)&&optionalLimit(r.walkMeters)&&Number.isInteger(r.novelty)&&r.novelty>=0&&r.novelty<=100;
const companionPrompt=value=>value===undefined||value&&typeof value==='object'&&!Array.isArray(value)&&
    (value.paused===undefined||typeof value.paused==='boolean')&&(value.dismissedDay===undefined||date(value.dismissedDay))&&(value.openedAt===undefined||Number.isSafeInteger(value.openedAt)&&value.openedAt>=0);
const reminders=r=>r===undefined||r&&typeof r.muted==='boolean'&&['lead','frequency'].every(key=>[0,5,10,15,30,60].includes(r[key]));
const record = value=>value&&typeof value==='object'&&!Array.isArray(value);
const layouts = (value,expanded)=>value===undefined||record(value)&&Object.entries(value).every(([scene,layout])=>
    ['0','1','2'].includes(scene)&&record(layout)&&Object.entries(layout).every(([key,slot])=>
        cityObjectIds.includes(key)&&Number.isInteger(slot)&&slot>=0&&slot<(expanded?.includes(scene)?16:9))&&new Set(Object.values(layout)).size===Object.keys(layout).length);
const encounters = value=>value===undefined||record(value)&&Object.entries(value).every(([role,day])=>Object.hasOwn(roleNames,role)&&date(day));
const publicURL = x=>{try{return string(x,600)&&new URL(x).protocol==='https:';}catch{return false;}};
function mergeFavorites(input){
    if(!Array.isArray(input.favorites))return input.favorites;
    if(!Array.isArray(input.placeBookmarks)||!input.placeBookmarks.every(id))return input.favorites;
    const favoritePlaces=new Set(input.favorites.map(row=>row?.place));
    return [...input.favorites,...[...new Set(input.placeBookmarks)].filter(id=>!favoritePlaces.has(id))
        .map(place=>({id:input.favorites.some(row=>row?.id===place)?'place:'+place.slice(0,70):place,place,status:'wish'}))];
}
export function migrate(input) {
    if (input?.version===1) return migrate({...empty(),...input,version:2,profile:{...empty().profile,...input.profile}});
    if (input?.version===2 && input.profile) return {
        journeys:[],stationBookmarks:[],badgeClaims:[],recommendationFeedback:[],reminderHistory:[],activityFavorites:[],placeBookmarks:[],guideProgress:[],groupRecords:[],announcementDrafts:[],explorationNotes:[],...input,stationBookmarks:stationIds(input.stationBookmarks??[]),favorites:mergeFavorites(input),placeBookmarks:Array.isArray(input.placeBookmarks)&&input.placeBookmarks.every(id)?[]:(input.placeBookmarks??[]),profile:{...input.profile,role:roleId(input.profile.role)}
    };
    return input;
}
export function validateData(input) {
    const value = migrate(input);
    const p = value?.profile;
    if (value?.version!==2 || !p || (p.bookPages!==undefined&&(!list(p.bookPages,id,100)||new Set(p.bookPages).size!==p.bookPages.length))||(p.historyFavorites!==undefined&&!list(p.historyFavorites,id,100))||(p.activityMarks!==undefined&&!rows(p.activityMarks,row=>id(row.visitId)&&id(row.place)&&date(row.date)&&string(row.title)&&publicURL(row.source),100))||(p.companionPins!==undefined&&!list(p.companionPins,id=>Object.hasOwn(roleNames,id),8))||(p.cityExpanded!==undefined&&(!list(p.cityExpanded,scene=>['0','1','2'].includes(scene),3)||new Set(p.cityExpanded).size!==p.cityExpanded.length))||!layouts(p.cityLayout,p.cityExpanded)||!encounters(p.companionMet)||!string(p.name,30)||!image(p.avatar)||!Object.hasOwn(roleNames,p.role)||
        !rows(value.explorationNotes,r=>date(r.date)&&station(r.station)&&['pass','alight','explore','deep','culture','community'].includes(r.level)&&r.evidence==='自述，不作為徽章證據',100)||!rows(value.groupRecords,r=>date(r.date)&&string(r.title,90)&&!!r.title&&Number.isInteger(r.people)&&r.people>=1&&r.people<=30&&list(r.tasks,value=>string(value,90),100),100)||!rows(value.guideProgress,r=>[30,60,90,180].includes(r.length),100)||!list(value.placeBookmarks,id,100)||!list(value.activityFavorites,id,100)||!rows(value.announcementDrafts,r=>string(r.title)&&!!r.title&&string(r.text,3000)&&!!r.text&&(r.source===''||publicURL(r.source))&&typeof r.confirmed==='boolean'&&date(r.date)&&[r.appliesFrom,r.appliesThrough].every(x=>x===undefined||x===''||date(x))&&(!r.appliesFrom||!r.appliesThrough||r.appliesFrom<=r.appliesThrough)&&(r.targetId===undefined||r.targetId===''||id(r.targetId))&&(r.targetKind===undefined||['','place','activity'].includes(r.targetKind))&&(r.reviewedAt===undefined||string(r.reviewedAt)&&Number.isFinite(Date.parse(r.reviewedAt)))&&(r.place===undefined||string(r.place))&&(r.type===undefined||string(r.type,40))&&(r.visibility===undefined||r.visibility==='private')&&(r.review===undefined||r.review==='draft')&&image(r.photo??''),100)||!reminders(p.reminders)||!companionPrompt(p.companionPrompt)||!rows(value.reminderHistory,r=>string(r.title)&&Number.isFinite(r.at),100)||!recommendation(p.recommendation)||!list(value.recommendationFeedback,id,200)||!list(p.interests,x=>interests.includes(x),10)||!string(p.origin)||!string(p.destination)||!string(p.goal??'',90)||
        (p.early!==undefined&&(!Number.isInteger(p.early)||p.early<0||p.early>120))||![0,5,10,15,20].includes(p.buffer)||!['notices','geo','community'].every(k=>typeof p[k]==='boolean')||
        !list(value.stationBookmarks,id,100)||
        !rows(value.journeys,validJourney,200)||!rows(value.routes,route)||!rows(value.events,event)||!rows(value.entries,journal,100)||
        !rows(value.lists,v=>string(v.name,60)&&!!v.name.trim()&&list(v.items,x=>place(x)&&!!x,100),100)||
        !rows(value.favorites,v=>place(v.place)&&!!v.place&&['wish','visited'].includes(v.status),200)||
        !rows(value.badgeClaims,r=>/^[ABC](?:0[1-9]|1[0-2])$/.test(r.id)&&date(r.date)&&date(r.earnedOn)&&r.earnedOn<=r.date,36)||
        !rows(value.visits,r=>visit(r,['device','manual']))||!rows(value.demoVisits,r=>visit(r,['demo']))||
        !rows(value.sources,r=>date(r.date)&&string(r.title)&&string(r.summary,3000)&&(publicURL(r.link)||r.kind==='today'&&r.link===''&&!!r.placeId)&&string(r.rights)&&!!r.rights.trim()&&image(r.photo??'')&&(r.site===undefined||string(r.site,160))&&(r.placeId===undefined||id(r.placeId)&&string(r.collector,160)&&!!r.collector.trim()&&date(r.checkedOn)&&['historical','today'].includes(r.kind)&&['confirmed','unknown'].includes(r.placeConfidence)&&['confirmed','unknown'].includes(r.dateConfidence)),100)) {
        throw new Error('備份版本或資料格式不正確');
    }
    const visitIds=new Set(value.visits.filter(row=>row.origin==='device'&&row.kind==='visit').map(row=>row.id));
    const linked=value.journeys.flatMap(row=>row.visitIds);
    if(new Set(linked).size!==linked.length||linked.some(id=>!visitIds.has(id)))throw new Error('備份內的行程與打卡關聯不一致');
    const visitsById=new Map(value.visits.map(row=>[row.id,row]));
    const journeysById=new Map(value.journeys.map(row=>[row.id,row]));
    for(const entry of value.entries.filter(row=>row.journeyId)){
        const journey=journeysById.get(entry.journeyId);
        if(journey?.status!=='completed'||!journey.visitIds.some(id=>{
            const row=visitsById.get(id);
            return row.date===entry.date&&row.station===entry.station&&(!entry.place||row.place===entry.place);
        }))throw new Error('備份內的繪本與行程關聯不一致');
    }
    return value;
}

export function createRepository(storage) {
    function load() {
        try {
            const raw=storage?.getItem(storageKey);
            let data;
            if(raw==null){
                data=empty();
                let legacy;
                try { legacy=JSON.parse(storage?.getItem('node.web.bookmarks.v1')??'null'); } catch {}
                if(Array.isArray(legacy))data.stationBookmarks=stationIds(legacy.filter(x=>Number.isInteger(x)&&x>=0&&x<5));
            } else data=validateData(JSON.parse(raw));
            return {data,error:storage?null:'本機儲存無法使用'};
        } catch {
            return {data:empty(),error:'本機資料無法讀取。可匯入備份，或清除後重新開始。'};
        }
    }
    function save(value) {
        value=validateData(value);
        if (!storage) throw new Error('本機儲存無法使用');
        try {storage.setItem(storageKey,JSON.stringify(value));}
        catch {throw new Error('儲存空間不足或無法寫入，請減少照片或先匯出備份');}
        return value;
    }
    function preview(text){
        if(text.length>backupLimit)throw new Error('備份過大');
        try{return validateData(JSON.parse(text));}catch{throw new Error('備份格式不正確，原有資料仍可使用');}
    }
    return {load,save,preview,export: value=>JSON.stringify(validateData(value),null,2),
        import:text=>save(preview(text)),
        clear:()=>save(empty())};
}
