import {action,card,node} from './ui.js';
import {accountRequest} from './sync.js';

const loginMessages={expired:'登入逾時，請再試一次。',cancelled:'已取消登入。',failed:'Google 登入沒有完成，請稍後再試。'};
const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});

/** Reads the result Google's return trip left in the address, then cleans the address. Only for a page still shown:
 *  at launch it is drawn twice and the first one is thrown away. */
function loginResult(){
    const reason=new URLSearchParams(location.search).get('login');
    if(reason)history.replaceState(history.state,'',location.pathname+location.hash);
    return Object.hasOwn(loginMessages,reason??'')?loginMessages[reason]:'';
}

function signedOut(parent,ctx){
    const box=card(parent,'用 Google 登入','不登入也能使用全部本機功能。登入後可以把紀錄同步到其他裝置。','purple');
    node('p','NODE 只取得 Google 提供的帳號識別碼和名稱，不會取得電子郵件或密碼。',box,'node-note');
    action(box,'使用 Google 登入',()=>{location.href='/api/auth/google/start';});
}

function syncCard(parent,ctx,user){
    const box=card(parent,'同步紀錄','','cream account-sync');
    const {sync}=ctx;
    const draw=()=>{
        if(!box.isConnected){stop();return;}
        box.querySelectorAll(':scope > :not(h3)').forEach(child=>child.remove());
        const note=text=>node('p',text,box);
        const run=choice=>sync.run(user.id,choice);
        const mine=sync.state?.user===user.id;
        if(sync.status==='busy'){note('正在同步…').setAttribute('role','status');return;}
        if(sync.status==='ask'){
            note('這台裝置和帳號裡都有不同的紀錄，請選擇要怎麼處理。').setAttribute('role','alert');
            action(box,'兩邊都保留',()=>run('both'));
            action(box,'只用這台裝置的紀錄',()=>{if(confirm('帳號裡的紀錄會被這台裝置的取代，確定嗎？'))run('local');},'node-text');
            action(box,'只用帳號裡的紀錄',()=>{if(confirm('這台裝置的紀錄會被帳號裡的取代，確定嗎？'))run('cloud');},'node-text');
            node('p','同一筆紀錄兩邊都改過時，會保留這台裝置的版本。在其中一台刪除過的紀錄可能會再出現。',box,'node-note');
            return;
        }
        if(sync.error)note(sync.error).setAttribute('role','alert');
        if(!mine){
            note('開始後，行程、行事曆、收藏、打卡、日誌文字和偏好會存到 NODE 的雲端資料庫。照片和頭像不會上傳。');
            action(box,'開始同步',()=>run());
            return;
        }
        note('已開啟自動同步。上次同步：'+clock.format(sync.state.at)).setAttribute('role','status');
        node('p','有變更時會自動上傳；打開或回到 NODE 時，會自動取得其他裝置的紀錄。',box,'node-note');
        action(box,'立即同步',()=>run());
        action(box,'停止同步，保留雲端紀錄',()=>sync.forget(),'node-text');
        action(box,'停止同步並刪除雲端紀錄',async()=>{
            if(!confirm('帳號裡的紀錄會刪除，這台裝置的紀錄會保留。確定嗎？'))return;
            try{await sync.removeCloud();}catch(error){ctx.showError(error.message);}
        },'node-text');
    };
    const stop=sync.watch(draw);
    draw();
}

function signedIn(parent,ctx,user){
    const who=card(parent,user.name,'已用 Google 登入。','purple');
    action(who,'登出',async()=>{
        try{await accountRequest('logout',{method:'POST'});ctx.sync.forget();await ctx.google.leave();ctx.redraw();}catch(error){ctx.showError(error.message);}
    });
    node('p','登出後，這台裝置上的紀錄仍會保留，從 Google 行事曆讀取的行程會移除。',who,'node-note');
    syncCard(parent,ctx,user);
    const danger=card(parent,'刪除帳號','會刪除 NODE 帳號、雲端紀錄和 Google 行事曆權限，並登出所有裝置。這台裝置上的紀錄會保留。');
    action(danger,'刪除帳號',async()=>{
        if(!confirm('帳號和雲端紀錄刪除後無法復原。確定要刪除嗎？'))return;
        try{await accountRequest('delete',{method:'POST'});ctx.sync.forget();await ctx.google.leave();ctx.redraw();}catch(error){ctx.showError(error.message);}
    },'node-text');
}

export function accountView(parent,ctx){
    const status=node('p','正在確認登入狀態…',parent,'node-note');
    status.setAttribute('role','status');
    const content=node('div',null,parent);
    node('a','隱私與使用條款',parent,'node-text').href='#local-privacy';
    if(ctx.ui.demoWorkspace){status.textContent='請先離開示意工作區。';return;}
    if(!navigator.onLine||!window.isSecureContext){status.textContent='登入需要網路連線，本機紀錄仍可使用。';return;}
    accountRequest('session').then(({available,user})=>{
        if(!status.isConnected)return;
        const result=loginResult();
        if(!available){status.textContent='登入服務尚未設定，本機紀錄仍可使用。';return;}
        status.textContent=user?'':result;
        status.hidden=!status.textContent;
        (user?signedIn:signedOut)(content,ctx,user);
    }).catch(()=>{if(status.isConnected)status.textContent='無法連線至登入服務，本機紀錄仍可使用。';});
}
