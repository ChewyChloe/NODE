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
                .slice(0,100).map(({x,y,text,device,route,dialog})=>({x,y,text:text.slice(0,1000),
                    dialog:typeof dialog==='string'&&/^[a-z0-9-]+$/.test(dialog)?dialog:null,device:device==='desktop'?'desktop':'mobile',
                    route:typeof route==='string'&&/^#[a-z0-9-]+$/.test(route)?route:'#'+id}))};
    }
    return fresh;
}
function load(){
    try{return validate(JSON.parse(localStorage.getItem(storageKey)));}catch{return validate(null);}
}
let draft=load(),active=null,armed=false;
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
function paintPins(id){
    const frame=frames.get(id);
    frame.pins.classList.toggle('armed',armed&&active===id);
    frame.pins.replaceChildren();
    const window=frame.iframe.contentWindow;
    const offset=window?.scrollY??0;
    const factor=draft.zoom/100;
    boardNotes(id).forEach((note,index)=>{
        if(note.route!==(window?.location.hash||'#'+id))return;
        const dialog=note.dialog?frame.iframe.contentDocument?.getElementById(note.dialog):null;
        if(note.dialog&&!dialog?.open)return;
        const y=note.y-(dialog?.scrollTop??offset);
        if(y<0||y>844)return;
        const pin=button(frame.pins,index+1,event=>{
            event.stopPropagation();select(id);notes.querySelectorAll('textarea')[index]?.focus();
        });
        pin.className='pin';
        pin.setAttribute('aria-label','標記 '+(index+1));
        pin.style.left=(note.x*factor)+'px';pin.style.top=(y*factor)+'px';
    });
}
function renderNotes(){
    notes.replaceChildren();
    for(const [index,note] of boardNotes(active).entries()){
        const item=element(notes,'li','');
        button(item,'定位標記 '+(index+1),()=>{
            const view=frames.get(active).iframe.contentWindow;
            if(view.location.hash!==note.route)view.location.hash=note.route;
            setTimeout(()=>{
                const dialog=note.dialog?view.document.getElementById(note.dialog):null;
                if(dialog instanceof view.HTMLDialogElement){
                    if(!dialog.open)dialog.showModal();
                    dialog.scrollTop=Math.max(0,note.y-200);
                }else view.scrollTo(0,Math.max(0,note.y-200));
                paintPins(active);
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
    active=id;armed=false;mark.setAttribute('aria-pressed','false');inspector.hidden=false;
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
    const frame={card,label,viewport,iframe,pins};
    frames.set(id,frame);
    iframe.addEventListener('load',()=>{
        style(frame,id);
        iframe.contentWindow.addEventListener('hashchange',()=>paintPins(id));
        iframe.contentWindow.addEventListener('scroll',()=>paintPins(id),{passive:true,capture:true});
        const observer=new MutationObserver(()=>paintPins(id));
        observer.observe(iframe.contentDocument.body,{subtree:true,attributes:true,attributeFilter:['open']});
        paintPins(id);
    });
    pins.addEventListener('click',event=>{
        if(!armed||active!==id||event.target!==pins||state(id).notes.length>=100)return;
        const rect=viewport.getBoundingClientRect(),factor=draft.zoom/100;
        const x=(event.clientX-rect.left)/factor,y=(event.clientY-rect.top)/factor;
        const dialog=iframe.contentDocument.elementFromPoint(x,y)?.closest('dialog[open][id]');
        state(id).notes.push({device:draft.device,route:iframe.contentWindow.location.hash||'#'+id,
            dialog:dialog?.id??null,x,y:y+(dialog?.scrollTop??iframe.contentWindow.scrollY),text:''});
        armed=false;mark.setAttribute('aria-pressed','false');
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
    draft.order.forEach(addFrame);scale();
}
render();
byId('device').addEventListener('change',event=>{
    draft.device=event.target.value;
    if(active)select(active);
    scale();save();
});
zoom.addEventListener('input',()=>{draft.zoom=Number(zoom.value);scale();save();});
mark.onclick=()=>{
    if(!active)return;
    armed=!armed;
    mark.setAttribute('aria-pressed',String(armed));
    if(armed)frames.get(active).card.scrollIntoView({block:'nearest',inline:'center'});
    paintPins(active);
};
byId('close').onclick=()=>{
    inspector.hidden=true;armed=false;mark.setAttribute('aria-pressed','false');
    if(active){paintPins(active);frames.get(active).label.focus();}
};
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
