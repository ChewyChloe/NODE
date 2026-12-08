// IG story editor: data-bound template text plus freely arranged stickers.
import {node,action,field,download} from '../local/ui.js';
import {roleNames} from '../local/companion.js';
import {loadTemplate,drawTextLayers} from './template.js';
import {storyValues,explorationStyles} from './story-data.js';
import {createSticker,hitTest,moveSticker,scaleSticker,rotateSticker,pinch,reorder,fitScale} from './stickers.js';
import {removeBackground,addOutline,framePhoto} from './cutout.js';

const TEMPLATE='assets/share/explorer/layout.json';
// Station stamps follow the passport: only stamps the person has collected can be placed.
const STAMPS=[['yingge','鶯歌','stamp-0'],['taipei','臺北','stamp-1'],['zhongli','中壢','stamp-2']];
const POSES=['happy','wave','exploring','walking','wink','success'];

function loadImage(src){
    return new Promise((resolve,reject)=>{
        const image=new Image();
        image.onload=()=>resolve(image);
        image.onerror=()=>reject(new Error('圖片無法載入'));
        image.src=src;
    });
}
function png(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('無法輸出圖片')),'image/png'));}
let counter=0;
const nextId=()=>'sticker-'+(++counter);

export function storyEditor(parent,ctx){
    const state=ctx.ui.story??={stickers:[],images:new Map(),selected:null,period:'month',styleId:'',showText:true};
    parent.classList.add('story-page');
    const intro=node('p','文字和數字由你的本機紀錄自動產生；可以加入照片和素材貼紙，拖曳、旋轉、縮放後輸出 1080 × 1920 圖片。',parent,'node-note');
    intro.id='story-intro';
    const controls=node('div',null,parent,'node-form story-controls');
    const period=field(controls,'統計範圍','storyPeriod',{options:[['month','本月'],['year','今年'],['all','全部紀錄']],value:state.period});
    const style=field(controls,'探索路徑','storyStyle',{options:[['','依紀錄自動判定'],...explorationStyles.map(row=>[row.id,row.title])],value:state.styleId});
    const reason=node('p',null,controls,'node-note');reason.setAttribute('aria-live','polite');
    const stage=node('div',null,parent,'story-stage');
    const canvas=node('canvas',null,stage,'story-canvas');
    canvas.width=1080;canvas.height=1920;canvas.tabIndex=0;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-describedby','story-intro');
    const status=node('p','正在載入模板…',parent,'node-note');status.setAttribute('role','status');

    const toolbar=node('div',null,parent,'story-toolbar');
    toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','選取的貼紙');
    const layerList=node('div',null,parent,'story-layers');
    const tools=[
        ['縮小',()=>update(s=>scaleSticker(s,1/1.12))],['放大',()=>update(s=>scaleSticker(s,1.12))],
        ['左轉',()=>update(s=>rotateSticker(s,-Math.PI/24))],['右轉',()=>update(s=>rotateSticker(s,Math.PI/24))],
        ['往下一層',()=>layer(-1)],['往上一層',()=>layer(1)],['刪除貼紙',()=>remove()]
    ].map(([label,fn])=>action(toolbar,label,fn,'node-text'));

    const library=node('details',null,parent,'node-card cream story-library');
    library.open=true;
    node('summary','加入貼紙',library);
    const photoPanel=node('div',null,library,'story-photo');
    const cut=field(photoPanel,'自動去背並加白邊','storyCutout',{type:'checkbox',value:true});
    const upload=node('label','從手機相簿選擇照片',photoPanel,'node-action story-upload');
    const fileInput=node('input',null,upload);
    fileInput.type='file';fileInput.accept='image/*';fileInput.className='node-file-input';
    fileInput.setAttribute('aria-label','從手機相簿選擇照片');
    const bookPhotos=ctx.data.entries.filter(row=>row.photo);
    if(bookPhotos.length){
        node('h3','私人繪本照片',library);
        const grid=node('div',null,library,'story-grid');
        for(const entry of bookPhotos.slice(0,24)){
            const button=action(grid,'',()=>addPhoto(entry.photo,'繪本照片 '+entry.date),'story-thumb');
            button.setAttribute('aria-label','加入 '+entry.date+' 的繪本照片');
            const img=node('img',null,button);img.src=entry.photo;img.alt='';
        }
    }
    const consentWrap=node('div',null,parent);
    const consent=field(consentWrap,'我確認圖片中的照片可以公開分享','storyConsent',{type:'checkbox'});

    function section(title,items){
        node('h3',title,library);
        const grid=node('div',null,library,'story-grid');
        if(!items.length)node('p','尚無可用素材。',grid,'node-note');
        for(const [label,src] of items){
            const button=action(grid,'',()=>addAsset(src,label),'story-thumb');
            button.setAttribute('aria-label','加入 '+label);
            const img=node('img',null,button);img.src=src;img.alt='';img.loading='lazy';
        }
    }
    const collected=new Set(ctx.data.visits.filter(row=>row.origin==='device'&&row.kind==='visit').map(row=>row.station));
    section('地方印章（已收集）',STAMPS.filter(([id])=>collected.has(id)).map(([,name,file])=>[name+'印章','assets/'+file+'.png']));
    section('旅伴角色',Object.entries(roleNames).flatMap(([id,name])=>POSES.slice(0,2).map(pose=>[name,'assets/characters/'+id+'/'+pose+'.png'])));
    const cityTitle=node('p','正在載入城市素材…',library,'node-note');
    fetch('assets/city/library.json').then(r=>r.ok?r.json():Promise.reject()).then(rows=>{
        cityTitle.remove();
        section('城市素材（'+rows.length+' 件）',rows.map(row=>[row.name,row.src]));
    }).catch(()=>{cityTitle.textContent='城市素材暫時無法載入。';});

    // Export feedback sits right above the buttons it explains.
    const exportNote=node('p',null,parent,'node-error story-export-note');exportNote.setAttribute('role','status');
    const toCheckin=action(parent,'去站點打卡',()=>ctx.go('local-checkin'),'node-text');
    const save=action(parent,'儲存 PNG',()=>exportImage('save'));
    const native=action(parent,'透過裝置分享',()=>exportImage('share'),'node-text');

    let template=null,background=null,frame=0;
    const values=()=>storyValues(ctx.data,{period:state.period,styleId:state.styleId||null});
    function render(target=canvas,{preview=true}={}){
        const context=target.getContext('2d');
        context.clearRect(0,0,1080,1920);
        if(background)context.drawImage(background,0,0,1080,1920);
        const current=values();
        if(template&&state.showText)drawTextLayers(context,template,current);
        if(preview&&!current.ready){
            context.save();
            context.fillStyle='rgba(7,53,74,.82)';context.fillRect(0,1700,1080,140);
            context.fillStyle='#FFF8E8';context.font='800 52px "Noto Sans TC",sans-serif';context.textAlign='center';context.textBaseline='middle';
            context.fillText('完成第一站打卡後解鎖輸出',540,1770);
            context.restore();
        }
        for(const s of state.stickers){
            const image=state.images.get(s.id);
            if(!image)continue;
            context.save();
            context.translate(s.x,s.y);context.rotate(s.rotation);context.scale(s.scale,s.scale);
            context.drawImage(image,-s.width/2,-s.height/2,s.width,s.height);
            if(preview&&s.id===state.selected){
                context.lineWidth=4/s.scale;context.strokeStyle='#FF8600';context.setLineDash([16/s.scale,10/s.scale]);
                context.strokeRect(-s.width/2-8/s.scale,-s.height/2-8/s.scale,s.width+16/s.scale,s.height+16/s.scale);
            }
            context.restore();
        }
    }
    function schedule(){
        if(frame)return;
        frame=requestAnimationFrame(()=>{frame=0;render();});
    }
    function describe(){
        const {style,summary,ready}=values();
        reason.textContent=style.reason+(ready&&summary.stayMinutes===null?'。停留分鐘只計入你在繪本確認的時間，目前沒有紀錄。':'。');
        save.disabled=native.disabled=!ready;
        toCheckin.hidden=ready;
        if(!ready)exportNote.textContent='還不能輸出：完成第一站定位打卡後，才能儲存或分享限動。';
        else if(exportNote.dataset.kind!=='export')exportNote.textContent='';
        const photos=state.stickers.filter(s=>s.photo).length;
        canvas.setAttribute('aria-label','限動預覽：'+style.title+'，'+summary.stations+' 站、'+(summary.stayMinutes??'未記錄')+' 分鐘、'+summary.savedPlaces+' 處收藏，'+state.stickers.length+' 張貼紙');
        consentWrap.hidden=!photos;
        const selected=state.stickers.find(s=>s.id===state.selected);
        for(const button of tools)button.disabled=!selected;
        layerList.replaceChildren();
        if(state.stickers.length)node('p','貼紙圖層（點選後可用方向鍵移動、+/- 縮放、[ ] 旋轉、Delete 刪除）',layerList,'node-note');
        state.stickers.slice().reverse().forEach(s=>{
            const button=action(layerList,s.label,()=>{state.selected=s.id;describe();schedule();canvas.focus();},'node-chip');
            button.setAttribute('aria-pressed',String(s.id===state.selected));
        });
    }
    function update(fn){
        state.stickers=state.stickers.map(s=>s.id===state.selected?fn(s):s);
        schedule();
    }
    function layer(step){state.stickers=reorder(state.stickers,state.selected,step);describe();schedule();}
    function remove(){
        state.images.delete(state.selected);
        state.stickers=state.stickers.filter(s=>s.id!==state.selected);
        state.selected=state.stickers.at(-1)?.id??null;
        describe();schedule();
    }
    function place(image,label,photo){
        const id=nextId();
        const width=image.width||image.naturalWidth,height=image.height||image.naturalHeight;
        // Template slots keep new stickers off the companion's face; the person can still move them anywhere.
        const slots=template?.stickerSlots??[[540,760]];
        const [x,y]=slots[state.stickers.length%slots.length];
        state.images.set(id,image);
        state.stickers.push(createSticker({id,label,width,height,x,y,scale:fitScale(width,height,photo?400:280),
            rotation:photo?-0.05:0,kind:photo?'photo':'asset',photo}));
        state.selected=id;
        describe();schedule();
        // Bring the canvas back into view so the new sticker is seen right away.
        const box=canvas.getBoundingClientRect();
        if(box.bottom<80||box.top>innerHeight-80)
            stage.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
    async function addAsset(src,label){
        try{place(await loadImage(src),label,false);status.textContent='已加入「'+label+'」。';}
        catch{status.textContent='素材無法載入。';}
    }
    async function addPhoto(src,label){
        status.textContent='正在處理照片…';
        let image;
        try{image=await loadImage(src);}catch{status.textContent='照片無法讀取。';return;}
        if(cut.checked){
            try{
                const cutout=await removeBackground(image,message=>{status.textContent=message;});
                place(addOutline(cutout,Math.max(10,Math.round(Math.max(cutout.width,cutout.height)*0.025))),label+'（去背）',true);
                status.textContent='已去背並加上白邊。效果不理想時，可取消「自動去背」後重新加入。';
                return;
            }catch(error){
                status.textContent=(error?.message==='找不到明顯主體'?'找不到明顯主體':'去背暫時無法使用')+'，已改用白框照片。';
            }
        }else status.textContent='已加入白框照片。';
        place(framePhoto(image),label,true);
    }
    fileInput.addEventListener('change',()=>{
        const file=fileInput.files[0];
        if(!file)return;
        if(!file.type.startsWith('image/')){status.textContent='請選擇圖片檔。';return;}
        const url=URL.createObjectURL(file);
        addPhoto(url,'相簿照片').finally(()=>{URL.revokeObjectURL(url);fileInput.value='';});
    });

    // Pointer gestures: one finger drags, two fingers scale and rotate, the wheel scales (Shift rotates).
    const pointers=new Map();
    const toCanvas=event=>{
        const rect=canvas.getBoundingClientRect();
        return {x:(event.clientX-rect.left)*1080/rect.width,y:(event.clientY-rect.top)*1920/rect.height};
    };
    canvas.addEventListener('pointerdown',event=>{
        const point=toCanvas(event);
        if(pointers.size===0){
            const hit=hitTest(state.stickers,point.x,point.y);
            state.selected=hit?.id??null;
            describe();schedule();
            if(!hit)return;
        }
        if(!state.selected)return;
        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId,point);
        event.preventDefault();
    });
    canvas.addEventListener('pointermove',event=>{
        if(!pointers.has(event.pointerId))return;
        const point=toCanvas(event);
        if(pointers.size===1){
            const last=pointers.get(event.pointerId);
            update(s=>moveSticker(s,point.x-last.x,point.y-last.y));
        }else if(pointers.size===2){
            const ids=[...pointers.keys()];
            const before=ids.map(id=>pointers.get(id));
            const after=ids.map(id=>id===event.pointerId?point:pointers.get(id));
            update(s=>pinch(s,before,after));
        }
        pointers.set(event.pointerId,point);
        event.preventDefault();
    });
    const release=event=>{pointers.delete(event.pointerId);};
    canvas.addEventListener('pointerup',release);
    canvas.addEventListener('pointercancel',release);
    canvas.addEventListener('wheel',event=>{
        if(!state.selected)return;
        event.preventDefault();
        if(event.shiftKey)update(s=>rotateSticker(s,Math.sign(event.deltaY)*Math.PI/36));
        else update(s=>scaleSticker(s,event.deltaY<0?1.06:1/1.06));
    },{passive:false});
    canvas.addEventListener('keydown',event=>{
        if(!state.selected)return;
        const step=event.shiftKey?60:15;
        const keys={ArrowLeft:s=>moveSticker(s,-step,0),ArrowRight:s=>moveSticker(s,step,0),ArrowUp:s=>moveSticker(s,0,-step),
            ArrowDown:s=>moveSticker(s,0,step),'+':s=>scaleSticker(s,1.08),'=':s=>scaleSticker(s,1.08),'-':s=>scaleSticker(s,1/1.08),
            '[':s=>rotateSticker(s,-Math.PI/36),']':s=>rotateSticker(s,Math.PI/36)};
        if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();remove();return;}
        if(keys[event.key]){event.preventDefault();update(keys[event.key]);}
    });
    period.addEventListener('change',()=>{state.period=period.value;describe();schedule();});
    style.addEventListener('change',()=>{state.styleId=style.value;describe();schedule();});
    consent.addEventListener('change',()=>{if(exportNote.dataset.kind==='export')say('',false);});

    function say(text,error=true){exportNote.textContent=text;exportNote.className=(error?'node-error':'node-note')+' story-export-note';}
    async function exportImage(mode){
        if(!values().ready){say('完成第一站打卡後才能產生限動。');return;}
        exportNote.dataset.kind='export';
        if(state.stickers.some(s=>s.photo)&&!consent.checked){
            say('圖片含有照片，請先勾選上方「我確認圖片中的照片可以公開分享」。');
            consent.focus();
            return;
        }
        const output=document.createElement('canvas');
        output.width=1080;output.height=1920;
        render(output,{preview:false});
        let blob;
        try{blob=await png(output);}catch{say('圖片輸出失敗。');return;}
        const name='node-story-'+values().style.id+'.png';
        try{
            if(mode==='save'){
                if(window.nodeNative)await window.nodeNative.shareFile(blob,name,'儲存節點限動');
                else download(blob,name);
                say('PNG 已產生，可在 Instagram 限動選取這張圖片。',false);
                return;
            }
            if(window.nodeNative){await window.nodeNative.shareFile(blob,name,'節點探索路徑');return;}
            const file=new File([blob],name,{type:'image/png'});
            if(!navigator.canShare?.({files:[file]})){say('此裝置不支援檔案分享，請使用儲存 PNG。');return;}
            await navigator.share({files:[file],title:'我的探索路徑'});
        }catch(error){say(error?.name==='AbortError'?'已取消分享。':'分享未完成，可使用儲存 PNG。');}
    }

    describe();
    loadTemplate(TEMPLATE).then(async loaded=>{
        template=loaded;
        background=await loadImage(loaded.background);
        if(document.fonts?.load)await Promise.allSettled([document.fonts.load('900 40px "Noto Sans TC"'),document.fonts.load('800 40px "Noto Sans TC"')]);
        status.textContent='模板已載入。點選貼紙即可移動；雙指可縮放與旋轉。';
        render();
    }).catch(()=>{status.textContent='模板無法載入，請稍後再試。';});
}
