import {statePanel,stateCopy,businessStates,resolveStateArtwork,withStateTimeout} from '../../apps/web/src/core/state-panel.js';

const el=id=>document.getElementById(id);
const response=await fetch('manifest.json');
if(!response.ok)throw new Error('素材索引無法載入');
const manifest=await response.json();
const type=el('type'),variant=el('variant');
for(const row of manifest.assets.filter(row=>row.variant==='v1'))type.add(new Option(row.name,row.stateType));
for(const row of Object.values(businessStates)){
    const item=document.createElement('li');
    item.textContent=row.title+' · '+(row.art==='MISSING_ASSET'?row.art:'候選 '+row.art+'；待核准');
    el('missing').append(item);
}
function assetFor(state){return resolveStateArtwork(manifest,state,variant.value,{preview:true});}
function render(){
    const asset=assetFor(type.value);
    const mode=el('mode').value;
    const modal=el('modal');
    const img=el('asset-image');
    img.src=asset.src;img.alt=asset.name;img.width=Number(el('size').value);
    el('stage').dataset.bg=el('bg').value;
    document.body.style.setProperty('--state-art-size',el('size').value+'px');
    el('meta').textContent=[asset.id,asset.resolution.join(' × ')+' px',asset.visualReview,asset.note].filter(Boolean).join(' · ');
    el('layout').replaceChildren();el('modal-body').replaceChildren();
    if(modal.open)modal.close();
    statePanel(mode==='modal'?el('modal-body'):el('layout'),{
        type:type.value,mode,art:{src:asset.src},description:type.value==='app_update'?'版型演示，目前未檢查正式版本。':undefined
    });
    if(mode==='modal')modal.showModal();
}
for(const id of ['type','variant','mode','bg','size'])el(id).addEventListener('change',render);
function event(state,options){
    const host=el('events');host.replaceChildren();
    const asset=assetFor(state);
    statePanel(host,{type:state,art:{src:asset.src},...options});
}
let revision=0;
async function attempt(work,options={}){
    const current=++revision;
    event('loading',{title:'正在處理測試作業…'});
    try{
        const message=await withStateTimeout(work,options);
        if(current===revision)event('success',{title:message,mode:'toast'});
    }catch(error){
        if(current!==revision)return;
        const denied=error.code===1||error.name==='NotAllowedError';
        event(denied?'location_permission':'error',{
            description:denied?'定位權限遭拒，可手動選擇站點。':error.message,
            actions:denied?[{label:'手動選擇站點',run:()=>el('station').focus()}]:
                [{label:'重試',run:()=>attempt(work,options)}]
        });
    }
}
el('success').addEventListener('click',()=>attempt(()=>{
    sessionStorage.setItem('node.statePlayground.test',String(Date.now()));
    return '測試紀錄已儲存。';
}));
el('failure').addEventListener('click',()=>attempt(async signal=>{
    const missing=await fetch('intentional-missing-state-test.json',{signal});
    if(!missing.ok)throw new Error('測試檔無法讀取（HTTP '+missing.status+'）');
    return '測試檔已讀取。';
}));
el('timeout').addEventListener('click',()=>attempt(()=>new Promise(()=>{}),{timeout:500}));
el('geo').addEventListener('click',()=>attempt(()=>new Promise((resolve,reject)=>{
    if(!navigator.geolocation){reject(new Error('此瀏覽器無法取得定位。'));return;}
    navigator.geolocation.getCurrentPosition(()=>resolve('已收到測試定位，未保存座標。'),reject,{timeout:8500});
})));
render();
