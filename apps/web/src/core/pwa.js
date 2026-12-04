import {node,action,download} from '../local/ui.js';
let registration;
const failures={script:0,rejection:0,offline:0,worker:0};
function count(key){failures[key]=Math.min(999,failures[key]+1);}
if(document.body.hasAttribute('data-private-preview')){
    window.addEventListener('error',()=>count('script'));
    window.addEventListener('unhandledrejection',()=>count('rejection'));
    window.addEventListener('offline',()=>count('offline'));
}
export function registerPwa(){
    if(window.nodeNative||!navigator.serviceWorker||!window.isSecureContext)return;
    navigator.serviceWorker.register('sw.js').then(value=>{registration=value;}).catch(()=>count('worker'));
}
export function appInstall(parent){
    if(window.nodeNative){
        node('p','已安裝節點。交通守護需在前景重新核對，鎖定後可測試裝置本機通知。',parent,'node-note');
        const status=node('p',null,parent,'node-note');
        status.setAttribute('role','status');
        action(parent,'15 秒後測試通知',async()=>{
            try{
                status.textContent=await window.nodeNative.testNotification()?'測試已排程，可鎖定螢幕檢查。':'未開啟通知權限。';
            }catch{status.textContent='裝置未能排程通知。';}
        });
        return;
    }
    node('p','可從瀏覽器的安裝功能或分享選單加入主畫面。離線可查看本機資料和已快取故事，交通與天氣時效需重新確認。',parent,'node-note');
    const version=document.body.dataset.privatePreview;
    if(version){
        node('p','私人測試版 '+version',parent,'node-note');
        action(parent,'匯出測試診斷',()=>{
            const report={version,online:navigator.onLine,secureContext:window.isSecureContext,
                offlineShell:Boolean(navigator.serviceWorker?.controller),failures:{...failures}};
            download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'node-diagnostics.json');
        },'node-text');
    }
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
