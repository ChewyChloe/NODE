export const stations = [
    {id:'taipei', name:'臺北車站', lat:25.0479308, lon:121.5170046, mark:'臺', color:'purple'},
    {id:'yingge', name:'鶯歌車站', lat:24.9545549, lon:121.3551602, mark:'陶', color:'pink'},
    {id:'taoyuan', name:'桃園車站', lat:24.98942, lon:121.31384, mark:'桃', color:'yellow'},
    {id:'neili', name:'內壢車站', lat:24.97281, lon:121.25826, mark:'內', color:'purple'},
    {id:'zhongli', name:'中壢車站', lat:24.9533168, lon:121.2261602, mark:'壢', color:'lime'}
];
// Station stamps: the Taoyuan phase-one set (桃園、內壢、中壢) uses the supplied stamp illustrations.
export const STATION_STAMPS={taipei:'assets/stamp-2.png',yingge:'assets/stamp-0.png',
    taoyuan:'assets/taoyuan/stamps/rail-vision.webp',neili:'assets/taoyuan/stamps/neili-village.webp',zhongli:'assets/taoyuan/stamps/zhongping-shops.webp'};
// Every stop on the Taipei–Zhongli line, in order (mirrors assets/data/local-places.json rail).
export const lineStops = [['taipei','臺北'],['wanhua','萬華'],['banqiao','板橋'],['fuzhou','浮洲'],['shulin','樹林'],['shanjia','山佳'],
    ['yingge','鶯歌'],['fengming','鳳鳴'],['taoyuan','桃園'],['neili','內壢'],['zhongli','中壢']];
export const places = [
    {id:'ceramics', station:'yingge', name:'鶯歌陶瓷博物館', type:'展覽'},
    {id:'yingge-walk', station:'yingge', name:'鶯歌站至陶博館', type:'散步'},
    // 桃園第一階段：官方資料已查核的地方（與 assets/data/taoyuan-stories.json 同一組 id）
    {id:'tour-attraction_376430000a_001423', station:'taoyuan', name:'桃園軌道願景館', type:'展覽'},
    {id:'tour-attraction_376430000a_001424', station:'taoyuan', name:'桃園77藝文町', type:'街區'},
    {id:'tour-attraction_376430000a_000013', station:'taoyuan', name:'景福宮', type:'街區'},
    {id:'tycg-attraction-2396', station:'taoyuan', name:'桃園文學館', type:'展覽'},
    {id:'tour-attraction_376430000a_000997', station:'zhongli', name:'中平路故事館', type:'展覽'},
    {id:'tour-attraction_376430000a_001572', station:'zhongli', name:'壢景町', type:'展覽'},
    {id:'tycg-playground-16', station:'neili', name:'文化公園', type:'公園'},
    {id:'tour-attraction_376430000a_001571', station:'zhongli', name:'壢小故事森林', type:'展覽'},
    {id:'tour-attraction_376430000a_000602', station:'zhongli', name:'老街溪河川教育中心', type:'散步'},
    {id:'tour-attraction_376430000a_000967', station:'zhongli', name:'中平路商圈', type:'街區'}
];
export const interests = ['陶藝','展覽','散步','街區','歷史','書店','咖啡','地方美食','自然','鐵道'];
import {roleNames} from './companion.js';
export {roleNames};
export const types = ['車站','展覽','散步','街區','其他'];
export const eventTypes = ['visit','exhibition','walk','district','goal'];

const taipeiDay = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
export const localDay = (time = Date.now()) => taipeiDay.format(time);
export const dayAt = (day, value='12:00') => Date.parse(`${day}T${value}:00+08:00`);
export const stationById = id => stations.find(s=>s.id===id);
export const placeById = id => places.find(s=>s.id===id);
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function monthDays(month) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('月份格式錯誤');
    const [year,m]=month.split('-').map(Number);
    return new Date(Date.UTC(year,m,0)).getUTCDate();
}
export function moveMonth(month, step) {
    const [year,m] = month.split('-').map(Number);
    return new Date(Date.UTC(year,m-1+step,1)).toISOString().slice(0,7);
}
export function eventsInMonth(items,month) {
    const start = dayAt(month+'-01');
    const count = monthDays(month);
    const days = Array.from({length:count},(_,i)=>localDay(start+i*86400000));
    return days.flatMap(day=>{
        const weekday=new Date(dayAt(day)).getUTCDay();
        return items.filter(item=>{
            if (item.excludeDates?.includes(day) || day < item.date || (item.until && day > item.until)) return false;
            if (day===item.date) return true;
            return item.repeat==='daily' || (item.repeat==='weekly' && new Date(dayAt(item.date)).getUTCDay()===weekday);
        }).map(item=>({...item,occurrence:day}));
    }).sort((a,b)=>(a.occurrence+a.time).localeCompare(b.occurrence+b.time));
}

