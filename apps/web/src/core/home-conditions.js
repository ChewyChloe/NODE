// 首頁「天氣／交通狀態」：讀 worker 的 /api/station-status（TDX 台鐵即時看板 + Open-Meteo）。
// 只顯示新鮮且通過檢查的觀測值；其餘一律「待確認」，不猜、不補。
import {nodeApi} from './api.js';

const RAIL_MAX_AGE=180000;     // 看板資料超過 3 分鐘視為過期
const WEATHER_MAX_AGE=2700000; // 天氣觀測超過 45 分鐘視為過期
const RAIN=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);
const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});
const PENDING='待確認';

function sky(code,rainMm){
    if(rainMm>0||RAIN.has(code))return '有雨';
    if(code===0)return '晴';
    if([1,2,3].includes(code))return '多雲';
    if([45,48].includes(code))return '有霧';
    return '';
}

/** 把 worker 回應轉成兩顆按鈕的文字與說明。純函式，方便測試。 */
export function conditionText(body,now){
    const out={weather:{label:PENDING,detail:'暫時讀不到天氣資料。'},rail:{label:PENDING,detail:'暫時讀不到即時交通資料。'}};
    const w=body?.weather;
    const observed=Date.parse((w?.observationTime??'')+(w?.observationTime?.length===16?':00':'')+'+08:00');
    if(w?.status==='ok'&&Number.isFinite(w.temperature)&&Number.isFinite(observed)&&now-observed>=-900000&&now-observed<WEATHER_MAX_AGE){
        const kind=sky(w.weatherCode,w.precipitation);
        out.weather={label:Math.round(w.temperature)+'°C'+(kind?' '+kind:''),
            detail:'現在 '+Math.round(w.temperature)+'°C'+(kind?' '+kind:'')+'（'+clock.format(observed)+' 的資料，來源 Open-Meteo）'};
    }
    const r=body?.rail;
    const name=body?.name??'車站';
    if(r?.status==='ok'&&Number.isFinite(r.sourceUpdated)&&now-r.sourceUpdated>=-60000&&now-r.sourceUpdated<RAIL_MAX_AGE&&
        [r.trains,r.delayed,r.cancelled,r.maxDelayMinutes].every(Number.isInteger)){
        const label=r.cancelled>0?'有班次停駛':r.delayed>0?'誤點 '+r.maxDelayMinutes+' 分':r.trains>0?'準點':'無即將到站';
        const summary=r.trains===0?'看板上目前沒有即將進站的列車':
            '接下來 '+r.trains+' 班列車'+(r.cancelled?'，'+r.cancelled+' 班停駛':'')+(r.delayed?'，'+r.delayed+' 班誤點，最多 '+r.maxDelayMinutes+' 分鐘':'')+
            (!r.cancelled&&!r.delayed?'都準點':'');
        out.rail={label,detail:name+summary+'（'+clock.format(r.sourceUpdated)+' 臺鐵即時看板）'};
    }else if(r?.status==='stale')out.rail.detail=name+'的即時看板資料太舊了，先不顯示。';
    else if(r?.status==='not-configured')out.rail.detail='即時交通資料還沒接上。';
    return out;
}

let last=null;
/** 點按鈕時顯示的說明。 */
export function conditionsMessage(){
    const text=last??conditionText(null,Date.now());
    return text.weather.detail+'\n'+text.rail.detail+'\n搭車前請以臺鐵官方公告為準。';
}

/** 填入首頁兩顆按鈕；失敗就保持「待確認」。 */
export function fillConditions(parent,station='taoyuan'){
    const slots={weather:parent.querySelector('[data-condition=weather]'),rail:parent.querySelector('[data-condition=rail]')};
    if(!slots.weather||!slots.rail||!navigator.onLine)return;
    nodeApi('/api/station-status?'+new URLSearchParams({station}),{cache:'no-store',signal:AbortSignal.timeout(8000)})
        .then(response=>response.ok?response.json():null)
        .then(body=>{
            last=conditionText(body,Date.now());
            if(!slots.weather.isConnected)return;
            slots.weather.textContent=last.weather.label;
            slots.rail.textContent=last.rail.label;
        })
        .catch(()=>{});
}
