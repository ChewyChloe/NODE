import {icon} from '../icons.js';
export function node(tag,text,parent,cls='') {
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    parent?.append(el);
    return el;
}
export function action(parent,label,fn,cls='node-action') {
    const button=node('button',label,parent,cls);
    button.type='button';
    button.addEventListener('click',fn);
    return button;
}
export function sheetHandle(sheet){
    const handle=action(sheet,'',()=>sheet.close(),'node-sheet-handle');
    handle.setAttribute('aria-label','收合面板');
    let start=null;
    handle.addEventListener('pointerdown',event=>{
        if(!event.isPrimary||event.button!==0)return;
        handle.setPointerCapture(event.pointerId);
        start=event.clientY;
    });
    handle.addEventListener('pointerup',event=>{
        if(start!==null&&event.clientY-start>=45&&sheet.open)sheet.close();
        start=null;
    });
    handle.addEventListener('pointercancel',()=>{start=null;});
    return handle;
}
let sheetCount=0;
const openSheets=new Set();
globalThis.window?.addEventListener('hashchange',()=>openSheets.clear());
/**
 * Native-style list row with a chevron that opens a bottom sheet; replaces web-style
 * expand/collapse sections. Returns the sheet body to fill. A sheet that was open stays
 * open when the page redraws (keyed by page and `key`, default the title).
 */
export function sheetRow(parent,title,{className='',subtitle='',key=title}={}){
    const row=action(parent,'',()=>open(),'node-row'+(className?' '+className:''));
    row.setAttribute('aria-haspopup','dialog');
    const text=node('span',null,row,'node-row-text');
    node('span',title,text,'node-row-title');
    const sub=node('span',subtitle||null,text,'node-row-sub');sub.hidden=!subtitle;
    row.insertAdjacentHTML('beforeend',icon('chevron'));
    const sheet=node('dialog',null,parent,'corridor-sheet node-sheet');
    sheetHandle(sheet);
    const head=node('div',null,sheet,'corridor-sheet-head');
    const heading=node('h3',title,head);
    heading.id='node-sheet-'+(++sheetCount);
    sheet.setAttribute('aria-labelledby',heading.id);
    action(head,'關閉',()=>sheet.close(),'node-text');
    const body=node('div',null,sheet,'node-sheet-body');
    const id=location.hash+'|'+key;
    function open(){sheet.scrollTop=0;sheet.showModal();openSheets.add(id);}
    sheet.addEventListener('close',()=>{openSheets.delete(id);if(row.isConnected)row.focus({preventScroll:true});});
    // Tapping the dimmed area above the sheet closes it, as in native sheets.
    sheet.addEventListener('click',event=>{
        const box=sheet.getBoundingClientRect();
        if(event.target===sheet&&(event.clientY<box.top||event.clientX<box.left||event.clientX>box.right))sheet.close();
    });
    if(openSheets.has(id))setTimeout(()=>{if(sheet.isConnected&&!sheet.open)sheet.showModal();});
    body.row=row;body.sheet=sheet;
    body.setSubtitle=value=>{sub.textContent=value;sub.hidden=!value;};
    return body;
}
let hintCount=0;
// Choices render as tappable pills over a hidden <select>: one tap instead of opening a menu,
// while forms, FormData and code that adds options or sets .value keep working unchanged.
const selectValue=globalThis.HTMLSelectElement&&Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
export function choiceField(form,label,name,options,value,hint){
    const wrap=node('fieldset',null,form,'node-field node-choice');
    node('legend',label,wrap);
    const list=node('div',null,wrap,'node-choice-options');
    const select=node('select',null,wrap,'node-choice-select');
    select.name=name;select.tabIndex=-1;select.setAttribute('aria-hidden','true');
    for(const [id,text] of options){const option=node('option',text,select);option.value=id;}
    let buttons=[];
    const sync=()=>{for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.value===select.value));};
    const build=()=>{
        list.replaceChildren();
        list.classList.toggle('is-scroll',select.options.length>6);
        buttons=[...select.options].map(option=>{
            const button=action(list,option.textContent,()=>{
                if(select.disabled||select.value===option.value)return;
                select.value=option.value;
                select.dispatchEvent(new Event('input',{bubbles:true}));
                select.dispatchEvent(new Event('change',{bubbles:true}));
            },'node-choice-option');
            button.dataset.value=option.value;button.disabled=select.disabled||option.disabled;
            return button;
        });
        sync();
        // Keep the chosen pill in view inside a scrolling row without moving the page.
        requestAnimationFrame(()=>{const on=list.querySelector('[aria-pressed=true]');
            if(on&&list.scrollWidth>list.clientWidth)list.scrollLeft=Math.max(0,on.offsetLeft-list.offsetLeft-16);});
    };
    Object.defineProperty(select,'value',{configurable:true,get(){return selectValue.get.call(this);},set(next){selectValue.set.call(this,next);sync();}});
    new MutationObserver(build).observe(select,{childList:true,attributes:true,attributeFilter:['disabled']});
    if(value!==undefined&&value!==null&&value!=='')select.value=String(value);
    build();
    list.setAttribute('role','group');list.setAttribute('aria-label',label);
    if(hint){const note=node('small',hint,wrap,'node-field-hint');note.id='node-hint-'+(++hintCount);list.setAttribute('aria-describedby',note.id);}
    return select;
}
export function field(form,label,name,{type='text',value='',options,required=false,max=200,hint}={}) {
    if(options&&typeof HTMLSelectElement!=='undefined')return choiceField(form,label,name,options,value,hint);
    const wrap=node('label',label,form,'node-field');
    const input=node(options?'select':type==='textarea'?'textarea':'input',null,wrap);
    if(options) for(const [id,text] of options) {
        const option=node('option',text,input);option.value=id;
    } else if(type!=='textarea') input.type=type;
    if(type==='file') {
        input.accept='image/png,image/jpeg,image/webp';
        input.classList.add('node-file-input');
        const picker=node('span',null,wrap,'node-file-display');
        node('strong','選擇檔案',picker);
        const filename=node('span','尚未選擇',picker);
        input.addEventListener('change',()=>{filename.textContent=input.files[0]?.name??'尚未選擇';});
    }
    else if(type==='checkbox') input.checked=value;
    else input.value=value;
    if(['text','textarea'].includes(type)) input.maxLength=max;
    input.name=name;
    input.setAttribute('aria-label',label);
    input.required=required;
    if(hint){
        const note=node('small',hint,wrap,'node-field-hint');
        note.id='node-hint-'+(++hintCount);
        input.setAttribute('aria-describedby',note.id);
    }
    return input;
}
export const opts = items => items.map(item=>[item,item]);
export function formFor(parent,label,save) {
    const form=node('form',null,parent,'node-form');
    const message=node('p',null,form,'node-error');message.setAttribute('role','alert');
    form.addEventListener('submit',async event=>{
        event.preventDefault();
        message.textContent='';
        const submit=form.querySelector('[type=submit]');
        submit.disabled=true;
        try {await save(new FormData(form),form);}
        catch(error){message.textContent=error.message || '操作無法完成';}
        finally {submit.disabled=false;}
    });
    return {form,finish:()=>{form.append(message);const submit=node('button',label,form,'node-action');submit.type='submit';}};
}
export function card(parent,title,body,style='cream') {
    const el=node('article',null,parent,'node-card '+style);
    node('h3',title,el);
    if(body)node('p',body,el);
    return el;
}
export async function photoData(file) {
    if(!file?.size)return null;
    if(file.size>12_000_000||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('請選擇 12 MB 內的 JPG、PNG 或 WebP');
    const url=URL.createObjectURL(file);
    const photo=new Image();
    try {
        photo.src=url;
        await photo.decode();
        const scale=Math.min(1,640/Math.max(photo.naturalWidth,photo.naturalHeight));
        const canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));
        canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
        canvas.getContext('2d').drawImage(photo,0,0,canvas.width,canvas.height);
        return canvas.toDataURL('image/jpeg',.82);
    } finally { URL.revokeObjectURL(url); }
}
export function download(blob,name) {
    const url=URL.createObjectURL(blob);
    const anchor=node('a',null,document.body);
    anchor.href=url;anchor.download=name;anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
}

