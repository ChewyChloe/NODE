import {renderTestShare} from '../core/share-test-renderer.js';
import {loadPlaceData} from '../repository.js';
import {cityObjects} from '../core/heritage.js';
import {collection,stations,stationById,placeById,localDay,taskProgress} from './domain.js';
import {node,action,field,download,sheetRow} from './ui.js';
import {linkRow} from '../core/place-ui.js';
import {svg as uiIcon} from '../share/story-editor.js';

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
        month:[month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月',data.visits.filter(v=>v.date.startsWith(month)).length+' 筆探索紀錄'],
        task:['慢慢走也算前進',taskProgress(data.visits,month).filter(x=>x.complete).length+' 個已完成任務'],
        map:['沿線足跡',count.size+' 個已打卡站點'],city:['地方收藏',objects.filter(o=>o.unlocked).length+' 件已收藏'],journal:entry?.journeyId?[stationById(entry.station)?.name??'旅行回憶','留下一筆探索紀錄']:['散步相片','一張照片的旅程']
    }[kind];
    const headline={station:station.name.replace('車站',''),stamp:station.name.replace('車站',''),today:'今日',month:Number(month.slice(5))+'月',
        task:'任務',map:'沿線',city:'小城',journal:'日誌'}[kind];
    return {desc,count,headline,lines:shareLines(kind,data,stationId,entry,count,day,month),frames:shareFrames(kind,data,stationId,entry,count,day,month)};
}
// Typewriter lines for the poster: date, place, how it was recorded. Only real records.
const dotDate=date=>date?date.replaceAll('-','.'):'';
function shareLines(kind,data,stationId,entry,count,day,month){
    const live=data.visits.filter(v=>v.origin!=='demo').sort((a,b)=>(b.at??b.date).localeCompare(a.at??a.date));
    const row=v=>[dotDate(v.date),placeById(v.place)?.name??stationById(v.station)?.name??'',v.origin==='device'?'定位打卡':'自行記錄'];
    if(kind==='station'||kind==='stamp')return live.filter(v=>v.station===stationId).slice(0,6).map(row);
    if(kind==='today')return live.filter(v=>v.date===day).slice(0,6).map(row);
    if(kind==='month')return live.filter(v=>v.date.startsWith(month)).slice(0,6).map(row);
    if(kind==='map')return stations.map(s=>{const last=live.find(v=>v.station===s.id&&v.origin==='device'&&v.kind==='visit');return [last?dotDate(last.date):'—',s.name,count.has(s.id)?'已打卡':'未打卡'];});
    if(kind==='task')return taskProgress(data.visits,month).filter(x=>x.complete).slice(0,6).map(t=>[month.replace('-','.'),t.reward,t.label]);
    if(kind==='journal'&&entry)return [[dotDate(entry.date),stationById(entry.station)?.name??'','照片日誌']];
    return [];
}
// Retro-style recap: one Polaroid per real record (newest first, at most three).
// A frame only names a place and date that exist in the user's own data.
const placeScene={ceramics:'culture/pottery_workshop_v1','yingge-walk':'culture/historic_street_v1'};
const stationScene={yingge:'culture/pottery_workshop_v1',taipei:'railway/urban_rail_v2',zhongli:'railway/station_exterior_v2'};
const shortDate=date=>date?Number(date.slice(5,7))+'/'+Number(date.slice(8,10)):'';
function visitFrame(row){
    const name=placeById(row.place)?.name??stationById(row.station)?.name??'探索紀錄';
    return {scene:placeScene[row.place]??stationScene[row.station],caption:name,note:shortDate(row.date)+(row.origin==='device'?'':'・自行記錄')};
}
function shareFrames(kind,data,stationId,entry,count,day,month){
    const live=data.visits.filter(v=>v.origin!=='demo').sort((a,b)=>(b.at??b.date).localeCompare(a.at??a.date));
    const recent=rows=>{
        const seen=new Set();
        return rows.filter(row=>{const key=row.place||row.station;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,3).map(visitFrame);
    };
    if(kind==='station'||kind==='stamp'){
        const last=live.find(v=>v.station===stationId&&v.origin==='device'&&v.kind==='visit');
        return [{scene:stationScene[stationId],caption:stationById(stationId)?.name,note:last?shortDate(last.date)+' 打卡':'尚未打卡',stamp:stationId,got:count.has(stationId)}];
    }
    if(kind==='today'||kind==='month'){
        const rows=recent(live.filter(v=>kind==='today'?v.date===day:v.date.startsWith(month)));
        return rows.length?rows:[{scene:'railway/train_window_v1',caption:kind==='today'?'今天還沒有紀錄':'這個月還沒有紀錄',note:''}];
    }
    if(kind==='map')return [...stations].reverse().map(row=>({scene:stationScene[row.id],caption:row.name,note:count.has(row.id)?'已打卡':'未打卡',dim:!count.has(row.id)}));
    if(kind==='task'){
        const done=taskProgress(data.visits,month).filter(x=>x.complete).slice(0,3);
        return done.length?done.map(task=>({scene:'culture/historic_street_v1',caption:task.reward,note:task.label})):[{scene:'culture/historic_street_v1',caption:'本月還沒有完成任務',note:''}];
    }
    if(kind==='city')return [{scene:'nature/urban_park_v2',caption:'我的小城市',note:''}];
    if(kind==='journal'){
        const where=entry?stationById(entry.station)?.name:'';
        return [{scene:'nature/riverside_v1',photo:true,caption:where||'照片日誌',note:shortDate(entry?.date)}];
    }
    return [];
}
export async function drawShare(canvas,kind,format,data,stationId,privatePhoto,entry) {
    canvas.width=1080;canvas.height=format==='story'?1920:1080;
    const catalog=kind==='city'?await loadPlaceData().catch(()=>null):null;
    const objects=kind==='city'?cityObjects(data,catalog):[];
    const {desc,count,frames,headline,lines}=shareContent(kind,data,stationId,entry,objects);
    await renderTestShare(canvas,kind,shareKinds.find(([id])=>id===kind)[1],desc,count,objects,privatePhoto,{stationId,day:localDay(),role:data.profile?.role,frames,headline,lines});
}

function png(canvas) {return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('無法輸出圖片')),'image/png'));}
export function share(parent,ctx) {
    // Mockup 4-8: dark studio with theme pills, a large preview, four tool tiles and two exports.
    const studio=node('section',null,parent,'share-studio');
    studio.setAttribute('aria-label','分享工作室');
    const pills=node('div',null,studio,'share-studio-pills');
    pills.setAttribute('role','group');pills.setAttribute('aria-label','紀念卡主題');
    const preview=node('div',null,studio,'share-preview');
    const canvas=node('canvas',null,preview,'node-share-canvas');canvas.setAttribute('aria-label','分享圖片預覽');
    const status=node('p',null,studio,'share-studio-status');status.setAttribute('role','status');
    const toolRow=node('div',null,studio,'share-studio-tools');
    const sheets=node('div',null,parent,'share-studio-sheets');
    const layout=sheetRow(sheets,'版型',{key:'share-layout'});layout.row.hidden=true;
    const fields=node('div',null,layout,'node-form');
    const type=field(fields,'圖片主題','shareKind',{options:shareKinds,value:ctx.ui.shareTheme??'station'});
    const format=field(fields,'圖片尺寸','shareFormat',{options:[['story','限時動態 1080 × 1920'],['square','正方形 1080 × 1080']],value:'story'});
    const sticker=sheetRow(sheets,'印章貼紙',{key:'share-sticker'});sticker.row.hidden=true;
    const station=field(node('div',null,sticker,'node-form'),'卡片上的站點印章','shareStation',{options:stations.map(s=>[s.id,s.name]),value:'yingge'});
    const photo=sheetRow(sheets,'照片',{key:'share-photo'});photo.row.hidden=true;
    const selected=ctx.data.entries.find(row=>row.id===ctx.ui.shareEntry);
    const privatePhoto=selected?.photo;
    node('p',privatePhoto?'已選取一張日誌照片。照片只會用在「照片日誌紀念卡」主題，且需要你同意。':'目前沒有選取照片。可從日誌挑一張照片再回來製作。',photo,'node-note');
    const consent=field(node('div',null,photo,'node-form'),'同意將所選照片放入公開分享圖片','photoConsent',{type:'checkbox'});
    action(photo,privatePhoto?'改用照片日誌主題':'前往日誌選照片',()=>{
        if(!privatePhoto){ctx.go('local-journal');return;}
        type.value='journal';type.sync?.();type.dispatchEvent(new Event('change'));photo.sheet.close();
    });
    const words=sheetRow(sheets,'文字',{key:'share-words'});words.row.hidden=true;
    node('p','紀念卡上的文字來自你的紀錄（站點、日期、筆數），不會自動編寫。想加上自己的話，可以到限時動態編輯器新增文字圖層。',words,'node-note');
    action(words,'開啟限時動態編輯器',()=>ctx.go('local-story'));
    for(const [icon,label,sheet] of [['layout','版型',layout],['photo','照片',photo],['sticker','貼紙',sticker],['text','文字',words]]){
        const tile=action(toolRow,'',()=>sheet.row.click(),'share-studio-tool');
        tile.innerHTML=uiIcon(icon)+'<span>'+label+'</span>';
        tile.setAttribute('aria-haspopup','dialog');
    }
    const quick=[['month','本月'],['today','今日'],['station','站點']];
    const pillButtons=quick.map(([id,label])=>{
        const button=action(pills,label,()=>{type.value=id;type.sync?.();type.dispatchEvent(new Event('change'));},'share-studio-pill');
        button.dataset.kind=id;return button;
    });
    const morePill=action(pills,'更多',()=>layout.row.click(),'share-studio-pill');
    const exports=node('div',null,studio,'share-studio-actions');
    let blob = null;
    let revision = 0;
    const native = action(exports,'',async()=>{
        if(!blob)return;
        try{
            if(window.nodeNative){
                await window.nodeNative.shareFile(blob,'node-share.png','節點探索紀念');
                return;
            }
            const file=new File([blob],'node-share.png',{type:'image/png'});
            if(!navigator.canShare?.({files:[file]})){status.textContent='此裝置不支援檔案分享，請使用儲存。';return;}
            await navigator.share({files:[file],title:'節點探索紀念'});
        }catch(error){status.textContent=error.name==='AbortError'?'已取消分享。':'分享未完成，可改用儲存。';}
    },'share-studio-ig');
    native.innerHTML=uiIcon('instagram')+'<span>Instagram</span>';
    native.setAttribute('aria-label','透過裝置分享到 Instagram 或其他 App');
    const save = action(exports,'',async()=>{
        if(!blob)return;
        try{
            if(window.nodeNative)await window.nodeNative.shareFile(blob,'node-'+type.value+'.png','儲存節點紀念卡');
            else download(blob,'node-'+type.value+'.png');
            status.textContent='PNG 已產生。';
        }catch{status.textContent='未完成儲存。';}
    },'share-studio-save');
    save.innerHTML=uiIcon('save')+'<span>儲存</span>';
    save.setAttribute('aria-label','儲存 PNG');
    linkRow(parent,'製作 IG 限動：我的探索路徑','可加入文字、貼紙與照片圖層',()=>ctx.go('local-story'),'share-story-link');
    async function update(){
        const token=++revision;
        blob=null;
        save.disabled=native.disabled=true;
        ctx.ui.shareTheme=type.value;
        for(const button of pillButtons)button.setAttribute('aria-pressed',String(button.dataset.kind===type.value));
        morePill.setAttribute('aria-pressed',String(!quick.some(([id])=>id===type.value)));
        preview.classList.toggle('is-square',format.value==='square');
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
                const size=format.value==='story'?'1080 × 1920':'1080 × 1080';
                status.textContent=size+'・'+(type.value==='journal'&&consent.checked&&privatePhoto?'輸出包含你選取的照片，請確認照片中無敏感資訊。':'不包含照片、私人行事曆或即時位置。');
            }
        }catch{
            if(token===revision)status.textContent='圖片輸出失敗，請切換尺寸再試。';
        }
    }
    [type,format,station].forEach(el=>el.addEventListener('change',update));
    consent.addEventListener('change',update);
    update();
}
