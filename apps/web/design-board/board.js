const routes=Object.fromEntries([
    ['home','首頁'],['map','地圖'],['explore','探索'],['passport','護照'],['user','我的'],
    ['local-settings','個人設定'],['plan','行程設定'],['core-lens','時間透鏡'],['core-journeys','行程守護'],
    ['core-companion','旅行小旅伴'],['local-calendar-import','匯入行事曆'],['local-activities','沿線活動'],
    ['core-group','順路共遊'],['core-window','車窗導覽'],['core-city','我的小城市'],['local-journal','城市日誌'],
    ['local-share','分享紀念卡'],['local-avatar','更換大頭貼']
]);
const completedNotes=new Set([
    "0776d9643dfa33cc1ed3eadbe09aca51c63d55314acfe4fe89557d89c0f96a16",
    "bb91ad2a02b9ac99ccae960e2016efbdac0080b669451d5c1b84ee7abd8b384e",
    "58e531e7cd2f678a1928778ea75dc74d3e39c6c86cd1dd2c96dbf4042de8a970",
    "82d65dfced63b6cc7c949293c9cedef8e39af0c546f40f9dd9179eea8ae20c92",
    "12856e69cd1acbfd9efedc8e66b475d2ae676ca0c46362a1898e0cf05593503b",
    "6d69553c176f8f8ed267c4280c7b92e1e1ee5f6902e63e5a2743b92976a92ff0",
    "cdeff1d4b18e62a3f4a0499c8c669f2cccee7653c334f4955a532ab164cf4329",
    "e416d0ee3066b2396a817153e9ebbf386b9f51a4a780a653fd63fd62aec5c583",
    "2a1f1983d1bd484e6531e1796972f803ffdd8ca63e46431acb9cc52f2be639ad",
    "ca9fd2286bbb8f0b337504a1e2b65890bda0eeb26099d957a39c8495e6115fab",
    "cb5e3af751e360396a0d075ff63e0b1d7d8613fec14e20d3d4bc7a755fb5eb37",
    "89ad5a1ee0baf9d6b03932e0d6e30011a7c59bab280d09c88bdc7d5f3be027d9",
    "16497f338d63a44be9daa7a1a7ce9984fd6e459609a66f9bdc471d91c2e6028c",
    "bee11d2ba25ac205e92cd64236c2bf6b1a36a3ac288606a7e3c9d1dc8accb45d",
    "a5592747c8e844f9e835cdcf99bda3da25664ce6db05843fc3fc9dc768edc510",
    "3caf4ac20e29e8b9c1bab02e14b1ce606549ae7683aa1e61aadc286c26d69c73",
    "ff675de9a56651f559837302800610e657bbe62631e9ac537466dd95427248a4",
    "7ba6d3d4bae03dae49eddcf1c4f5b46870138f5bf353cfd4d6d91930559e5eae",
    "025e3475e72e80c05c9a8c6b708792ef1fa6136808d2220d6432c698925f701a",
    "30c693b4a6133792cbcb4a3d404d4e72f5fd974a628e92b9664db9f56598f6f0",
    "6779b00aea634b50e5dbe73f4ae791966fa44cd269c2db70bac57c1173d3e2f5",
    "10d27a8c13060ce21f1ab18be7e5222161bdff56e9451fa35caa8ba8381b5479",
    "3f1b13ae9a49c856a3f5e0ad3dbbdb91d65e2da516a33471639a333bb08f121d",
    "7a09d3a5e9d012428ff403c6e6c6e8e439848d7e4627b07e9a2249b1e6adb968",
    "69f554d5191d52ee4184690ec45bfb9263e4ec69952248ebd9358a2522e559f6",
    "0ef1aac837d5b7b393edb9f745b99b318a6eac5e997d976fb5b7b00c358c69de",
    "0f4ad603100fa08f6a7ddc9bbdaa7e4dc674ba0c6b3c488dbcb956a43118beba",
    "bdafcdc7bb560de13894249ccbd70d61dd0439483b032f70500b3be2b7813f08",
    "eef7d924ef080588a517354911f039122a8536dd1c456a6c7bf9d17e495479bc",
    "917139ee855d2dd1f783139be5b669e6504aa0b5c5bbe671233fbb2de246ddc9",
    "a5ec8675411f42203cf7f0ed2bdf7401b936eaf9a2b6330830002f3121dea94c",
    "05ad2dd1aed32a9fd79c1a31e7dac4b15cf4676e8458c17d482a1235af6becad",
    "f585f6f3adf98cf364f1f4679ea80d61ff778a543040705cc245153fc19a752b",
    "357dd46e8bbe3ff9bd12bb54c17d0d471da45a0c0e28859cd0b5c52a60efa8a3",
    "53b0967e95577c5521353dcc046ac7571d708031ad875bfefd85281764c937b8",
    "1f80fab7f2568d6505d95c35bad1bcca3f0acfe8ed9dd050428fe977ea96ce87",
    "7e6816486ce25c9cc11e35442159e3c2221d23e67c9e70d7869f5d764c5765ba",
    "62e1adb8ca4295b23abd383bce83e410faa50f05320a20aa07c2e5a7c5bd6167",
    "ef1db8cd3411cc93a47959f9b573af06fdb3dd179264ccbe487d4486e5f7d75b",
    "eaf47e3b0a0e2108d999c384d63e65615b1280efe533f17caa37f14d188f38c1",
    "0f2f1f7e0ba3cab08fbd9948de97f4f8be311344415bdb53c777cbd383c4eea8",
    "a6a254dee75606daf3afd90438d4319003d59993b3aed3636bda06658feaec51"
]);
const storageKey='node-design-board.v1';
const byId=id=>document.getElementById(id);
const board=byId('board'), inspector=byId('inspector'), mark=byId('mark'), notes=byId('notes');
const zoom=byId('zoom'), css=byId('css'), status=byId('status');
const frames=new Map();
const objects=byId('object'), instruction=byId('instruction'), command=byId('command');
let target=null;
const widths={mobile:390,desktop:1280};
const screenWidth=()=>widths[draft.device];
const boardNotes=id=>state(id).notes.filter(note=>note.device===draft.device&&!note.archived);
function validate(value){
    const fresh={order:Object.keys(routes),pages:{},zoom:55,device:'mobile'};
    if(value?.version!==1)return fresh;
    const order=Array.isArray(value.order)?value.order.filter(id=>Object.hasOwn(routes,id)):[];
    fresh.order=[...new Set([...order,...fresh.order])];
    if(Object.hasOwn(widths,value.device))fresh.device=value.device;
    if(Number.isFinite(value.zoom))fresh.zoom=Math.max(10,Math.min(100,value.zoom));
    for(const id of fresh.order){
        const page=value.pages?.[id];
        if(!page)continue;
        fresh.pages[id]={css:typeof page.css==='string'?page.css.slice(0,16000):'',
            notes:(Array.isArray(page.notes)?page.notes:[]).filter(note=>note&&Number.isFinite(note.x)&&
                Number.isFinite(note.y)&&note.x>=0&&note.x<=widths[note.device==='desktop'?'desktop':'mobile']&&note.y>=0&&typeof note.text==='string')
                .slice(0,100).map(({x,y,text,device,route,dialog,object,archived})=>({x,y,text:text.slice(0,1000),archived:archived===true,
                    object:object&&typeof object.selector==='string'&&typeof object.label==='string'?
                        {selector:object.selector.slice(0,500),label:object.label.slice(0,120)}:null,
                    dialog:typeof dialog==='string'&&/^[a-z0-9-]+$/.test(dialog)?dialog:null,device:device==='desktop'?'desktop':'mobile',
                    route:typeof route==='string'&&/^#[a-z0-9-]+$/.test(route)?route:'#'+id}))};
    }
    return fresh;
}
async function archiveCompleted(snapshot){
    if(!globalThis.crypto?.subtle)return;
    const jobs=Object.entries(snapshot.pages).flatMap(([page,record])=>record.notes
        .filter(note=>!note.archived&&note.object).map(async note=>{
            const key=JSON.stringify([page,note.device,note.route,note.text,note.object.selector]);
            const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
            const digest=[...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
            return {note,digest};
        }));
    const matched=(await Promise.all(jobs)).filter(({digest})=>completedNotes.has(digest));
    if(draft!==snapshot||!matched.length)return;
    for(const {note} of matched)note.archived=true;
    save();
    if(active&&!inspector.hidden)renderNotes();
    for(const id of frames.keys())paintPins(id);
}
function load(){
    try{return validate(JSON.parse(localStorage.getItem(storageKey)));}catch{return validate(null);}
}
let draft=load(),active=null,armed=false,browsing=false;
const state=(id)=>draft.pages[id]??={css:'',notes:[]};
function save(){
    try{localStorage.setItem(storageKey,JSON.stringify({version:1,...draft}));}
    catch{status.textContent='裝置暫時無法保存，請先匯出白板。';}
}
function button(parent,label,handler){
    const el=document.createElement('button');
    el.type='button';el.textContent=label;el.addEventListener('click',handler);parent.append(el);
    return el;
}
function element(parent,tag,className){
    const el=document.createElement(tag);el.className=className;parent.append(el);return el;
}
function style(frame,id){
    const doc=frame.iframe.contentDocument;
    if(!doc?.head)return;
    const existing=doc.getElementById('node-board-css')??element(doc.head,'style','');
    existing.id='node-board-css';
    existing.textContent=state(id).css;
}
function descriptor(element){
    if(!element)return null;
    const target=element.closest('[data-design-object],button,a,label,input,select,textarea,h1,h2,h3,h4,p,img,summary,[role=button]')??element;
    if(target.matches('body,html,#app'))return null;
    const path=[];
    for(let node=target;node&&node!==target.ownerDocument.body;node=node.parentElement){
        if(node.dataset?.designObject){
            path.unshift('[data-design-object="'+CSS.escape(node.dataset.designObject)+'"]');break;
        }
        if(node.id){path.unshift('#'+CSS.escape(node.id));break;}
        const index=[...node.parentElement.children].indexOf(node)+1;
        path.unshift(node.localName+':nth-child('+index+')');
    }
    return {selector:path.join(' > '),label:(target.getAttribute('aria-label')||target.getAttribute('alt')||
        target.textContent.trim()||target.localName).replace(/\s+/g,' ').slice(0,80)};
}
function prepareInstruction(id,note){
    target={id,note};command.value='';byId('target').textContent=note.object.label;
    instruction.hidden=false;setMode(false);paintPins(id);command.focus();
}
function objectNote(frame,id,hit,x,y){
    const dialog=hit?.closest('dialog[open][id]');
    return {device:draft.device,route:frame.iframe.contentWindow.location.hash||'#'+id,
        dialog:dialog?.id??null,x:Math.min(screenWidth(),Math.max(0,x)),
        y:Math.max(0,y+(dialog?.scrollTop??frame.iframe.contentWindow.scrollY)),text:''};
}
function findObject(frame,item){
    try{
        const el=frame.iframe.contentDocument?.querySelector(item.selector);
        if(!el)return null;
        const {label}=descriptor(el)??{};
        return el.hasAttribute('data-design-object')||label===item.label?el:null;
    }catch{return null;}
}
function outline(frame,element){
    frame.outline.hidden=!element;
    if(!element)return;
    const {x,y,width,height}=element.getBoundingClientRect(),factor=draft.zoom/100;
    Object.assign(frame.outline.style,{left:x*factor+'px',top:y*factor+'px',width:width*factor+'px',height:height*factor+'px'});
}
function paintPins(id){
    const frame=frames.get(id);
    frame.pins.classList.toggle('armed',!browsing);
    frame.iframe.tabIndex=browsing?0:-1;
    outline(frame,target?.id===id?findObject(frame,target.note.object):null);
    frame.pins.replaceChildren();
    const window=frame.iframe.contentWindow;
    const offset=window?.scrollY??0;
    const factor=draft.zoom/100;
    boardNotes(id).forEach((note,index)=>{
        if(note.route!==(window?.location.hash||'#'+id))return;
        const dialog=note.dialog?frame.iframe.contentDocument?.getElementById(note.dialog):null;
        if(note.dialog&&!dialog?.open)return;
        const rect=note.object&&findObject(frame,note.object)?.getBoundingClientRect();
        const y=rect?rect.top+10:note.y-(dialog?.scrollTop??offset);
        const x=rect?Math.min(rect.right-8,screenWidth()-16):note.x;
        if(y<0||y>frame.height)return;
        const pin=button(frame.pins,index+1,event=>{
            event.stopPropagation();select(id);notes.querySelectorAll('textarea')[index]?.focus();
        });
        pin.className='pin';
        pin.setAttribute('aria-label','標記 '+(index+1));
        pin.style.left=(x*factor)+'px';pin.style.top=(y*factor)+'px';
    });
}
function renderNotes(){
    notes.replaceChildren();
    const history=byId('history'), archive=byId('archived-notes');
    const previous=state(active).notes.filter(note=>note.device===draft.device&&note.archived);
    history.hidden=!previous.length;
    archive.replaceChildren();
    for(const note of previous)element(archive,'li','').textContent=note.text;
    for(const [index,note] of boardNotes(active).entries()){
        const item=element(notes,'li','');
        if(note.object){
            element(item,'strong','').textContent=note.object.label;
            button(item,'複製指令',async()=>{
                try{
                    await navigator.clipboard.writeText(routes[active]+'／'+draft.device+'／'+note.route+'\n物件：'+note.object.label+'\n定位：'+note.object.selector+'\n'+note.text);
                    report('已複製指令');
                }catch{report('無法複製，請使用匯出修改。');}
            });
        }
        button(item,'定位標記 '+(index+1),()=>{
            const id=active,frame=frames.get(id),view=frame.iframe.contentWindow;
            if(view.location.hash!==note.route)view.location.hash=note.route;
            setTimeout(()=>{
                const dialog=note.dialog?view.document.getElementById(note.dialog):null;
                if(dialog instanceof view.HTMLDialogElement){
                    if(!dialog.open)dialog.showModal();
                    dialog.scrollTop=Math.max(0,note.y-200);
                }else view.scrollTo(0,Math.max(0,note.y-200));
                const target=findObject(frame,note.object??{});
                if(dialog&&target)target.scrollIntoView({block:'center'});
                paintPins(id);
                const pin=frame.pins.querySelector('[aria-label="標記 '+(index+1)+'"]');
                if(pin)pin.scrollIntoView({block:'center',inline:'center'});
                else frame.card.scrollIntoView({block:'start',inline:'center'});
            },80);
        });
        const input=element(item,'textarea','');
        input.setAttribute('aria-label','標記 '+(index+1)+' 的說明');
        input.placeholder='這裡要怎麼改？';input.maxLength=1000;input.value=note.text;
        input.addEventListener('input',()=>{note.text=input.value;save();});
        button(item,'刪除標記',()=>{state(active).notes.splice(state(active).notes.indexOf(note),1);save();renderNotes();paintPins(active);});
    }
}
function select(id){
    active=id;target=null;instruction.hidden=true;setMode(false);inspector.hidden=false;
    byId('pages').value=id;
    byId('title').textContent=routes[id];css.value=state(id).css;
    renderNotes();
    for(const [key,frame] of frames){frame.label.setAttribute('aria-current',String(id===key));paintPins(key);}
}
function move(id,change){
    const index=draft.order.indexOf(id),next=index+change;
    if(next<0||next>=draft.order.length)return;
    [draft.order[index],draft.order[next]]=[draft.order[next],id];
    // moveBefore preserves the iframe's current view where supported.
    const frame=frames.get(id).card, other=frames.get(draft.order[index]).card;
    const before=change<0?other:other.nextSibling;
    if(board.moveBefore)board.moveBefore(frame,before);else board.insertBefore(frame,before);
    save();
}
function addFrame(id){
    const card=element(board,'section','frame');
    const head=element(card,'div','frame-head');
    const label=button(head,routes[id],()=>select(id));
    label.setAttribute('aria-label','編輯 '+routes[id]);
    for(const [text,delta,name] of [['‹',-1,'往左移'],['›',1,'往右移']]){
        button(head,text,()=>move(id,delta)).setAttribute('aria-label',routes[id]+' '+name);
    }
    const viewport=element(card,'div','viewport');
    const iframe=element(viewport,'iframe','');
    iframe.title=routes[id];iframe.loading='lazy';iframe.src='../?design-board=1&review=home-recommendation#'+id;
    const pins=element(viewport,'div','pins');
    const selection=element(viewport,'div','target-outline');selection.hidden=true;
    const frame={card,label,viewport,iframe,pins,outline:selection,height:480};
    frames.set(id,frame);
    iframe.addEventListener('load',()=>{
        const doc=iframe.contentDocument;
        if(!doc?.head||!doc.getElementById('app'))return;
        const layout=element(doc.head,'style','');
        layout.textContent=`
            html {overflow:hidden}
            #app, #app[data-page="core-companion"], #app .screen.core-companion {min-height:0}
            #app[data-page] > nav {position:static}
            #app .screen.map.corridor-page, #app .screen.local-activities, #app .screen.core-companion {padding-bottom:12px}
            #app .map .node-map-viewport {height:480px}
        `;
        style(frame,id);
        frame.sizeObserver?.disconnect();
        frame.sizeObserver=new ResizeObserver(()=>{
            if(frames.get(id)!==frame){frame.sizeObserver.disconnect();return;}
            const app=doc.getElementById('app');
            if(!app)return;
            const height=Math.max(160,Math.ceil(app.getBoundingClientRect().bottom+iframe.contentWindow.scrollY));
            if(frame.height===height)return;
            frame.height=height;
            frame.iframe.style.height=height+'px';
            frame.viewport.style.height=height*draft.zoom/100+'px';
            paintPins(id);
        });
        frame.sizeObserver.observe(doc.getElementById('app'));
        iframe.contentWindow.addEventListener('hashchange',()=>paintPins(id));
        iframe.contentWindow.addEventListener('scroll',()=>paintPins(id),{passive:true,capture:true});
        const observer=new MutationObserver(()=>paintPins(id));
        observer.observe(iframe.contentDocument.body,{subtree:true,attributes:true,attributeFilter:['open']});
        paintPins(id);
    });
    pins.addEventListener('pointermove',event=>{
        if(browsing||event.pointerType==='touch'||(armed==='pin'&&active===id))return;
        const rect=viewport.getBoundingClientRect(),factor=draft.zoom/100;
        const hit=iframe.contentDocument.elementFromPoint((event.clientX-rect.left)/factor,(event.clientY-rect.top)/factor);
        const object=descriptor(hit);
        outline(frame,object?findObject(frame,object):null);
    });
    pins.addEventListener('pointerleave',()=>{if(target?.id!==id)outline(frame,null);});
    pins.addEventListener('click',event=>{
        if(browsing||event.target!==pins||state(id).notes.length>=100)return;
        const pinMode=armed==='pin'&&active===id;
        if(active!==id||inspector.hidden)select(id);
        const rect=viewport.getBoundingClientRect(),factor=draft.zoom/100;
        const x=(event.clientX-rect.left)/factor,y=(event.clientY-rect.top)/factor;
        const hit=iframe.contentDocument.elementFromPoint(x,y);
        const note=objectNote(frame,id,hit,x,y);
        if(!pinMode){
            note.object=descriptor(hit);
            if(!note.object)return;
            prepareInstruction(id,note);
            return;
        }
        state(id).notes.push(note);
        setMode(false);
        save();paintPins(id);renderNotes();notes.querySelector('li:last-child textarea')?.focus();
    });
}
function scale(){
    byId('device').value=draft.device;
    zoom.value=draft.zoom;byId('scale').textContent=draft.zoom+'%';
    const factor=draft.zoom/100;
    board.style.setProperty('--scale',factor);
    for(const [id,frame] of frames){
        frame.iframe.style.width=screenWidth()+'px';
        frame.viewport.style.width=(screenWidth()*factor)+'px';
        frame.iframe.style.height=frame.height+'px';
        frame.viewport.style.height=(frame.height*factor)+'px';
        paintPins(id);
    }
}
function render(){
    active=null;armed=false;inspector.hidden=true;
    for(const frame of frames.values())frame.sizeObserver?.disconnect();
    frames.clear();board.replaceChildren();
    target=null;instruction.hidden=true;
    const pages=byId('pages');
    pages.replaceChildren(new Option('跳到頁面',''));
    for(const id of draft.order){
        addFrame(id);pages.add(new Option(routes[id],id));
    }
    pages.onchange=()=>{
        if(!pages.value)return;
        select(pages.value);
        frames.get(pages.value).card.scrollIntoView({block:'start',inline:'center'});
    };
    scale();
}
render();
archiveCompleted(draft);
byId('device').addEventListener('change',event=>{
    draft.device=event.target.value;
    if(active)select(active);
    scale();save();
});
zoom.addEventListener('input',()=>{draft.zoom=Number(zoom.value);scale();save();});
let noticeTimer;
function report(text){
    status.textContent=text;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{status.textContent='';},4000);
}
function setMode(mode){
    armed=mode;
    mark.setAttribute('aria-pressed',String(mode==='pin'));
    objects.setAttribute('aria-pressed',String(mode==='object'));
    const picker=byId('object-picker');
    picker.hidden=mode!=='object';
    if(picker.hidden)return;
    const select=byId('candidates'),frame=frames.get(active),doc=frame.iframe.contentDocument;
    const scope=doc?.querySelector('dialog[open]')??doc;
    const nodes=[...scope?.querySelectorAll('button,a,input,select,textarea,h1,h2,h3,h4,img,summary,[data-design-object]')??[]]
        .filter(el=>el.getClientRects().length).slice(0,150);
    select.replaceChildren(new Option('選一個物件',''));
    for(const [index,el] of nodes.entries())select.add(new Option(descriptor(el)?.label??el.localName,String(index)));
    select.onchange=()=>{
        if(select.value==='')return;
        const hit=nodes[Number(select.value)],object=descriptor(hit);
        if(!object)return;
        hit.scrollIntoView({block:'center'});
        const rect=hit.getBoundingClientRect();
        prepareInstruction(active,{...objectNote(frame,active,hit,rect.x+rect.width/2,rect.y+rect.height/2),object});
    };
}
function setBrowsing(value){
    browsing=value;
    byId('browse').setAttribute('aria-pressed',String(value));
    byId('browse').textContent=value?'結束預覽':'操作預覽';
    board.classList.toggle('browsing',value);
    for(const id of frames.keys())paintPins(id);
}
byId('browse').onclick=()=>{
    target=null;instruction.hidden=true;setMode(false);
    setBrowsing(!browsing);
};
function toggleMode(mode){
    if(!active)return;
    if(browsing)setBrowsing(false);
    target=null;instruction.hidden=true;
    setMode(armed===mode?false:mode);
    if(armed)frames.get(active).card.scrollIntoView({block:'nearest',inline:'center'});
    paintPins(active);
}
mark.onclick=()=>toggleMode('pin');
objects.onclick=()=>toggleMode('object');
instruction.onsubmit=event=>{
    event.preventDefault();
    if(!target||!command.value.trim()||state(target.id).notes.length>=100)return;
    state(target.id).notes.push({...target.note,text:command.value.trim()});
    const id=target.id;
    target=null;instruction.hidden=true;save();renderNotes();paintPins(id);
    notes.lastElementChild?.querySelector('textarea')?.focus();
    report('已加入修改清單');
};
byId('close').onclick=()=>{
    inspector.hidden=true;target=null;instruction.hidden=true;setMode(false);
    if(active){paintPins(active);frames.get(active).label.focus();}
};
window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&armed){setMode(false);paintPins(active);objects.focus();}
});
byId('apply').onclick=()=>{
    state(active).css=css.value.slice(0,16000);
    style(frames.get(active),active);save();
};
byId('export').onclick=()=>{
    const blob=new Blob([JSON.stringify({version:1,...draft},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='node-design-board.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
};
byId('import').onchange=async event=>{
    const file=event.target.files[0];
    if(!file)return;
    try{
        if(file.size>2_000_000)throw new Error();
        const value=JSON.parse(await file.text());
        if(value?.version!==1)throw new Error();
        draft=validate(value);render();save();await archiveCompleted(draft);status.textContent='白板已匯入。';
    }catch{status.textContent='無法讀取這個白板檔案。';}
    finally{event.target.value='';}
};
