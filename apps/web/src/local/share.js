import {renderTestShare} from '../core/share-test-renderer.js';
import {loadPlaceData} from '../repository.js';
import {cityObjects} from '../core/heritage.js';
import {collection,stations,stationById,localDay,taskProgress} from './domain.js';
import {node,action,field,download} from './ui.js';

export const shareKinds=[
    ['station','站點探索紀念卡'],['stamp','地方印章收藏卡'],['today','今日旅程回顧'],
    ['month','本月探索紀錄'],['task','任務完成紀念卡'],['map','個人探索地圖'],['city','我的小城市'],['journal','照片日誌紀念卡']
];
function shareContent(kind,data,stationId,entry,objects) {
    const station=stationById(stationId);
    const day=localDay();
    const month=day.slice(0,7);
    const count=collection(data.visits);
    const desc={
        station:[station.name,count.has(station.id)?'在這一站留下了足跡':'把下一站留給自己'],
        stamp:[station.name,count.has(station.id)?'已收集站點印章':'這枚印章等你來'],
        today:['今天的探索',data.visits.filter(v=>v.date===day).length+' 筆探索紀錄'],
        month:[month,data.visits.filter(v=>v.date.startsWith(month)).length+' 筆探索紀錄'],
        task:['慢慢走也算前進',taskProgress(data.visits,month).filter(x=>x.complete).length+' 個已完成任務'],
        map:['沿線足跡',count.size+' 個已打卡站點'],city:['地方收藏',objects.filter(o=>o.unlocked).length+' 件已收藏'],journal:entry?.journeyId?[stationById(entry.station)?.name??'旅行回憶','留下一筆探索紀錄']:['散步相片','一張照片的旅程']
    }[kind];
    return {desc,count};
}
export async function drawShare(canvas,kind,format,data,stationId,privatePhoto,entry) {
    canvas.width=1080;canvas.height=format==='story'?1920:1080;
    const catalog=kind==='city'?await loadPlaceData().catch(()=>null):null;
    const objects=kind==='city'?cityObjects(data,catalog):[];
    const {desc,count}=shareContent(kind,data,stationId,entry,objects);
    await renderTestShare(canvas,kind,shareKinds.find(([id])=>id===kind)[1],desc,count,objects,privatePhoto,{stationId,day:localDay()});
}

function png(canvas) {return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('無法輸出圖片')),'image/png'));}
export function share(parent,ctx) {
    action(parent,'製作 IG 限動：我的探索路徑',()=>ctx.go('local-story'));
    const fields=node('div',null,parent,'node-form');
    const type=field(fields,'圖片主題','shareKind',{options:shareKinds,value:ctx.ui.shareTheme??'station'});
    const format=field(fields,'圖片尺寸','shareFormat',{options:[['story','限時動態 1080 × 1920'],['square','正方形 1080 × 1080']],value:'story'});
    const station=field(fields,'站點','shareStation',{options:stations.map(s=>[s.id,s.name]),value:'yingge'});
    const selected=ctx.data.entries.find(row=>row.id===ctx.ui.shareEntry);
    const privatePhoto=selected?.photo;
    const consent=field(fields,'同意將所選照片放入公開分享圖片','photoConsent',{type:'checkbox'});
    const canvas=node('canvas',null,parent,'node-share-canvas');canvas.setAttribute('aria-label','分享圖片預覽');
    const status=node('p',null,parent,'node-note');status.setAttribute('role','status');
    const preview=node('div',null,parent,'share-preview');fields.before(preview);preview.append(canvas,status);
    let blob = null;
    let revision = 0;
    const save = action(parent,'儲存 PNG',async()=>{
        if(!blob)return;
        try{
            if(window.nodeNative)await window.nodeNative.shareFile(blob,'node-'+type.value+'.png','儲存節點紀念卡');
            else download(blob,'node-'+type.value+'.png');
            status.textContent='PNG 已產生。';
        }catch{status.textContent='未完成儲存。';}
    });
    const native = action(parent,'透過裝置分享',async()=>{
        if(!blob)return;
        try{
            if(window.nodeNative){
                await window.nodeNative.shareFile(blob,'node-share.png','節點探索紀念');
                return;
            }
            const file=new File([blob],'node-share.png',{type:'image/png'});
            if(!navigator.canShare?.({files:[file]})){status.textContent='此裝置不支援檔案分享，請使用儲存 PNG。';return;}
            await navigator.share({files:[file],title:'節點探索紀念'});
        }catch(error){status.textContent=error.name==='AbortError'?'已取消分享。':'原生分享未完成，可使用儲存 PNG。';}
    },'node-text');
    async function update(){
        const token=++revision;
        blob=null;
        save.disabled=native.disabled=true;
        status.textContent='正在準備圖片…';
        try{
            consent.parentElement.hidden=type.value!=='journal';
            const frame=document.createElement('canvas');
            await drawShare(frame,type.value,format.value,ctx.data,station.value,consent.checked?privatePhoto:null,selected);
            const result=await png(frame);
            if(token===revision){
                canvas.width=frame.width;canvas.height=frame.height;
                canvas.getContext('2d').drawImage(frame,0,0);
                blob=result;
                save.disabled=native.disabled=false;
                status.textContent=type.value==='journal'&&consent.checked&&privatePhoto?'輸出包含你選取的照片，請確認照片中無敏感資訊。':'不包含照片、私人行事曆或即時位置。';
            }
        }catch{
            if(token===revision)status.textContent='圖片輸出失敗，請切換尺寸再試。';
        }
    }
    [type,format,station].forEach(el=>el.addEventListener('change',update));
    consent.addEventListener('change',update);
    update();
}
