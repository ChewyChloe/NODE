const routes=Object.fromEntries([
    ['home','首頁'],['map','地圖'],['explore','探索'],['passport','護照'],['user','我的'],
    ['local-settings','個人設定'],['plan','行程設定'],['core-lens','時間透鏡'],['core-journeys','行程守護'],
    ['core-companion','旅行小旅伴'],['local-calendar-import','匯入行事曆'],['local-activities','沿線活動'],
    ['core-group','順路共遊'],['core-window','車窗導覽'],['core-city','我的小城市'],['local-journal','城市日誌'],
    ['local-share','分享紀念卡'],['local-avatar','更換大頭貼']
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
const boardNotes=id=>state(id).notes.filter(note=>note.device===draft.device);
function validate(value){
    const fresh={order:Object.keys(routes),pages:{},zoom:55,device:'mobile'};
    if(value?.version!==1)return fresh;
    const order=Array.isArray(value.order)?value.order.filter(id=>Object.hasOwn(routes,id)):[];
    fresh.order=[...new Set([...order,...fresh.order])];
    if(Object.hasOwn(widths,value.device))fresh.device=value.device;
    if(Number.isFinite(value.zoom))fresh.zoom=Math.max(25,Math.min(100,value.zoom));
    for(const id of fresh.order){
        const page=value.pages?.[id];
        if(!page)continue;
        fresh.pages[id]={css:typeof page.css==='string'?page.css.slice(0,16000):'',
            notes:(Array.isArray(page.notes)?page.notes:[]).filter(note=>note&&Number.isFinite(note.x)&&
                Number.isFinite(note.y)&&note.x>=0&&note.x<=widths[note.device==='desktop'?'desktop':'mobile']&&note.y>=0&&typeof note.text==='string')
                .slice(0,100).map(({x,y,text,device,route,dialog,object})=>({x,y,text:text.slice(0,1000),
                    object:object&&typeof object.selector==='string'&&typeof object.label==='string'?
                        {selector:object.selector.slice(0,500),label:object.label.slice(0,120)}:null,
                    dialog:typeof dialog==='string'&&/^[a-z0-9-]+$/.test(dialog)?dialog:null,device:device==='desktop'?'desktop':'mobile',
                    route:typeof route==='string'&&/^#[a-z0-9-]+$/.test(route)?route:'#'+id}))};
    }
    return fresh;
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
        if(y<0||y>844)return;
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
                findObject(frame,note.object??{})?.scrollIntoView({block:'center'});
                paintPins(id);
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
    for(const entry of byId('pages').children)entry.setAttribute('aria-current',String(entry.dataset.route===id));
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
    iframe.title=routes[id];iframe.loading='lazy';iframe.src='../?design-board=1#'+id;
    const pins=element(viewport,'div','pins');
    const selection=element(viewport,'div','target-outline');selection.hidden=true;
    const frame={card,label,viewport,iframe,pins,outline:selection};
    frames.set(id,frame);
    iframe.addEventListener('load',()=>{
        style(frame,id);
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
        frame.viewport.style.height=(844*factor)+'px';
        paintPins(id);
    }
}
function render(){
    active=null;armed=false;inspector.hidden=true;frames.clear();board.replaceChildren();
    target=null;instruction.hidden=true;
    byId('pages').replaceChildren();
    draft.order.forEach(id=>{
        addFrame(id);
        button(byId('pages'),routes[id],()=>{
            select(id);frames.get(id).card.scrollIntoView({block:'nearest',inline:'center'});
        }).dataset.route=id;
    });
    scale();
}
render();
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
        draft=validate(value);render();save();status.textContent='白板已匯入。';
    }catch{status.textContent='無法讀取這個白板檔案。';}
    finally{event.target.value='';}
};
