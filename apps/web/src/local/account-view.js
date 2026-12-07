import {node,field,formFor} from './ui.js';

async function accountRequest(route,body){
    const options={cache:'no-store',credentials:'same-origin'};
    if(body!==undefined)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json','X-Node-Account':'1'},body:JSON.stringify(body)});
    const response=await fetch('/api/account/'+route,options);
    if(!response.ok){
        const message={401:'帳號或密碼不正確。',429:'嘗試次數過多，請稍後再試。',503:'登入服務尚未設定。'};
        throw new Error(message[response.status]??'此版本尚無登入服務。');
    }
    return response.json();
}

export function accountView(parent,ctx){
    const status=node('p','正在確認登入狀態…',parent,'node-note');
    status.setAttribute('role','status');
    node('p','行事曆、打卡和繪本目前保存在這台裝置。登入或登出都不會移除本機紀錄。',parent,'node-note');
    node('a','隱私與使用條款',parent,'node-text').href='#local-privacy';
    if(ctx.ui.demoWorkspace){status.textContent='請先離開示意工作區。';return;}
    if(!navigator.onLine||!window.isSecureContext||!document.body.hasAttribute('data-planning')){
        status.textContent='此版本可繼續使用本機紀錄。登入需要連上 NODE 安全伺服器。';
        return;
    }
    accountRequest('session').then(session=>{
        if(!status.isConnected)return;
        if(!session.available){status.textContent='登入服務尚未設定。';return;}
        if(session.user){
            status.textContent='已登入 '+session.user;
            const {finish}=formFor(parent,'登出',async()=>{
                await accountRequest('logout',{});
                ctx.redraw();
            });
            finish();
            return;
        }
        status.textContent='使用測試帳號登入。';
        const {form,finish}=formFor(parent,'登入',async values=>{
            await accountRequest('login',{username:values.get('username'),password:values.get('password')});
            ctx.redraw();
        });
        field(form,'帳號','username',{required:true,max:80}).autocomplete='username';
        field(form,'密碼','password',{type:'password',required:true,max:256}).autocomplete='current-password';
        finish();
    }).catch(()=>{if(status.isConnected)status.textContent='無法連線至登入服務，本機紀錄仍可使用。';});
}
