// Share studio: a full-screen editor around the 9:16 story preview.
// Layers, bottom to top: background, data text, then the person's photos, stickers and text in one ordered list.
// Preview and export call the same render() with the same 1080 × 1920 coordinates.
import {node,action,download} from '../local/ui.js';
import {roleNames} from '../local/companion.js';
import {earnedBadges,stations,STATION_STAMPS} from '../local/domain.js';
import {loadTemplate,drawTextLayers} from './template.js';
import {storyValues,explorationStyles} from './story-data.js';
import {createSticker,hitTest,moveSticker,scaleSticker,rotateSticker,pinch,reorder,fitScale,MIN_SCALE,MAX_SCALE} from './stickers.js';
import {removeBackground,addOutline,framePhoto} from './cutout.js';
import {createHistory,textBox,drawTextLayer,TEXT_COLORS,DRAFT_KEY,parseDraft,serializeDraft} from './studio-state.js';

const TEMPLATE='assets/share/explorer/layout.json';
const STAMPS=stations.map(row=>[row.id,row.name.replace(/車站$/,''),STATION_STAMPS[row.id]]);
const POSES=['happy','wave'];
const PERIODS=[['week','本週'],['month','本月'],['all','全部']];
const W=1080,H=1920;
const ICONS={
    close:'M6 6l12 12M18 6 6 18',edit:'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    layout:'M4 4h16v16H4zM12 4v16M12 12h8',photo:'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-.1',
    sticker:'M12 21a9 9 0 1 1 9-9v1l-8 8zM8.5 10h.01M15.5 10h.01M8 14.5c2 2 6 2 8 0',text:'M5 5h14M12 5v14M9 19h6',
    instagram:'M4 8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM17.5 6.5h.01',
    save:'M12 3v12M7 10l5 5 5-5M4 19h16',more:'M5 12h.01M12 12h.01M19 12h.01',
    undo:'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',redo:'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    adjust:'M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M10 14v6',up:'M12 19V5M6 11l6-6 6 6',down:'M12 5v14M6 13l6 6 6-6',
    trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'
};
export const svg=name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
function iconButton(parent,name,label,fn,cls='studio-icon'){
    const button=action(parent,'',fn,cls);
    button.innerHTML=svg(name)+'<span>'+label+'</span>';
    button.setAttribute('aria-label',label);
    return button;
}
function loadImage(src){
    return new Promise((resolve,reject)=>{
        const image=new Image();
        image.onload=()=>resolve(image);
        image.onerror=()=>reject(new Error('圖片無法載入'));
        image.src=src;
    });
}
function png(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('無法輸出圖片')),'image/png'));}
function dataURL(canvas){
    const webp=canvas.toDataURL('image/webp',0.9);
    return webp.startsWith('data:image/webp')?webp:canvas.toDataURL('image/png');
}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const nextId=()=>'layer-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
let measurer=null;
const measure=(text,font)=>{measurer??=document.createElement('canvas').getContext('2d');measurer.font=font;return measurer.measureText(text).width;};

function initialState(storage){
    let draft=null;
    try{draft=parseDraft(storage?.getItem(DRAFT_KEY)??'');}catch{draft=null;}
    return {period:draft?.period??'month',styleId:draft?.styleId??'',showText:draft?.showText??true,
        stickers:draft?.stickers??[],images:new Map(),selected:null,history:createHistory(),panel:null,
        notice:draft?.droppedPhotos?'草稿中的照片太大，未能保留，其他圖層已還原。':''};
}