export function checkPosition(position,station,now=Date.now(),radius=180) {
    const {latitude,longitude,accuracy} = position?.coords ?? {};
    if (![latitude,longitude,accuracy,position?.timestamp,station?.lat,station?.lon].every(Number.isFinite) ||
        Math.abs(latitude)>90 || Math.abs(longitude)>180 || accuracy<=0 ||
        position.timestamp>now+5000 || now-position.timestamp>120000) return 'invalid';
    if (accuracy>60) return 'accuracy';
    return distanceMeters(position,station)+accuracy<=radius ? 'verified' : 'distance';
}
/** Great-circle distance in metres between a device position and a station or place. */
export function distanceMeters(position,point) {
    const {latitude,longitude} = position?.coords ?? {};
    const rad = Math.PI/180;
    const a = Math.sin((latitude-point.lat)*rad/2)**2 +
        Math.cos(latitude*rad)*Math.cos(point.lat*rad)*Math.sin((longitude-point.lon)*rad/2)**2;
    return 6371000*2*Math.asin(Math.sqrt(Math.min(a,1)));
}
/** Plain-language distance: metres under 1 km, otherwise kilometres with one decimal. */
export function distanceText(metres) {
    return metres<1000 ? '約 '+Math.round(metres/10)*10+' 公尺' : '約 '+(metres/1000).toFixed(1)+' 公里';
}
export function collection(visits) {
    return new Set(visits.filter(v=>v.origin==='device' && v.kind==='visit').map(v=>v.station));
}
// Catalog ids of the phase-one Taoyuan places (assets/data/taoyuan-stories.json).
export const TY={rail:'tour-attraction_376430000a_001423',art77:'tour-attraction_376430000a_001424',jingfu:'tour-attraction_376430000a_000013',
    literature:'tycg-attraction-2396',zhongping:'tour-attraction_376430000a_000997',lijing:'tour-attraction_376430000a_001572',
    lixiao:'tour-attraction_376430000a_001571',river:'tour-attraction_376430000a_000602',neiliPark:'tycg-playground-16'};
export const taskRules = [
    {id:'new-station',label:'第一次造訪車站',target:1,kind:'unique',period:'once',requires:0,reward:'初站徽章'},
    {id:'district',label:'走訪鶯歌街區',target:1,kind:'district',period:'monthly',requires:0,reward:'街角徽章'},
    {id:'exhibition',label:'看一場展覽',target:1,kind:'exhibition',period:'monthly',requires:0,reward:'展覽徽章'},
    {id:'walk',label:'完成鶯歌散步路線',target:1,kind:'walk',period:'once',requires:0,reward:'散步徽章'},
    {id:'stamps',label:'收藏兩枚站點印章',target:2,kind:'stamps',period:'once',requires:1,reward:'集章徽章'},
    {id:'variety',label:'記錄兩類景點',target:2,kind:'variety',period:'monthly',requires:0,reward:'多樣探索徽章'},
    {id:'personal',label:'完成自己的探索目標',target:1,kind:'goal',period:'monthly',requires:0,reward:'自在探索徽章'}
];
export function taskProgress(records,month) {
    const live=records.filter(r=>r.origin!=='demo');
    const stamped=collection(live).size;
    return taskRules.map(rule=>{
        const relevant=rule.period==='monthly' ? live.filter(r=>r.date.startsWith(month)) : live;
        const unlocked=stamped>=rule.requires;
        const count={
            unique:()=>collection(relevant).size,stamps:()=>stamped,
            variety:()=>new Set(relevant.filter(r=>r.origin==='manual' && (r.kind==='exhibition'||r.kind==='walk'||r.kind==='district')).map(r=>r.kind)).size,
            district:()=>relevant.filter(r=>r.kind==='district' && r.station==='yingge').length,
        }[rule.kind];
        const progress = count ? count() : relevant.filter(r=>r.kind===rule.kind && (rule.kind!=='walk'||r.place==='yingge-walk')).length;
        return {...rule, progress:Math.min(rule.target,progress),unlocked,complete:unlocked&&progress>=rule.target};
    });
}
/** Faster than the high-speed rail since the last device check-in: the position is more likely wrong or simulated. */
export function impossibleMove(visits,station,now=Date.now()) {
    const last=visits.filter(row=>row.origin==='device'&&Date.parse(row.at)<=now).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
    const from=last&&stationById(last.station),to=stationById(station);
    if(!from||!to||from.id===to.id)return false;
    const meters=distanceMeters({coords:{latitude:from.lat,longitude:from.lon}},to);
    return meters>3000&&meters/Math.max(1,(now-Date.parse(last.at))/1000)>300/3.6;
}

export function newVisit(station,origin='device',now=Date.now()) {
    if(!stationById(station) || !['device','demo'].includes(origin)) throw new Error('打卡資料無效');
    return {id:newId(), station, place:'', kind:'visit', date:localDay(now), at:new Date(now).toISOString(), origin};
}

// Monthly rewards are computed from their earning period, so a new month cannot
// remove an earned badge while its source records are still available.
export function earnedBadges(records) {
    const months = [...new Set(records.filter(r=>r.origin!=='demo').map(r=>r.date.slice(0,7)))].sort();
    const once = taskProgress(records,months.at(-1) ?? localDay().slice(0,7))
        .filter(t=>t.period==='once'&&t.complete);
    const recurring = months.flatMap(month=>taskProgress(records,month)
        .filter(t=>t.period==='monthly'&&t.complete)
        .map(t=>({...t,earnedMonth:month})));
    return [...once,...recurring];
}
