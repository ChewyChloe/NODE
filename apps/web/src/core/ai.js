// Client side of the AI endpoints. Nothing is sent until the person allows it for this session,
// and every result is shown as a draft to check, never as a verified fact.
import {nodeApi} from './api.js';
import {node} from '../local/ui.js';

let consent=false;
let status=null;
const listeners=new Set();

/** Whether the server has a model configured. Cached for the session; failures count as unavailable. */
export function aiAvailable(){
    if(!navigator.onLine)return Promise.resolve(false);
    status??=nodeApi('/api/companion/status',{cache:'no-store',signal:AbortSignal.timeout(3000)})
        .then(response=>response.ok?response.json():null)
        .then(body=>body?.available===true)
        .catch(()=>{status=null;return false;});
    return status;
}
export const aiConsent=()=>consent;
export function setAiConsent(value){
    consent=Boolean(value);
    for(const listener of listeners)listener(consent);
}

const messages={
    'consent-required':'請先允許這次使用 AI。','rate-limited':'AI 請求太頻繁，請稍後再試。',
    'unsupported-claim':'AI 的說法超出原始資料，已捨棄。','refused':'AI 無法處理這份內容。',
    'image-required':'請先選擇圖片。','too-large':'內容太大，請縮小圖片或文字。'
};
export async function aiRequest(path,body){
    if(!consent)throw new Error(messages['consent-required']);
    let response;
    try{
        response=await nodeApi(path,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(25000),
            headers:{'Content-Type':'application/json','X-Node-AI':'1'},body:JSON.stringify({...body,consent:true})});
    }catch{throw new Error('AI 暫時無法連線，請稍後再試。');}
    const result=await response.json().catch(()=>null);
    if(!response.ok)throw new Error(messages[result?.error]??'AI 暫時不可用，原本的功能仍可使用。');
    return result;
}

/**
 * Adds an AI area: a session consent switch and the given buttons, hidden when no model is configured.
 * `build(area)` receives the area once the server confirms a model is available.
 */
export function aiPanel(parent,title,build){
    const area=node('div',null,parent,'node-ai');
    area.hidden=true;
    aiAvailable().then(available=>{
        if(!available||!area.isConnected)return;
        area.hidden=false;
        node('p',title,area,'node-ai-title');
        const label=node('label',null,area,'node-field node-ai-consent');
        const box=node('input',null,label);box.type='checkbox';box.name='aiConsent';box.checked=consent;
        node('span','允許這次使用 AI（Claude）處理我送出的內容',label);
        node('small','只在這次開啟 App 期間有效；送出的文字或圖片會傳給 Anthropic 處理，不會存成節點的公開資料。結果只是草稿，請自己核對。',area,'node-field-hint');
        const tools=node('div',null,area,'node-ai-tools');
        const sync=()=>{for(const button of tools.querySelectorAll('button'))button.disabled=!consent;};
        box.addEventListener('change',()=>setAiConsent(box.checked));
        const listener=value=>{if(!area.isConnected){listeners.delete(listener);return;}box.checked=value;sync();};
        listeners.add(listener);
        build(tools);
        sync();
    });
    return area;
}

/** Runs one AI action with a busy state and a status line. */
export async function runAi(button,status,task){
    button.disabled=true;
    const label=button.textContent;
    button.textContent='AI 處理中…';
    status.textContent='';
    try{await task();}
    catch(error){status.textContent=error.message;}
    finally{button.textContent=label;button.disabled=!consent;}
}
