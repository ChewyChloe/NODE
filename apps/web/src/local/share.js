import {stations,localDay} from './domain.js';
import {node,action,field,download,sheetRow} from './ui.js';
import {linkRow} from '../core/place-ui.js';
import {svg as uiIcon} from '../share/story-editor.js';
import {buildCard,applyEdits,drawLayers,loadImages,layerBox,TEMPLATES,KIND_TITLES} from '../share/card-layers.js';

export const shareKinds=Object.entries(KIND_TITLES);
const STICKERS=[['postmark','郵戳'],['vase','陶瓶'],['train','小火車'],['sign','站牌']];

function png(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('無法輸出圖片')),'image/png'));}
// The user's own photo, kept large enough for a 1080 px card; it never leaves the device unless exported.
async function cardPhoto(file){
    if(!file?.size)return null;
    if(file.size>15_000_000||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('請選擇 15 MB 內的 JPG、PNG 或 WebP');
    const url=URL.createObjectURL(file);
    try{
        const img=new Image();img.src=url;await img.decode();
        const scale=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
        const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*scale);c.height=Math.round(img.naturalHeight*scale);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        return c.toDataURL('image/jpeg',.88);
    }finally{URL.revokeObjectURL(url);}
}

// Share studio: the card is a stack of separate layers (art, photos, stickers, text).
// Generated text comes from the user's records; photos and extra text are added by the user.
export function share(parent,ctx){
    const state=ctx.ui.card??={template:'zine',kind:ctx.ui.shareTheme??'month',station:'yingge',edits:{},added:[],selected:null};
    if(ctx.ui.shareTheme&&state.kind!==ctx.ui.shareTheme){state.kind=ctx.ui.shareTheme;}
    const entry=ctx.data.entries.find(row=>row.id===ctx.ui.shareEntry);
    const images=new Map();
    let card=null,layers=[];

    const studio=node('section',null,parent,'share-studio');
    studio.setAttribute('aria-label','分享工作室');
    const pills=node('div',null,studio,'share-studio-pills');
    pills.setAttribute('role','group');pills.setAttribute('aria-label','版型');
    const preview=node('div',null,studio,'share-preview');
    const canvas=node('canvas',null,preview,'node-share-canvas');
    canvas.setAttribute('role','img');canvas.style.touchAction='none';
    const hint=node('p','點選文字、照片或貼紙後可直接拖動位置。',studio,'share-studio-status');
    const status=node('p',null,studio,'share-studio-status');status.setAttribute('role','status');
    const toolRow=node('div',null,studio,'share-studio-tools');
    const sheets=node('div',null,parent,'share-studio-sheets');

    // ---- 版型 sheet
    const layout=sheetRow(sheets,'版型',{key:'share-layout'});layout.row.hidden=true;
    const lf=node('div',null,layout,'node-form');
    const tpl=field(lf,'版型','cardTemplate',{options:TEMPLATES,value:state.template});
    const kind=field(lf,'主題','cardKind',{options:shareKinds,value:state.kind});
    const station=field(lf,'主角站點','cardStation',{options:stations.map(s=>[s.id,s.name]),value:state.station});
    action(layout,'還原這個版型的排版與文字',()=>{state.edits={};state.added=[];state.selected=null;rebuild();},'node-text');
    for(const [el,key] of [[tpl,'template'],[kind,'kind'],[station,'station']])
        el.addEventListener('change',()=>{state[key]=el.value;if(key==='template'){state.edits={};state.added=[];}state.selected=null;rebuild();});

    // ---- 照片 sheet: every photo slot can take the user's own picture.
    const photo=sheetRow(sheets,'照片',{key:'share-photo'});photo.row.hidden=true;
    node('p','把你的照片加成一個獨立圖層，可拖動位置。照片只存在這台裝置，只有輸出的圖片會包含它。',photo,'node-note');
    const photoList=node('div',null,photo,'card-slot-list');
    const addPhoto=node('div',null,photo,'card-add-row');
    const addPick=node('label',null,addPhoto,'node-chip card-file');
    node('span','加入一張照片',addPick);
    const addInput=node('input',null,addPick);addInput.type='file';addInput.accept='image/jpeg,image/png,image/webp';
    const addImage=src=>{
        const id='add-photo-'+Date.now().toString(36);
        state.added.push({id,group:'photo',type:'image',src,x:540,y:card.height/2,w:420,h:315,shape:'rect',seed:3,rot:-.04,user:true,movable:true,label:'我的照片'});
        state.selected=id;paint().then(fillSheets);
    };
    addInput.addEventListener('change',async()=>{
        try{const src=await cardPhoto(addInput.files[0]);if(src)addImage(src);}catch(error){status.textContent=error.message;}
        addInput.value='';
    });
    if(entry?.photo)action(addPhoto,'加入日誌照片',()=>addImage(entry.photo),'node-chip');
    // ---- 貼紙 sheet
    const sticker=sheetRow(sheets,'貼紙',{key:'share-sticker'});sticker.row.hidden=true;
    const stickerList=node('div',null,sticker,'card-slot-list');
    const addRow=node('div',null,sticker,'card-add-row');
    node('p','加入貼紙',addRow,'node-note');
    for(const [name,label] of STICKERS)action(addRow,label,()=>{
        const id='add-'+name+'-'+Date.now().toString(36);
        state.added.push({id,group:'sticker',type:'doodle',name,x:540,y:card.height/2,s:120,rot:-.08,color:'#1c1a24',movable:true,label});
        state.selected=id;refresh();fillSheets();
    },'node-chip');
    action(addRow,'旅伴',()=>{
        const id='add-buddy-'+Date.now().toString(36);
        state.added.push({id,group:'sticker',type:'sticker',src:'assets/characters/'+(ctx.data.profile.role||'green_explorer')+'/wave.png',x:540,y:card.height/2,w:200,h:200,rot:0,movable:true,label:'旅伴'});
        state.selected=id;refresh();fillSheets();
    },'node-chip');
    // ---- 文字 sheet
    const words=sheetRow(sheets,'文字',{key:'share-words'});words.row.hidden=true;
    node('p','卡片上的文字都是獨立圖層，可以改寫、隱藏或新增。自動文字只來自你的紀錄。',words,'node-note');
    const textList=node('div',null,words,'card-slot-list');
    action(words,'新增一段文字',()=>{
        const id='add-text-'+Date.now().toString(36);
        state.added.push({id,group:'text',type:'text',text:'',x:540,y:card.height/2,size:56,weight:900,color:'#1c1a24',align:'center',font:'sans',rot:-.03,movable:true});
        state.selected=id;fillSheets();
        setTimeout(()=>textList.querySelector('[data-layer="'+id+'"] input')?.focus());
    });

    for(const [icon,label,sheet] of [['layout','版型',layout],['photo','照片',photo],['sticker','貼紙',sticker],['text','文字',words]]){
        const tile=action(toolRow,'',()=>{fillSheets();sheet.row.click();},'share-studio-tool');
        tile.innerHTML=uiIcon(icon)+'<span>'+label+'</span>';tile.setAttribute('aria-haspopup','dialog');
    }
    const pillButtons=TEMPLATES.map(([id,label])=>{
        const b=action(pills,label,()=>{if(state.template===id)return;state.template=id;tpl.value=id;state.edits={};state.added=[];state.selected=null;rebuild();},'share-studio-pill');
        b.dataset.template=id;return b;
    });
    action(pills,'更多',()=>layout.row.click(),'share-studio-pill');

    const exports=node('div',null,studio,'share-studio-actions');
    let blob=null;
    const native=action(exports,'',async()=>{
        const file=await exportFile();if(!file)return;
        try{
            if(window.nodeNative){await window.nodeNative.shareFile(file,'node-share.png','節點探索紀念');return;}
            const shared=new File([file],'node-share.png',{type:'image/png'});
            if(!navigator.canShare?.({files:[shared]})){status.textContent='此裝置不支援檔案分享，請使用儲存。';return;}
            await navigator.share({files:[shared],title:'節點探索紀念'});
        }catch(error){status.textContent=error.name==='AbortError'?'已取消分享。':'分享未完成，可改用儲存。';}
    },'share-studio-ig');
    native.innerHTML=uiIcon('instagram')+'<span>Instagram</span>';native.setAttribute('aria-label','透過裝置分享到 Instagram 或其他 App');
    const save=action(exports,'',async()=>{
        const file=await exportFile();if(!file)return;
        try{
            if(window.nodeNative)await window.nodeNative.shareFile(file,'node-card.png','儲存節點紀念卡');
            else download(file,'node-card.png');
            status.textContent='PNG 已產生（'+card.width+' × '+card.height+'）。';
        }catch{status.textContent='未完成儲存。';}
    },'share-studio-save');
    save.innerHTML=uiIcon('save')+'<span>儲存</span>';save.setAttribute('aria-label','儲存 PNG');
    linkRow(parent,'製作 IG 限動：我的探索路徑','可加入文字、貼紙與照片圖層',()=>ctx.go('local-story'),'share-story-link');

    function current(){return applyEdits(card.layers,state.edits,state.added);}
    function edit(id,patch){state.edits[id]={...(state.edits[id]??{}),...patch};const added=state.added.find(l=>l.id===id);if(added)Object.assign(added,patch);}
    async function paint({selection=true}={}){
        layers=current();
        await loadImages(layers,images);
        canvas.width=card.width;canvas.height=card.height;
        drawLayers(canvas.getContext('2d'),card,layers,images,{selected:selection?state.selected:null});
        const userPhotos=layers.some(l=>l.type==='image'&&l.user&&!l.hidden);
        status.textContent=card.width+' × '+card.height+'・'+(userPhotos?'輸出會包含你選的照片，請確認沒有敏感資訊。':'不包含私人照片、行事曆或即時位置。');
        canvas.setAttribute('aria-label','紀念卡預覽，'+layers.filter(l=>l.type==='text'&&l.text&&!l.hidden).map(l=>l.text).join('，'));
    }
    let frame=0;
    function refresh(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;paint();});}
    async function exportFile(){
        try{
            const out=document.createElement('canvas');out.width=card.width;out.height=card.height;
            await loadImages(layers,images);
            drawLayers(out.getContext('2d'),card,current(),images,{selected:null});
            return blob=await png(out);
        }catch{status.textContent='圖片輸出失敗，請再試一次。';return null;}
    }
    function rebuild(){
        card=buildCard({template:state.template,kind:state.kind,data:ctx.data,day:localDay(),stationId:state.station,role:ctx.data.profile.role});
        for(const b of pillButtons)b.setAttribute('aria-pressed',String(b.dataset.template===state.template));
        paint();
    }
    function fillSheets(){
        const all=current();
        photoList.replaceChildren();
        for(const layer of all.filter(l=>l.type==='image')){
            const row=node('div',null,photoList,'card-slot');
            const thumb=node('img',null,row,'card-slot-thumb');thumb.src=layer.src;thumb.alt='';
            node('strong',layer.label||'照片',row);
            const pick=node('label',null,row,'node-chip card-file');
            node('span',layer.user?'換一張':'用我的照片',pick);
            const input=node('input',null,pick);input.type='file';input.accept='image/jpeg,image/png,image/webp';
            input.addEventListener('change',async()=>{
                try{const src=await cardPhoto(input.files[0]);if(src){edit(layer.id,{src,user:true,dim:false});await paint();fillSheets();}}
                catch(error){status.textContent=error.message;}
            });
            hideToggle(row,layer);
            if(layer.id.startsWith('add-'))action(row,'移除',()=>{state.added=state.added.filter(l=>l.id!==layer.id);state.selected=null;refresh();fillSheets();},'node-chip');
        }
        stickerList.replaceChildren();
        for(const layer of all.filter(l=>l.group==='sticker')){
            const row=node('div',null,stickerList,'card-slot');
            node('strong',layer.label||'貼紙',row);
            hideToggle(row,layer);
            if(layer.id.startsWith('add-'))action(row,'移除',()=>{state.added=state.added.filter(l=>l.id!==layer.id);refresh();fillSheets();},'node-chip');
        }
        textList.replaceChildren();
        for(const layer of all.filter(l=>l.type==='text')){
            const row=node('div',null,textList,'card-slot card-text-slot');row.dataset.layer=layer.id;
            const input=node('input',null,row);input.value=layer.text??'';input.placeholder='輸入文字';input.setAttribute('aria-label','文字圖層');
            input.addEventListener('input',()=>{edit(layer.id,{text:input.value});state.selected=layer.id;refresh();});
            hideToggle(row,layer);
            if(layer.id.startsWith('add-'))action(row,'移除',()=>{state.added=state.added.filter(l=>l.id!==layer.id);refresh();fillSheets();},'node-chip');
        }
    }
    function hideToggle(row,layer){
        const b=action(row,layer.hidden?'顯示':'隱藏',()=>{edit(layer.id,{hidden:!layer.hidden});layer.hidden=!layer.hidden;b.textContent=layer.hidden?'顯示':'隱藏';refresh();},'node-chip');
    }
    // Drag any movable layer directly on the preview.
    let drag=null;
    const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*card.width/r.width,(e.clientY-r.top)*card.height/r.height];};
    canvas.addEventListener('pointerdown',e=>{
        const [x,y]=point(e);const c=canvas.getContext('2d');
        const hit=[...layers].reverse().find(l=>l.movable&&!l.hidden&&(l.type!=='text'||l.text)&&(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)(layerBox(c,l)));
        state.selected=hit?.id??null;
        if(hit){drag={id:hit.id,dx:x-hit.x,dy:y-hit.y};canvas.setPointerCapture(e.pointerId);}
        refresh();
    });
    canvas.addEventListener('pointermove',e=>{if(!drag)return;const [x,y]=point(e);edit(drag.id,{x:x-drag.dx,y:y-drag.dy});refresh();});
    const end=()=>{drag=null;};
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    rebuild();
}
