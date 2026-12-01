import {preferenceOptions} from '../core/recommendation.js';
import {roleId} from './companion.js';
import {interests,roleNames,types,eventTypes,stations,places,dayAt} from './domain.js';
export const storageKey = 'node.local.v2';
export const empty = () => ({
    version:2, profile:{name:'',avatar:'',role:'green_explorer',interests:[],origin:'',destination:'',goal:'',buffer:5,notices:true,geo:false,community:false},
    routes:[], events:[], stationBookmarks:[], favorites:[], lists:[], entries:[], visits:[], demoVisits:[], sources:[], badgeClaims:[],recommendationFeedback:[],reminderHistory:[],activityFavorites:[],placeBookmarks:[],guideProgress:[],groupRecords:[],announcementDrafts:[],explorationNotes:[]
});
const string = (x,n=200) => typeof x==='string' && x.length<=n;
const date = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(dayAt(d)) && new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
const time = x=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const id = x=>string(x,80)&&!!x;
const image = x=>x==='' || typeof x==='string' && x.length<=500000 && /^data:image\/(jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i.test(x);
const list = (x,fn,max=500)=>Array.isArray(x)&&x.length<=max&&x.every(fn);
const rows = (x,fn,max)=>list(x,row=>row&&id(row.id)&&fn(row),max)&&new Set(x.map(row=>row.id)).size===x.length;
const station = x=>stations.some(s=>s.id===x);
const place = x=>x==='' || places.some(p=>p.id===x);
const route = r=>string(r.origin)&&!!r.origin.trim()&&string(r.destination)&&!!r.destination.trim()&&time(r.time)&&list(r.days,d=>Number.isInteger(d)&&d>=0&&d<=6,7)&&!!r.days.length;
const event = e=>string(e.title)&&!!e.title.trim()&&date(e.date)&&time(e.time)&&['none','daily','weekly'].includes(e.repeat)&&
    (e.until===''||date(e.until)&&e.until>=e.date)&&
    (e.endDate===undefined||e.endDate===''||date(e.endDate)&&e.endDate>=e.date)&&
    (e.endTime===undefined||e.endTime===''||time(e.endTime)&&((e.endDate&&e.endDate>e.date)||e.endTime>e.time))&&
    (e.allDay===undefined||typeof e.allDay==='boolean')&&(e.excludeDates===undefined||list(e.excludeDates,date,200))&&
    (e.location===undefined||string(e.location))&&(e.importKey===undefined||string(e.importKey,300))&&
    (e.early===undefined||Number.isInteger(e.early)&&e.early>=0&&e.early<=120);
const journal = e=>date(e.date)&&station(e.station)&&place(e.place)&&types.includes(e.type)&&string(e.text,3000)&&image(e.photo)&&
    (e.photoSource===undefined&&e.photoTime===undefined || !!e.photo&&['camera','upload'].includes(e.photoSource)&&string(e.photoTime)&&Number.isFinite(Date.parse(e.photoTime)));
const visit = (r,origins)=>station(r.station)&&place(r.place)&&eventTypes.includes(r.kind)&&date(r.date)&&string(r.at)&&Number.isFinite(Date.parse(r.at))&&origins.includes(r.origin)&&
    (r.origin==='manual'?r.kind!=='visit':r.kind==='visit');
const optionalLimit=n=>n===null||(Number.isInteger(n)&&n>=0&&n<=100000);
const recommendation=r=>r===undefined||r&&list(r.category,value=>preferenceOptions.category.includes(value),7)&&
    ['food','transport','setting','crowd'].every(key=>preferenceOptions[key].includes(r[key]))&&typeof r.learning==='boolean'&&
    optionalLimit(r.budget)&&optionalLimit(r.walkMeters)&&Number.isInteger(r.novelty)&&r.novelty>=0&&r.novelty<=100;
const reminders=r=>r===undefined||r&&typeof r.muted==='boolean'&&['lead','frequency'].every(key=>[0,5,10,15,30,60].includes(r[key]));
const publicURL = x=>{try{return string(x,600)&&new URL(x).protocol==='https:';}catch{return false;}};
export function migrate(input) {
    if (input?.version===1) return migrate({...empty(),...input,version:2,profile:{...empty().profile,...input.profile}});
    if (input?.version===2 && input.profile) return {
        stationBookmarks:[],badgeClaims:[],recommendationFeedback:[],reminderHistory:[],activityFavorites:[],placeBookmarks:[],guideProgress:[],groupRecords:[],announcementDrafts:[],explorationNotes:[],...input,profile:{...input.profile,role:roleId(input.profile.role)}
    };
    return input;
}
export function validateData(input) {
    const value = migrate(input);
    const p = value?.profile;
    if (value?.version!==2 || !p || !string(p.name,30)||!image(p.avatar)||!Object.hasOwn(roleNames,p.role)||
        !rows(value.explorationNotes,r=>date(r.date)&&station(r.station)&&['pass','alight','explore','deep','culture','community'].includes(r.level)&&r.evidence==='自述，不作為徽章證據',100)||!rows(value.groupRecords,r=>date(r.date)&&string(r.title,90)&&!!r.title&&Number.isInteger(r.people)&&r.people>=1&&r.people<=30&&list(r.tasks,value=>string(value,90),100),100)||!rows(value.guideProgress,r=>[30,60,90,180].includes(r.length),100)||!list(value.placeBookmarks,id,100)||!list(value.activityFavorites,id,100)||!rows(value.announcementDrafts,r=>string(r.title)&&!!r.title&&string(r.text,3000)&&!!r.text&&(r.source===''||publicURL(r.source))&&typeof r.confirmed==='boolean'&&date(r.date)&&(r.place===undefined||string(r.place))&&(r.type===undefined||string(r.type,40))&&(r.visibility===undefined||r.visibility==='private')&&(r.review===undefined||r.review==='draft')&&image(r.photo??''),100)||!reminders(p.reminders)||!rows(value.reminderHistory,r=>string(r.title)&&Number.isFinite(r.at),100)||!recommendation(p.recommendation)||!list(value.recommendationFeedback,id,200)||!list(p.interests,x=>interests.includes(x),10)||!string(p.origin)||!string(p.destination)||!string(p.goal??'',90)||
        (p.early!==undefined&&(!Number.isInteger(p.early)||p.early<0||p.early>120))||![0,5,10,15,20].includes(p.buffer)||!['notices','geo','community'].every(k=>typeof p[k]==='boolean')||
        !list(value.stationBookmarks,x=>Number.isInteger(x)&&x>=0&&x<5,5)||
        !rows(value.routes,route)||!rows(value.events,event)||!rows(value.entries,journal,100)||
        !rows(value.lists,v=>string(v.name,60)&&!!v.name.trim()&&list(v.items,x=>place(x)&&!!x,100),100)||
        !rows(value.favorites,v=>place(v.place)&&!!v.place&&['wish','visited'].includes(v.status),100)||
        !rows(value.badgeClaims,r=>/^[ABC](?:0[1-9]|1[0-2])$/.test(r.id)&&date(r.date)&&date(r.earnedOn)&&r.earnedOn<=r.date,36)||
        !rows(value.visits,r=>visit(r,['device','manual']))||!rows(value.demoVisits,r=>visit(r,['demo']))||
        !rows(value.sources,r=>date(r.date)&&string(r.title)&&string(r.summary,3000)&&publicURL(r.link)&&string(r.rights)&&!!r.rights.trim()&&image(r.photo??'')&&(r.site===undefined||string(r.site,160)),100)) {
        throw new Error('備份版本或資料格式不正確');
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
                if(Array.isArray(legacy))data.stationBookmarks=[...new Set(legacy.filter(x=>Number.isInteger(x)&&x>=0&&x<5))];
            } else data=validateData(JSON.parse(raw));
            return {data,error:storage?null:'本機儲存無法使用'};
        } catch {
            return {data:empty(),error:'本機資料無法讀取。可匯入備份，或清除後重新開始。'};
        }
    }
    function save(value) {
        validateData(value);
        if (!storage) throw new Error('本機儲存無法使用');
        try {storage.setItem(storageKey,JSON.stringify(value));}
        catch {throw new Error('儲存空間不足或無法寫入，請減少照片或先匯出備份');}
        return value;
    }
    return {load,save,export: value=>JSON.stringify(validateData(value),null,2),
        import: text=>{if(text.length>5_000_000)throw new Error('備份過大');return save(JSON.parse(text));},
        clear:()=>save(empty())};
}
