import {node,action} from '../local/ui.js';
let registration;
export function registerPwa(){
    if(!navigator.serviceWorker||!window.isSecureContext)return;
    navigator.serviceWorker.register('sw.js').then(value=>{registration=value;}).catch(()=>{});
}
export function appInstall(parent){
    node('p','可從瀏覽器的安裝功能或分享選單加入主畫面。離線可查看本機資料和已快取故事，交通與天氣時效需重新確認。',parent,'node-note');
    const status=node('p',null,parent,'node-note');status.setAttribute('role','status');
    action(parent,'檢查應用程式更新',async()=>{
        if(!registration){status.textContent='目前未啟用離線服務。';return;}
        status.textContent='檢查更新中…';
        try{
            await registration.update();
            if(!status.isConnected)return;
            const waiting=registration.waiting;
            status.textContent=waiting?'有新版可用。':'目前未確認有新版可用。';
            if(waiting)action(parent,'套用新版',()=>{
                navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
                waiting.postMessage('NODE_UPDATE');
            });
        }catch{status.textContent='暫時無法檢查更新，請確認網路。';}
    });
}