// The backing field keeps the selected ID available to existing filter functions.
export function capsuleField(parent,label,options,initial=''){
    const group=node('fieldset',null,parent,'mobile-pill-field');
    node('legend',label,group);
    const list=node('div',null,group,'mobile-pill-options'+(options.length>6?' is-scroll':''));
    const field=node('input',null,group);
    field.type='hidden';field.value=initial;
    const buttons=options.map(([id,title])=>[id,action(list,title,()=>{
        field.value=id;
        field.sync();
        field.dispatchEvent(new Event('change',{bubbles:true}));
        field.dispatchEvent(new Event('input',{bubbles:true}));
    },'mobile-pill-option')]);
    field.sync=()=>buttons.forEach(([id,button])=>button.setAttribute('aria-pressed',String(field.value===id)));
    field.sync();
    return field;
}

export function distanceField(parent,label,limits,initial){
    const row=node('label',null,parent,'mobile-distance-field');
    node('span',label,row);
    const input=node('input',null,row);
    input.type='range';input.min='0';input.max=String(limits.length-1);input.step='1';
    input.value=String(Math.max(0,limits.findIndex(([id])=>id===initial)));
    const output=node('output',null,row);
    const field=node('input',null,parent);
    field.type='hidden';
    function update(){
        const [id,title]=limits[Number(input.value)];
        output.textContent=title;field.value=id;
        input.setAttribute('aria-valuetext',title);
    }
    input.addEventListener('input',update);
    input.addEventListener('change',()=>field.dispatchEvent(new Event('change',{bubbles:true})));
    update();
    return field;
}

/** Long lists show the first few items and one 看更多 button, instead of many screens of cards. */
export function showMore(container,limit=3,selector=':scope > .node-card'){
    const items=[...container.querySelectorAll(selector)];
    if(items.length<=limit+1)return;
    const rest=items.slice(limit);
    for(const item of rest)item.hidden=true;
    const button=action(container,'看更多（還有 '+rest.length+' 筆）',()=>{
        for(const item of rest)item.hidden=false;
        button.remove();rest[0].querySelector('h3,button,a')?.focus?.({preventScroll:true});
    },'node-more');
    rest.at(-1).after(button);
}

/** Optional fields fold away under one line; FormData still reads them while folded. */
export function moreFields(form,label='更多細節'){
    const box=node('details',null,form,'node-more-fields');
    node('summary',label,box);
    return box;
}
/** Opens a sheet made by sheetRow once the page has drawn, e.g. when editing an item. */
export function openSheet(body){setTimeout(()=>{if(body.sheet.isConnected&&!body.sheet.open)body.row.click();});}

// Station names as typing suggestions: tap a suggestion instead of spelling a station name.
const STATION_NAMES=['臺北車站','板橋車站','樹林車站','山佳車站','鶯歌車站','桃園車站','內壢車站','中壢車站','高鐵桃園站','國立中央大學'];
export function stationInput(input,names=STATION_NAMES){
    let list=document.getElementById('node-station-names');
    if(!list){list=node('datalist',null,document.body);list.id='node-station-names';for(const name of names)node('option',null,list).value=name;}
    input.setAttribute('list',list.id);input.autocomplete='off';
    return input;
}