export function storyEditor(parent,ctx){
    const state=ctx.ui.story??=initialState(ctx.storage);
    parent.classList.add('story-page');
    const studio=node('section',null,parent,'studio');
    studio.setAttribute('aria-label','分享探索卡編輯');

    // Top bar: close, title, edit entry.
    const top=node('div',null,studio,'studio-top');
    iconButton(top,'close','關閉',leave,'studio-icon studio-close');
    node('h2','分享探索卡',top);
    iconButton(top,'edit','編輯',()=>openPanel('edit'),'studio-icon studio-edit');

    const periods=node('div',null,studio,'studio-periods');
    periods.setAttribute('role','group');periods.setAttribute('aria-label','統計範圍');
    const periodButtons=PERIODS.map(([id,label])=>{
        const button=action(periods,label,()=>{state.period=id;changed({fade:true});},'studio-segment');
        button.dataset.period=id;
        return button;
    });

    const stage=node('div',null,studio,'studio-stage');
    const canvas=node('canvas',null,stage,'studio-canvas');
    canvas.width=W;canvas.height=H;canvas.tabIndex=0;canvas.setAttribute('role','img');
    const toast=node('p',null,stage,'studio-toast');toast.setAttribute('role','status');toast.hidden=true;

    // Context row: history on the left, actions for the selected layer on the right.
    const context=node('div',null,studio,'studio-context');
    const undoButton=iconButton(context,'undo','復原',undo);
    const redoButton=iconButton(context,'redo','重做',redo);
    const selectionTools=node('div',null,context,'studio-selection');
    selectionTools.setAttribute('role','toolbar');selectionTools.setAttribute('aria-label','選取的圖層');
    iconButton(selectionTools,'adjust','調整',()=>openPanel(selectedLayer()?.kind==='text'?'text':'adjust'));
    iconButton(selectionTools,'down','下移一層',()=>layer(-1));
    iconButton(selectionTools,'up','上移一層',()=>layer(1));
    iconButton(selectionTools,'trash','刪除',remove);
    const unlock=action(context,'去打卡解鎖分享',()=>ctx.go('local-checkin'),'studio-unlock');

    const dock=node('div',null,studio,'studio-dock');
    const tools=node('div',null,dock,'studio-tools');
    const toolButtons={};
    for(const [id,name,label] of [['layout','layout','版型'],['photo','photo','照片'],['sticker','sticker','貼紙'],['text','text','文字']])
        toolButtons[id]=iconButton(tools,name,label,()=>openPanel(id),'studio-tool');
    const actions=node('div',null,dock,'studio-actions');
    const igButton=iconButton(actions,'instagram','Instagram 限時動態',()=>share('instagram'),'studio-share studio-ig');
    igButton.querySelector('span').textContent='限時動態';
    const saveButton=iconButton(actions,'save','儲存圖片',()=>share('save'),'studio-share studio-save');
    const moreButton=iconButton(actions,'more','更多',()=>openPanel('more'),'studio-more');

    const panel=node('section',null,studio,'studio-panel');
    panel.hidden=true;panel.setAttribute('role','region');
    const handle=action(panel,'',closePanel,'studio-handle');handle.setAttribute('aria-label','收合面板');
    const panelHead=node('div',null,panel,'studio-panel-head');
    const panelTitle=node('h3',null,panelHead);panelTitle.tabIndex=-1;
    action(panelHead,'完成',closePanel,'studio-done');
    const panelBody=node('div',null,panel,'studio-panel-body');

    let template=null,background=null,frame=0,saveTimer=0,toastTimer=0,gestureRecorded=false;
    const values=()=>storyValues(ctx.data,{period:state.period,styleId:state.styleId||null});
    const selectedLayer=()=>state.stickers.find(s=>s.id===state.selected)??null;
    const snapshot=()=>({stickers:state.stickers,showText:state.showText});
    function record(){state.history.record(snapshot());}

    function render(target=canvas,{preview=true}={}){
        const c=target.getContext('2d');
        c.clearRect(0,0,W,H);
        if(background)c.drawImage(background,0,0,W,H);
        const current=values();
        if(template&&state.showText)drawTextLayers(c,template,current);
        for(const s of state.stickers){
            c.save();
            c.translate(s.x,s.y);c.rotate(s.rotation);c.scale(s.scale,s.scale);
            if(s.kind==='text')drawTextLayer(c,s);
            else{
                const image=state.images.get(s.id);
                if(image)c.drawImage(image,-s.width/2,-s.height/2,s.width,s.height);
            }
            if(preview&&s.id===state.selected){
                c.lineWidth=4/s.scale;c.strokeStyle='#FF8600';c.setLineDash([16/s.scale,10/s.scale]);
                c.strokeRect(-s.width/2-8/s.scale,-s.height/2-8/s.scale,s.width+16/s.scale,s.height+16/s.scale);
            }
            c.restore();
        }
        if(preview&&!current.ready){
            c.save();
            c.fillStyle='rgba(7,53,74,.82)';c.fillRect(0,1700,W,140);
            c.fillStyle='#FFF8E8';c.font='800 52px "Round","Noto Sans TC",sans-serif';c.textAlign='center';c.textBaseline='middle';
            c.fillText('完成第一站打卡後解鎖輸出',540,1770);
            c.restore();
        }
    }
    function schedule(){
        if(frame)return;
        frame=requestAnimationFrame(()=>{frame=0;render();});
    }
    function fade(){
        if(!reduced())canvas.animate([{opacity:.25},{opacity:1}],{duration:240,easing:'ease-out'});
    }
    function say(text){
        clearTimeout(toastTimer);
        toast.textContent=text;toast.hidden=!text;
        if(text)toastTimer=setTimeout(()=>{toast.hidden=true;},4200);
    }
    function saveDraft(){
        clearTimeout(saveTimer);
        saveTimer=setTimeout(()=>{
            try{ctx.storage?.setItem(DRAFT_KEY,serializeDraft(state));}catch{say('裝置空間不足，草稿未能保存。');}
        },300);
    }
    function describe({refresh=true}={}){
        const current=values();
        for(const button of periodButtons)button.setAttribute('aria-pressed',String(button.dataset.period===state.period));
        const selected=selectedLayer();
        selectionTools.hidden=!selected;
        unlock.hidden=current.ready||Boolean(selected);
        undoButton.disabled=!state.history.canUndo;redoButton.disabled=!state.history.canRedo;
        igButton.disabled=saveButton.disabled=!current.ready;
        moreButton.disabled=!current.ready;
        const {style,summary}=current;
        canvas.setAttribute('aria-label','分享預覽：'+style.title+'，'+summary.stations+' 站、停留'+
            (summary.stayMinutes===null?'未記錄':summary.stayMinutes+' 分鐘')+'、'+summary.savedPlaces+' 處收藏，'+state.stickers.length+' 個自訂圖層');
        if(refresh&&(state.panel==='edit'||state.panel==='adjust'||state.panel==='text'))fillPanel(state.panel,false);
    }
    function changed({fade:withFade=false}={}){
        describe();schedule();saveDraft();
        if(withFade)fade();
    }

    // History: every edit records the previous snapshot once.
    function undo(){
        const previous=state.history.undo(snapshot());
        if(!previous)return;
        Object.assign(state,previous);
        if(!state.stickers.some(s=>s.id===state.selected))state.selected=null;
        changed();
    }
    function redo(){
        const next=state.history.redo(snapshot());
        if(!next)return;
        Object.assign(state,next);
        if(!state.stickers.some(s=>s.id===state.selected))state.selected=null;
        changed();
    }
    function update(fn){
        state.stickers=state.stickers.map(s=>s.id===state.selected?fn(s):s);
        schedule();saveDraft();
    }
    function layer(step){
        if(!state.selected)return;
        record();state.stickers=reorder(state.stickers,state.selected,step);changed();
    }
    function remove(){
        if(!state.selected)return;
        record();
        // Images stay cached so 復原 can bring the layer back.
        state.stickers=state.stickers.filter(s=>s.id!==state.selected);
        state.selected=null;changed();
    }
    function place(layerData){
        record();
        const slots=template?.stickerSlots??[[540,760]];
        const [slotX,y]=slots[state.stickers.length%slots.length];
        // Wide layers start centred so they never begin half outside the card.
        const half=layerData.width*layerData.scale/2;
        const x=Math.min(Math.max(slotX,half),W-half);
        const layerItem={...createSticker({x,y,...layerData}),...layerData.extra};
        delete layerItem.extra;
        state.stickers=[...state.stickers,layerItem];
        state.selected=layerItem.id;
        changed();
    }
    async function addAsset(src,label){
        try{
            const image=await loadImage(src);
            const id=nextId();
            state.images.set(id,image);
            place({id,label,width:image.naturalWidth,height:image.naturalHeight,scale:fitScale(image.naturalWidth,image.naturalHeight,280),
                kind:'asset',extra:{src}});
            say('已加入「'+label+'」');
        }catch{say('素材無法載入');}
    }
    async function addPhoto(src,label,cutout){
        say('正在處理照片…');
        let image;
        try{image=await loadImage(src);}catch{say('照片無法讀取');return;}
        let result=null,message='已加入白框照片';
        if(cutout){
            try{
                const cut=await removeBackground(image,say);
                result=addOutline(cut,Math.max(10,Math.round(Math.max(cut.width,cut.height)*0.025)));
                message='已去背並加上白邊';
            }catch(error){message=(error?.message==='找不到明顯主體'?'找不到明顯主體':'去背暫時無法使用')+'，已改用白框照片';}
        }
        result??=framePhoto(image);
        const id=nextId();
        state.images.set(id,result);
        place({id,label,width:result.width,height:result.height,scale:fitScale(result.width,result.height,400),rotation:-0.05,
            kind:'photo',photo:true,extra:{src:dataURL(result)}});
        say(message);
    }
    function addText(text,fontSize,color,align){
        const base={text,fontSize,color,align};
        const box=textBox(base,measure);
        place({id:nextId(),label:'文字：'+text.split('\n')[0].slice(0,12),...box,scale:1,kind:'text',extra:{...base,...box}});
    }
    function editText(change){
        const selected=selectedLayer();
        if(selected?.kind!=='text')return;
        const next={...selected,...change};
        Object.assign(next,textBox(next,measure));
        next.label='文字：'+next.text.split('\n')[0].slice(0,12);
        state.stickers=state.stickers.map(s=>s.id===next.id?next:s);
        schedule();saveDraft();
    }

    // Panels slide up below the preview; the preview shrinks instead of being covered.
    function openPanel(name){
        state.panel=name;
        studio.dataset.panel=name;
        panel.hidden=false;
        fillPanel(name,true);
        if(!reduced())panel.animate([{transform:'translateY(40px)',opacity:0},{transform:'none',opacity:1}],{duration:200,easing:'ease-out'});
        panelTitle.focus({preventScroll:true});
    }
    function closePanel(){
        const name=state.panel;
        state.panel=null;
        delete studio.dataset.panel;
        panel.hidden=true;
        panel.style.transform='';
        (toolButtons[name]??(name==='more'?moreButton:canvas)).focus?.({preventScroll:true});
    }
    function chip(parent,label,pressed,fn){
        const button=action(parent,label,fn,'studio-chip');
        button.setAttribute('aria-pressed',String(pressed));
        return button;
    }
    function grid(parent,items,empty){
        const box=node('div',null,parent,'studio-grid');
        if(!items.length){node('p',empty,box,'studio-empty');return box;}
        for(const [label,src,fn] of items){
            const button=action(box,'',fn??(()=>addAsset(src,label)),'studio-thumb');
            button.setAttribute('aria-label','加入'+label);
            const img=node('img',null,button);img.src=src;img.alt='';img.loading='lazy';
        }
        return box;
    }
    function slider(parent,label,min,max,step,value,onInput){
        const wrap=node('label',null,parent,'studio-slider');
        node('span',label,wrap);
        const input=node('input',null,wrap);
        Object.assign(input,{type:'range',min,max,step,value});
        let editing=false;
        input.addEventListener('input',()=>{if(!editing){record();editing=true;}onInput(Number(input.value));});
        input.addEventListener('change',()=>{editing=false;describe();});
        return input;
    }
    function fillPanel(name,fresh){
        if(!fresh&&panel.contains(document.activeElement)&&document.activeElement!==panelTitle)return;
        const titles={edit:'編輯',layout:'版型',photo:'照片',sticker:'貼紙',text:'文字',adjust:'調整圖層',more:'更多分享方式'};
        panelTitle.textContent=titles[name];
        panel.setAttribute('aria-label',titles[name]);
        panelBody.replaceChildren();
        ({edit:editPanel,layout:layoutPanel,photo:photoPanel,sticker:stickerPanel,text:textPanel,adjust:adjustPanel,more:morePanel})[name]();
    }
    function editPanel(){
        const current=values();
        node('h4','探索風格',panelBody);
        const styles=node('div',null,panelBody,'studio-chips');
        chip(styles,'自動判定',!state.styleId,()=>{state.styleId='';changed({fade:true});fillPanel('edit',true);});
        for(const row of explorationStyles)
            chip(styles,row.title,state.styleId===row.id,()=>{state.styleId=row.id;changed({fade:true});fillPanel('edit',true);});
        node('p',current.style.reason,panelBody,'studio-reason');
        if(current.ready&&current.summary.stayMinutes===null)node('p','停留時間只計入你在繪本確認的分鐘數，目前未記錄。',panelBody,'studio-reason');
        node('h4','圖層',panelBody);
        const list=node('div',null,panelBody,'studio-layers');
        if(!state.stickers.length)node('p','還沒有自訂圖層',list,'studio-empty');
        state.stickers.slice().reverse().forEach(s=>chip(list,s.label,s.id===state.selected,()=>{state.selected=s.id;changed();fillPanel('edit',true);}));
        if(state.stickers.length)action(panelBody,'清除所有自訂圖層',()=>{record();state.stickers=[];state.selected=null;changed();fillPanel('edit',true);},'studio-text-button');
    }
    function layoutPanel(){
        node('h4','主題',panelBody);
        const themes=node('div',null,panelBody,'studio-themes');
        const card=action(themes,'',()=>{},'studio-theme');
        card.setAttribute('aria-pressed','true');
        const img=node('img',null,card);img.src=template?.background??'assets/share/explorer/background.webp';img.alt='';
        node('span',template?.name?.split('｜')[0]??'順路探險家',card);
        node('p','目前只有這一款主題。',panelBody,'studio-empty');
        node('h4','構圖',panelBody);
        const options=node('div',null,panelBody,'studio-chips');
        chip(options,'完整資訊',state.showText,()=>{if(state.showText)return;record();state.showText=true;changed({fade:true});fillPanel('layout',true);});
        chip(options,'只留背景與自訂圖層',!state.showText,()=>{if(!state.showText)return;record();state.showText=false;changed({fade:true});fillPanel('layout',true);});
    }
    function photoPanel(){
        const options=node('div',null,panelBody,'studio-row');
        const cutWrap=node('label',null,options,'studio-check');
        const cut=node('input',null,cutWrap);cut.type='checkbox';cut.checked=state.cutout??true;
        node('span','自動去背',cutWrap);
        cut.addEventListener('change',()=>{state.cutout=cut.checked;});
        const upload=node('label',null,options,'studio-upload');
        upload.innerHTML=svg('photo')+'<span>從手機相簿選擇</span>';
        const input=node('input',null,upload);input.type='file';input.accept='image/*';
        input.addEventListener('change',()=>{
            const file=input.files[0];
            if(!file)return;
            if(!file.type.startsWith('image/')){say('請選擇圖片檔');return;}
            const url=URL.createObjectURL(file);
            addPhoto(url,'相簿照片',cut.checked).finally(()=>{URL.revokeObjectURL(url);input.value='';});
        });
        const photos=ctx.data.entries.filter(row=>row.photo);
        const thumbs=rows=>rows.slice(0,24).map(row=>[row.date+' 照片',row.photo,()=>addPhoto(row.photo,(row.journeyId?'旅行照片 ':'繪本照片 ')+row.date,cut.checked)]);
        node('h4','旅行照片',panelBody);
        grid(panelBody,thumbs(photos.filter(row=>row.journeyId)),'完成旅程並在繪本加照片後會出現在這裡');
        node('h4','繪本照片',panelBody);
        grid(panelBody,thumbs(photos.filter(row=>!row.journeyId)),'繪本還沒有照片');
        const consentWrap=node('label',null,panelBody,'studio-check studio-consent');
        const consent=node('input',null,consentWrap);consent.type='checkbox';consent.checked=Boolean(state.consent);
        node('span','我確認圖片中的照片可以公開分享',consentWrap);
        consent.addEventListener('change',()=>{state.consent=consent.checked;});
    }
    function stickerPanel(){
        const tabs=[['role','角色'],['stamp','地方章'],['badge','徽章'],['transport','交通'],['city','城市']];
        state.stickerTab??='role';
        const row=node('div',null,panelBody,'studio-chips');
        for(const [id,label] of tabs)chip(row,label,state.stickerTab===id,()=>{state.stickerTab=id;fillPanel('sticker',true);});
        const tab=state.stickerTab;
        if(tab==='role')grid(panelBody,Object.entries(roleNames).flatMap(([id,name])=>POSES.map(pose=>[name,'assets/characters/'+id+'/'+pose+'.png'])),'');
        else if(tab==='stamp'){
            const collected=new Set(ctx.data.visits.filter(r=>r.origin==='device'&&r.kind==='visit').map(r=>r.station));
            grid(panelBody,STAMPS.filter(([id])=>collected.has(id)).map(([,name,file])=>[name+'印章',file]),'到站打卡後可使用該站印章');
        }else if(tab==='badge'){
            grid(panelBody,earnedBadges(ctx.data.visits).map((badge,i)=>[badge.reward??'徽章','assets/badge-'+i%3+'.png']),'完成探索任務後可使用徽章');
        }else{
            const box=node('div',null,panelBody);
            node('p','正在載入…',box,'studio-empty');
            fetch('assets/city/library.json').then(r=>r.ok?r.json():Promise.reject()).then(rows=>{
                if(state.stickerTab!==tab||!box.isConnected)return;
                box.replaceChildren();
                grid(box,rows.filter(r=>(r.category==='Transportation')===(tab==='transport')).map(r=>[r.name,r.src]),'');
            }).catch(()=>{box.replaceChildren();node('p','素材暫時無法載入',box,'studio-empty');});
        }
    }
    function textPanel(){
        const selected=selectedLayer();
        const editing=selected?.kind==='text'?selected:null;
        state.textDraft??={text:'',fontSize:88,color:'#FFFFFF',align:'center'};
        const source=editing??state.textDraft;
        const area=node('textarea',null,panelBody,'studio-textarea');
        Object.assign(area,{rows:2,maxLength:200,value:source.text,placeholder:'輸入文字'});
        area.setAttribute('aria-label','文字內容');
        let typing=false;
        area.addEventListener('input',()=>{
            if(editing){if(!typing){record();typing=true;}editText({text:area.value||' '});}
            else state.textDraft.text=area.value;
        });
        area.addEventListener('change',()=>{typing=false;describe({refresh:false});});
        slider(panelBody,'字級',40,180,4,source.fontSize,value=>{if(editing)editText({fontSize:value});else state.textDraft.fontSize=value;});
        const colors=node('div',null,panelBody,'studio-swatches');
        colors.setAttribute('role','group');colors.setAttribute('aria-label','顏色');
        for(const [hex,name] of TEXT_COLORS){
            const b=action(colors,'',()=>{if(editing){record();editText({color:hex});describe();}else state.textDraft.color=hex;fillPanel('text',true);},'studio-swatch');
            b.style.setProperty('--swatch',hex);b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(source.color===hex));
        }
        const aligns=node('div',null,panelBody,'studio-chips');
        for(const [id,label] of [['left','靠左'],['center','置中'],['right','靠右']])
            chip(aligns,label,source.align===id,()=>{if(editing){record();editText({align:id});describe();}else state.textDraft.align=id;fillPanel('text',true);});
        if(editing)node('p','拖曳預覽中的文字可調整位置。',panelBody,'studio-empty');
        else action(panelBody,'加入文字',()=>{
            const text=area.value.trim();
            if(!text){say('請先輸入文字');area.focus();return;}
            addText(text,state.textDraft.fontSize,state.textDraft.color,state.textDraft.align);
            state.textDraft.text='';fillPanel('text',true);
        },'studio-primary');
    }
    function adjustPanel(){
        const selected=selectedLayer();
        if(!selected){node('p','先在預覽中點選一個圖層',panelBody,'studio-empty');return;}
        node('p',selected.label,panelBody,'studio-reason');
        slider(panelBody,'大小',Math.log(MIN_SCALE),Math.log(MAX_SCALE),0.01,Math.log(selected.scale),value=>update(s=>({...s,scale:Math.exp(value)})));
        const degrees=Math.round(((selected.rotation*180/Math.PI)+540)%360-180);
        slider(panelBody,'角度',-180,180,1,degrees,value=>update(s=>({...s,rotation:((value*Math.PI/180)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)})));
    }
    function morePanel(){
        const list=node('div',null,panelBody,'studio-list');
        const canFiles=Boolean(window.nodeNative)||typeof navigator.canShare==='function';
        const system=action(list,'系統分享面板',()=>share('system'),'studio-list-item');
        if(!canFiles){system.disabled=true;node('p','此瀏覽器不支援分享檔案',list,'studio-empty');}
        const copy=action(list,'複製圖片',()=>share('copy'),'studio-list-item');
        if(!(navigator.clipboard?.write&&globalThis.ClipboardItem)){copy.disabled=true;node('p','此瀏覽器不支援複製圖片',list,'studio-empty');}
        action(list,'下載 PNG',()=>share('download'),'studio-list-item');
    }

    async function exportBlob(){
        const output=document.createElement('canvas');
        output.width=W;output.height=H;
        render(output,{preview:false});
        return png(output);
    }
    async function share(mode){
        const current=values();
        if(!current.ready){say('完成第一站打卡後才能分享');return;}
        if(state.stickers.some(s=>s.photo)&&!state.consent){
            say('圖片含有照片，請先在「照片」勾選可以公開分享');
            openPanel('photo');
            return;
        }
        let blob;
        try{blob=await exportBlob();}catch{say('圖片輸出失敗');return;}
        const name='node-story-'+current.style.id+'.png';
        const file=new File([blob],name,{type:'image/png'});
        try{
            if(mode==='instagram'){
                if(window.nodeNative?.shareInstagramStory){await window.nodeNative.shareInstagramStory(blob);say('已開啟 Instagram 限時動態');return;}
                if(window.nodeNative){await window.nodeNative.shareFile(blob,name,'分享到 Instagram 限時動態');say('已開啟分享面板，請選擇 Instagram');return;}
                if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});say('已交給分享面板');return;}
                download(blob,name);
                say('此瀏覽器無法直接開啟 Instagram，已儲存圖片，請在限時動態選取這張圖');
                return;
            }
            if(mode==='system'){
                if(window.nodeNative){await window.nodeNative.shareFile(blob,name,'節點探索卡');return;}
                if(!navigator.canShare?.({files:[file]})){say('此瀏覽器不支援分享檔案，請改用儲存圖片');return;}
                await navigator.share({files:[file],title:'我的探索路徑'});
                say('已交給分享面板');return;
            }
            if(mode==='copy'){await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);say('圖片已複製');return;}
            if(window.nodeNative&&mode==='save'){await window.nodeNative.shareFile(blob,name,'儲存節點探索卡');return;}
            download(blob,name);
            say('圖片已儲存（1080 × 1920）');
        }catch(error){say(error?.name==='AbortError'?'已取消分享':'分享未完成，可改用儲存圖片');}
    }
    function leave(){
        if(window.history.state?.nodeFrom)window.history.back();
        else ctx.go('passport');
    }

    // Gestures: one finger drags, two fingers scale and rotate, the wheel scales (Shift rotates).
    const pointers=new Map();
    const toCanvas=event=>{
        const rect=canvas.getBoundingClientRect();
        return {x:(event.clientX-rect.left)*W/rect.width,y:(event.clientY-rect.top)*H/rect.height};
    };
    canvas.addEventListener('pointerdown',event=>{
        const point=toCanvas(event);
        if(pointers.size===0){
            const hit=hitTest(state.stickers,point.x,point.y);
            if((hit?.id??null)!==state.selected){state.selected=hit?.id??null;describe();schedule();}
            if(!hit)return;
            gestureRecorded=false;
        }
        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId,point);
        event.preventDefault();
    });
    canvas.addEventListener('pointermove',event=>{
        if(!pointers.has(event.pointerId))return;
        const point=toCanvas(event);
        if(!gestureRecorded){record();gestureRecorded=true;}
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
    const release=event=>{
        pointers.delete(event.pointerId);
        if(!pointers.size&&gestureRecorded){gestureRecorded=false;describe();}
    };
    canvas.addEventListener('pointerup',release);
    canvas.addEventListener('pointercancel',release);
    let wheelAt=0;
    canvas.addEventListener('wheel',event=>{
        if(!state.selected)return;
        event.preventDefault();
        if(Date.now()-wheelAt>600)record();
        wheelAt=Date.now();
        if(event.shiftKey)update(s=>rotateSticker(s,Math.sign(event.deltaY)*Math.PI/36));
        else update(s=>scaleSticker(s,event.deltaY<0?1.06:1/1.06));
        describe();
    },{passive:false});
    let keyAt=0;
    canvas.addEventListener('keydown',event=>{
        if(!state.selected)return;
        const step=event.shiftKey?60:15;
        const keys={ArrowLeft:s=>moveSticker(s,-step,0),ArrowRight:s=>moveSticker(s,step,0),ArrowUp:s=>moveSticker(s,0,-step),
            ArrowDown:s=>moveSticker(s,0,step),'+':s=>scaleSticker(s,1.08),'=':s=>scaleSticker(s,1.08),'-':s=>scaleSticker(s,1/1.08),
            '[':s=>rotateSticker(s,-Math.PI/36),']':s=>rotateSticker(s,Math.PI/36)};
        if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();remove();return;}
        if(keys[event.key]){
            event.preventDefault();
            if(Date.now()-keyAt>600)record();
            keyAt=Date.now();
            update(keys[event.key]);describe();
        }
    });
    studio.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&state.panel){event.preventDefault();closePanel();}
        if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z'&&!/INPUT|TEXTAREA/.test(event.target.tagName)){
            event.preventDefault();event.shiftKey?redo():undo();
        }
    });

    // Drag the handle down to collapse the panel.
    let dragStart=null;
    handle.addEventListener('pointerdown',event=>{if(!event.isPrimary)return;handle.setPointerCapture(event.pointerId);dragStart=event.clientY;});
    handle.addEventListener('pointermove',event=>{if(dragStart===null)return;panel.style.transform=`translateY(${Math.max(0,event.clientY-dragStart)}px)`;});
    const endDrag=event=>{
        if(dragStart===null)return;
        const distance=event.clientY-dragStart;dragStart=null;
        if(distance>=60)closePanel();else panel.style.transform='';
    };
    handle.addEventListener('pointerup',endDrag);
    handle.addEventListener('pointercancel',()=>{dragStart=null;panel.style.transform='';});
    handle.addEventListener('click',event=>{if(panel.style.transform)event.preventDefault();});

    // Restore cached or drafted images, then the template.
    async function restoreImages(){
        const missing=state.stickers.filter(s=>s.kind!=='text'&&!state.images.has(s.id)&&s.src);
        const failed=[];
        await Promise.all(missing.map(async s=>{
            try{state.images.set(s.id,await loadImage(s.src));}catch{failed.push(s.id);}
        }));
        if(failed.length){state.stickers=state.stickers.filter(s=>!failed.includes(s.id));saveDraft();}
        schedule();
    }
    describe();
    if(state.panel)openPanel(state.panel);
    if(state.notice){say(state.notice);state.notice='';}
    restoreImages();
    loadTemplate(TEMPLATE).then(async loaded=>{
        template=loaded;
        const [a,b]=Array.isArray(loaded.accent)?loaded.accent:['#29C2F2','#C8F773'];
        studio.style.setProperty('--glow-a',a);studio.style.setProperty('--glow-b',b);
        background=await loadImage(loaded.background);
        if(document.fonts?.load)await Promise.allSettled(['900 40px Round','900 40px "Noto Sans TC"','800 40px "Noto Sans TC"'].map(font=>document.fonts.load(font)));
        render();
    }).catch(()=>say('模板無法載入，請稍後再試'));
}
