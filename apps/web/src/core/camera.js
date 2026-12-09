import {node,action,field,formFor,photoData} from '../local/ui.js';
import {localDay,newId,stations,places} from '../local/domain.js';
import {range} from './lens.js';

function encode(image,width,height,zoom,turns) {
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,640/Math.max(width,height));
    canvas.width=Math.max(1,Math.round((turns%2?height:width)*scale));
    canvas.height=Math.max(1,Math.round((turns%2?width:height)*scale));
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(turns*Math.PI/2);
    ctx.drawImage(image,(width-width/zoom)/2,(height-height/zoom)/2,width/zoom,height/zoom,
        -width*scale/2,-height*scale/2,width*scale,height*scale);
    return canvas.toDataURL('image/jpeg',.8);
}
export function camera(parent,ctx){
    const holder=node('div',null,parent,'core-camera-frame');
    const photo=node('img',null,holder);photo.alt='編輯後的照片';photo.hidden=true;
    const empty=node('p','還沒有照片',holder,'core-camera-empty');
    const status=node('p',null,parent,'node-note');status.setAttribute('role','status');
    let image,metadata,zoom=1,turns=0,request=0;

    // Step 1: one button; choosing it asks where the photo comes from.
    const add=action(parent,'加入照片',()=>{choices.hidden=!choices.hidden;add.setAttribute('aria-expanded',String(!choices.hidden));},'core-camera-add');
    add.setAttribute('aria-expanded','false');
    const choices=node('div',null,parent,'core-camera-choices');choices.hidden=true;
    const picker=capture=>{
        const input=node('input',null,choices);input.type='file';input.accept='image/*';input.hidden=true;
        if(capture)input.setAttribute('capture','environment');
        input.addEventListener('change',async()=>{
            const token=++request;
            try{const data=await photoData(input.files[0]);if(data)await load(data,capture?'camera':'upload',token);}
            catch(error){if(token===request)status.textContent=error.message;}
            input.value='';
        });
        return input;
    };
    for(const [label,source] of [['開啟相機','camera'],['選擇圖庫','upload']]){
        const input=window.nodeNative?.photo?null:picker(source==='camera');
        action(choices,label,async()=>{
            if(input){input.click();return;}
            const token=++request;
            try{const data=await window.nodeNative.photo(source);if(data)await load(data,source,token);}
            catch{if(token===request)status.textContent='未取得照片，可以再試一次。';}
        },'core-camera-choice');
    }

    // Step 2: editing tools and saving appear once there is a photo.
    const edit=node('section',null,parent,'core-camera-edit');edit.hidden=true;
    node('h3','編輯照片',edit,'node-section-title');
    const slider=range(edit,'置中裁切',100,{min:100,max:300},n=>n+'%',value=>{zoom=value/100;refresh();});
    const tools=node('div',null,edit,'core-camera-tools');
    action(tools,'旋轉 90 度',()=>{turns=(turns+1)%4;refresh();status.textContent='已旋轉 '+turns*90+' 度。';},'core-camera-tool');
    action(tools,'換一張',()=>{choices.hidden=false;add.setAttribute('aria-expanded','true');add.scrollIntoView({block:'center'});},'core-camera-tool');
    action(tools,'移除照片',()=>{reset();status.textContent='已移除尚未儲存的照片。';},'core-camera-tool');
    action(edit,'帶入文字與行程核對',()=>{
        ctx.ui.calendarImport={rows:[],warnings:[],image:photo.src,imageText:''};
        ctx.go('local-calendar-import');
    },'node-text');

    function refresh(){
        if(!image)return;
        photo.src=encode(image,image.naturalWidth,image.naturalHeight,zoom,turns);
        photo.hidden=false;empty.hidden=true;
    }
    function reset(){
        request++;image=null;metadata=null;photo.removeAttribute('src');photo.hidden=true;empty.hidden=false;
        edit.hidden=true;form.hidden=true;add.textContent='加入照片';
    }
    async function load(data,source,token){
        const next=new Image();next.src=data;await next.decode();
        if(token!==request||!holder.isConnected)return;
        image=next;turns=0;zoom=1;slider.value=100;slider.dispatchEvent(new Event('input'));
        metadata={photoSource:source,photoTime:new Date().toISOString()};
        choices.hidden=true;add.setAttribute('aria-expanded','false');add.textContent='換一張照片';
        edit.hidden=false;form.hidden=false;
        status.textContent='可裁切或旋轉，再存入日誌。';
    }
    const {form,finish}=formFor(parent,'存入照片日誌',async values=>{
        if(!image)throw new Error('請先加入照片');
        const station=values.get('station'),place=values.get('place');
        if(place&&!places.some(p=>p.id===place&&p.station===station))throw new Error('景點與站點不一致');
        if(await ctx.change(d=>d.entries.push({id:newId(),date:localDay(),station,place,type:places.find(p=>p.id===place)?.type??'車站',
            text:values.get('text').trim(),photo:photo.src,...metadata}),'照片已存入本機日誌')){
            ctx.ui.journalFilter={};ctx.go('local-journal');
        }
    });
    form.hidden=true;
    field(form,'關聯站點','station',{options:stations.map(s=>[s.id,s.name]),value:'yingge'});
    field(form,'關聯景點','place',{options:[['','無'],...places.map(p=>[p.id,p.name])]});
    field(form,'照片日誌','text',{type:'textarea',max:3000});
    finish();
}
