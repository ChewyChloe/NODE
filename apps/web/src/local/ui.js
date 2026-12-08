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
export function field(form,label,name,{type='text',value='',options,required=false,max=200,hint}={}) {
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
    const list=node('div',null,group,'mobile-pill-options');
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
