import {accountRequest} from '../local/sync.js';
import {action,card,node} from '../local/ui.js';

const messages={expired:'連接逾時，請再試一次',cancelled:'已取消連接',failed:'Google 行事曆連接失敗，請稍後再試',
    denied:'沒有行事曆權限，請重新連接並在 Google 畫面勾選','other-account':'請選和登入 NODE 相同的 Google 帳號'};
const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});

/** Called only by a card that is on the page: at launch a page is drawn twice and the first one is thrown away. */
function connectResult(){
    const value=new URLSearchParams(location.search).get('calendar');
    if(value)history.replaceState(history.state,'',location.pathname+location.hash);
    return value;
}
export function googleCalendarCard(parent,ctx){
    const box=card(parent,'Google 行事曆','','cream account-sync');
    const {google}=ctx;
    let result;
    const clear=()=>box.querySelectorAll(':scope > :not(h3)').forEach(child=>child.remove());
    const note=(text,role)=>{const p=node('p',text,box);if(role)p.setAttribute('role',role);return p;};
    const small=text=>node('p',text,box,'node-note');
    const refresh=async()=>{clear();note('正在讀取行事曆…','status');await google.refresh();if(box.isConnected)draw(true);};
    const connect=label=>{
        small('只讀取未來 60 天、不修改，行程只存在這台裝置');
        action(box,label,()=>{location.href='/api/auth/google/calendar';});
    };
    function draw(connected){
        clear();
        const {state}=google;
        if(Object.hasOwn(messages,result??''))note(messages[result],'alert');
        if(state?.on&&!state.lost){
            if(google.error)note(google.error,'alert');
            note(state.at?'上次更新 '+clock.format(state.at)+'・'+state.count+' 筆':'開啟 NODE 時自動更新','status');
            if(state.complete===false)small('行程太多，後面的日期可能不完整');
            action(box,'立即更新',refresh);
            action(box,'中斷連接',async()=>{
                if(!confirm('會取消讀取權限，並移除這台裝置上的 Google 行程。確定嗎？'))return;
                try{await google.disconnect();ctx.redraw();}catch(error){ctx.showError(error.message);}
            },'node-text');
        }else if(state?.lost){
            note('權限已失效，Google 行程可能不是最新','alert');
            connect('重新連接');
            action(box,'移除 Google 行程',async()=>{await google.leave();ctx.redraw();},'node-text');
        }else if(connected){
            note('帳號已連接，這台裝置尚未啟用');
            action(box,'在這台裝置使用',refresh);
        }else connect('連接 Google 行事曆');
    }
    if(ctx.ui.demoWorkspace){note('請先離開示意工作區');return;}
    if(!navigator.onLine){google.state?draw():note('連接需要網路');return;}
    note('正在確認連接狀態…','status');
    accountRequest('session').then(async({available,user})=>{
        if(!box.isConnected)return;
        result=connectResult();
        if(!available||!user){
            clear();
            note(available?'請先用 Google 登入 NODE':'登入服務尚未設定，可改用 ICS 匯入');
            if(available)action(box,'前往登入',()=>ctx.go('local-account'));
            return;
        }
        if(result==='connected'){await refresh();return;}
        if(google.status==='busy')await google.refresh();
        if(google.state)draw();
        else draw((await accountRequest('calendar')).connected);
    }).catch(()=>{if(box.isConnected){clear();note('連不上 Google 行事曆，請稍後再試','alert');}});
}
