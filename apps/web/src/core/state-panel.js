import {canUseArtwork} from './location-assets.js';
import {node,action} from '../local/ui.js';

export const stateCopy={
    empty_search:['這附近好像沒有找到符合的地方。','沒有符合的站點或活動，試試不同關鍵字。'],
    error:['資料暫時載入不了。','無法載入資料。請重新載入或稍後再試。'],
    loading:['正在載入資料…',''],
    success:['操作已完成。',''],
    location_permission:['要從哪裡開始探索呢？','選好站點後，按打卡時才會取得一次定位，用來確認你在站點附近。'],
    offline:['現在沒有網路連線。','目前離線，仍可使用本機收藏、護照和已載入的示意資料。交通與天氣的最新狀態待確認。'],
    empty_history:['你的第一個節點還在等你。','還沒有符合的正式紀錄。'],
    empty_favorites:['把想去的地方收在這裡。','從探索頁開始瀏覽地點。'],
    notification_disabled:['通知尚未開啟。','允許通知後才可接收裝置支援的行程提醒。你可以稍後再決定。'],
    transit_alert:['交通狀態待確認','目前沒有完整且有效的交通資料。'],
    weather_alert:['請留意天氣變化',''],
    app_update:['有新版可用','']
};
export const businessStates={
    insufficient_time:{type:'empty_search',art:'MISSING_ASSET',title:'剩餘時間不足'},
    no_deadline_match:{type:'empty_search',art:'MISSING_ASSET',title:'找不到符合抵達期限的探索方案'},
    venue_closed:{type:'error',art:'MISSING_ASSET',title:'景點目前休息或停業'},
    missed_train:{type:'transit_alert',art:'transit_alert',title:'錯過原定列車'},
    overrun:{type:'transit_alert',art:'transit_alert',title:'行程即將超時'},
    replanning:{type:'loading',art:'loading',title:'正在更新行程規劃…'},
    missing_transit:{type:'transit_alert',art:'transit_alert',title:'交通狀態待確認'},
    gps_accuracy:{type:'location_permission',art:'MISSING_ASSET',title:'定位精確度不足'},
    checkin_failed:{type:'error',art:'error',title:'尚未完成打卡'},
    camera_denied:{type:'location_permission',art:'MISSING_ASSET',title:'相機權限未開啟'},
    event_unavailable:{type:'error',art:'MISSING_ASSET',title:'活動已取消或過期'},
    ai_unavailable:{type:'error',art:'MISSING_ASSET',title:'AI 服務暫時不可用'}
};
export function resolveStateArtwork(manifest,type,variant,{preview=false}={}){
    const selected=variant??manifest.preferredVariants?.[type]??'v1';
    const asset=manifest.assets.find(row=>row.stateType===type&&row.variant===selected);
    return asset&&canUseArtwork(asset,preview)&&(preview||!['NEEDS_CONFIRMATION','DO_NOT_USE'].includes(asset.semantic))?asset:null;
}
export function statePanel(parent,{type,title,description,mode='section',severity='info',art,actions=[],details=[]}){
    const defaults=stateCopy[type]??stateCopy.error;
    const panel=node('section',null,parent,'node-state-panel');
    panel.dataset.presentation=mode;panel.dataset.state=type;panel.dataset.severity=severity;
    const urgent=severity==='critical'||type==='error';
    panel.setAttribute('role',urgent?'alert':'status');
    if(type==='loading')panel.setAttribute('aria-busy','true');
    if(art&&mode!=='toast'&&!urgent){
        const image=node('img',null,panel);image.src=art.src;image.alt=art.alt??'';
    }
    const body=node('div',null,panel);
    node(mode==='full'?'h2':'strong',title??defaults[0],body);
    const copy=description??defaults[1];
    if(copy)node('p',copy,body);
    if(details.length){
        const list=node('dl',null,body);
        for(const [label,value] of details){
            node('dt',label,list);node('dd',value,list);
        }
    }
    if(actions.length){
        const controls=node('div',null,body,'node-state-actions');
        for(const item of actions)action(controls,item.label,item.run,item.primary?'node-action':'node-text');
    }
    return panel;
}

export async function withStateTimeout(work,{timeout=10000}={}){
    const controller=new AbortController();
    let timer;
    try {
        return await Promise.race([
            Promise.resolve().then(()=>work(controller.signal)),
            new Promise((_,reject)=>{
                timer=setTimeout(()=>{reject(new Error('操作逾時'));controller.abort();},timeout);
            })
        ]);
    } finally {clearTimeout(timer);}
}
