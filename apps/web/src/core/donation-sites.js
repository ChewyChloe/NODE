// 桃園市固定捐血點（桃園市政府衛生局，data.gov.tw 76742，政府資料開放授權條款第 1 版）。
// 只比對時間，不判定捐血資格，也不推估排隊人數。沒寫星期的地點不會被當成「今天有開」。
import {openingStatus} from './opening-hours.js';
import {nodeApi} from './api.js';
export const DONATION_SOURCE={name:'桃園市政府衛生局「(桃園市)捐血中心固定捐血點」',url:'https://data.gov.tw/dataset/76742',checkedOn:'2026-12-22'};
const all=(slot,closed=[])=>Array.from({length:7},(_,day)=>closed.includes(day)?[]:[slot]);
export const DONATION_SITES=[
    {id:'taoyuan',name:'桃園捐血站',district:'桃園區',address:'桃園市桃園區文康街61號',phone:'03-3327651',hours:'08:00-17:00'},
    {id:'zhongli',name:'中壢捐血室',district:'中壢區',address:'桃園市中壢區中央東路88號16樓',phone:'03-4278452',hours:'09:00-17:30'},
    {id:'changgung',name:'長庚捐血室',district:'龜山區',address:'桃園市龜山區公西村復興街5號（林口長庚醫院醫學大樓地下1樓）',phone:'03-3960749',hours:'9:00-17:00（週日及國定假日不作業）',weekly:all([540,1020],[6])},
    {id:'longgang',name:'龍岡捐血室',district:'中壢區',address:'桃園市中壢區後寮一路188號',phone:'03-4668651',hours:'週一、二、四、五、六、日 09:00-17:00',weekly:all([540,1020],[2])},
    {id:'nanmen',name:'南門捐血室',district:'桃園區',address:'桃園市桃園區三民路三段182號3樓之1',phone:'03-3340979',hours:'08:00-16:00'}
];
const minute=60000;
const plain=text=>text.replace(/[：～~－]/g,char=>char==='：'?':':'-').replace(/（/g,'(').replace(/）/g,')').replaceAll('周','週').replace(/\s+/g,' ').trim();
/** Weekly hours only when the published text states the weekdays; anything else stays unknown instead of guessed. */
export function donationHours(text){
    const hours=plain(text);
    const match=/^(?:週([一二三四五六日](?:、[一二三四五六日])*) )?(\d{1,2}):(\d\d)-(\d{1,2}):(\d\d)(?: ?\(週([一二三四五六日])及國定假日不作業\))?$/.exec(hours);
    if(!match||!match[1]===!match[6])return {hours};
    const slot=[match[2]*60+ +match[3],match[4]*60+ +match[5]];
    if(slot[0]>=slot[1]||slot[1]>1440)return {hours};
    const named=[...'一二三四五六日'].map(day=>(match[1]??match[6]).includes(day));
    return {hours,weekly:named.map(on=>on===Boolean(match[1])?[slot]:[])};
}
/** The city's current open data list, or null when it cannot be read; the checked copy above is used then. */
export async function loadDonationSites(fetcher=nodeApi){
    try{
        const response=await fetcher('/api/donation-sites',{cache:'no-store',signal:AbortSignal.timeout(12000)});
        const body=response.ok?await response.json():null;
        if(body?.status!=='ok'||!Number.isFinite(body.retrievedAt)||!body.sites?.length)return null;
        return {retrievedAt:body.retrievedAt,sites:body.sites.map(row=>({id:row.name,name:row.name,address:row.address,phone:row.phone,
            district:/^桃園市(.{1,3}區)/.exec(row.address)?.[1]??'桃園市',...donationHours(row.hours)}))};
    }catch{return null;}
}
/** The blood centre's own list for one day. Its sessions may not be copied, so NODE opens the page instead. */
export const officialSessions=day=>'https://www.sc.blood.org.tw/xcevent?'+new URLSearchParams({DonationDateBegin:day.replaceAll('-','/'),DonationDateEnd:day.replaceAll('-','/')});
/**
 * Compare a site with a free window. `reserve` covers queueing, health check, donating and resting; travel is not included.
 * Returns {fits:true|false|null, text}; null means the published data cannot answer.
 */
export function donationFit(site,window,reserve,holiday=false){
    if(!Number.isFinite(window?.freeFrom)||!Number.isFinite(window?.deadline))return {fits:null,text:'設定下一個行程後，就能比對空檔'};
    if(holiday)return {fits:null,text:'國定假日是否作業請先電話確認'};
    if(!site.weekly)return {fits:null,text:'公開資料沒有註明星期，請先電話確認今天是否作業'};
    const dayStart=Date.parse(new Date(window.freeFrom).toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'})+'T00:00:00+08:00');
    const slots=site.weekly[(new Date(dayStart+12*3600000).getUTCDay()+6)%7];
    if(!slots.length)return {fits:false,text:'今天不作業'};
    const room=Math.max(...slots.map(([start,end])=>Math.min(window.deadline,dayStart+end*minute)-Math.max(window.freeFrom,dayStart+start*minute)));
    const left=Math.floor(room/minute);
    return left>=reserve?{fits:true,text:'作業時間內有 '+left+' 分鐘空檔，還要再扣掉來回交通'}:
        {fits:false,text:left>0?'空檔只有 '+left+' 分鐘，不夠預留的 '+reserve+' 分鐘':'空檔不在作業時間內'};
}
export const donationState=(site,now,holiday)=>openingStatus(site,now,holiday);
